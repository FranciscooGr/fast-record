"""
Reporte mensual comparativo.

Todo se calcula por agregación sobre ``movements``: ningún saldo ni acumulado
se persiste. El mes elegido se corta en el día de corte en todos los bloques,
así los totales coinciden entre sí.
"""

import re
import unicodedata
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from decimal import Decimal

import structlog
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.fechas import (
    dia_ar,
    primer_dia_mes,
    rango_dias,
    sumar_meses,
    ultimo_dia_mes,
)
from app.models.movement import Movement, TipoMovimiento

logger = structlog.get_logger(__name__)

# Un egreso es "hormiga" si su monto es menor a este límite.
GASTO_HORMIGA_LIMITE = 5_000

MESES_SERIE = 6
MAX_CAMBIOS = 3
MAX_GRUPOS_HORMIGA = 5

CERO = Decimal(0)

# Mismo patrón que AUTO_NOTA en frontend/src/pages/Dashboard.tsx.
_AUTO_NOTA = re.compile(r"^(ingreso|gasto)\s+-?[\d.,]+(\s+(en|de)\s+.*)?$", re.IGNORECASE)
_PREFIJO_COMPROBANTE = "comprobante mp:"
_TILDE_ENIE = "\u0303"

# Suma de montos por (día ART, tipo).
TotalesPorDia = dict[tuple[date, TipoMovimiento], Decimal]


@dataclass(frozen=True)
class _Periodo:
    """Fechas que definen el reporte de un mes."""

    inicio: date
    corte: date
    en_curso: bool
    inicio_anterior: date
    fin_anterior: date
    # Último día del tramo comparable del mes anterior
    corte_anterior: date


def _mes_iso(dia: date) -> str:
    return f"{dia:%Y-%m}"


def _resolver_periodo(mes: date, hoy: date) -> _Periodo:
    inicio = primer_dia_mes(mes)
    en_curso = inicio == primer_dia_mes(hoy)
    corte = hoy if en_curso else ultimo_dia_mes(inicio)

    inicio_anterior = sumar_meses(inicio, -1)
    fin_anterior = ultimo_dia_mes(inicio_anterior)
    corte_anterior = (
        fin_anterior.replace(day=min(corte.day, fin_anterior.day))
        if en_curso
        else fin_anterior
    )
    return _Periodo(inicio, corte, en_curso, inicio_anterior, fin_anterior, corte_anterior)


# ── Consultas ──────────────────────────────────────────────────

async def _totales_por_dia(
    user_id: int, desde: date, hasta: date, db: AsyncSession,
) -> TotalesPorDia:
    inicio, fin = rango_dias(desde, hasta)
    dia = dia_ar(Movement.fecha)
    stmt = (
        select(dia.label("dia"), Movement.tipo, func.sum(Movement.monto).label("total"))
        .where(
            Movement.usuario_id == user_id,
            Movement.fecha >= inicio,
            Movement.fecha < fin,
        )
        .group_by(dia, Movement.tipo)
    )
    result = await db.execute(stmt)
    return {(row.dia, row.tipo): row.total for row in result.all()}


async def _egresos_por_categoria(
    user_id: int, periodo: _Periodo, db: AsyncSession,
) -> list[tuple[str, Decimal, Decimal]]:
    """``(categoría, mes elegido, tramo comparable)``, solo egresos."""
    inicio, fin = rango_dias(periodo.inicio, periodo.corte)
    inicio_ant, fin_ant = rango_dias(periodo.inicio_anterior, periodo.corte_anterior)

    actual = func.coalesce(
        func.sum(Movement.monto).filter(Movement.fecha >= inicio), 0
    )
    anterior = func.coalesce(
        func.sum(Movement.monto).filter(Movement.fecha < fin_ant), 0
    )
    stmt = (
        select(
            Movement.categoria,
            actual.label("actual"),
            anterior.label("anterior"),
        )
        .where(
            Movement.usuario_id == user_id,
            Movement.tipo == TipoMovimiento.EGRESO,
            Movement.fecha >= inicio_ant,
            Movement.fecha < fin,
        )
        .group_by(Movement.categoria)
    )
    result = await db.execute(stmt)
    return [
        (row.categoria, Decimal(row.actual), Decimal(row.anterior))
        for row in result.all()
    ]


async def _hormiga_por_nota(
    user_id: int, periodo: _Periodo, db: AsyncSession,
) -> list[tuple[str | None, str, int, Decimal]]:
    """``(nota, categoría, cantidad, total)`` de los egresos bajo el límite."""
    inicio, fin = rango_dias(periodo.inicio, periodo.corte)
    stmt = (
        select(
            Movement.nota,
            Movement.categoria,
            func.count(Movement.id).label("cantidad"),
            func.sum(Movement.monto).label("total"),
        )
        .where(
            Movement.usuario_id == user_id,
            Movement.tipo == TipoMovimiento.EGRESO,
            Movement.monto < GASTO_HORMIGA_LIMITE,
            Movement.fecha >= inicio,
            Movement.fecha < fin,
        )
        .group_by(Movement.nota, Movement.categoria)
    )
    result = await db.execute(stmt)
    return [(row.nota, row.categoria, row.cantidad, row.total) for row in result.all()]


# ── Armado de cada bloque ──────────────────────────────────────

def _acumulado_egresos(totales: TotalesPorDia, desde: date, hasta: date) -> list[Decimal]:
    """Egresos acumulados por día; ``desde`` y ``hasta`` son del mismo mes."""
    acumulado: list[Decimal] = []
    suma = CERO
    for numero in range(desde.day, hasta.day + 1):
        suma += totales.get((desde.replace(day=numero), TipoMovimiento.EGRESO), CERO)
        acumulado.append(suma)
    return acumulado


def _serie_meses(totales: TotalesPorDia, mes: date) -> list[dict]:
    """Los ``MESES_SERIE`` meses que terminan en ``mes``, del más antiguo al elegido."""
    por_mes: dict[tuple[date, TipoMovimiento], Decimal] = defaultdict(lambda: CERO)
    for (dia, tipo), total in totales.items():
        por_mes[(primer_dia_mes(dia), tipo)] += total

    serie = []
    for atras in range(MESES_SERIE - 1, -1, -1):
        inicio = sumar_meses(mes, -atras)
        ingresos = por_mes.get((inicio, TipoMovimiento.INGRESO), CERO)
        egresos = por_mes.get((inicio, TipoMovimiento.EGRESO), CERO)
        # Los montos son siempre > 0: sin suma en ninguno, no hubo movimientos.
        sin_datos = not ingresos and not egresos
        serie.append({
            "mes": _mes_iso(inicio),
            "ingresos": float(ingresos),
            "egresos": float(egresos),
            "ahorro": None if sin_datos else float(ingresos - egresos),
        })
    return serie


def _armar_cambios(filas: list[tuple[str, Decimal, Decimal]]) -> dict:
    """Categorías que más subieron y que más bajaron, por diferencia en pesos."""
    ordenadas = sorted(filas, key=lambda f: (-abs(f[1] - f[2]), f[0]))
    subas, bajas = [], []
    for categoria, actual, anterior in ordenadas:
        diferencia = actual - anterior
        if not diferencia:
            continue
        destino = subas if diferencia > 0 else bajas
        if len(destino) < MAX_CAMBIOS:
            destino.append({
                "categoria": categoria,
                "actual": float(actual),
                "anterior": float(anterior),
                "diferencia": float(diferencia),
            })
    return {"subas": subas, "bajas": bajas}


def _colapsar_espacios(texto: str) -> str:
    return " ".join(texto.split())


def _normalizar(texto: str) -> str:
    """Minúsculas, sin tildes (conserva la ñ) y con espacios colapsados."""
    salida: list[str] = []
    for caracter in unicodedata.normalize("NFD", _colapsar_espacios(texto).lower()):
        es_enie = caracter == _TILDE_ENIE and salida and salida[-1] == "n"
        if unicodedata.combining(caracter) and not es_enie:
            continue
        salida.append(caracter)
    return unicodedata.normalize("NFC", "".join(salida))


def _es_nota_automatica(clave: str) -> bool:
    return (
        not clave
        or clave.startswith(_PREFIJO_COMPROBANTE)
        or _AUTO_NOTA.match(clave) is not None
    )


@dataclass
class _GrupoHormiga:
    cantidad: int = 0
    total: Decimal = CERO
    # variante escrita → [cantidad, total]
    variantes: dict[str, list] = field(default_factory=dict)

    def sumar(self, variante: str, cantidad: int, total: Decimal) -> None:
        self.cantidad += cantidad
        self.total += total
        acumulado = self.variantes.setdefault(variante, [0, CERO])
        acumulado[0] += cantidad
        acumulado[1] += total

    @property
    def nombre(self) -> str:
        """Variante más repetida (empate: mayor total, luego alfabético)."""
        elegida = min(
            self.variantes,
            key=lambda v: (-self.variantes[v][0], -self.variantes[v][1], v),
        )
        return elegida[:1].upper() + elegida[1:]


def _armar_hormiga(
    filas: list[tuple[str | None, str, int, Decimal]], egresos: Decimal,
) -> dict:
    por_clave: dict[str, _GrupoHormiga] = defaultdict(_GrupoHormiga)
    for nota, categoria, cantidad, total in filas:
        texto = nota or ""
        clave = _normalizar(texto)
        if _es_nota_automatica(clave):
            texto = categoria
            clave = _normalizar(categoria)
        por_clave[clave].sumar(_colapsar_espacios(texto), cantidad, total)

    grupos = sorted(por_clave.values(), key=lambda g: (-g.total, g.nombre))
    visibles, sobrantes = grupos[:MAX_GRUPOS_HORMIGA], grupos[MAX_GRUPOS_HORMIGA:]
    total_hormiga = sum((g.total for g in grupos), CERO)

    return {
        "limite": float(GASTO_HORMIGA_LIMITE),
        "total": float(total_hormiga),
        "cantidad": sum(g.cantidad for g in grupos),
        "porcentaje": round(float(total_hormiga / egresos * 100), 2) if egresos else 0.0,
        "grupos": [
            {"nombre": g.nombre, "cantidad": g.cantidad, "total": float(g.total)}
            for g in visibles
        ],
        "resto": {
            "cantidad": sum(g.cantidad for g in sobrantes),
            "total": float(sum((g.total for g in sobrantes), CERO)),
        } if sobrantes else None,
    }


# ── Orquestador ────────────────────────────────────────────────

async def generar_reporte_mensual(
    user_id: int, mes: date, hoy: date, db: AsyncSession,
) -> dict:
    """
    Reporte del mes de ``mes`` comparado con el anterior.

    ``hoy`` es el día actual en ART; ``mes`` no puede ser posterior. Devuelve un
    dict con la forma de ``ReporteMensualResponse``.
    """
    periodo = _resolver_periodo(mes, hoy)

    totales = await _totales_por_dia(
        user_id, sumar_meses(periodo.inicio, -(MESES_SERIE - 1)), periodo.corte, db,
    )

    acumulado_actual = _acumulado_egresos(totales, periodo.inicio, periodo.corte)
    acumulado_anterior = _acumulado_egresos(
        totales, periodo.inicio_anterior, periodo.fin_anterior,
    )
    egresos = acumulado_actual[-1]
    comparables = acumulado_anterior[periodo.corte_anterior.day - 1]
    ingresos = sum(
        (
            total
            for (dia, tipo), total in totales.items()
            if tipo == TipoMovimiento.INGRESO and dia >= periodo.inicio
        ),
        CERO,
    )
    hay_comparacion = egresos > 0 and comparables > 0

    por_categoria = (
        await _egresos_por_categoria(user_id, periodo, db) if hay_comparacion else []
    )
    hormiga = await _hormiga_por_nota(user_id, periodo, db)

    logger.info("reporte_mensual_generado", user_id=user_id, mes=_mes_iso(periodo.inicio))

    return {
        "mes": _mes_iso(periodo.inicio),
        "en_curso": periodo.en_curso,
        "dia_corte": periodo.corte.day,
        "hay_comparacion": hay_comparacion,
        "balance": {
            "ingresos": float(ingresos),
            "egresos": float(egresos),
            "neto": float(ingresos - egresos),
        },
        "ritmo": {
            "mes_anterior": _mes_iso(periodo.inicio_anterior),
            "acumulado_actual": [float(v) for v in acumulado_actual],
            "acumulado_anterior": (
                [float(v) for v in acumulado_anterior] if hay_comparacion else []
            ),
            "egresos_comparables": float(comparables) if hay_comparacion else None,
            "diferencia": float(egresos - comparables) if hay_comparacion else None,
        },
        "meses": _serie_meses(totales, periodo.inicio),
        "cambios": _armar_cambios(por_categoria),
        "hormiga": _armar_hormiga(hormiga, egresos),
    }

"""
Liquidación de gastos compartidos — cálculo puro, sin DB.

Todo se calcula en centavos enteros para que la suma de balances sea 0
exacto. El resto de una división se reparte por orden de alta (id asc).
"""

from collections.abc import Sequence
from dataclasses import dataclass, field
from decimal import Decimal

from app.schemas.grupos import (
    ItemOut,
    MiembroBalanceOut,
    ResumenOut,
    TransferenciaOut,
)


@dataclass(frozen=True)
class MiembroIn:
    id: int
    nombre: str


@dataclass(frozen=True)
class GastoIn:
    id: int
    descripcion: str
    monto: Decimal
    pagador_id: int
    participantes_ids: Sequence[int] = field(default_factory=tuple)


@dataclass(frozen=True)
class PagoIn:
    id: int
    de_id: int
    para_id: int
    monto: Decimal


def _centavos(monto: Decimal) -> int:
    return int(Decimal(monto) * 100)


def calcular_resumen(
    miembros_ordenados: Sequence[MiembroIn],
    gastos: Sequence[GastoIn],
    pagos: Sequence[PagoIn] = (),
) -> ResumenOut:
    """Calcula pagado, parte, pagos, balance por miembro y las transferencias.

    ``balance = pagado - parte + pagos_hechos - pagos_recibidos``.
    """
    orden = {m.id: i for i, m in enumerate(miembros_ordenados)}
    pagado = {m.id: 0 for m in miembros_ordenados}
    parte = {m.id: 0 for m in miembros_ordenados}
    items: dict[int, list[ItemOut]] = {m.id: [] for m in miembros_ordenados}
    total = 0

    for g in gastos:
        c = _centavos(g.monto)
        total += c
        if g.pagador_id in pagado:
            pagado[g.pagador_id] += c
            items[g.pagador_id].append(
                ItemOut(gasto_id=g.id, descripcion=g.descripcion, monto=c / 100)
            )
        participantes = sorted(p for p in g.participantes_ids if p in parte)
        if not participantes:
            continue
        base, resto = divmod(c, len(participantes))
        for i, p in enumerate(participantes):
            parte[p] += base + (1 if i < resto else 0)

    pagos_hechos = {m.id: 0 for m in miembros_ordenados}
    pagos_recibidos = {m.id: 0 for m in miembros_ordenados}
    for p in pagos:
        if p.de_id not in pagos_hechos or p.para_id not in pagos_recibidos:
            continue
        c = _centavos(p.monto)
        pagos_hechos[p.de_id] += c
        pagos_recibidos[p.para_id] += c

    balance = {
        mid: pagado[mid] - parte[mid] + pagos_hechos[mid] - pagos_recibidos[mid]
        for mid in pagado
    }

    deudores = {mid: -b for mid, b in balance.items() if b < 0}
    acreedores = {mid: b for mid, b in balance.items() if b > 0}
    nombres = {m.id: m.nombre for m in miembros_ordenados}
    transferencias: list[TransferenciaOut] = []

    def _key(pool: dict[int, int]):
        return lambda mid: (-pool[mid], orden[mid])

    while deudores and acreedores:
        d = min(deudores, key=_key(deudores))
        a = min(acreedores, key=_key(acreedores))
        x = min(deudores[d], acreedores[a])
        transferencias.append(
            TransferenciaOut(
                de_id=d, de=nombres[d], para_id=a, para=nombres[a], monto=x / 100
            )
        )
        deudores[d] -= x
        acreedores[a] -= x
        if deudores[d] == 0:
            del deudores[d]
        if acreedores[a] == 0:
            del acreedores[a]

    return ResumenOut(
        total_gastado=total / 100,
        miembros=[
            MiembroBalanceOut(
                miembro_id=m.id,
                nombre=m.nombre,
                pagado=pagado[m.id] / 100,
                items=items[m.id],
                parte=parte[m.id] / 100,
                pagos_hechos=pagos_hechos[m.id] / 100,
                pagos_recibidos=pagos_recibidos[m.id] / 100,
                balance=balance[m.id] / 100,
            )
            for m in miembros_ordenados
        ],
        transferencias=transferencias,
    )

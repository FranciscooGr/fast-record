"""
Pydantic schemas for the Financial Reports endpoint.

All monetary values are computed dynamically — never from stored columns.
The "saldo" is ALWAYS an aggregate of movements, honouring the inviolable
business rule.
"""

from typing import Optional

from pydantic import BaseModel, Field


# ── Individual metric models ───────────────────────────────────

class BalanceNeto(BaseModel):
    """Dynamic balance: ingresos - egresos within the requested period."""

    ingresos_total: float = Field(
        ..., description="Sum of all INGRESO movements in the period."
    )
    egresos_total: float = Field(
        ..., description="Sum of all EGRESO movements in the period."
    )
    balance: float = Field(
        ..., description="ingresos_total - egresos_total (computed, never stored)."
    )


class TasaAhorro(BaseModel):
    """Savings rate = (ingresos - egresos) / ingresos × 100."""

    tasa_porcentaje: float = Field(
        ..., description="Savings rate as a percentage (0–100). 0 if no income."
    )


class GastoPromedioDiario(BaseModel):
    """Average daily expense within the period."""

    promedio: float = Field(
        ..., description="Total EGRESO ÷ number of days in the period."
    )
    dias_periodo: int = Field(
        ..., description="Number of calendar days used as the denominator."
    )


class CategoriaGasto(BaseModel):
    """A single category, its total expense, and real percentage."""

    categoria: str
    total: float
    porcentaje: float = Field(
        ...,
        description="Percentage of this category vs total general expenses in the period.",
    )


class TopCategorias(BaseModel):
    """Top 3 expense categories ordered by total descending."""

    total_general: float = Field(
        ...,
        description="Sum of ALL egresos in the period (not just the top N).",
    )
    categorias: list[CategoriaGasto] = Field(
        ..., description="Up to 3 categories with the highest expense."
    )


class GastosHormiga(BaseModel):
    """Ant expenses: individual EGRESO movements with monto < 5 000."""

    total: float = Field(
        ..., description="Sum of all EGRESO with monto < 5000."
    )
    cantidad: int = Field(
        ..., description="Number of ant-expense movements."
    )
    porcentaje_impacto: float = Field(
        ...,
        description=(
            "Impact as percentage of total income: "
            "(gastos_hormiga_total / ingresos_total) × 100."
        ),
    )


# ── Mayor Crecimiento ─────────────────────────────────────────

class MayorCrecimiento(BaseModel):
    """Category with the highest period-over-period growth."""

    categoria: str = Field(
        ..., description="Name of the category that grew the most."
    )
    porcentaje: float = Field(
        ..., description="Percentage variation: ((A-B)/B)×100."
    )
    tendencia: str = Field(
        ..., description="Human-readable trend description."
    )


# ── Periodo ────────────────────────────────────────────────────

class PeriodoInfo(BaseModel):
    """Date window applied to the report."""

    start_date: str = Field(..., description="ISO start date (YYYY-MM-DD).")
    end_date: str = Field(..., description="ISO end date (YYYY-MM-DD).")


# ── Aggregated response ───────────────────────────────────────

class InformesResponse(BaseModel):
    """Full financial report response."""

    ok: bool = True
    balance_neto: BalanceNeto
    tasa_ahorro: TasaAhorro
    gasto_promedio_diario: GastoPromedioDiario
    top_categorias: TopCategorias
    gastos_hormiga: GastosHormiga
    mayor_crecimiento: Optional[MayorCrecimiento] = Field(
        None,
        description="Category with greatest growth vs previous period. Null if insufficient data.",
    )
    periodo: PeriodoInfo


# ── Reporte mensual comparativo ───────────────────────────────

class BalanceMes(BaseModel):
    """Totales del mes elegido, hasta el día de corte."""

    ingresos: float
    egresos: float
    neto: float = Field(..., description="ingresos - egresos (calculado, nunca guardado).")


class RitmoMes(BaseModel):
    """Egresos acumulados por día: mes elegido contra el anterior."""

    mes_anterior: str = Field(..., description="Mes anterior (YYYY-MM).")
    acumulado_actual: list[float] = Field(
        ..., description="El índice i es el día i + 1. Siempre dia_corte elementos."
    )
    acumulado_anterior: list[float] = Field(
        ..., description="Mes anterior completo. Vacío si no hay comparación."
    )
    egresos_comparables: Optional[float] = Field(
        None, description="Egresos del tramo comparable. Null si no hay comparación."
    )
    diferencia: Optional[float] = Field(
        None,
        description=(
            "Egresos del mes elegido menos los del tramo comparable: negativa "
            "si gastó menos. Null si no hay comparación."
        ),
    )


class MesSerie(BaseModel):
    """Ingresos, egresos y ahorro de un mes de la serie."""

    mes: str = Field(..., description="YYYY-MM.")
    ingresos: float
    egresos: float
    ahorro: Optional[float] = Field(
        None, description="ingresos - egresos. Null si el mes no tiene movimientos."
    )


class CambioCategoria(BaseModel):
    """Egresos de una categoría en el mes elegido y en el tramo comparable."""

    categoria: str
    actual: float
    anterior: float
    diferencia: float


class CambiosCategorias(BaseModel):
    """Hasta 3 subas y 3 bajas, por valor absoluto de la diferencia."""

    subas: list[CambioCategoria]
    bajas: list[CambioCategoria]


class RestoHormiga(BaseModel):
    """Gastos hormiga que no entran en los grupos visibles."""

    cantidad: int
    total: float


class GrupoHormiga(RestoHormiga):
    """Gastos hormiga con la misma nota (o categoría, si no hay nota propia)."""

    nombre: str


class HormigaMes(BaseModel):
    """Egresos del mes con monto menor al límite."""

    limite: float
    total: float
    cantidad: int
    porcentaje: float = Field(..., description="Porcentaje sobre los egresos del mes.")
    grupos: list[GrupoHormiga] = Field(..., description="Hasta 5, por total descendente.")
    resto: Optional[RestoHormiga] = Field(
        None, description="Suma de los demás grupos. Null si no sobran."
    )


class ReporteMensualResponse(BaseModel):
    """Reporte de un mes comparado con el anterior."""

    mes: str = Field(..., description="Mes elegido (YYYY-MM).")
    en_curso: bool
    dia_corte: int = Field(
        ..., description="Hoy si el mes está en curso; si no, su último día."
    )
    hay_comparacion: bool = Field(
        ..., description="Hay egresos en el mes elegido y en el tramo comparable."
    )
    balance: BalanceMes
    ritmo: RitmoMes
    meses: list[MesSerie] = Field(
        ..., description="6 meses consecutivos, del más antiguo al elegido."
    )
    cambios: CambiosCategorias
    hormiga: HormigaMes

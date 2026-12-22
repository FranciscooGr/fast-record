"""
Financial Reports endpoints.

GET /api/v1/users/me/reports/monthly  (Bearer JWT)

Monthly report compared against the previous month.

GET /api/v1/users/me/reports  (Bearer JWT, deprecated)

Returns computed financial metrics (balance, savings rate, avg daily
expense, top categories, ant expenses) over a configurable date range
(default: last 30 days).

All monetary values are calculated "al vuelo" — the balance is NEVER
read from a stored column.
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_user, get_db
from app.core.fechas import hoy_ar, primer_dia_mes
from app.core.limiter import limiter
from app.models.user import User
from app.schemas.informes import InformesResponse, ReporteMensualResponse
from app.services.informes_service import generar_informe_financiero
from app.services.reporte_mensual_service import generar_reporte_mensual

router = APIRouter(prefix="/users", tags=["informes"])

MES_MINIMO = date(2000, 1, 1)


def _resolver_mes(month: str | None, hoy: date) -> date:
    """Primer día del mes pedido (por defecto, el actual). 422 si está fuera de rango."""
    mes_actual = primer_dia_mes(hoy)
    if month is None:
        return mes_actual
    # Se compara como texto: "0000-01" cumple el patrón pero no es una fecha válida.
    if not f"{MES_MINIMO:%Y-%m}" <= month <= f"{mes_actual:%Y-%m}":
        raise HTTPException(
            status_code=422,
            detail="El mes tiene que estar entre enero de 2000 y el mes actual.",
        )
    return date.fromisoformat(f"{month}-01")


@router.get(
    "/me/reports/monthly",
    response_model=ReporteMensualResponse,
    summary="Monthly report compared with the previous month",
    description=(
        "Balance, daily accumulated expenses, 6-month series, category changes "
        "and ant expenses for one month. Days and months use Argentine time."
    ),
)
@limiter.limit("30/minute")
async def get_monthly_report(
    request: Request,
    month: str | None = Query(
        None,
        pattern=r"^[0-9]{4}-(0[1-9]|1[0-2])$",
        description="Month (YYYY-MM). Default: current month in Argentina.",
    ),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    hoy = hoy_ar()
    return await generar_reporte_mensual(
        user_id=user.id,
        mes=_resolver_mes(month, hoy),
        hoy=hoy,
        db=db,
    )


@router.get(
    "/me/reports",
    response_model=InformesResponse,
    deprecated=True,
    summary="Financial report for a user",
    description=(
        "Returns balance, savings rate, average daily expense, top 3 "
        "expense categories, and ant-expense totals.  Defaults to the "
        "last 30 days when no dates are provided."
    ),
)
@limiter.limit("15/minute")
async def get_financial_report(
    request: Request,
    start_date: date | None = Query(
        None,
        description="Start of period (YYYY-MM-DD). Default: 30 days ago.",
    ),
    end_date: date | None = Query(
        None,
        description="End of period (YYYY-MM-DD). Default: today.",
    ),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Compute and return a full financial report.

    Validates that ``start_date <= end_date`` when both are provided,
    then delegates all heavy SQL to ``informes_service``.
    """
    # ── Validate date ordering ──────────────────────────────────
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=422,
            detail="start_date must be <= end_date",
        )

    # ── Delegate to the service layer (uses integer user.id) ────
    report = await generar_informe_financiero(
        user_id=user.id,
        start_date=start_date,
        end_date=end_date,
        db=db,
    )

    return report

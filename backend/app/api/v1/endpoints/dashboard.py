"""
Dashboard endpoint — returns summary data filtered by date range.

Access requires a Bearer JWT (``get_current_user``).

Query parameters:
  - start_date (optional): ISO date string (YYYY-MM-DD). Defaults to 1st of current month.
  - end_date   (optional): ISO date string (YYYY-MM-DD). Defaults to today.

All queries (balance, income, expenses, recent activity, category breakdown)
are scoped to the provided date window.
"""

from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from sqlalchemy import select, func, literal_column
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_user, get_db, get_user_from_ws_token
from app.api.v1.websockets import manager
from app.core.limiter import limiter
from app.models.movement import Movement, TipoMovimiento
from app.models.user import User

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _default_date_range() -> tuple[date, date]:
    """Return (first day of current month, today) as the default range."""
    today = date.today()
    return today.replace(day=1), today


@router.get("/summary")
@limiter.limit("15/minute")
async def get_dashboard_summary(
    request: Request,
    start_date: date | None = Query(None, description="Start of period (YYYY-MM-DD)"),
    end_date: date | None = Query(None, description="End of period (YYYY-MM-DD)"),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    user_id = user.id

    # ── Resolve date range (defaults to current month) ──────────
    if start_date is None or end_date is None:
        default_start, default_end = _default_date_range()
        start_date = start_date or default_start
        end_date = end_date or default_end

    # Convert dates to timezone-aware datetimes for the WHERE clause
    start_dt = datetime(start_date.year, start_date.month, start_date.day, tzinfo=timezone.utc)
    end_dt = datetime(end_date.year, end_date.month, end_date.day, 23, 59, 59, tzinfo=timezone.utc)

    # ── Base filter: user + date range ──────────────────────────
    base_filter = [
        Movement.usuario_id == user_id,
        Movement.fecha >= start_dt,
        Movement.fecha <= end_dt,
    ]

    # ── Totals (global historical) ──────────────────────────────
    stmt_historico = select(
        func.coalesce(
            func.sum(Movement.monto).filter(Movement.tipo == TipoMovimiento.INGRESO), 0
        ).label("ingresos"),
        func.coalesce(
            func.sum(Movement.monto).filter(Movement.tipo == TipoMovimiento.EGRESO), 0
        ).label("egresos"),
    ).where(Movement.usuario_id == user_id)

    result_historico = await db.execute(stmt_historico)
    row_hist = result_historico.one()
    saldo_historico_global = float(row_hist.ingresos) - float(row_hist.egresos)

    # 1. Totals (income / expenses within period)
    stmt_totals = select(
        func.coalesce(
            func.sum(Movement.monto).filter(Movement.tipo == TipoMovimiento.INGRESO), 0
        ).label("ingresos"),
        func.coalesce(
            func.sum(Movement.monto).filter(Movement.tipo == TipoMovimiento.EGRESO), 0
        ).label("egresos"),
    ).where(*base_filter)

    result_totals = await db.execute(stmt_totals)
    row = result_totals.one()
    ingresos = float(row.ingresos)
    egresos = float(row.egresos)
    saldo_periodo = ingresos - egresos

    # 2. Recent movements within period (last 10)
    stmt_recent = (
        select(Movement)
        .where(*base_filter)
        .order_by(Movement.fecha.desc())
        .limit(10)
    )
    result_recent = await db.execute(stmt_recent)
    recent = result_recent.scalars().all()

    movimientos_recientes = [
        {
            "id": mov.id,
            "name": mov.nota or ("Ingreso" if mov.tipo == TipoMovimiento.INGRESO else "Gasto general"),
            "category": mov.categoria,
            "fecha": mov.fecha.isoformat(),
            "amount": float(mov.monto) if mov.tipo == TipoMovimiento.INGRESO else -float(mov.monto),
            "tipo": mov.tipo.value,
        }
        for mov in recent
    ]

    # 3. Expense breakdown by category within period
    stmt_cat = (
        select(Movement.categoria, func.sum(Movement.monto).label("total"))
        .where(*base_filter, Movement.tipo == TipoMovimiento.EGRESO)
        .group_by(Movement.categoria)
    )
    result_cat = await db.execute(stmt_cat)

    colors = [
        "#2d8a2d", "#0f3c0f", "#aadcaa", "#e8f0e8",
        "#5a6e5a", "#9aaa9a", "#3ca03c", "#174017",
    ]
    gastos_por_categoria = [
        {
            "name": r.categoria,
            "value": float(r.total),
            "color": colors[idx % len(colors)],
        }
        for idx, r in enumerate(result_cat.all())
    ]

    # 4. Highest individual expense per category (window function)
    #    CTE: rank each expense within its category by monto DESC,
    #    then pick row_num = 1 for each category.
    ranked_cte = (
        select(
            Movement.categoria,
            Movement.monto,
            Movement.nota,
            func.row_number()
            .over(partition_by=Movement.categoria, order_by=Movement.monto.desc())
            .label("rn"),
        )
        .where(*base_filter, Movement.tipo == TipoMovimiento.EGRESO)
        .cte("ranked_expenses")
    )

    stmt_top = select(
        ranked_cte.c.categoria,
        ranked_cte.c.monto,
        ranked_cte.c.nota,
    ).where(ranked_cte.c.rn == 1)

    result_top = await db.execute(stmt_top)
    mayor_gasto_por_categoria = [
        {
            "categoria": r.categoria,
            "monto": float(r.monto),
            "nota": r.nota or r.categoria,
        }
        for r in result_top.all()
    ]

    return {
        "saldo_historico_global": saldo_historico_global,
        "saldo_periodo": saldo_periodo,
        "ingresos_totales": ingresos,
        "egresos_totales": egresos,
        "movimientos_recientes": movimientos_recientes,
        "gastos_por_categoria": gastos_por_categoria,
        "mayor_gasto_por_categoria": mayor_gasto_por_categoria,
        "periodo": {
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
        },
    }


@router.websocket("/ws")
async def ws_dashboard(websocket: WebSocket, token: str | None = Query(None)):
    """
    Keep a WebSocket open so the frontend receives live update signals.

    Auth via ``?token=<jwt>`` (browsers can't send headers on WS). Invalid or
    missing token → close 4401 before accept. Never log the URL / token.
    """
    user = await get_user_from_ws_token(token)
    if user is None:
        await websocket.close(code=4401)
        return

    usuario_id = user.id
    await manager.connect(usuario_id, websocket)
    try:
        while True:
            # Keep the connection alive; ignore any client-sent frames
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(usuario_id, websocket)

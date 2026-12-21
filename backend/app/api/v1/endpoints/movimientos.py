"""
Movimientos endpoints — CRUD operations on user movements.

Access requires a Bearer JWT (``get_current_user``).

Security:
  - Rate limited (destructive ops).
  - IDOR-safe: every mutation verifies movement ownership via compound
    WHERE (movement.id + movement.usuario_id).  Mismatches return 404
    to avoid leaking ID existence.
"""

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_user, get_db
from app.core.limiter import limiter
from app.models.user import User
from app.schemas.movimientos import (
    MovimientoCreateRequest,
    MovimientoCreateResponse,
    MovimientoOut,
)
from app.services.movimiento_service import (
    MovimientoNoInterpretable,
    actualizar_movimiento,
    crear_movimiento_desde_texto,
    eliminar_movimiento,
    resetear_movimientos,
)

router = APIRouter(prefix="/movimientos", tags=["movimientos"])


# ── Pydantic schema for partial updates ─────────────────────────
class MovimientoUpdateRequest(BaseModel):
    """Fields allowed for PATCH-style updates. All optional."""
    tipo: str | None = Field(None, pattern=r"^(INGRESO|EGRESO)$")
    monto: float | None = Field(None, gt=0)
    categoria: str | None = Field(None, max_length=100)
    nota: str | None = Field(None, max_length=500)


# ── POST /movimientos  (quick entry from free text) ─────────────
@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=MovimientoCreateResponse,
)
@limiter.limit("30/minute")
async def create_movimiento(
    request: Request,
    body: MovimientoCreateRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Interpret ``texto`` and register it as INGRESO/EGRESO (422 otherwise)."""
    try:
        movement = await crear_movimiento_desde_texto(user.id, body.texto, db)
    except MovimientoNoInterpretable as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=exc.message,
        )

    return MovimientoCreateResponse(
        message="Movimiento registrado.",
        movimiento=MovimientoOut(
            id=movement.id,
            tipo=movement.tipo.value,
            monto=float(movement.monto),
            categoria=movement.categoria,
            nota=movement.nota,
            fecha=movement.fecha,
        ),
    )


# ── DELETE /movimientos/reset  (wipe all) ───────────────────────
@router.delete("/reset")
@limiter.limit("5/minute")
async def reset_movimientos(
    request: Request,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Delete ALL movements for the user authenticated user,
    effectively resetting their balance to 0.
    """
    deleted = await resetear_movimientos(user.id, db)

    return {
        "message": f"Cuenta reseteada. {deleted} movimientos eliminados.",
        "deleted_count": deleted,
    }


# ── DELETE /movimientos/{movement_id} (single, IDOR-safe) ──────
@router.delete("/{movement_id}")
@limiter.limit("30/minute")
async def delete_movimiento(
    request: Request,
    movement_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Delete a single movement by ID.

    IDOR protection: verifies that the movement belongs to the user
    authenticated user.  Returns 404 for both "not found" and
    "wrong owner" to prevent information leakage.
    """
    success = await eliminar_movimiento(movement_id, user.id, db)

    if not success:
        raise HTTPException(
            status_code=404,
            detail="Movimiento no encontrado.",
        )

    return {"message": "Movimiento eliminado.", "deleted_id": movement_id}


# ── PUT /movimientos/{movement_id} (update, IDOR-safe) ─────────
@router.put("/{movement_id}")
@limiter.limit("30/minute")
async def update_movimiento(
    request: Request,
    movement_id: int,
    body: MovimientoUpdateRequest,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Update a single movement by ID.

    IDOR protection: same compound WHERE as DELETE.
    Only provided (non-null) fields are patched.
    """
    movement = await actualizar_movimiento(
        movement_id,
        user.id,
        db,
        tipo=body.tipo,
        monto=body.monto,
        categoria=body.categoria,
        nota=body.nota,
    )

    if movement is None:
        raise HTTPException(
            status_code=404,
            detail="Movimiento no encontrado.",
        )

    return {
        "message": "Movimiento actualizado.",
        "movimiento": {
            "id": movement.id,
            "tipo": movement.tipo.value,
            "monto": float(movement.monto),
            "categoria": movement.categoria,
            "nota": movement.nota,
            "fecha": movement.fecha.isoformat(),
        },
    }

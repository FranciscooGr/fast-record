"""
Grupos de gastos compartidos.

Endpoints finos: validan, delegan en ``grupo_service`` y traducen las
excepciones de dominio a 404/409/422. Ownership por JWT en cada operación.
"""

from collections.abc import Awaitable
from typing import TypeVar

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_current_user, get_db
from app.core.limiter import limiter
from app.models.user import User
from app.schemas.grupos import (
    GastoCreate,
    GrupoCreate,
    GrupoDeleteOut,
    GrupoDetalleOut,
    GrupoOut,
    GrupoResumenOut,
    GrupoUpdate,
    MiembroCreate,
    PagoCreate,
)
from app.services import grupo_service as svc

router = APIRouter(prefix="/grupos", tags=["grupos"])

T = TypeVar("T")


async def _run(coro: Awaitable[T]) -> T:
    try:
        return await coro
    except svc.GrupoNoEncontrado as exc:
        raise HTTPException(status.HTTP_404_NOT_FOUND, detail=exc.mensaje)
    except svc.ConflictoGrupo as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, detail=exc.mensaje)
    except svc.GrupoInvalido as exc:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, detail=exc.mensaje)


@router.post("", status_code=status.HTTP_201_CREATED, response_model=GrupoOut)
@limiter.limit("30/minute")
async def crear_grupo(
    request: Request,
    body: GrupoCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    grupo = await svc.crear_grupo(db, user.id, body)
    return GrupoOut(id=grupo.id, nombre=grupo.nombre, moneda=grupo.moneda)


@router.get("", response_model=list[GrupoResumenOut])
async def listar_grupos(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await svc.listar_grupos(db, user.id)


@router.get("/{grupo_id}", response_model=GrupoDetalleOut)
async def obtener_grupo(
    grupo_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(svc.obtener_detalle(db, grupo_id, user.id))


@router.put("/{grupo_id}", response_model=GrupoDetalleOut)
@limiter.limit("30/minute")
async def actualizar_grupo(
    request: Request,
    grupo_id: int,
    body: GrupoUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(svc.actualizar_grupo(db, grupo_id, user.id, body))


@router.delete("/{grupo_id}", response_model=GrupoDeleteOut)
@limiter.limit("30/minute")
async def eliminar_grupo(
    request: Request,
    grupo_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    deleted_id = await _run(svc.eliminar_grupo(db, grupo_id, user.id))
    return GrupoDeleteOut(message="Grupo eliminado.", deleted_id=deleted_id)


@router.post(
    "/{grupo_id}/miembros",
    status_code=status.HTTP_201_CREATED,
    response_model=GrupoDetalleOut,
)
@limiter.limit("30/minute")
async def agregar_miembro(
    request: Request,
    grupo_id: int,
    body: MiembroCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(svc.agregar_miembro(db, grupo_id, user.id, body.nombre))


@router.delete("/{grupo_id}/miembros/{miembro_id}", response_model=GrupoDetalleOut)
@limiter.limit("30/minute")
async def eliminar_miembro(
    request: Request,
    grupo_id: int,
    miembro_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(svc.eliminar_miembro(db, grupo_id, user.id, miembro_id))


@router.post(
    "/{grupo_id}/gastos",
    status_code=status.HTTP_201_CREATED,
    response_model=GrupoDetalleOut,
)
@limiter.limit("30/minute")
async def crear_gasto(
    request: Request,
    grupo_id: int,
    body: GastoCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(svc.crear_gasto(db, grupo_id, user.id, body))


@router.delete("/{grupo_id}/gastos/{gasto_id}", response_model=GrupoDetalleOut)
@limiter.limit("30/minute")
async def eliminar_gasto(
    request: Request,
    grupo_id: int,
    gasto_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(svc.eliminar_gasto(db, grupo_id, user.id, gasto_id))


@router.post(
    "/{grupo_id}/pagos",
    status_code=status.HTTP_201_CREATED,
    response_model=GrupoDetalleOut,
)
@limiter.limit("30/minute")
async def crear_pago(
    request: Request,
    grupo_id: int,
    body: PagoCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(svc.crear_pago(db, grupo_id, user.id, body))


@router.delete("/{grupo_id}/pagos/{pago_id}", response_model=GrupoDetalleOut)
@limiter.limit("30/minute")
async def eliminar_pago(
    request: Request,
    grupo_id: int,
    pago_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(svc.eliminar_pago(db, grupo_id, user.id, pago_id))


@router.put(
    "/{grupo_id}/gastos/{gasto_id}/participantes/{miembro_id}",
    response_model=GrupoDetalleOut,
)
@limiter.limit("30/minute")
async def agregar_participante(
    request: Request,
    grupo_id: int,
    gasto_id: int,
    miembro_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(
        svc.agregar_participante(db, grupo_id, user.id, gasto_id, miembro_id)
    )


@router.delete(
    "/{grupo_id}/gastos/{gasto_id}/participantes/{miembro_id}",
    response_model=GrupoDetalleOut,
)
@limiter.limit("30/minute")
async def quitar_participante(
    request: Request,
    grupo_id: int,
    gasto_id: int,
    miembro_id: int,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    return await _run(
        svc.quitar_participante(db, grupo_id, user.id, gasto_id, miembro_id)
    )

"""
Grupo service — grupos de gastos compartidos con ownership.

Cada operación resuelve el grupo con ``WHERE id = :g AND usuario_id = :u``;
miembros y gastos se buscan siempre dentro de ese grupo. Ningún balance se
persiste: el resumen lo arma ``liquidacion_service`` en cada respuesta.
"""

from datetime import date

import structlog
from sqlalchemy import delete, exists, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.grupo import (
    GastoCompartido,
    GastoParticipante,
    Grupo,
    GrupoMiembro,
    GrupoPago,
)
from app.schemas.grupos import (
    GastoCreate,
    GastoOut,
    GrupoCreate,
    GrupoDetalleOut,
    GrupoResumenOut,
    GrupoUpdate,
    HistorialItemOut,
    MiembroOut,
    PagoCreate,
    ResumenOut,
)
from app.services.liquidacion_service import (
    GastoIn,
    MiembroIn,
    PagoIn,
    calcular_resumen,
)

logger = structlog.get_logger(__name__)


# ── Excepciones de dominio ──────────────────────────────────────
class GrupoError(Exception):
    def __init__(self, mensaje: str) -> None:
        super().__init__(mensaje)
        self.mensaje = mensaje


class GrupoNoEncontrado(GrupoError):
    """→ 404"""


class ConflictoGrupo(GrupoError):
    """→ 409"""


class GrupoInvalido(GrupoError):
    """→ 422"""


GRUPO_NO_ENCONTRADO = "Grupo no encontrado."
MIEMBRO_NO_ENCONTRADO = "Miembro no encontrado."
GASTO_NO_ENCONTRADO = "Gasto no encontrado."
PAGO_NO_ENCONTRADO = "Pago no encontrado."


# ── Helpers ─────────────────────────────────────────────────────
async def _get_grupo(
    db: AsyncSession, grupo_id: int, usuario_id: int, for_update: bool = False
) -> Grupo:
    stmt = (
        select(Grupo)
        .where(Grupo.id == grupo_id, Grupo.usuario_id == usuario_id)
        .options(
            selectinload(Grupo.miembros),
            selectinload(Grupo.gastos).selectinload(GastoCompartido.participantes),
            selectinload(Grupo.pagos),
        )
        .execution_options(populate_existing=True)
    )
    if for_update:
        stmt = stmt.with_for_update(of=Grupo)
    grupo = (await db.execute(stmt)).scalar_one_or_none()
    if grupo is None:
        raise GrupoNoEncontrado(GRUPO_NO_ENCONTRADO)
    return grupo


def _miembro(grupo: Grupo, miembro_id: int) -> GrupoMiembro:
    for m in grupo.miembros:
        if m.id == miembro_id:
            return m
    raise GrupoNoEncontrado(MIEMBRO_NO_ENCONTRADO)


def _gasto(grupo: Grupo, gasto_id: int) -> GastoCompartido:
    for g in grupo.gastos:
        if g.id == gasto_id:
            return g
    raise GrupoNoEncontrado(GASTO_NO_ENCONTRADO)


def _pago(grupo: Grupo, pago_id: int) -> GrupoPago:
    for p in grupo.pagos:
        if p.id == pago_id:
            return p
    raise GrupoNoEncontrado(PAGO_NO_ENCONTRADO)


def _resumen(grupo: Grupo) -> ResumenOut:
    """Resumen calculado (nunca persistido) a partir de gastos y pagos cargados."""
    return calcular_resumen(
        [MiembroIn(id=m.id, nombre=m.nombre) for m in grupo.miembros],
        [
            GastoIn(
                id=g.id,
                descripcion=g.descripcion,
                monto=g.monto,
                pagador_id=g.pagador_id,
                participantes_ids=[p.miembro_id for p in g.participantes],
            )
            for g in sorted(grupo.gastos, key=lambda g: (g.fecha, g.id), reverse=True)
        ],
        [
            PagoIn(id=p.id, de_id=p.de_id, para_id=p.para_id, monto=p.monto)
            for p in grupo.pagos
        ],
    )


def _historial(grupo: Grupo) -> list[HistorialItemOut]:
    entradas: list[tuple[tuple, HistorialItemOut]] = []
    for g in grupo.gastos:
        entradas.append(
            (
                (g.fecha, g.creado_en, g.id),
                HistorialItemOut(
                    tipo="gasto",
                    id=g.id,
                    fecha=g.fecha,
                    monto=float(g.monto),
                    pagador_id=g.pagador_id,
                    descripcion=g.descripcion,
                ),
            )
        )
    for p in grupo.pagos:
        entradas.append(
            (
                (p.fecha, p.creado_en, p.id),
                HistorialItemOut(
                    tipo="pago",
                    id=p.id,
                    fecha=p.fecha,
                    monto=float(p.monto),
                    de_id=p.de_id,
                    para_id=p.para_id,
                    nota=p.nota,
                ),
            )
        )
    entradas.sort(key=lambda e: e[0], reverse=True)
    return [item for _, item in entradas]


def armar_detalle(grupo: Grupo) -> GrupoDetalleOut:
    miembros = list(grupo.miembros)
    gastos = sorted(grupo.gastos, key=lambda g: (g.fecha, g.id), reverse=True)
    resumen = _resumen(grupo)
    return GrupoDetalleOut(
        id=grupo.id,
        nombre=grupo.nombre,
        moneda=grupo.moneda,
        puede_cambiar_moneda=len(gastos) == 0,
        miembros=[MiembroOut(id=m.id, nombre=m.nombre) for m in miembros],
        gastos=[
            GastoOut(
                id=g.id,
                descripcion=g.descripcion,
                monto=float(g.monto),
                fecha=g.fecha,
                pagador_id=g.pagador_id,
                participantes_ids=sorted(p.miembro_id for p in g.participantes),
            )
            for g in gastos
        ],
        resumen=resumen,
        historial=_historial(grupo),
    )


async def _detalle(db: AsyncSession, grupo_id: int, usuario_id: int) -> GrupoDetalleOut:
    return armar_detalle(await _get_grupo(db, grupo_id, usuario_id))


# ── Grupos ──────────────────────────────────────────────────────
async def crear_grupo(db: AsyncSession, usuario_id: int, data: GrupoCreate) -> Grupo:
    grupo = Grupo(usuario_id=usuario_id, nombre=data.nombre, moneda=data.moneda)
    db.add(grupo)
    await db.commit()
    logger.info("grupo_creado", grupo_id=grupo.id, usuario_id=usuario_id)
    return grupo


async def listar_grupos(db: AsyncSession, usuario_id: int) -> list[GrupoResumenOut]:
    miembros_sq = (
        select(func.count(GrupoMiembro.id))
        .where(GrupoMiembro.grupo_id == Grupo.id)
        .correlate(Grupo)
        .scalar_subquery()
    )
    total_sq = (
        select(func.coalesce(func.sum(GastoCompartido.monto), 0))
        .where(GastoCompartido.grupo_id == Grupo.id)
        .correlate(Grupo)
        .scalar_subquery()
    )
    stmt = (
        select(Grupo.id, Grupo.nombre, Grupo.moneda, miembros_sq, total_sq)
        .where(Grupo.usuario_id == usuario_id)
        .order_by(Grupo.creado_en.desc(), Grupo.id.desc())
    )
    rows = (await db.execute(stmt)).all()

    # "Saldado" replica el reparto exacto del centavo → se calcula con el mismo
    # algoritmo que el detalle (volumen personal: aceptable).
    grupos = (
        await db.scalars(
            select(Grupo)
            .where(Grupo.usuario_id == usuario_id)
            .options(
                selectinload(Grupo.miembros),
                selectinload(Grupo.gastos).selectinload(GastoCompartido.participantes),
                selectinload(Grupo.pagos),
            )
        )
    ).all()
    saldado = {
        g.id: bool(g.gastos) and not _resumen(g).transferencias for g in grupos
    }
    return [
        GrupoResumenOut(
            id=r[0],
            nombre=r[1],
            moneda=r[2],
            cantidad_miembros=int(r[3] or 0),
            total_gastado=float(r[4] or 0),
            saldado=saldado.get(r[0], False),
        )
        for r in rows
    ]


async def obtener_detalle(
    db: AsyncSession, grupo_id: int, usuario_id: int
) -> GrupoDetalleOut:
    return await _detalle(db, grupo_id, usuario_id)


async def actualizar_grupo(
    db: AsyncSession, grupo_id: int, usuario_id: int, data: GrupoUpdate
) -> GrupoDetalleOut:
    grupo = await _get_grupo(db, grupo_id, usuario_id, for_update=True)
    if data.moneda is not None and data.moneda != grupo.moneda:
        if grupo.gastos:
            raise ConflictoGrupo(
                "No se puede cambiar la moneda de un grupo con gastos."
            )
        grupo.moneda = data.moneda
    if data.nombre is not None:
        grupo.nombre = data.nombre
    await db.commit()
    logger.info("grupo_actualizado", grupo_id=grupo_id, usuario_id=usuario_id)
    return await _detalle(db, grupo_id, usuario_id)


async def eliminar_grupo(db: AsyncSession, grupo_id: int, usuario_id: int) -> int:
    await _get_grupo(db, grupo_id, usuario_id, for_update=True)
    # Defensa: borrar gastos antes (las FKs hacia grupo_miembros ya son CASCADE).
    await db.execute(delete(GastoCompartido).where(GastoCompartido.grupo_id == grupo_id))
    result = await db.execute(
        delete(Grupo).where(Grupo.id == grupo_id, Grupo.usuario_id == usuario_id)
    )
    if result.rowcount == 0:
        raise GrupoNoEncontrado(GRUPO_NO_ENCONTRADO)
    await db.commit()
    logger.info("grupo_eliminado", grupo_id=grupo_id, usuario_id=usuario_id)
    return grupo_id


# ── Miembros ────────────────────────────────────────────────────
async def agregar_miembro(
    db: AsyncSession, grupo_id: int, usuario_id: int, nombre: str
) -> GrupoDetalleOut:
    grupo = await _get_grupo(db, grupo_id, usuario_id)
    duplicado = "Ya hay un miembro con ese nombre en el grupo."
    if any(m.nombre.lower() == nombre.lower() for m in grupo.miembros):
        raise ConflictoGrupo(duplicado)
    db.add(GrupoMiembro(grupo_id=grupo.id, nombre=nombre))
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise ConflictoGrupo(duplicado)
    logger.info("miembro_agregado", grupo_id=grupo_id, usuario_id=usuario_id)
    return await _detalle(db, grupo_id, usuario_id)


async def eliminar_miembro(
    db: AsyncSession, grupo_id: int, usuario_id: int, miembro_id: int
) -> GrupoDetalleOut:
    grupo = await _get_grupo(db, grupo_id, usuario_id)
    miembro = _miembro(grupo, miembro_id)
    tiene_gastos = await db.scalar(
        select(
            exists().where(
                GastoCompartido.grupo_id == grupo.id,
                GastoCompartido.pagador_id == miembro.id,
            )
            | exists().where(GastoParticipante.miembro_id == miembro.id)
        )
    )
    if tiene_gastos:
        raise ConflictoGrupo(
            f"No se puede quitar a {miembro.nombre}: tiene gastos asociados."
        )
    tiene_pagos = await db.scalar(
        select(
            exists().where(
                GrupoPago.grupo_id == grupo.id,
                (GrupoPago.de_id == miembro.id) | (GrupoPago.para_id == miembro.id),
            )
        )
    )
    if tiene_pagos:
        raise ConflictoGrupo(
            f"No se puede quitar a {miembro.nombre}: tiene pagos asociados."
        )
    await db.delete(miembro)
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise ConflictoGrupo(
            f"No se puede quitar a {miembro.nombre}: tiene gastos asociados."
        )
    logger.info(
        "miembro_eliminado", grupo_id=grupo_id, miembro_id=miembro_id, usuario_id=usuario_id
    )
    return await _detalle(db, grupo_id, usuario_id)


# ── Gastos ──────────────────────────────────────────────────────
async def crear_gasto(
    db: AsyncSession, grupo_id: int, usuario_id: int, data: GastoCreate
) -> GrupoDetalleOut:
    grupo = await _get_grupo(db, grupo_id, usuario_id)
    if not grupo.miembros:
        raise GrupoInvalido("El grupo no tiene miembros.")
    if all(m.id != data.pagador_id for m in grupo.miembros):
        raise GrupoInvalido("El pagador no pertenece al grupo.")
    gasto = GastoCompartido(
        grupo_id=grupo.id,
        pagador_id=data.pagador_id,
        monto=data.monto,
        descripcion=data.descripcion,
        fecha=data.fecha or date.today(),
        participantes=[GastoParticipante(miembro_id=m.id) for m in grupo.miembros],
    )
    db.add(gasto)
    await db.commit()
    logger.info("gasto_creado", grupo_id=grupo_id, gasto_id=gasto.id, usuario_id=usuario_id)
    return await _detalle(db, grupo_id, usuario_id)


async def eliminar_gasto(
    db: AsyncSession, grupo_id: int, usuario_id: int, gasto_id: int
) -> GrupoDetalleOut:
    grupo = await _get_grupo(db, grupo_id, usuario_id)
    gasto = _gasto(grupo, gasto_id)
    await db.delete(gasto)
    await db.commit()
    logger.info("gasto_eliminado", grupo_id=grupo_id, gasto_id=gasto_id, usuario_id=usuario_id)
    return await _detalle(db, grupo_id, usuario_id)


# ── Pagos ───────────────────────────────────────────────────────
async def crear_pago(
    db: AsyncSession, grupo_id: int, usuario_id: int, data: PagoCreate
) -> GrupoDetalleOut:
    grupo = await _get_grupo(db, grupo_id, usuario_id)
    ids = {m.id for m in grupo.miembros}
    if data.de_id not in ids:
        raise GrupoInvalido("El que paga no pertenece al grupo.")
    if data.para_id not in ids:
        raise GrupoInvalido("El que recibe no pertenece al grupo.")
    pago = GrupoPago(
        grupo_id=grupo.id,
        de_id=data.de_id,
        para_id=data.para_id,
        monto=data.monto,
        fecha=data.fecha or date.today(),
        nota=data.nota,
    )
    db.add(pago)
    await db.commit()
    logger.info("pago_creado", grupo_id=grupo_id, pago_id=pago.id, usuario_id=usuario_id)
    return await _detalle(db, grupo_id, usuario_id)


async def eliminar_pago(
    db: AsyncSession, grupo_id: int, usuario_id: int, pago_id: int
) -> GrupoDetalleOut:
    grupo = await _get_grupo(db, grupo_id, usuario_id)
    pago = _pago(grupo, pago_id)
    await db.delete(pago)
    await db.commit()
    logger.info("pago_eliminado", grupo_id=grupo_id, pago_id=pago_id, usuario_id=usuario_id)
    return await _detalle(db, grupo_id, usuario_id)


# ── Participación ───────────────────────────────────────────────
async def _lock_gasto(db: AsyncSession, gasto_id: int) -> None:
    await db.execute(
        select(GastoCompartido.id)
        .where(GastoCompartido.id == gasto_id)
        .with_for_update()
    )


async def _participantes_ids(db: AsyncSession, gasto_id: int) -> set[int]:
    rows = await db.scalars(
        select(GastoParticipante.miembro_id).where(GastoParticipante.gasto_id == gasto_id)
    )
    return set(rows.all())


async def agregar_participante(
    db: AsyncSession, grupo_id: int, usuario_id: int, gasto_id: int, miembro_id: int
) -> GrupoDetalleOut:
    grupo = await _get_grupo(db, grupo_id, usuario_id)
    gasto = _gasto(grupo, gasto_id)
    miembro = _miembro(grupo, miembro_id)
    await _lock_gasto(db, gasto.id)
    if miembro.id not in await _participantes_ids(db, gasto.id):
        db.add(GastoParticipante(gasto_id=gasto.id, miembro_id=miembro.id))
        try:
            await db.commit()
        except IntegrityError:
            await db.rollback()  # carrera: ya participaba → idempotente
    else:
        await db.commit()
    logger.info(
        "participante_agregado", grupo_id=grupo_id, gasto_id=gasto_id, miembro_id=miembro_id
    )
    return await _detalle(db, grupo_id, usuario_id)


async def quitar_participante(
    db: AsyncSession, grupo_id: int, usuario_id: int, gasto_id: int, miembro_id: int
) -> GrupoDetalleOut:
    grupo = await _get_grupo(db, grupo_id, usuario_id)
    gasto = _gasto(grupo, gasto_id)
    miembro = _miembro(grupo, miembro_id)
    await _lock_gasto(db, gasto.id)
    actuales = await _participantes_ids(db, gasto.id)
    if miembro.id in actuales:
        if len(actuales) <= 1:
            await db.rollback()
            raise GrupoInvalido("El gasto debe tener al menos un participante.")
        participacion = await db.get(GastoParticipante, (gasto.id, miembro.id))
        if participacion is not None:
            await db.delete(participacion)
    await db.commit()
    logger.info(
        "participante_quitado", grupo_id=grupo_id, gasto_id=gasto_id, miembro_id=miembro_id
    )
    return await _detalle(db, grupo_id, usuario_id)

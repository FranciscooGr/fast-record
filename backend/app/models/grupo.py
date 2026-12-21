"""
Grupos de gastos compartidos.

Ningún balance, parte ni total se persiste: el resumen se calcula siempre
en ``liquidacion_service`` a partir de gastos y participantes.
"""

from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Numeric,
    String,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.session import Base


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Grupo(Base):
    __tablename__ = "grupos"
    __table_args__ = (
        CheckConstraint("moneda IN ('USD','ARS','BRL')", name="ck_grupos_moneda"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    usuario_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    nombre: Mapped[str] = mapped_column(String(100), nullable=False)
    moneda: Mapped[str] = mapped_column(String(3), nullable=False)
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now
    )

    user: Mapped["User"] = relationship("User", back_populates="grupos")  # noqa: F821
    miembros: Mapped[list["GrupoMiembro"]] = relationship(
        back_populates="grupo",
        order_by="GrupoMiembro.id",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    gastos: Mapped[list["GastoCompartido"]] = relationship(
        back_populates="grupo",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    pagos: Mapped[list["GrupoPago"]] = relationship(
        back_populates="grupo",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    def __repr__(self) -> str:
        return f"<Grupo id={self.id}>"


class GrupoMiembro(Base):
    __tablename__ = "grupo_miembros"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    grupo_id: Mapped[int] = mapped_column(
        ForeignKey("grupos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    nombre: Mapped[str] = mapped_column(String(60), nullable=False)
    # Reservado para cuando los miembros tengan cuenta (fase 2). No se expone.
    usuario_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now
    )

    grupo: Mapped[Grupo] = relationship(back_populates="miembros")

    def __repr__(self) -> str:
        return f"<GrupoMiembro id={self.id} grupo_id={self.grupo_id}>"


class GastoCompartido(Base):
    __tablename__ = "gastos_compartidos"
    __table_args__ = (
        CheckConstraint("monto > 0", name="ck_gastos_compartidos_monto_positive"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    grupo_id: Mapped[int] = mapped_column(
        ForeignKey("grupos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    pagador_id: Mapped[int] = mapped_column(
        ForeignKey("grupo_miembros.id", ondelete="CASCADE"), nullable=False, index=True
    )
    monto: Mapped[Decimal] = mapped_column(Numeric(precision=15, scale=2), nullable=False)
    descripcion: Mapped[str] = mapped_column(String(100), nullable=False)
    fecha: Mapped[date] = mapped_column(Date, nullable=False)
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now
    )

    grupo: Mapped[Grupo] = relationship(back_populates="gastos")
    participantes: Mapped[list["GastoParticipante"]] = relationship(
        back_populates="gasto",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    def __repr__(self) -> str:
        return f"<GastoCompartido id={self.id} grupo_id={self.grupo_id}>"


class GastoParticipante(Base):
    __tablename__ = "gasto_participantes"

    gasto_id: Mapped[int] = mapped_column(
        ForeignKey("gastos_compartidos.id", ondelete="CASCADE"), primary_key=True
    )
    miembro_id: Mapped[int] = mapped_column(
        ForeignKey("grupo_miembros.id", ondelete="CASCADE"), primary_key=True, index=True
    )

    gasto: Mapped[GastoCompartido] = relationship(back_populates="participantes")

    def __repr__(self) -> str:
        return f"<GastoParticipante gasto_id={self.gasto_id} miembro_id={self.miembro_id}>"


class GrupoPago(Base):
    """Pago de liquidación entre dos miembros del grupo (de → para)."""

    __tablename__ = "grupo_pagos"
    __table_args__ = (
        CheckConstraint("monto > 0", name="ck_grupo_pagos_monto_positive"),
        CheckConstraint("de_id <> para_id", name="ck_grupo_pagos_distintos"),
    )

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    grupo_id: Mapped[int] = mapped_column(
        ForeignKey("grupos.id", ondelete="CASCADE"), nullable=False, index=True
    )
    de_id: Mapped[int] = mapped_column(
        ForeignKey("grupo_miembros.id", ondelete="CASCADE"), nullable=False, index=True
    )
    para_id: Mapped[int] = mapped_column(
        ForeignKey("grupo_miembros.id", ondelete="CASCADE"), nullable=False, index=True
    )
    monto: Mapped[Decimal] = mapped_column(Numeric(precision=15, scale=2), nullable=False)
    fecha: Mapped[date] = mapped_column(Date, nullable=False)
    nota: Mapped[str | None] = mapped_column(String(100), nullable=True)
    creado_en: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_now
    )

    grupo: Mapped[Grupo] = relationship(back_populates="pagos")

    def __repr__(self) -> str:
        return f"<GrupoPago id={self.id} grupo_id={self.grupo_id}>"

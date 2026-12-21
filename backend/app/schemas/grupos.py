"""Schemas de grupos de gastos compartidos (Pydantic v2)."""

from datetime import date
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, Field, model_validator

Moneda = Literal["USD", "ARS", "BRL"]

_STRIP = {"str_strip_whitespace": True}


# ── Requests ────────────────────────────────────────────────────
class GrupoCreate(BaseModel):
    model_config = _STRIP

    nombre: str = Field(..., min_length=1, max_length=100)
    moneda: Moneda


class GrupoUpdate(BaseModel):
    model_config = _STRIP

    nombre: str | None = Field(None, min_length=1, max_length=100)
    moneda: Moneda | None = None

    @model_validator(mode="after")
    def _al_menos_uno(self) -> "GrupoUpdate":
        if self.nombre is None and self.moneda is None:
            raise ValueError("Indicá al menos nombre o moneda.")
        return self


class MiembroCreate(BaseModel):
    model_config = _STRIP

    nombre: str = Field(..., min_length=1, max_length=60)


class GastoCreate(BaseModel):
    model_config = _STRIP

    pagador_id: int
    monto: Decimal = Field(..., gt=0, max_digits=15, decimal_places=2)
    descripcion: str = Field(..., min_length=1, max_length=100)
    fecha: date | None = None


class PagoCreate(BaseModel):
    model_config = _STRIP

    de_id: int
    para_id: int
    monto: Decimal = Field(..., gt=0, max_digits=15, decimal_places=2)
    fecha: date | None = None
    nota: str | None = Field(None, max_length=100)

    @model_validator(mode="after")
    def _validar(self) -> "PagoCreate":
        if self.nota is not None and not self.nota:
            self.nota = None
        if self.de_id == self.para_id:
            raise ValueError("El que paga y el que recibe deben ser distintos.")
        return self


# ── Responses ───────────────────────────────────────────────────
class GrupoOut(BaseModel):
    id: int
    nombre: str
    moneda: str


class GrupoResumenOut(GrupoOut):
    cantidad_miembros: int
    total_gastado: float
    saldado: bool


class MiembroOut(BaseModel):
    id: int
    nombre: str


class GastoOut(BaseModel):
    id: int
    descripcion: str
    monto: float
    fecha: date
    pagador_id: int
    participantes_ids: list[int]


class ItemOut(BaseModel):
    gasto_id: int
    descripcion: str
    monto: float


class MiembroBalanceOut(BaseModel):
    miembro_id: int
    nombre: str
    pagado: float
    items: list[ItemOut]
    parte: float
    pagos_hechos: float
    pagos_recibidos: float
    balance: float


class TransferenciaOut(BaseModel):
    de_id: int
    de: str
    para_id: int
    para: str
    monto: float


class ResumenOut(BaseModel):
    total_gastado: float
    miembros: list[MiembroBalanceOut]
    transferencias: list[TransferenciaOut]


class HistorialItemOut(BaseModel):
    tipo: Literal["gasto", "pago"]
    id: int
    fecha: date
    monto: float
    # gasto
    pagador_id: int | None = None
    descripcion: str | None = None
    # pago
    de_id: int | None = None
    para_id: int | None = None
    nota: str | None = None


class GrupoDetalleOut(GrupoOut):
    puede_cambiar_moneda: bool
    miembros: list[MiembroOut]
    gastos: list[GastoOut]
    resumen: ResumenOut
    historial: list[HistorialItemOut]


class GrupoDeleteOut(BaseModel):
    message: str
    deleted_id: int

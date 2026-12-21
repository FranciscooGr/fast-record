"""
Schemas for creating movements from free text (web quick entry).
"""

from datetime import datetime

from pydantic import BaseModel, Field


class MovimientoCreateRequest(BaseModel):
    texto: str = Field(..., min_length=1, max_length=500)

    model_config = {"str_strip_whitespace": True}


class MovimientoOut(BaseModel):
    id: int
    tipo: str
    monto: float
    categoria: str
    nota: str | None
    fecha: datetime


class MovimientoCreateResponse(BaseModel):
    message: str
    movimiento: MovimientoOut

"""
Schemas for Google Sign-In authentication.
"""

from pydantic import BaseModel, Field


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=1, max_length=4096)


class UsuarioPublico(BaseModel):
    nombre: str
    apellido: str | None = None
    email: str | None = None
    moneda_principal: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    usuario: UsuarioPublico

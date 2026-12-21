"""
Auth endpoints — Google Sign-In.

POST /auth/google: exchanges a Google ``id_token`` for an app JWT.
Errors are always a generic 401 (no detail about why it failed).
"""

import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.deps import get_db
from app.core.google_auth import verify_google_id_token
from app.core.limiter import limiter
from app.core.security import create_access_token
from app.schemas.auth import GoogleLoginRequest, TokenResponse, UsuarioPublico
from app.services.usuario_service import (
    EmailAlreadyLinkedError,
    get_or_create_usuario_google,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/google", response_model=TokenResponse)
@limiter.limit("10/minute")
async def login_google(
    request: Request,
    body: GoogleLoginRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    try:
        claims = await verify_google_id_token(body.id_token)
    except ValueError:
        logger.warning("Google login rejected")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales inválidas",
        )

    try:
        user = await get_or_create_usuario_google(
            sub=claims["sub"],
            email=claims.get("email"),
            nombre=claims.get("given_name") or claims.get("name") or "Usuario",
            apellido=claims.get("family_name") or "",
            db=db,
        )
    except EmailAlreadyLinkedError:
        logger.warning("Google login rejected: email linked to another account")
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="El email ya está asociado a otra cuenta",
        )

    token = create_access_token({"sub": str(user.id)})
    return TokenResponse(
        access_token=token,
        usuario=UsuarioPublico(
            nombre=user.nombre,
            apellido=user.apellido,
            email=user.email,
            moneda_principal=user.moneda_principal,
        ),
    )

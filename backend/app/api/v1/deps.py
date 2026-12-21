"""
Shared dependencies for API v1 endpoints.
"""

from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import verify_token
from app.db.session import AsyncSessionLocal
from app.models.user import User

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/v1/auth/google")


async def get_db() -> AsyncSession:  # type: ignore[misc]
    """Yield an async DB session, auto-closed on exit."""
    async with AsyncSessionLocal() as session:
        yield session


def _user_id_from_token(token: str) -> int:
    """Decode the JWT and return the integer user id (raises 401)."""
    payload = verify_token(token)
    try:
        return int(payload["sub"])
    except (KeyError, TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_user(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Resolve the authenticated User from the Bearer JWT (401 otherwise)."""
    user_id = _user_id_from_token(token)
    user = await db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


async def get_user_from_ws_token(token: str | None) -> User | None:
    """Resolve a User from a WebSocket ``?token=`` value; None if invalid."""
    if not token:
        return None
    try:
        user_id = _user_id_from_token(token)
    except HTTPException:
        return None
    async with AsyncSessionLocal() as db:
        return await db.get(User, user_id)

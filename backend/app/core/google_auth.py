"""
Google Sign-In — verification of GIS ``id_token`` credentials.

The token is NEVER logged. Any failure is normalised to ``ValueError`` so
callers can map it to a generic 401.
"""

import logging

from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2 import id_token as google_id_token
from starlette.concurrency import run_in_threadpool

from app.core.config import settings

logger = logging.getLogger(__name__)

_VALID_ISSUERS = {"accounts.google.com", "https://accounts.google.com"}

# Reused transport (caches Google's certs between calls).
_transport = GoogleRequest()


def _verify_sync(token: str) -> dict:
    if not settings.GOOGLE_CLIENT_ID:
        raise ValueError("GOOGLE_CLIENT_ID not configured")
    try:
        claims = google_id_token.verify_oauth2_token(
            token, _transport, settings.GOOGLE_CLIENT_ID
        )
    except Exception:  # noqa: BLE001 — normalise every failure
        raise ValueError("invalid google id_token") from None

    if claims.get("iss") not in _VALID_ISSUERS:
        raise ValueError("invalid issuer")
    if not claims.get("email_verified"):
        raise ValueError("email not verified")
    if not claims.get("sub"):
        raise ValueError("missing sub")
    return claims


async def verify_google_id_token(token: str) -> dict:
    """
    Verify a Google ``id_token`` (signature, ``aud``, ``exp``, ``iss``,
    ``email_verified``) and return its claims.

    Raises
    ------
    ValueError
        On any verification failure.
    """
    return await run_in_threadpool(_verify_sync, token)

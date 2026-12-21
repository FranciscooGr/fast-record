"""
Central API v1 router — aggregates all endpoint routers.
"""

from fastapi import APIRouter

from app.api.v1.endpoints.usuarios import router as usuarios_router
from app.api.v1.endpoints.webhook import router as webhook_router

api_router = APIRouter()



# ── Auth (Google Sign-In) ───────────────────────────────────
from app.api.v1.endpoints.auth import router as auth_router
api_router.include_router(auth_router)

# ── Usuarios ────────────────────────────────────────────────
api_router.include_router(usuarios_router)

# ── WhatsApp Webhook ────────────────────────────────────────
api_router.include_router(webhook_router)

# ── Register domain routers here as the project grows ───────
from app.api.v1.endpoints.dashboard import router as dashboard_router
api_router.include_router(dashboard_router)

# ── Movimientos (reset, etc.) ──────────────────────────────
from app.api.v1.endpoints.movimientos import router as movimientos_router
api_router.include_router(movimientos_router)

# ── Informes financieros ───────────────────────────────────
from app.api.v1.endpoints.informes import router as informes_router
api_router.include_router(informes_router)


# ── Grupos de gastos compartidos ───────────────────────────
from app.api.v1.endpoints.grupos import router as grupos_router
api_router.include_router(grupos_router)

"""
Application settings — loaded from .env, never hardcoded.
"""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # ── Database ────────────────────────────────────────────────
    DATABASE_URL: str = "postgresql+asyncpg://user:password@localhost:5432/fast_record"

    # ── JWT ─────────────────────────────────────────────────────
    SECRET_KEY: str = "change-me"
    # Sesión "para siempre" (~10 años); riesgo aceptado, ver design pwa-google-login.
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 5_256_000

    # ── Google Sign-In ──────────────────────────────────────────
    GOOGLE_CLIENT_ID: str = ""

    # ── WhatsApp ────────────────────────────────────────────────
    WHATSAPP_VERIFY_TOKEN: str = ""
    WHATSAPP_API_TOKEN: str = ""
    WHATSAPP_PHONE_NUMBER_ID: str = ""
    WABA_ID: str = ""

    # ── Frontend ────────────────────────────────────────────────
    FRONTEND_URL: str = "https://fast-record.vercel.app"
    #FRONTEND_URL: str = "http://localhost:5173/"

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
    }


settings = Settings()

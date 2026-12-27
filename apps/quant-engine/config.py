from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # Database (Vendor-independent PostgreSQL / Supabase REST)
    SUPABASE_URL: str
    SUPABASE_SERVICE_ROLE_KEY: str

    # AI Providers
    XAI_API_KEY: str = ""
    XAI_BASE_URL: str = "https://api.x.ai/v1"

    # Security & Ownership
    OWNER_UUID: str
    APP_SECRET_KEY: str = "change-me-in-production-min-32-chars"
    ADMIN_TOTP_SECRET: str = "CHAAIPMS2326DESKCHAAIPMS2326DESK"
    SESSION_TTL_HOURS: int = 24
    DESK_SESSION_TTL_HOURS: int = 12

    # Plug-and-Play OTP Provider (FIXED -> MSG91 | TWILIO | SMTP)
    OTP_PROVIDER: str = "FIXED"
    DEV_FIXED_OTP: str = "482910"
    OTP_TTL_MINUTES: int = 10
    DEMO_OTP_TTL_MINUTES: int = 5

    # Optional Live OTP Secrets (used automatically when OTP_PROVIDER != FIXED)
    MSG91_AUTH_KEY: str = ""
    MSG91_TEMPLATE_ID: str = ""
    TWILIO_ACCOUNT_SID: str = ""
    TWILIO_AUTH_TOKEN: str = ""
    TWILIO_FROM_NUMBER: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASS: str = ""
    SMTP_FROM: str = "no-reply@cha-ai.in"

    RAILWAY_ENVIRONMENT: str = "production"

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    return Settings()

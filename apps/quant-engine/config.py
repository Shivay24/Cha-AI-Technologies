from pydantic_settings import BaseSettings
from functools import lru_cache

class Settings(BaseSettings):
    SUPABASE_URL: str
    SUPABASE_SERVICE_ROLE_KEY: str
    XAI_API_KEY: str
    XAI_BASE_URL: str = "https://api.x.ai/v1"
    OWNER_UUID: str  # single owner lock
    RAILWAY_ENVIRONMENT: str = "production"

    class Config:
        env_file = ".env"

@lru_cache()
def get_settings() -> Settings:
    return Settings()

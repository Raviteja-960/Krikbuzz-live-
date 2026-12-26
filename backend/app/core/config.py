from functools import lru_cache
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    app_name: str = "Krikbuzz Live"
    environment: str = "development"
    port: int = 8000

    # Database: PostgreSQL in production, local SQLite fallback for offline dev/tests
    database_url: str = "sqlite:///./krikbuzz_dev.db"

    # Security
    jwt_secret: str = "dev-only-insecure-secret-change-in-production-32bytes"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 1440

    # Admin seed credentials (set in env in production)
    admin_email: str = "admin@krikbuzz.live"
    admin_name: str = "Match Admin"
    admin_password: str = "Admin@Krikbuzz2026!"

    # CORS
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Google Gemini AI
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    # Simulator
    demo_simulator_enabled: bool = True
    demo_ball_interval_seconds: float = 2.5
    demo_max_overs: int = 5

    # Optional Redis URL (only if scaling across multiple WS instances)
    redis_url: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [item.strip() for item in self.cors_origins.split(",") if item.strip()]
        return origins or ["*"]

    @property
    def normalized_database_url(self) -> str:
        """Normalize postgres:// or postgresql:// URLs to SQLAlchemy psycopg v3 dialect."""
        url = self.database_url.strip()
        if url.startswith("postgres://"):
            return "postgresql+psycopg://" + url[len("postgres://") :]
        if url.startswith("postgresql://") and "+psycopg" not in url and "+asyncpg" not in url:
            return "postgresql+psycopg://" + url[len("postgresql://") :]
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()

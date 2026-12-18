"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_BACKEND_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Typed runtime configuration for FOUNDR backend."""

    model_config = SettingsConfigDict(
        env_file=(".env", str(_BACKEND_ENV_FILE), "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    environment: Literal["development", "staging", "production"] = "development"
    app_name: str = "FOUNDR API"
    app_version: str = "0.1.0"

    # LLM Provider settings (free-tier or open-weight only; never paid fallback)
    llm_provider: Literal["gemini", "open_weight"] = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.1-flash-lite"

    # Open-weight provider settings (e.g. Ollama or OpenAI-compatible local/open endpoint)
    open_weight_base_url: str = "http://localhost:11434/v1"
    open_weight_model: str = "llama3.1:8b"
    open_weight_api_key: str = "ollama"

    # Web search settings (Tavily eligible free plan)
    tavily_api_key: str = ""

    # Supabase / PostgreSQL persistence
    supabase_url: str = ""
    supabase_service_role_key: str = ""
    database_url: str = ""

    # Security and CORS
    frontend_origin: str = "http://localhost:3000,https://foundr-gules.vercel.app"
    rate_limit_research_per_minute: int = Field(default=10, ge=1, le=120)
    request_timeout_seconds: float = Field(default=45.0, ge=5.0, le=180.0)

    @field_validator("gemini_api_key", "tavily_api_key", "supabase_url", "supabase_service_role_key", "database_url", mode="before")
    @classmethod
    def strip_whitespace(cls, value: str | None) -> str:
        """Trim surrounding whitespace and reject placeholder-like strings as empty."""
        if not value:
            return ""
        cleaned = str(value).strip()
        lowered = cleaned.lower()
        placeholder_markers = (
            "your-db-password",
            "your-project-ref",
            "your-gemini-api-key",
            "your-tavily-api-key",
            "your-supabase-",
            "[your-",
        )
        if (
            lowered.startswith("your-")
            or lowered in {"changeme", "placeholder", "replace-me"}
            or any(marker in lowered for marker in placeholder_markers)
        ):
            return ""
        return cleaned

    @property
    def allowed_origins(self) -> list[str]:
        """Parse comma-separated allowed CORS origins."""
        origins = []
        for raw_origin in self.frontend_origin.split(","):
            cleaned = raw_origin.strip().strip("\"'").rstrip("/")
            if cleaned and cleaned not in origins:
                origins.append(cleaned)
        return origins or ["http://localhost:3000", "https://foundr-gules.vercel.app"]

    @property
    def use_postgres(self) -> bool:
        """Return True when a PostgreSQL connection URL is configured."""
        return bool(self.database_url and self.database_url.startswith(("postgres://", "postgresql://")))

    @property
    def secret_values(self) -> list[str]:
        """Collect sensitive values for log and error redaction."""
        return [
            val
            for val in (
                self.gemini_api_key,
                self.tavily_api_key,
                self.supabase_service_role_key,
                self.database_url,
                self.open_weight_api_key if self.open_weight_api_key != "ollama" else "",
            )
            if val and len(val) > 4
        ]


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()

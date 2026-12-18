"""Health check endpoint reporting safe integration readiness."""

from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.api.deps import get_app_settings
from app.core.config import Settings

router = APIRouter(tags=["health"])


class LivenessResponse(BaseModel):
    """Minimal liveness payload without infrastructure or configuration details."""

    status: Literal["ok"] = "ok"


class HealthResponse(BaseModel):
    """Non-sensitive service health and capability flags."""

    status: str
    service: str
    version: str
    environment: str
    llm_provider: str
    llm_model: str
    gemini_configured: bool
    tavily_configured: bool
    postgres_configured: bool
    timestamp: datetime


@router.get("/healthz", response_model=LivenessResponse)
async def healthz_check() -> LivenessResponse:
    """Return lightweight liveness confirmation for hosting platform probes."""
    return LivenessResponse(status="ok")


@router.get("/health", response_model=HealthResponse)
async def health_check(settings: Settings = Depends(get_app_settings)) -> HealthResponse:
    """Return service readiness without exposing any credentials."""
    model = settings.gemini_model if settings.llm_provider == "gemini" else settings.open_weight_model
    return HealthResponse(
        status="ok",
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        llm_provider=settings.llm_provider,
        llm_model=model,
        gemini_configured=bool(settings.gemini_api_key),
        tavily_configured=bool(settings.tavily_api_key),
        postgres_configured=settings.use_postgres,
        timestamp=datetime.now(UTC),
    )

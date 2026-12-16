"""Pydantic v2 schemas for ventures, projects, and research initiation."""

from datetime import UTC, datetime
from typing import Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, Field, field_validator

from app.core.security import sanitize_text

BusinessStage = Literal["idea", "pre_seed", "mvp", "seed", "early_revenue"]


class VentureInput(BaseModel):
    """Sanitized venture specification submitted by a founder."""

    name: str = Field(..., min_length=2, max_length=120, description="Venture or project name")
    idea: str = Field(..., min_length=10, max_length=2000, description="Core product and problem thesis")
    industry: str = Field(..., min_length=2, max_length=120, description="Target market or sector")
    geography: str = Field(..., min_length=2, max_length=120, description="Primary target geography")
    target_customers: str = Field(
        ...,
        min_length=4,
        max_length=500,
        description="Specific customer profile or organization segment",
    )
    business_stage: BusinessStage = Field(default="mvp", description="Current startup stage")
    budget: str = Field(
        default="Bootstrapped / < $10k",
        min_length=1,
        max_length=120,
        description="Available validation or GTM budget",
    )
    qualification_criteria: list[str] = Field(
        default_factory=lambda: [
            "Clear alignment with target customer profile",
            "Operates within target geography and sector",
            "Observable pain point or relevant workflow footprint",
        ],
        max_length=6,
        description="Founder-defined criteria used to qualify leads",
    )

    @field_validator("name", "idea", "industry", "geography", "target_customers", "budget", mode="before")
    @classmethod
    def clean_text_fields(cls, value: str) -> str:
        """Sanitize user-supplied text fields."""
        if not isinstance(value, str):
            raise TypeError("Expected text string")
        return sanitize_text(value)

    @field_validator("qualification_criteria", mode="before")
    @classmethod
    def clean_criteria(cls, value: list[str] | None) -> list[str]:
        """Sanitize and trim non-empty qualification criteria."""
        if not value:
            return [
                "Clear alignment with target customer profile",
                "Operates within target geography and sector",
                "Observable pain point or relevant workflow footprint",
            ]
        cleaned = [sanitize_text(item, max_length=240) for item in value if isinstance(item, str)]
        return [item for item in cleaned if item][:6]


class ProjectCreate(VentureInput):
    """Request payload for creating a venture project."""


class ProjectResponse(VentureInput):
    """Stored venture project returned by the API."""

    id: UUID = Field(default_factory=uuid4)
    latest_run_id: UUID | None = None
    latest_run_status: str | None = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class ResearchStartRequest(BaseModel):
    """Start a research run for an existing project or inline venture payload."""

    project_id: UUID | None = None
    venture: VentureInput | None = None
    use_demo_fixture: bool = Field(
        default=False,
        description=(
            "When true, loads an explicitly labeled static demo fixture instead of running live AI/search APIs. "
            "Must never be activated automatically."
        ),
    )

    @field_validator("use_demo_fixture")
    @classmethod
    def validate_choice(cls, value: bool) -> bool:
        return bool(value)


class ResearchStartResponse(BaseModel):
    """Response immediately returned when a research workflow starts."""

    research_id: UUID
    project_id: UUID
    thread_id: str
    status: str
    is_demo_fixture: bool = False
    message: str

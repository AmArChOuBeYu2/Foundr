"""Pydantic v2 schemas for mandatory LangGraph human-in-the-loop review."""

from datetime import UTC, datetime
from typing import Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, Field, field_validator

from app.core.security import sanitize_text, strip_private_contacts
from app.schemas.research import AgentResult, AgentType

ReviewAction = Literal["approve", "edit_and_approve", "request_revision", "reject"]


class FindingReviewEdit(BaseModel):
    """Founder decision and optional edits for an individual research finding."""

    finding_id: str
    decision: Literal["approved", "edited", "rejected"]
    edited_title: str | None = Field(default=None, max_length=240)
    edited_summary: str | None = Field(default=None, max_length=2500)
    founder_note: str | None = Field(default=None, max_length=1000)

    @field_validator("edited_title", "edited_summary", "founder_note", mode="before")
    @classmethod
    def clean_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return sanitize_text(value, max_length=2500)

    @field_validator("edited_title")
    @classmethod
    def validate_edited_title(cls, value: str | None) -> str | None:
        if not value:
            return None
        if len(value) < 3:
            raise ValueError("Edited finding title must be at least 3 characters.")
        return value

    @field_validator("edited_summary")
    @classmethod
    def validate_edited_summary(cls, value: str | None) -> str | None:
        if not value:
            return None
        if len(value) < 10:
            raise ValueError("Edited finding summary must be at least 10 characters.")
        return value


class LeadReviewEdit(BaseModel):
    """Founder decision and optional note for a discovered lead organization."""

    lead_id: str
    decision: Literal["approved", "edited", "rejected"]
    edited_outreach_draft: str | None = Field(default=None, max_length=1800)
    founder_note: str | None = Field(default=None, max_length=1000)

    @field_validator("edited_outreach_draft", mode="before")
    @classmethod
    def clean_outreach_draft(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return strip_private_contacts(sanitize_text(value, max_length=1800))

    @field_validator("founder_note", mode="before")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return sanitize_text(value, max_length=1000)


class InvestorReviewEdit(BaseModel):
    """Founder decision and optional note for a discovered investor record."""

    investor_id: str
    decision: Literal["approved", "edited", "rejected"]
    founder_note: str | None = Field(default=None, max_length=1000)

    @field_validator("founder_note", mode="before")
    @classmethod
    def clean_note(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return sanitize_text(value, max_length=1000)


class ReviewDecisionRequest(BaseModel):
    """Payload sent by the founder to resume the interrupted LangGraph run."""

    action: ReviewAction
    founder_notes: str = Field(default="", max_length=3000)
    revision_targets: list[AgentType] = Field(
        default_factory=list,
        description="Agents to re-run when action is request_revision",
    )
    finding_edits: list[FindingReviewEdit] = Field(default_factory=list)
    lead_edits: list[LeadReviewEdit] = Field(default_factory=list)
    investor_edits: list[InvestorReviewEdit] = Field(default_factory=list)

    @field_validator("founder_notes", mode="before")
    @classmethod
    def clean_notes(cls, value: str | None) -> str:
        if not value:
            return ""
        return sanitize_text(value, max_length=3000)

    @field_validator("revision_targets")
    @classmethod
    def dedupe_revision_targets(cls, value: list[AgentType]) -> list[AgentType]:
        seen: set[AgentType] = set()
        unique: list[AgentType] = []
        for target in value:
            if target not in seen:
                seen.add(target)
                unique.append(target)
        return unique


class HumanReview(BaseModel):
    """Persisted record of the founder's human approval decision."""

    id: UUID = Field(default_factory=uuid4)
    research_run_id: UUID
    action: ReviewAction
    founder_notes: str = ""
    revision_targets: list[AgentType] = Field(default_factory=list)
    approved_finding_ids: list[str] = Field(default_factory=list)
    rejected_finding_ids: list[str] = Field(default_factory=list)
    edited_finding_ids: list[str] = Field(default_factory=list)
    decided_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class ReviewSummaryStats(BaseModel):
    """Counts highlighting uncertain vs verified findings before founder sign-off."""

    total_findings: int
    verified_count: int
    partially_verified_count: int
    unverified_count: int
    total_leads: int
    total_investors: int


class ReviewPayloadResponse(BaseModel):
    """Complete review packet presented to the founder at the approval gate."""

    research_run_id: UUID
    project_id: UUID
    thread_id: str
    status: str
    venture_name: str
    is_demo_fixture: bool = False
    stats: ReviewSummaryStats
    agent_results: dict[AgentType, AgentResult]
    previous_reviews: list[HumanReview] = Field(default_factory=list)
    interrupt_prompt: str

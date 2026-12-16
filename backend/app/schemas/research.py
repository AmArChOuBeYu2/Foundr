"""Pydantic v2 schemas for structured, citation-grounded agent research outputs."""

from datetime import UTC, datetime
from typing import Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, Field, field_validator

from app.core.security import is_safe_http_url, sanitize_text, strip_private_contacts

AgentType = Literal["market", "competitor", "leads", "investor"]
EvidenceStatus = Literal["verified", "partially_verified", "unverified"]
ReviewDecisionState = Literal["pending", "approved", "edited", "rejected"]
AgentExecutionStatus = Literal["pending", "running", "completed", "failed"]
RunLifecycleStatus = Literal[
    "pending",
    "running",
    "awaiting_human_review",
    "synthesizing",
    "completed",
    "rejected",
    "failed",
]


class SourceReference(BaseModel):
    """Public web source retrieved during agent execution."""

    url: str = Field(..., min_length=8, max_length=2048)
    title: str = Field(..., min_length=1, max_length=300)
    snippet: str = Field(default="", max_length=1200)
    published_date: str | None = Field(default=None, max_length=64)
    retrieved_at: datetime = Field(default_factory=lambda: datetime.now(UTC))

    @field_validator("url")
    @classmethod
    def validate_url(cls, value: str) -> str:
        cleaned = value.strip()
        if not is_safe_http_url(cleaned):
            raise ValueError("Source URL must use http or https with a valid host")
        return cleaned

    @field_validator("title", "snippet", mode="before")
    @classmethod
    def clean_text(cls, value: str | None) -> str:
        if not value:
            return ""
        return sanitize_text(value, max_length=1200)


class ResearchFinding(BaseModel):
    """Single source-backed finding produced by an intelligence agent."""

    id: str = Field(default_factory=lambda: str(uuid4()))
    agent_type: AgentType
    title: str = Field(..., min_length=3, max_length=240)
    summary: str = Field(..., min_length=10, max_length=2500)
    sources: list[SourceReference] = Field(default_factory=list)
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    evidence_status: EvidenceStatus = "unverified"
    assumptions: list[str] = Field(default_factory=list)
    rationale: str = Field(
        default="",
        max_length=1000,
        description="Concise evidence-grounded rationale (never hidden chain-of-thought)",
    )
    metadata: dict[str, str] = Field(default_factory=dict)
    review_decision: ReviewDecisionState = "pending"
    founder_note: str | None = Field(default=None, max_length=1000)

    @field_validator("title", "summary", "rationale", mode="before")
    @classmethod
    def clean_fields(cls, value: str | None) -> str:
        if not value:
            return ""
        return sanitize_text(value, max_length=2500)


class QualificationCriterion(BaseModel):
    """Transparent scoring breakdown for a discovered potential customer organization."""

    criterion: str = Field(..., min_length=2, max_length=240)
    score: int = Field(..., ge=0, le=25)
    max_score: int = Field(default=25, ge=1, le=100)
    rationale: str = Field(..., min_length=2, max_length=500)


class LeadRecord(BaseModel):
    """Publicly listed potential customer organization (never private contacts)."""

    id: str = Field(default_factory=lambda: str(uuid4()))
    organization_name: str = Field(..., min_length=2, max_length=200)
    public_website: str | None = Field(default=None, max_length=500)
    industry_fit: str = Field(..., min_length=2, max_length=400)
    geography: str = Field(default="Unspecified", max_length=120)
    qualification_score: int = Field(..., ge=0, le=100)
    qualification_breakdown: list[QualificationCriterion] = Field(default_factory=list)
    sources: list[SourceReference] = Field(default_factory=list)
    evidence_status: EvidenceStatus = "unverified"
    assumptions: list[str] = Field(default_factory=list)
    outreach_draft: str = Field(
        default="",
        max_length=1800,
        description="Draft outreach message for founder review only; never sent automatically",
    )
    review_decision: ReviewDecisionState = "pending"
    founder_note: str | None = Field(default=None, max_length=1000)

    @field_validator("public_website")
    @classmethod
    def validate_website(cls, value: str | None) -> str | None:
        if not value:
            return None
        cleaned = value.strip()
        if not is_safe_http_url(cleaned):
            return None
        return cleaned

    @field_validator("outreach_draft", mode="before")
    @classmethod
    def enforce_no_private_contacts(cls, value: str | None) -> str:
        if not value:
            return ""
        return strip_private_contacts(sanitize_text(value, max_length=1800))


class InvestorRecord(BaseModel):
    """Publicly listed investment firm or investor with fit rationale and uncertainty disclosure."""

    id: str = Field(default_factory=lambda: str(uuid4()))
    firm_name: str = Field(..., min_length=2, max_length=200)
    investor_type: str = Field(default="Venture Capital", max_length=100)
    public_website: str | None = Field(default=None, max_length=500)
    sector_focus: list[str] = Field(default_factory=list)
    stage_focus: list[str] = Field(default_factory=list)
    geography_focus: list[str] = Field(default_factory=list)
    fit_rationale: str = Field(..., min_length=5, max_length=1200)
    verification_gaps: list[str] = Field(default_factory=list)
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    evidence_status: EvidenceStatus = "unverified"
    sources: list[SourceReference] = Field(default_factory=list)
    review_decision: ReviewDecisionState = "pending"
    founder_note: str | None = Field(default=None, max_length=1000)

    @field_validator("public_website")
    @classmethod
    def validate_website(cls, value: str | None) -> str | None:
        if not value:
            return None
        cleaned = value.strip()
        if not is_safe_http_url(cleaned):
            return None
        return cleaned


class AgentResult(BaseModel):
    """Output envelope returned by each specialized LangGraph research node."""

    agent_type: AgentType
    status: AgentExecutionStatus = "completed"
    summary: str = Field(default="", max_length=2000)
    findings: list[ResearchFinding] = Field(default_factory=list)
    leads: list[LeadRecord] = Field(default_factory=list)
    investors: list[InvestorRecord] = Field(default_factory=list)
    unknowns: list[str] = Field(default_factory=list)
    queries_executed: list[str] = Field(default_factory=list)
    raw_source_count: int = Field(default=0, ge=0)
    model_used: str = Field(default="")
    provider_used: str = Field(default="")
    token_estimate: int = Field(default=0, ge=0)
    duration_ms: int = Field(default=0, ge=0)
    error_code: str | None = None
    error_message: str | None = None
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class AgentRunState(BaseModel):
    """Lightweight live execution status for workspace polling."""

    agent_type: AgentType
    label: str
    status: AgentExecutionStatus = "pending"
    findings_count: int = 0
    verified_count: int = 0
    unverified_count: int = 0
    duration_ms: int = 0
    error_message: str | None = None
    updated_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class VentureInputRef(BaseModel):
    """Compact venture details surfaced in run status."""

    name: str
    industry: str
    geography: str
    business_stage: str


class ResearchRunStatus(BaseModel):
    """Full status snapshot for a research workflow run."""

    id: UUID
    project_id: UUID
    thread_id: str
    status: RunLifecycleStatus
    venture: VentureInputRef | None = None
    agents: dict[AgentType, AgentRunState]
    report_id: UUID | None = None
    is_demo_fixture: bool = False
    provider: str = ""
    model: str = ""
    error_code: str | None = None
    error_message: str | None = None
    revision_count: int = 0
    created_at: datetime
    updated_at: datetime


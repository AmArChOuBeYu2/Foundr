"""Pydantic v2 schemas for the post-approval strategic venture report and exports."""

from datetime import UTC, datetime
from typing import Literal
from uuid import UUID, uuid4

from pydantic import BaseModel, Field

from app.schemas.research import InvestorRecord, LeadRecord, ResearchFinding


class RiskItem(BaseModel):
    """Identified venture risk with severity and concrete mitigation."""

    title: str = Field(..., min_length=3, max_length=200)
    severity: Literal["high", "medium", "low"]
    evidence_basis: str = Field(..., max_length=600)
    mitigation: str = Field(..., max_length=800)


class ValidationExperiment(BaseModel):
    """Actionable experiment to validate uncertain assumptions before building."""

    hypothesis: str = Field(..., max_length=500)
    experiment_design: str = Field(..., max_length=800)
    success_metric: str = Field(..., max_length=400)
    timeframe: str = Field(default="Week 1-2", max_length=80)


class ActionPlanItem(BaseModel):
    """Milestone inside the 30-day founder execution plan."""

    week: Literal["Week 1", "Week 2", "Week 3", "Week 4"]
    focus_area: str = Field(..., max_length=160)
    action: str = Field(..., max_length=600)
    owner_decision_note: str = Field(default="Requires founder sign-off before execution", max_length=300)


class EvidenceSummary(BaseModel):
    """Transparent breakdown of evidence verification levels across the approved report."""

    verified_findings: int = 0
    partially_verified_findings: int = 0
    unverified_findings: int = 0
    rejected_findings_excluded: int = 0
    total_unique_sources: int = 0


class VentureReport(BaseModel):
    """Final strategic intelligence report generated strictly after founder approval."""

    id: UUID = Field(default_factory=uuid4)
    research_run_id: UUID
    project_id: UUID
    venture_name: str
    approved_by_human: bool = True
    approval_action: Literal["approve", "edit_and_approve"] = "approve"
    approval_timestamp: datetime = Field(default_factory=lambda: datetime.now(UTC))
    founder_notes: str = ""
    executive_summary: str
    market_synthesis: str
    market_findings: list[ResearchFinding] = Field(default_factory=list)
    competitor_synthesis: str
    competitor_findings: list[ResearchFinding] = Field(default_factory=list)
    leads: list[LeadRecord] = Field(default_factory=list)
    investors: list[InvestorRecord] = Field(default_factory=list)
    risks: list[RiskItem] = Field(default_factory=list)
    key_assumptions: list[str] = Field(default_factory=list)
    validation_experiments: list[ValidationExperiment] = Field(default_factory=list)
    action_plan_30_days: list[ActionPlanItem] = Field(default_factory=list)
    evidence_summary: EvidenceSummary = Field(default_factory=EvidenceSummary)
    is_demo_fixture: bool = False
    model_used: str = ""
    provider_used: str = ""
    created_at: datetime = Field(default_factory=lambda: datetime.now(UTC))


class ReportExportResponse(BaseModel):
    """Exportable Markdown and JSON payload for a synthesized report."""

    report_id: UUID
    filename: str
    markdown: str

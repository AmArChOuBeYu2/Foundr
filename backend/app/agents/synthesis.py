"""Agent 5: Strategy Synthesis — post-approval report synthesis and Markdown export."""

from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.providers.llm import LLMProvider
from app.schemas.report import (
    ActionPlanItem,
    EvidenceSummary,
    RiskItem,
    ValidationExperiment,
    VentureReport,
)
from app.schemas.research import (
    AgentResult,
    AgentType,
    InvestorRecord,
    LeadRecord,
    ResearchFinding,
)
from app.schemas.venture import VentureInput


class _SynthesisDraft(BaseModel):
    executive_summary: str = Field(..., max_length=2500)
    market_synthesis: str = Field(..., max_length=2500)
    competitor_synthesis: str = Field(..., max_length=2500)
    risks: list[RiskItem] = Field(default_factory=list, max_length=6)
    key_assumptions: list[str] = Field(default_factory=list, max_length=8)
    validation_experiments: list[ValidationExperiment] = Field(default_factory=list, max_length=5)
    action_plan_30_days: list[ActionPlanItem] = Field(default_factory=list, max_length=6)


_SYSTEM_PROMPT = """You are FOUNDR's Strategy Synthesis Agent.
You run ONLY AFTER a human founder has reviewed and approved the research evidence.

STRICT SYNTHESIS RULES:
1. Synthesize ONLY from the founder-approved findings, leads, investors, and founder notes supplied below.
2. Excluded/rejected findings MUST NOT be relied upon.
3. NEVER present `partially_verified` or `unverified` findings as settled fact — frame them explicitly as hypotheses or assumptions requiring validation experiments.
4. Incorporate the founder's written notes directly into recommendations, risk mitigations, and the 30-day execution plan.
5. Keep recommendations practical, staged to the founder's budget and business stage."""


async def run_synthesis_agent(
    *,
    venture: VentureInput,
    research_run_id: UUID,
    project_id: UUID,
    approved_results: dict[AgentType, AgentResult],
    rejected_count: int,
    founder_notes: str,
    approval_action: Literal["approve", "edit_and_approve"],
    approval_timestamp: datetime | None = None,
    llm: LLMProvider,
) -> VentureReport:
    """Synthesize approved research into a structured VentureReport."""
    market_findings = _approved_findings(approved_results.get("market"))
    competitor_findings = _approved_findings(approved_results.get("competitor"))
    leads = _approved_leads(approved_results.get("leads"))
    investors = _approved_investors(approved_results.get("investor"))

    all_findings = [
        *market_findings,
        *competitor_findings,
        *_approved_findings(approved_results.get("leads")),
        *_approved_findings(approved_results.get("investor")),
    ]
    unique_urls = {src.url for f in all_findings for src in f.sources}
    evidence_summary = EvidenceSummary(
        verified_findings=sum(1 for f in all_findings if f.evidence_status == "verified"),
        partially_verified_findings=sum(1 for f in all_findings if f.evidence_status == "partially_verified"),
        unverified_findings=sum(1 for f in all_findings if f.evidence_status == "unverified"),
        rejected_findings_excluded=rejected_count,
        total_unique_sources=len(unique_urls),
    )

    evidence_text = _format_approved_context(
        market_findings=market_findings,
        competitor_findings=competitor_findings,
        leads=leads,
        investors=investors,
        founder_notes=founder_notes,
    )

    user_prompt = (
        f"VENTURE: {venture.name} ({venture.industry} | {venture.geography} | Stage: {venture.business_stage} | Budget: {venture.budget})\n"
        f"IDEA: {venture.idea}\n"
        f"TARGET CUSTOMERS: {venture.target_customers}\n\n"
        f"APPROVED EVIDENCE PACKET:\n{evidence_text}\n\n"
        "Generate an executive summary, market synthesis, competitor synthesis, concrete risks, "
        "key assumptions, validation experiments, and a 4-week (30-day) founder action plan."
    )

    draft, usage = await llm.generate_structured(
        system_prompt=_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        response_model=_SynthesisDraft,
    )

    ts = approval_timestamp or datetime.now(UTC)
    return VentureReport(
        research_run_id=research_run_id,
        project_id=project_id,
        venture_name=venture.name,
        approved_by_human=True,
        approval_action=approval_action,
        approval_timestamp=ts,
        founder_notes=founder_notes,
        executive_summary=draft.executive_summary,
        market_synthesis=draft.market_synthesis,
        market_findings=market_findings,
        competitor_synthesis=draft.competitor_synthesis,
        competitor_findings=competitor_findings,
        leads=leads,
        investors=investors,
        risks=draft.risks,
        key_assumptions=draft.key_assumptions,
        validation_experiments=draft.validation_experiments,
        action_plan_30_days=draft.action_plan_30_days,
        evidence_summary=evidence_summary,
        model_used=usage.model,
        provider_used=usage.provider,
    )


def render_report_markdown(report: VentureReport) -> str:
    """Export a VentureReport as clean, human-readable Markdown with citations and approval banner."""
    lines = [
        f"# FOUNDR Venture Intelligence Report: {report.venture_name}",
        "",
        f"- **Human Approval Status:** {'Approved' if report.approved_by_human else 'Unapproved'} ({report.approval_action})",
        f"- **Approved At:** {report.approval_timestamp.isoformat()}",
        (
            f"- **Evidence Breakdown:** {report.evidence_summary.verified_findings} verified, "
            f"{report.evidence_summary.partially_verified_findings} partially verified, "
            f"{report.evidence_summary.unverified_findings} unverified "
            f"({report.evidence_summary.rejected_findings_excluded} rejected excluded)"
        ),
        f"- **Unique Public Sources:** {report.evidence_summary.total_unique_sources}",
    ]
    if report.is_demo_fixture:
        lines.append("- **Notice:** STATIC DEMO FIXTURE — Not live AI execution.")
    if report.founder_notes:
        lines.extend(["", "## Founder Guidance & Review Notes", report.founder_notes])

    lines.extend(["", "## Executive Summary", report.executive_summary])
    lines.extend(["", "## Market Analysis", report.market_synthesis, ""])
    if not report.market_findings:
        lines.append("- No market findings approved.")
    for f in report.market_findings:
        urls = ", ".join(s.url for s in f.sources) or "No direct URL"
        lines.append(f"- **[{f.evidence_status}] {f.title}** ({int(f.confidence_score * 100)}%): {f.summary} (Sources: {urls})")
        if f.founder_note:
            lines.append(f"  - Founder Note: {f.founder_note}")

    lines.extend(["", "## Competitor Analysis", report.competitor_synthesis, ""])
    if not report.competitor_findings:
        lines.append("- No competitor findings approved.")
    for f in report.competitor_findings:
        urls = ", ".join(s.url for s in f.sources) or "No direct URL"
        lines.append(f"- **[{f.evidence_status}] {f.title}** ({int(f.confidence_score * 100)}%): {f.summary} (Sources: {urls})")
        if f.founder_note:
            lines.append(f"  - Founder Note: {f.founder_note}")

    lines.extend(["", "## Qualified Potential Customer Organizations (Draft Outreach Only)"])
    if not report.leads:
        lines.append("- No leads approved.")
    for lead in report.leads:
        lines.append(
            f"- **{lead.organization_name}** — Score: {lead.qualification_score}/100 "
            f"[{lead.evidence_status}] ({lead.public_website or 'Website unverified'})"
        )
        if lead.qualification_breakdown:
            scores = "; ".join(f"{c.criterion}: {c.score}/{c.max_score}" for c in lead.qualification_breakdown)
            lines.append(f"  - Qualification Breakdown: {scores}")
        if lead.founder_note:
            lines.append(f"  - Founder Note: {lead.founder_note}")
        if lead.outreach_draft:
            lines.append(f"  - Draft Outreach (Human Review Only): {lead.outreach_draft}")

    lines.extend(["", "## Relevant Investors"])
    if not report.investors:
        lines.append("- No investors approved.")
    for inv in report.investors:
        gaps = "; ".join(inv.verification_gaps) or "None noted"
        lines.append(
            f"- **{inv.firm_name}** ({inv.investor_type}) [{inv.evidence_status}] — {inv.fit_rationale} "
            f"(Website: {inv.public_website or 'Unverified'}; Gaps: {gaps})"
        )
        if inv.founder_note:
            lines.append(f"  - Founder Note: {inv.founder_note}")

    lines.extend(["", "## Risks & Mitigations"])
    if not report.risks:
        lines.append("- No risks recorded.")
    for risk in report.risks:
        lines.append(f"- **[{risk.severity.upper()}] {risk.title}**: {risk.mitigation} (Basis: {risk.evidence_basis})")

    lines.extend(["", "## Key Assumptions Requiring Validation"])
    if not report.key_assumptions:
        lines.append("- None recorded.")
    for item in report.key_assumptions:
        lines.append(f"- {item}")

    lines.extend(["", "## Validation Experiments"])
    if not report.validation_experiments:
        lines.append("- None recorded.")
    for exp in report.validation_experiments:
        lines.append(f"- **{exp.timeframe} — {exp.hypothesis}**: {exp.experiment_design} (Success metric: {exp.success_metric})")

    lines.extend(["", "## 30-Day Founder Action Plan"])
    if not report.action_plan_30_days:
        lines.append("- None recorded.")
    for step in report.action_plan_30_days:
        lines.append(f"- **{step.week} ({step.focus_area})**: {step.action} _(Owner note: {step.owner_decision_note})_")

    return "\n".join(lines) + "\n"


def _approved_findings(result: AgentResult | None) -> list[ResearchFinding]:
    if not result:
        return []
    return [f for f in result.findings if f.review_decision != "rejected"]


def _approved_leads(result: AgentResult | None) -> list[LeadRecord]:
    if not result:
        return []
    return [lead for lead in result.leads if lead.review_decision != "rejected"]


def _approved_investors(result: AgentResult | None) -> list[InvestorRecord]:
    if not result:
        return []
    return [inv for inv in result.investors if inv.review_decision != "rejected"]


def _format_approved_context(
    *,
    market_findings: list[ResearchFinding],
    competitor_findings: list[ResearchFinding],
    leads: list[LeadRecord],
    investors: list[InvestorRecord],
    founder_notes: str,
) -> str:
    sections: list[str] = []
    if founder_notes:
        sections.append(f"FOUNDER NOTES:\n{founder_notes}")

    def fmt_findings(label: str, items: list[ResearchFinding]) -> str:
        if not items:
            return f"{label}: None approved."
        rows = [
            f"- [{f.evidence_status} | conf={f.confidence_score} | sources={len(f.sources)}] {f.title}: {f.summary}"
            + (f" | Assumptions: {'; '.join(f.assumptions)}" if f.assumptions else "")
            + (f" | Founder note: {f.founder_note}" if f.founder_note else "")
            for f in items
        ]
        return f"{label}:\n" + "\n".join(rows)

    sections.append(fmt_findings("APPROVED MARKET FINDINGS", market_findings))
    sections.append(fmt_findings("APPROVED COMPETITOR FINDINGS", competitor_findings))

    lead_lines = [
        f"- {l.organization_name} (Score {l.qualification_score}/100, {l.evidence_status}, sources={len(l.sources)}): {l.industry_fit}"
        + (f" | Founder note: {l.founder_note}" if l.founder_note else "")
        for l in leads
    ] or ["None approved."]
    sections.append("APPROVED LEADS:\n" + "\n".join(lead_lines))

    inv_lines = [
        f"- {i.firm_name} ({i.evidence_status}, sources={len(i.sources)}): {i.fit_rationale} | Gaps: {', '.join(i.verification_gaps) or 'None'}"
        + (f" | Founder note: {i.founder_note}" if i.founder_note else "")
        for i in investors
    ] or ["None approved."]
    sections.append("APPROVED INVESTORS:\n" + "\n".join(inv_lines))

    return "\n\n".join(sections)

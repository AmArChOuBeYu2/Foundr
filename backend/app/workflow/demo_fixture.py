"""Explicitly labeled static demo fixture for offline UX verification without live API keys.

Never activated automatically; only returned when `use_demo_fixture=True` is explicitly requested.
"""

from datetime import UTC, datetime
from uuid import UUID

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
    QualificationCriterion,
    ResearchFinding,
    SourceReference,
)
from app.schemas.venture import VentureInput


def build_demo_agent_results(venture: VentureInput) -> dict[AgentType, AgentResult]:
    """Return clearly labeled static demo fixture data across all four research agents."""
    now = datetime.now(UTC)
    market_src_1 = SourceReference(
        url="https://www.sba.gov/business-guide/plan-your-business/market-research-competitive-analysis",
        title="SBA: Market Research and Competitive Analysis (Static Demo Source)",
        snippet="Public guidance outlining primary customer discovery and evidence-based market validation.",
        retrieved_at=now,
    )
    market_src_2 = SourceReference(
        url="https://www.oecd.org/en/topics/sub-issues/small-and-medium-sized-enterprises.html",
        title="OECD SME & Entrepreneurship Policy Overview (Static Demo Source)",
        snippet="Public SME digitalization trends and operational compliance constraints across regions.",
        retrieved_at=now,
    )
    comp_src = SourceReference(
        url="https://www.ycombinator.com/companies",
        title="Y Combinator Public Company Directory (Static Demo Source)",
        snippet="Public startup directory illustrating positioning benchmarks across B2B software segments.",
        retrieved_at=now,
    )
    lead_src = SourceReference(
        url="https://www.bcorporation.net/en-us/find-a-b-corp/",
        title="Certified B Corporation Public Directory (Static Demo Source)",
        snippet="Public directory of operating organizations with sector, geography, and mission disclosures.",
        retrieved_at=now,
    )
    inv_src = SourceReference(
        url="https://www.nvca.org/",
        title="National Venture Capital Association (Static Demo Source)",
        snippet="Public venture ecosystem resource listing institutional investment categories.",
        retrieved_at=now,
    )

    market = AgentResult(
        agent_type="market",
        status="completed",
        summary=(
            f"[STATIC DEMO FIXTURE] Sample market structure for {venture.industry} in {venture.geography}. "
            "No live web queries or LLM calls were executed."
        ),
        findings=[
            ResearchFinding(
                agent_type="market",
                title="[DEMO FIXTURE] Shift toward verifiable workflow automation",
                summary=(
                    f"Sample finding for {venture.target_customers}: buyers increasingly expect auditability and "
                    "human oversight before automating procurement or compliance workflows."
                ),
                sources=[market_src_1, market_src_2],
                confidence_score=0.8,
                evidence_status="verified",
                assumptions=["Static sample fixture — replace with live Tavily + Gemini research before decisions."],
                rationale="Grounded in two static public reference URLs for demonstration purposes.",
            ),
            ResearchFinding(
                agent_type="market",
                title="[DEMO FIXTURE] Unverified addressable segment sizing",
                summary=(
                    f"Exact SAM/SOM willingness-to-pay for {venture.name} in {venture.geography} is not established "
                    "without customer interviews and live market sources."
                ),
                sources=[],
                confidence_score=0.25,
                evidence_status="unverified",
                assumptions=["Requires 10-15 structured customer discovery calls to validate pricing sensitivity."],
                rationale="Deliberately marked unverified to demonstrate FOUNDR uncertainty flagging.",
            ),
        ],
        unknowns=["Exact segment budget allocation and sales cycle duration require live customer validation."],
        queries_executed=["[STATIC DEMO FIXTURE - NO LIVE SEARCH EXECUTED]"],
        raw_source_count=2,
        model_used="static-demo-fixture",
        provider_used="demo_fixture",
        duration_ms=50,
    )

    competitor = AgentResult(
        agent_type="competitor",
        status="completed",
        summary=f"[STATIC DEMO FIXTURE] Illustrative competitor positioning baseline for {venture.industry}.",
        findings=[
            ResearchFinding(
                agent_type="competitor",
                title="[DEMO FIXTURE] Incumbent Legacy Suite",
                summary=(
                    "Positioning: Broad enterprise suite with high implementation overhead. "
                    "Documented Pricing: Not publicly documented in retrieved sources. "
                    f"Differentiation Opportunity: Faster onboarding tailored to {venture.target_customers}."
                ),
                sources=[comp_src],
                confidence_score=0.65,
                evidence_status="partially_verified",
                assumptions=["Static sample benchmark — run live Competitor Agent for real pricing and peers."],
                rationale="Single static directory reference; live competitor scan required.",
                metadata={
                    "competitor_name": "Incumbent Legacy Suite (Demo)",
                    "pricing": "Not publicly documented in retrieved sources",
                    "differentiation": f"Focused onboarding for {venture.target_customers}",
                },
            )
        ],
        unknowns=["Real competitor tier pricing requires live web search."],
        queries_executed=["[STATIC DEMO FIXTURE - NO LIVE SEARCH EXECUTED]"],
        raw_source_count=1,
        model_used="static-demo-fixture",
        provider_used="demo_fixture",
        duration_ms=45,
    )

    demo_lead = LeadRecord(
        organization_name="[DEMO FIXTURE] Sample Mid-Market Operator Org",
        public_website="https://www.bcorporation.net/en-us/find-a-b-corp/",
        industry_fit=f"Representative {venture.target_customers} organization used solely as a static fixture.",
        geography=venture.geography,
        qualification_score=76,
        qualification_breakdown=[
            QualificationCriterion(
                criterion=venture.qualification_criteria[0] if venture.qualification_criteria else "Target profile fit",
                score=19,
                max_score=25,
                rationale="Static fixture benchmark score.",
            )
        ],
        sources=[lead_src],
        evidence_status="partially_verified",
        assumptions=["Static demo entry — run live Lead Discovery for real publicly listed organizations."],
        outreach_draft=(
            f"Hello Team,\n\nWe are validating {venture.name} for {venture.target_customers} in "
            f"{venture.geography} and would welcome a brief 15-minute discovery conversation.\n\nBest regards,\nFounder"
        ),
    )

    leads = AgentResult(
        agent_type="leads",
        status="completed",
        summary="[STATIC DEMO FIXTURE] One sample organization formatted for human review testing.",
        findings=[
            ResearchFinding(
                id=demo_lead.id,
                agent_type="leads",
                title=f"Lead: {demo_lead.organization_name} (Score {demo_lead.qualification_score}/100)",
                summary=demo_lead.industry_fit,
                sources=demo_lead.sources,
                confidence_score=0.65,
                evidence_status="partially_verified",
                assumptions=demo_lead.assumptions,
                rationale="Static demo qualification breakdown.",
            )
        ],
        leads=[demo_lead],
        unknowns=["Private contact details are never generated; run live mode for real public targets."],
        queries_executed=["[STATIC DEMO FIXTURE - NO LIVE SEARCH EXECUTED]"],
        raw_source_count=1,
        model_used="static-demo-fixture",
        provider_used="demo_fixture",
        duration_ms=40,
    )

    demo_inv = InvestorRecord(
        firm_name="[DEMO FIXTURE] Sample Early-Stage Venture Fund",
        investor_type="Seed VC",
        public_website="https://www.nvca.org/",
        sector_focus=[venture.industry],
        stage_focus=[venture.business_stage],
        geography_focus=[venture.geography],
        fit_rationale="Illustrative investor card demonstrating verified thesis alignment vs verification gaps.",
        verification_gaps=["Static demo fixture — current fund cycle and active check size unverified."],
        confidence_score=0.55,
        evidence_status="partially_verified",
        sources=[inv_src],
    )

    investor = AgentResult(
        agent_type="investor",
        status="completed",
        summary="[STATIC DEMO FIXTURE] Illustrative investor record for human approval testing.",
        findings=[
            ResearchFinding(
                id=demo_inv.id,
                agent_type="investor",
                title=f"Investor: {demo_inv.firm_name} ({demo_inv.investor_type})",
                summary=demo_inv.fit_rationale,
                sources=demo_inv.sources,
                confidence_score=0.55,
                evidence_status="partially_verified",
                assumptions=demo_inv.verification_gaps,
                rationale="Static demo alignment example.",
            )
        ],
        investors=[demo_inv],
        unknowns=["Live Tavily + Gemini run required to surface active firms."],
        queries_executed=["[STATIC DEMO FIXTURE - NO LIVE SEARCH EXECUTED]"],
        raw_source_count=1,
        model_used="static-demo-fixture",
        provider_used="demo_fixture",
        duration_ms=40,
    )

    return {
        "market": market,
        "competitor": competitor,
        "leads": leads,
        "investor": investor,
    }


def build_demo_report(
    *,
    venture: VentureInput,
    research_run_id: UUID,
    project_id: UUID,
    approved_results: dict[AgentType, AgentResult],
    rejected_count: int,
    founder_notes: str,
    approval_action: str,
    approval_timestamp: datetime,
) -> VentureReport:
    """Build deterministic static demo report after human approval."""
    market_findings = [f for f in approved_results["market"].findings if f.review_decision != "rejected"]
    competitor_findings = [f for f in approved_results["competitor"].findings if f.review_decision != "rejected"]
    leads = [l for l in approved_results["leads"].leads if l.review_decision != "rejected"]
    investors = [i for i in approved_results["investor"].investors if i.review_decision != "rejected"]
    all_findings = [
        *market_findings,
        *competitor_findings,
        *[f for f in approved_results["leads"].findings if f.review_decision != "rejected"],
        *[f for f in approved_results["investor"].findings if f.review_decision != "rejected"],
    ]
    unique_urls = {s.url for f in all_findings for s in f.sources}

    return VentureReport(
        research_run_id=research_run_id,
        project_id=project_id,
        venture_name=venture.name,
        approved_by_human=True,
        approval_action="edit_and_approve" if approval_action == "edit_and_approve" else "approve",
        approval_timestamp=approval_timestamp,
        founder_notes=founder_notes,
        executive_summary=(
            f"[STATIC DEMO FIXTURE] Human-approved demo summary for {venture.name}. "
            "Configure GEMINI_API_KEY and TAVILY_API_KEY to synthesize live web-grounded strategy."
        ),
        market_synthesis="Static demo market synthesis reflecting only the approved demo findings.",
        market_findings=market_findings,
        competitor_synthesis="Static demo competitor synthesis reflecting approved benchmark items.",
        competitor_findings=competitor_findings,
        leads=leads,
        investors=investors,
        risks=[
            RiskItem(
                title="Live evidence not yet collected (Static Demo Mode)",
                severity="high",
                evidence_basis="Run executed with use_demo_fixture=true.",
                mitigation="Execute a live research run with Gemini + Tavily free-tier keys before acting.",
            )
        ],
        key_assumptions=["All sizing and competitive pricing assumptions require live primary validation."],
        validation_experiments=[
            ValidationExperiment(
                hypothesis=f"{venture.target_customers} experience acute workflow friction worth paying to solve.",
                experiment_design="Conduct 10 structured problem-discovery interviews using approved draft outreach.",
                success_metric="At least 4 of 10 prospects confirm weekly workflow cost and agree to a pilot.",
                timeframe="Week 1-2",
            )
        ],
        action_plan_30_days=[
            ActionPlanItem(
                week="Week 1",
                focus_area="Live Evidence Gathering",
                action="Re-run FOUNDR in live mode and review top 5 customer discovery interviews.",
            ),
            ActionPlanItem(
                week="Week 2",
                focus_area="Problem Validation",
                action="Test willingness-to-pay hypothesis against the unverified assumptions flagged above.",
            ),
            ActionPlanItem(
                week="Week 3",
                focus_area="Prototype Pilot",
                action="Scope a lightweight MVP pilot with 2-3 qualified organizations.",
            ),
            ActionPlanItem(
                week="Week 4",
                focus_area="Investor & GTM Calibration",
                action="Synthesize pilot metrics before contacting stage-aligned investors.",
            ),
        ],
        evidence_summary=EvidenceSummary(
            verified_findings=sum(1 for f in all_findings if f.evidence_status == "verified"),
            partially_verified_findings=sum(1 for f in all_findings if f.evidence_status == "partially_verified"),
            unverified_findings=sum(1 for f in all_findings if f.evidence_status == "unverified"),
            rejected_findings_excluded=rejected_count,
            total_unique_sources=len(unique_urls),
        ),
        is_demo_fixture=True,
        model_used="static-demo-fixture",
        provider_used="demo_fixture",
    )

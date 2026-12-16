"""Independent tests for all four research agents and anti-hallucination citation rules."""

import pytest

from app.agents.base import ground_public_website, run_search_queries
from app.agents.competitor import run_competitor_agent
from app.agents.investors import run_investor_agent
from app.agents.leads import run_lead_agent
from app.agents.market import run_market_agent
from app.agents.synthesis import render_report_markdown
from app.core.errors import ProviderUnavailableError
from app.providers.search import WebSearchProvider
from app.schemas.report import ActionPlanItem, EvidenceSummary, VentureReport
from app.schemas.research import (
    InvestorRecord,
    LeadRecord,
    QualificationCriterion,
    ResearchFinding,
    SourceReference,
)
from tests.conftest import FakeLLMProvider, FakeSearchProvider


@pytest.mark.asyncio
async def test_market_agent_labels_unsupported_claims_unverified(sample_venture):
    llm = FakeLLMProvider(include_hallucinated_url=True)
    search = FakeSearchProvider()

    result = await run_market_agent(sample_venture, llm=llm, search=search)

    assert result.agent_type == "market"
    assert result.status == "completed"
    assert len(result.findings) == 2

    verified_finding = result.findings[0]
    assert verified_finding.evidence_status == "verified"
    assert len(verified_finding.sources) == 2

    unsupported_finding = result.findings[1]
    assert unsupported_finding.evidence_status == "unverified"
    assert unsupported_finding.sources == []
    assert unsupported_finding.confidence_score <= 0.35


@pytest.mark.asyncio
async def test_competitor_agent_grounds_single_source_partially_verified(sample_venture):
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    result = await run_competitor_agent(sample_venture, llm=llm, search=search)

    assert result.agent_type == "competitor"
    assert len(result.findings) == 1
    comp = result.findings[0]
    assert comp.title == "Acme Compliance Suite"
    assert comp.evidence_status == "partially_verified"
    assert comp.confidence_score <= 0.72
    assert "pricing" in comp.metadata


@pytest.mark.asyncio
async def test_lead_agent_transparent_scoring_and_no_private_contacts(sample_venture):
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    result = await run_lead_agent(sample_venture, llm=llm, search=search)

    assert result.agent_type == "leads"
    assert len(result.leads) == 1
    lead = result.leads[0]
    assert lead.organization_name == "Northstar Logistics Group"
    assert lead.qualification_score == 90
    assert "founder@fake.io" not in lead.outreach_draft
    assert "56 78" not in lead.outreach_draft
    assert lead.public_website == "https://northstar-logistics.example.com/"


@pytest.mark.asyncio
async def test_investor_agent_surfaces_verification_gaps(sample_venture):
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    result = await run_investor_agent(sample_venture, llm=llm, search=search)

    assert result.agent_type == "investor"
    assert len(result.investors) == 1
    inv = result.investors[0]
    assert inv.firm_name == "Aurora Seed Ventures"
    assert inv.evidence_status == "partially_verified"
    assert len(inv.verification_gaps) >= 1


class _EmptySearchProvider(WebSearchProvider):
    provider_name = "empty_tavily"

    async def search(self, query: str, *, max_results: int = 5) -> list[SourceReference]:
        return []


@pytest.mark.asyncio
async def test_agents_handle_empty_search_results_without_fabricating_entities(sample_venture):
    llm = FakeLLMProvider()
    empty_search = _EmptySearchProvider()

    market = await run_market_agent(sample_venture, llm=llm, search=empty_search)
    comp = await run_competitor_agent(sample_venture, llm=llm, search=empty_search)
    leads = await run_lead_agent(sample_venture, llm=llm, search=empty_search)
    inv = await run_investor_agent(sample_venture, llm=llm, search=empty_search)

    assert llm.calls == []
    assert market.findings == [] and market.raw_source_count == 0
    assert comp.findings == [] and comp.raw_source_count == 0
    assert leads.leads == [] and leads.findings == []
    assert inv.investors == [] and inv.findings == []


@pytest.mark.asyncio
async def test_fabricated_public_websites_stripped_and_unverified_lead_score_capped(sample_venture):
    class _HallucinatingLeadInvestorLLM(FakeLLMProvider):
        async def generate_structured(self, *, system_prompt, user_prompt, response_model):
            name = response_model.__name__
            if name == "_LeadDraft":
                payload = {
                    "summary": "Lead summary",
                    "leads": [
                        {
                            "organization_name": "Phantom Org",
                            "public_website": "https://fabricated-lead.invalid/contact",
                            "industry_fit": "Unverified match",
                            "geography": "France",
                            "qualification_breakdown": [
                                {"criterion": "Fit", "score": 25, "rationale": "Guessed"},
                            ],
                            "cited_urls": ["https://invented-citation.invalid/page"],
                            "confidence_score": 0.9,
                            "evidence_status": "verified",
                            "assumptions": [],
                            "outreach_draft": "Hello Phantom Org team",
                        }
                    ],
                    "unknowns": [],
                }
                return response_model.model_validate(payload), await self._usage()
            if name == "_InvestorDraft":
                payload = {
                    "summary": "Investor summary",
                    "investors": [
                        {
                            "firm_name": "Phantom Capital",
                            "investor_type": "VC",
                            "public_website": "https://fabricated-vc.invalid/",
                            "sector_focus": ["SaaS"],
                            "stage_focus": ["seed"],
                            "geography_focus": ["EU"],
                            "fit_rationale": "Claimed fit without retrieved source.",
                            "verification_gaps": [],
                            "cited_urls": ["https://invented-vc.invalid/thesis"],
                            "confidence_score": 0.9,
                            "evidence_status": "verified",
                        }
                    ],
                    "unknowns": [],
                }
                return response_model.model_validate(payload), await self._usage()
            return await super().generate_structured(
                system_prompt=system_prompt,
                user_prompt=user_prompt,
                response_model=response_model,
            )

        async def _usage(self):
            from app.providers.llm import LLMUsage

            return LLMUsage(provider="fake", model="fake", total_tokens=100)

    llm = _HallucinatingLeadInvestorLLM()
    search = FakeSearchProvider()

    leads_res = await run_lead_agent(sample_venture, llm=llm, search=search)
    assert leads_res.leads[0].public_website is None
    assert leads_res.leads[0].evidence_status == "unverified"
    assert leads_res.leads[0].qualification_score <= 35

    inv_res = await run_investor_agent(sample_venture, llm=llm, search=search)
    assert inv_res.investors[0].public_website is None
    assert inv_res.investors[0].evidence_status == "unverified"


def test_ground_public_website_rejects_fabricated_shared_directory_paths():
    real_ref = SourceReference(url="https://www.linkedin.com/company/real-co", title="Real Co")
    assert ground_public_website("https://www.linkedin.com/company/fabricated-co", [real_ref], [real_ref]) == real_ref.url
    assert ground_public_website("https://www.linkedin.com/", [real_ref], [real_ref]) == real_ref.url
    company_ref = SourceReference(url="https://acme-corp.example.com/about", title="Acme")
    assert ground_public_website("https://acme-corp.example.com/", [company_ref], [company_ref]) == "https://acme-corp.example.com/"


@pytest.mark.asyncio
async def test_partial_search_failure_keeps_successful_query_sources():
    class _PartialSearch(FakeSearchProvider):
        async def search(self, query: str, *, max_results: int = 5) -> list[SourceReference]:
            if "fail-me" in query:
                raise ProviderUnavailableError("Tavily", "Transient timeout")
            return await super().search(query, max_results=max_results)

    sources = await run_search_queries(_PartialSearch(), ["fail-me query", "valid query"], max_results=2)
    assert len(sources) == 2


def test_render_report_markdown_includes_outreach_and_investor_gaps():
    from uuid import uuid4

    report = VentureReport(
        research_run_id=uuid4(),
        project_id=uuid4(),
        venture_name="AuditFlow",
        executive_summary="Exec",
        market_synthesis="Market",
        market_findings=[
            ResearchFinding(
                agent_type="market",
                title="Demand Shift",
                summary="Teams face rising compliance costs.",
                confidence_score=0.8,
                evidence_status="verified",
                founder_note="Confirmed with 3 buyers",
            )
        ],
        competitor_synthesis="Comp",
        leads=[
            LeadRecord(
                organization_name="Northstar",
                public_website="https://northstar.example.com",
                industry_fit="Fits",
                qualification_score=80,
                qualification_breakdown=[QualificationCriterion(criterion="Geo", score=20, rationale="France")],
                outreach_draft="Hello Northstar Team",
                founder_note="Reach Q1",
            )
        ],
        investors=[
            InvestorRecord(
                firm_name="Aurora VC",
                public_website="https://aurora.example.com",
                fit_rationale="Seed B2B",
                verification_gaps=["Check size unconfirmed"],
                confidence_score=0.6,
                evidence_status="partially_verified",
                founder_note="Warm intro via advisor",
            )
        ],
        action_plan_30_days=[
            ActionPlanItem(week="Week 1", focus_area="Outreach", action="Send 5 manual emails", owner_decision_note="Founder approves")
        ],
        evidence_summary=EvidenceSummary(verified_findings=1, total_unique_sources=1),
    )
    md = render_report_markdown(report)
    assert "Draft Outreach (Human Review Only): Hello Northstar Team" in md
    assert "Check size unconfirmed" in md
    assert "Owner note: Founder approves" in md
    assert "Founder Note: Confirmed with 3 buyers" in md
    assert "Founder Note: Reach Q1" in md
    assert "Founder Note: Warm intro via advisor" in md

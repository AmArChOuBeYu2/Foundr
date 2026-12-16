"""Shared fake providers and fixtures for deterministic backend tests."""

from datetime import UTC, datetime
from typing import TypeVar

import pytest
from pydantic import BaseModel

from app.core.config import Settings
from app.core.errors import QuotaExceededError
from app.providers.llm import LLMProvider, LLMUsage
from app.providers.search import WebSearchProvider
from app.schemas.research import SourceReference
from app.schemas.venture import VentureInput

T = TypeVar("T", bound=BaseModel)


class FakeSearchProvider(WebSearchProvider):
    """Deterministic search provider returning verifiable public URLs and recording queries."""

    provider_name = "fake_tavily"

    def __init__(self, *, fail_quota: bool = False) -> None:
        self.fail_quota = fail_quota
        self.queries: list[str] = []

    async def search(self, query: str, *, max_results: int = 5) -> list[SourceReference]:
        self.queries.append(query)
        if self.fail_quota:
            raise QuotaExceededError("Tavily", "429 Free plan credit limit reached")

        now = datetime.now(UTC)
        return [
            SourceReference(
                url="https://example.com/report-2026",
                title="2026 Industry Workflow Benchmark",
                snippet="B2B compliance teams report rising manual audit overhead across mid-market firms.",
                published_date="2026-03-10",
                retrieved_at=now,
            ),
            SourceReference(
                url="https://docs.example.org/market-guide",
                title="Public Procurement Digitalization Guide",
                snippet="Public buyers prioritize traceable approvals and pricing transparency.",
                published_date="2026-01-18",
                retrieved_at=now,
            ),
            SourceReference(
                url="https://acme-competitor.example.com/pricing",
                title="Acme Compliance Suite Pricing",
                snippet="Starter tier documented at $199/month; enterprise pricing requires sales inquiry.",
                published_date="2026-02-01",
                retrieved_at=now,
            ),
            SourceReference(
                url="https://northstar-logistics.example.com/",
                title="Northstar Logistics Group",
                snippet="Regional logistics operator based in France managing 120+ supplier contracts.",
                retrieved_at=now,
            ),
            SourceReference(
                url="https://aurora-ventures.example.com/thesis",
                title="Aurora Seed Ventures Thesis",
                snippet="Invests at pre-seed and seed in European B2B workflow software.",
                retrieved_at=now,
            ),
        ][:max_results]


class FakeLLMProvider(LLMProvider):
    """Deterministic structured LLM provider testing grounding, anti-hallucination, and call counts."""

    provider_name = "fake_gemini"
    model_name = "gemini-2.5-flash"

    def __init__(self, *, fail_quota: bool = False, include_hallucinated_url: bool = False) -> None:
        self.fail_quota = fail_quota
        self.include_hallucinated_url = include_hallucinated_url
        self.calls: list[str] = []

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
    ) -> tuple[T, LLMUsage]:
        self.calls.append(response_model.__name__)
        if self.fail_quota:
            raise QuotaExceededError("Google Gemini", "429 RESOURCE_EXHAUSTED")

        name = response_model.__name__
        usage = LLMUsage(provider=self.provider_name, model=self.model_name, total_tokens=420)

        if name == "_MarketDraft":
            payload = {
                "summary": "Mid-market compliance automation is growing with strong auditability demand.",
                "findings": [
                    {
                        "category": "trend",
                        "title": "Rising audit documentation overhead",
                        "summary": "Procurement teams face manual verification delays across multi-vendor reviews.",
                        "cited_urls": [
                            "https://example.com/report-2026",
                            "https://docs.example.org/market-guide",
                        ],
                        "confidence_score": 0.9,
                        "evidence_status": "verified",
                        "assumptions": ["Assumes mid-market budgets remain stable."],
                        "rationale": "Corroborated by two retrieved public benchmark documents.",
                    },
                    {
                        "category": "opportunity",
                        "title": "Unconfirmed willingness to pay $500/mo",
                        "summary": "Potential buyers might accept $500/month, though pricing was not tested.",
                        "cited_urls": (
                            ["https://invented-hallucinated-site.invalid/fake"]
                            if self.include_hallucinated_url
                            else []
                        ),
                        "confidence_score": 0.88,
                        "evidence_status": "verified",
                        "assumptions": ["Requires pricing discovery interviews."],
                        "rationale": "Hypothesis without direct pricing evidence.",
                    },
                ],
                "unknowns": ["Exact TAM/SAM/SOM sizing is not publicly established in retrieved sources."],
            }
            return response_model.model_validate(payload), usage

        if name == "_CompetitorDraft":
            payload = {
                "summary": "Existing incumbents focus on enterprise deployments, leaving mid-market gaps.",
                "competitors": [
                    {
                        "competitor_name": "Acme Compliance Suite",
                        "positioning": "Enterprise-focused compliance portal with self-serve starter plan.",
                        "pricing_documented": "$199/month starter tier; enterprise undisclosed.",
                        "differentiation_opportunity": "Fast deployment with human-approved audit workflows.",
                        "cited_urls": ["https://acme-competitor.example.com/pricing"],
                        "confidence_score": 0.85,
                        "evidence_status": "verified",
                        "assumptions": ["Enterprise tier pricing is not publicly listed."],
                        "rationale": "Starter pricing documented on retrieved pricing page.",
                    }
                ],
                "unknowns": ["Full enterprise SLA terms not publicly documented."],
            }
            return response_model.model_validate(payload), usage

        if name == "_LeadDraft":
            payload = {
                "summary": "Identified public B2B organizations matching target customer criteria.",
                "leads": [
                    {
                        "organization_name": "Northstar Logistics Group",
                        "public_website": "https://northstar-logistics.example.com/",
                        "industry_fit": "Manages 120+ supplier contracts in target geography.",
                        "geography": "France",
                        "qualification_breakdown": [
                            {
                                "criterion": "Clear alignment with target customer profile",
                                "score": 21,
                                "rationale": "Publicly lists multi-vendor supplier compliance workflow.",
                            },
                            {
                                "criterion": "Operates within target geography and sector",
                                "score": 24,
                                "rationale": "Headquartered in France.",
                            },
                        ],
                        "cited_urls": ["https://northstar-logistics.example.com/"],
                        "confidence_score": 0.78,
                        "evidence_status": "partially_verified",
                        "assumptions": ["Internal procurement tool stack not publicly disclosed."],
                        "outreach_draft": (
                            "Hello Northstar Logistics Team, reach us or email founder@fake.io / +33 6 12 34 56 78 "
                            "to explore streamlining supplier compliance reviews."
                        ),
                    }
                ],
                "unknowns": ["Private buyer roles are intentionally omitted."],
            }
            return response_model.model_validate(payload), usage

        if name == "_InvestorDraft":
            payload = {
                "summary": "Identified regional pre-seed and seed investors aligned with B2B SaaS.",
                "investors": [
                    {
                        "firm_name": "Aurora Seed Ventures",
                        "investor_type": "Seed VC",
                        "public_website": "https://aurora-ventures.example.com/thesis",
                        "sector_focus": ["B2B SaaS", "Compliance"],
                        "stage_focus": ["pre_seed", "seed"],
                        "geography_focus": ["Europe", "France"],
                        "fit_rationale": "Documented thesis targets European B2B workflow software at seed.",
                        "verification_gaps": ["2026 fund deployment pace not confirmed from thesis page."],
                        "cited_urls": ["https://aurora-ventures.example.com/thesis"],
                        "confidence_score": 0.8,
                        "evidence_status": "partially_verified",
                    }
                ],
                "unknowns": ["Current check size band unconfirmed."],
            }
            return response_model.model_validate(payload), usage

        if name == "_SynthesisDraft":
            payload = {
                "executive_summary": "Founder-approved strategy prioritizing human-reviewed compliance workflows.",
                "market_synthesis": "Validated audit overhead signals strong buyer pain; sizing remains an assumption.",
                "competitor_synthesis": "Incumbent starter pricing exists at $199/mo, creating an agile mid-market opening.",
                "risks": [
                    {
                        "title": "Unverified willingness-to-pay pricing",
                        "severity": "medium",
                        "evidence_basis": "No verified buyer pricing commitment in retrieved public sources.",
                        "mitigation": "Run 10 structured pricing interviews prior to full build.",
                    }
                ],
                "key_assumptions": ["Mid-market procurement managers will adopt AI-assisted review workflows."],
                "validation_experiments": [
                    {
                        "hypothesis": "Procurement leads save >3 hours/week on vendor evidence checks.",
                        "experiment_design": "Run concierge pilot with 3 qualified regional operators.",
                        "success_metric": "2 of 3 pilot teams convert to paid letter of intent.",
                        "timeframe": "Week 1-2",
                    }
                ],
                "action_plan_30_days": [
                    {
                        "week": "Week 1",
                        "focus_area": "Discovery Outreach",
                        "action": "Founder manually sends approved outreach drafts to top qualified organizations.",
                        "owner_decision_note": "Founder reviews and sends manually.",
                    },
                    {
                        "week": "Week 2",
                        "focus_area": "Problem Interviews",
                        "action": "Validate pain severity and current compliance spend.",
                        "owner_decision_note": "Record interview evidence.",
                    },
                ],
            }
            return response_model.model_validate(payload), usage

        raise ValueError(f"Unexpected schema {name}")


@pytest.fixture
def sample_venture() -> VentureInput:
    return VentureInput(
        name="AuditFlow",
        idea="AI-assisted supplier compliance verification workspace with mandatory human sign-off for SMBs.",
        industry="B2B Compliance SaaS",
        geography="France",
        target_customers="Mid-market logistics and procurement teams",
        business_stage="mvp",
        budget="Bootstrapped / $5k",
    )


@pytest.fixture
def test_settings() -> Settings:
    return Settings(
        environment="development",
        llm_provider="gemini",
        gemini_api_key="test-gemini-placeholder",
        tavily_api_key="test-tavily-placeholder",
        database_url="",
        frontend_origin="http://localhost:3000",
        rate_limit_research_per_minute=20,
    )

"""Agent 2: Competitor Intelligence — publicly documented competitors, pricing, positioning, and differentiation."""

import time

from pydantic import BaseModel, Field

from app.agents.base import (
    build_source_context,
    ground_sources_and_status,
    run_search_queries,
    sanitize_search_query,
)
from app.providers.llm import LLMProvider
from app.providers.search import WebSearchProvider
from app.schemas.research import AgentResult, EvidenceStatus, ResearchFinding
from app.schemas.venture import VentureInput


class _CompetitorDraftItem(BaseModel):
    competitor_name: str = Field(..., min_length=2, max_length=160)
    positioning: str = Field(..., min_length=10, max_length=1200)
    pricing_documented: str = Field(
        default="Not publicly documented in retrieved sources",
        max_length=400,
    )
    differentiation_opportunity: str = Field(..., min_length=5, max_length=800)
    cited_urls: list[str] = Field(default_factory=list)
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    evidence_status: EvidenceStatus = "partially_verified"
    assumptions: list[str] = Field(default_factory=list)
    rationale: str = Field(..., max_length=800)


class _CompetitorDraft(BaseModel):
    summary: str = Field(..., max_length=1800)
    competitors: list[_CompetitorDraftItem] = Field(default_factory=list, max_length=6)
    unknowns: list[str] = Field(default_factory=list)


_SYSTEM_PROMPT = """You are FOUNDR's Competitor Intelligence Agent.
Identify real competitors from ONLY the retrieved public web sources.

STRICT EVIDENCE RULES:
1. Cite ONLY exact URLs from the RETRIEVED SOURCES block. Never invent competitors, URLs, features, or prices.
2. NEVER invent pricing. If pricing is absent from retrieved sources, set `pricing_documented` to "Not publicly documented in retrieved sources".
3. Focus on verifiable positioning, publicly documented product capabilities, and grounded differentiation opportunities.
4. Surface missing pricing or feature verification gaps in `assumptions` and `unknowns`."""


async def run_competitor_agent(
    venture: VentureInput,
    *,
    llm: LLMProvider,
    search: WebSearchProvider,
    revision_feedback: str = "",
) -> AgentResult:
    """Execute Competitor Intelligence research and return structured comparison findings."""
    started = time.perf_counter()
    feedback_clause = f" {revision_feedback[:120]}" if revision_feedback else ""
    queries = [
        sanitize_search_query(f"competitors alternatives {venture.industry} software for {venture.target_customers}{feedback_clause}"),
        sanitize_search_query(f"{venture.industry} platforms pricing features {venture.geography}{feedback_clause}"),
        sanitize_search_query(f"top startups {venture.industry} {venture.geography} comparison"),
    ]

    sources = await run_search_queries(search, queries, max_results=4)
    if not sources:
        duration_ms = int((time.perf_counter() - started) * 1000)
        return AgentResult(
            agent_type="competitor",
            status="completed",
            summary="No matching public competitor web sources were retrieved; no competitors were invented.",
            findings=[],
            unknowns=[
                "Live web search returned zero public results for competitor queries; refine category terms or request revision."
            ],
            queries_executed=queries,
            raw_source_count=0,
            model_used=llm.model_name,
            provider_used=llm.provider_name,
            token_estimate=0,
            duration_ms=duration_ms,
        )

    source_context = build_source_context(sources)

    user_prompt = (
        f"VENTURE PROFILE:\n"
        f"- Name: {venture.name}\n"
        f"- Idea: {venture.idea}\n"
        f"- Industry: {venture.industry}\n"
        f"- Geography: {venture.geography}\n"
        f"- Target Customers: {venture.target_customers}\n"
        + (f"- Founder Revision Request: {revision_feedback}\n" if revision_feedback else "")
        + f"\nRETRIEVED SOURCES ({len(sources)} total):\n{source_context}\n\n"
        "Identify 3 to 5 publicly documented competitors, compare their positioning and documented pricing, "
        "and explain concrete differentiation opportunities."
    )

    draft, usage = await llm.generate_structured(
        system_prompt=_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        response_model=_CompetitorDraft,
    )

    findings: list[ResearchFinding] = []
    for comp in draft.competitors:
        combined_summary = (
            f"Positioning: {comp.positioning} "
            f"Documented Pricing: {comp.pricing_documented}. "
            f"Differentiation Opportunity: {comp.differentiation_opportunity}"
        )
        verified_refs, status, confidence, assumptions = ground_sources_and_status(
            cited_urls=comp.cited_urls,
            allowed_sources=sources,
            proposed_status=comp.evidence_status,
            proposed_confidence=comp.confidence_score,
            assumptions=comp.assumptions,
            summary_text=combined_summary,
        )
        findings.append(
            ResearchFinding(
                agent_type="competitor",
                title=comp.competitor_name,
                summary=combined_summary,
                sources=verified_refs,
                confidence_score=confidence,
                evidence_status=status,
                assumptions=assumptions,
                rationale=comp.rationale,
                metadata={
                    "competitor_name": comp.competitor_name,
                    "pricing": comp.pricing_documented,
                    "differentiation": comp.differentiation_opportunity,
                },
            )
        )

    duration_ms = int((time.perf_counter() - started) * 1000)
    return AgentResult(
        agent_type="competitor",
        status="completed",
        summary=draft.summary,
        findings=findings,
        unknowns=draft.unknowns,
        queries_executed=queries,
        raw_source_count=len(sources),
        model_used=usage.model,
        provider_used=usage.provider,
        token_estimate=usage.total_tokens,
        duration_ms=duration_ms,
    )

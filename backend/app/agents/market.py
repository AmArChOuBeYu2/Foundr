"""Agent 1: Market Intelligence — trends, pain points, opportunities, and explicit unknowns."""

import time
from typing import Literal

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


class _MarketDraftFinding(BaseModel):
    category: Literal["trend", "pain_point", "opportunity", "industry_context"]
    title: str = Field(..., min_length=3, max_length=240)
    summary: str = Field(..., min_length=10, max_length=2200)
    cited_urls: list[str] = Field(default_factory=list)
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    evidence_status: EvidenceStatus = "partially_verified"
    assumptions: list[str] = Field(default_factory=list)
    rationale: str = Field(..., max_length=800)


class _MarketDraft(BaseModel):
    summary: str = Field(..., max_length=1800)
    findings: list[_MarketDraftFinding] = Field(default_factory=list, max_length=6)
    unknowns: list[str] = Field(default_factory=list)


_SYSTEM_PROMPT = """You are FOUNDR's Market Intelligence Agent.
Analyze ONLY the live retrieved web sources provided in the prompt.

STRICT EVIDENCE RULES:
1. Cite ONLY exact URLs present in the RETRIEVED SOURCES block. Never invent URLs, statistics, or dates.
2. NEVER invent TAM, SAM, or SOM numbers. If market sizing is not explicitly stated in a retrieved source, record it in `unknowns` and explain what must be validated.
3. Clearly label estimates, assumptions, and gaps in `assumptions` and `unknowns`.
4. Provide concise evidence-grounded `rationale` (do not emit internal reasoning traces).
5. Focus on market trends, buyer pain points, adoption barriers, and industry context for the specified geography and stage."""


async def run_market_agent(
    venture: VentureInput,
    *,
    llm: LLMProvider,
    search: WebSearchProvider,
    revision_feedback: str = "",
) -> AgentResult:
    """Execute Market Intelligence research and return citation-verified findings."""
    started = time.perf_counter()
    feedback_clause = f" {revision_feedback[:120]}" if revision_feedback else ""
    queries = [
        sanitize_search_query(f"{venture.industry} market trends challenges {venture.geography} 2025 2026{feedback_clause}"),
        sanitize_search_query(f"{venture.target_customers} pain points software adoption {venture.industry}"),
        sanitize_search_query(f"{venture.industry} industry outlook regulation demand {venture.geography}{feedback_clause}"),
    ]

    sources = await run_search_queries(search, queries, max_results=4)
    if not sources:
        duration_ms = int((time.perf_counter() - started) * 1000)
        return AgentResult(
            agent_type="market",
            status="completed",
            summary="No matching public market web sources were retrieved for these search queries.",
            findings=[],
            unknowns=[
                "Live web search returned zero public results for the specified industry/geography queries; broaden terms or request revision."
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
        f"- Stage: {venture.business_stage}\n"
        f"- Budget: {venture.budget}\n"
        + (f"- Founder Revision Request: {revision_feedback}\n" if revision_feedback else "")
        + f"\nRETRIEVED SOURCES ({len(sources)} total):\n{source_context}\n\n"
        "Produce 3 to 5 distinct market intelligence findings covering trends, customer pain points, "
        "opportunities, and industry context, plus explicit unknowns."
    )

    draft, usage = await llm.generate_structured(
        system_prompt=_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        response_model=_MarketDraft,
    )

    findings: list[ResearchFinding] = []
    for item in draft.findings:
        verified_refs, status, confidence, assumptions = ground_sources_and_status(
            cited_urls=item.cited_urls,
            allowed_sources=sources,
            proposed_status=item.evidence_status,
            proposed_confidence=item.confidence_score,
            assumptions=item.assumptions,
            summary_text=item.summary,
        )
        findings.append(
            ResearchFinding(
                agent_type="market",
                title=item.title,
                summary=item.summary,
                sources=verified_refs,
                confidence_score=confidence,
                evidence_status=status,
                assumptions=assumptions,
                rationale=item.rationale,
                metadata={"category": item.category},
            )
        )

    duration_ms = int((time.perf_counter() - started) * 1000)
    return AgentResult(
        agent_type="market",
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

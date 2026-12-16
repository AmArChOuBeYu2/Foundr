"""Agent 4: Investor Intelligence — publicly listed investors, stage/sector/geography alignment, verified vs uncertain gaps."""

import time

from pydantic import BaseModel, Field

from app.agents.base import (
    build_source_context,
    ground_public_website,
    ground_sources_and_status,
    run_search_queries,
    sanitize_search_query,
)
from app.providers.llm import LLMProvider
from app.providers.search import WebSearchProvider
from app.schemas.research import (
    AgentResult,
    EvidenceStatus,
    InvestorRecord,
    ResearchFinding,
)
from app.schemas.venture import VentureInput


class _InvestorDraftItem(BaseModel):
    firm_name: str = Field(..., min_length=2, max_length=200)
    investor_type: str = Field(default="Venture Capital", max_length=100)
    public_website: str | None = Field(default=None, max_length=500)
    sector_focus: list[str] = Field(default_factory=list)
    stage_focus: list[str] = Field(default_factory=list)
    geography_focus: list[str] = Field(default_factory=list)
    fit_rationale: str = Field(..., min_length=5, max_length=1000)
    verification_gaps: list[str] = Field(default_factory=list)
    cited_urls: list[str] = Field(default_factory=list)
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    evidence_status: EvidenceStatus = "partially_verified"


class _InvestorDraft(BaseModel):
    summary: str = Field(..., max_length=1800)
    investors: list[_InvestorDraftItem] = Field(default_factory=list, max_length=6)
    unknowns: list[str] = Field(default_factory=list)


_SYSTEM_PROMPT = """You are FOUNDR's Investor Intelligence Agent.
Identify publicly listed venture capital firms, angel networks, or accelerators from ONLY the retrieved web sources.

STRICT EVIDENCE RULES:
1. Cite ONLY exact URLs from the RETRIEVED SOURCES block. Never invent fund names, check sizes, or partner emails.
2. Compare publicly documented sector focus, stage focus, and geography against the founder's venture profile.
3. Explicitly distinguish verified public thesis details from uncertain matches inside `verification_gaps` (e.g., "Active deployment status or check size not confirmed in retrieved pages").
4. Never fabricate warm introductions or private contact information."""


async def run_investor_agent(
    venture: VentureInput,
    *,
    llm: LLMProvider,
    search: WebSearchProvider,
    revision_feedback: str = "",
) -> AgentResult:
    """Execute Investor Intelligence research and return alignment-scored investor records."""
    started = time.perf_counter()
    stage_label = venture.business_stage.replace("_", " ")
    feedback_clause = f" {revision_feedback[:120]}" if revision_feedback else ""
    queries = [
        sanitize_search_query(f"{stage_label} venture capital investors {venture.industry} {venture.geography}{feedback_clause}"),
        sanitize_search_query(f"seed funds accelerators {venture.industry} {venture.geography} thesis portfolio{feedback_clause}"),
    ]

    sources = await run_search_queries(search, queries, max_results=5)
    if not sources:
        duration_ms = int((time.perf_counter() - started) * 1000)
        return AgentResult(
            agent_type="investor",
            status="completed",
            summary="No matching public investor web sources were retrieved; no investors were invented.",
            findings=[],
            investors=[],
            unknowns=[
                "Live web search returned zero public investor sources; adjust geography/stage keywords or request revision."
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
        f"- Stage: {venture.business_stage}\n"
        f"- Budget / Capital Context: {venture.budget}\n"
        + (f"- Founder Revision Request: {revision_feedback}\n" if revision_feedback else "")
        + f"\nRETRIEVED SOURCES ({len(sources)} total):\n{source_context}\n\n"
        "Identify 3 to 5 publicly listed investors or funds, compare sector/stage/geography focus, "
        "explain why each might fit, and clearly separate verified facts from uncertain matches."
    )

    draft, usage = await llm.generate_structured(
        system_prompt=_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        response_model=_InvestorDraft,
    )

    investors: list[InvestorRecord] = []
    findings: list[ResearchFinding] = []
    for item in draft.investors:
        verified_refs, status, confidence, assumptions = ground_sources_and_status(
            cited_urls=item.cited_urls,
            allowed_sources=sources,
            proposed_status=item.evidence_status,
            proposed_confidence=item.confidence_score,
            assumptions=item.verification_gaps,
            summary_text=item.fit_rationale,
        )
        website = ground_public_website(item.public_website, verified_refs, sources)

        inv = InvestorRecord(
            firm_name=item.firm_name,
            investor_type=item.investor_type,
            public_website=website,
            sector_focus=item.sector_focus,
            stage_focus=item.stage_focus,
            geography_focus=item.geography_focus,
            fit_rationale=item.fit_rationale,
            verification_gaps=assumptions,
            confidence_score=confidence,
            evidence_status=status,
            sources=verified_refs,
        )
        investors.append(inv)
        findings.append(
            ResearchFinding(
                id=inv.id,
                agent_type="investor",
                title=f"Investor: {inv.firm_name} ({inv.investor_type})",
                summary=inv.fit_rationale,
                sources=verified_refs,
                confidence_score=confidence,
                evidence_status=status,
                assumptions=assumptions,
                rationale=(
                    f"Sectors: {', '.join(inv.sector_focus) or 'Unspecified'} | "
                    f"Stages: {', '.join(inv.stage_focus) or 'Unspecified'} | "
                    f"Geographies: {', '.join(inv.geography_focus) or 'Unspecified'}"
                ),
                metadata={"firm_name": inv.firm_name, "investor_type": inv.investor_type},
            )
        )

    duration_ms = int((time.perf_counter() - started) * 1000)
    return AgentResult(
        agent_type="investor",
        status="completed",
        summary=draft.summary,
        findings=findings,
        investors=investors,
        unknowns=draft.unknowns,
        queries_executed=queries,
        raw_source_count=len(sources),
        model_used=usage.model,
        provider_used=usage.provider,
        token_estimate=usage.total_tokens,
        duration_ms=duration_ms,
    )

"""Agent 3: Lead Discovery — publicly listed customer organizations, transparent scoring, draft outreach only."""

import time

from pydantic import BaseModel, Field

from app.agents.base import (
    build_source_context,
    ground_public_website,
    ground_sources_and_status,
    run_search_queries,
    sanitize_search_query,
)
from app.core.security import strip_private_contacts
from app.providers.llm import LLMProvider
from app.providers.search import WebSearchProvider
from app.schemas.research import (
    AgentResult,
    EvidenceStatus,
    LeadRecord,
    QualificationCriterion,
    ResearchFinding,
)
from app.schemas.venture import VentureInput


class _LeadDraftCriterion(BaseModel):
    criterion: str = Field(..., max_length=240)
    score: int = Field(..., ge=0, le=25)
    rationale: str = Field(..., max_length=400)


class _LeadDraftItem(BaseModel):
    organization_name: str = Field(..., min_length=2, max_length=200)
    public_website: str | None = Field(default=None, max_length=500)
    industry_fit: str = Field(..., max_length=400)
    geography: str = Field(default="Unspecified", max_length=120)
    qualification_breakdown: list[_LeadDraftCriterion] = Field(default_factory=list, max_length=6)
    cited_urls: list[str] = Field(default_factory=list)
    confidence_score: float = Field(..., ge=0.0, le=1.0)
    evidence_status: EvidenceStatus = "partially_verified"
    assumptions: list[str] = Field(default_factory=list)
    outreach_draft: str = Field(..., max_length=1600)


class _LeadDraft(BaseModel):
    summary: str = Field(..., max_length=1800)
    leads: list[_LeadDraftItem] = Field(default_factory=list, max_length=6)
    unknowns: list[str] = Field(default_factory=list)


_SYSTEM_PROMPT = """You are FOUNDR's Lead Discovery Agent.
Identify publicly listed businesses or potential customer organizations from ONLY the retrieved web sources.

STRICT SAFETY & EVIDENCE RULES:
1. NEVER invent email addresses, personal names, phone numbers, or private contact details.
2. Only list organizations that actually appear in the RETRIEVED SOURCES block, citing their exact retrieved URLs.
3. Score each organization transparently (0-25 per criterion) against the founder's qualification criteria.
4. Generate a concise, polite `outreach_draft` addressed generically (e.g., "Hello [Team / Organization Name],") without email addresses or phone numbers. Outreach is a draft for human review ONLY and is never sent automatically.
5. Explicitly record assumptions when internal software stack, budget, or buying authority cannot be verified."""


async def run_lead_agent(
    venture: VentureInput,
    *,
    llm: LLMProvider,
    search: WebSearchProvider,
    revision_feedback: str = "",
) -> AgentResult:
    """Execute Lead Discovery research and return transparently qualified organization records."""
    started = time.perf_counter()
    feedback_clause = f" {revision_feedback[:120]}" if revision_feedback else ""
    queries = [
        sanitize_search_query(f"{venture.target_customers} companies organizations {venture.geography} {venture.industry}{feedback_clause}"),
        sanitize_search_query(f"leading {venture.target_customers} directory list {venture.geography}{feedback_clause}"),
    ]

    sources = await run_search_queries(search, queries, max_results=5)
    if not sources:
        duration_ms = int((time.perf_counter() - started) * 1000)
        return AgentResult(
            agent_type="leads",
            status="completed",
            summary="No matching public organization web sources were retrieved; no leads were invented.",
            findings=[],
            leads=[],
            unknowns=[
                "Live web search returned zero public organization sources; adjust target customer terms or request revision."
            ],
            queries_executed=queries,
            raw_source_count=0,
            model_used=llm.model_name,
            provider_used=llm.provider_name,
            token_estimate=0,
            duration_ms=duration_ms,
        )

    source_context = build_source_context(sources)
    criteria_block = "\n".join(f"- {c}" for c in venture.qualification_criteria)

    user_prompt = (
        f"VENTURE PROFILE:\n"
        f"- Name: {venture.name}\n"
        f"- Idea: {venture.idea}\n"
        f"- Industry: {venture.industry}\n"
        f"- Geography: {venture.geography}\n"
        f"- Target Customers: {venture.target_customers}\n"
        f"QUALIFICATION CRITERIA (score each 0-25):\n{criteria_block}\n"
        + (f"\nFounder Revision Request: {revision_feedback}\n" if revision_feedback else "")
        + f"\nRETRIEVED SOURCES ({len(sources)} total):\n{source_context}\n\n"
        "Identify 3 to 5 publicly listed potential customer organizations with transparent qualification scoring, "
        "public source evidence, and draft outreach messages."
    )

    draft, usage = await llm.generate_structured(
        system_prompt=_SYSTEM_PROMPT,
        user_prompt=user_prompt,
        response_model=_LeadDraft,
    )

    leads: list[LeadRecord] = []
    findings: list[ResearchFinding] = []
    for item in draft.leads:
        verified_refs, status, confidence, assumptions = ground_sources_and_status(
            cited_urls=item.cited_urls,
            allowed_sources=sources,
            proposed_status=item.evidence_status,
            proposed_confidence=item.confidence_score,
            assumptions=item.assumptions,
            summary_text=item.industry_fit,
        )

        breakdown = [
            QualificationCriterion(
                criterion=crit.criterion,
                score=crit.score,
                max_score=25,
                rationale=crit.rationale,
            )
            for crit in item.qualification_breakdown
        ]
        if breakdown:
            max_total = 25 * len(breakdown)
            qual_score = round((sum(c.score for c in breakdown) / max_total) * 100)
        else:
            qual_score = round(confidence * 60)

        if status == "unverified":
            qual_score = min(qual_score, 35)
            cap_note = "Qualification score capped at 35/100 because no retrieved URL directly verified this organization."
            if cap_note not in assumptions:
                assumptions.append(cap_note)

        website = ground_public_website(item.public_website, verified_refs, sources)
        clean_draft = strip_private_contacts(item.outreach_draft)
        lead = LeadRecord(
            organization_name=item.organization_name,
            public_website=website,
            industry_fit=item.industry_fit,
            geography=item.geography,
            qualification_score=max(0, min(100, qual_score)),
            qualification_breakdown=breakdown,
            sources=verified_refs,
            evidence_status=status,
            assumptions=assumptions,
            outreach_draft=clean_draft,
        )
        leads.append(lead)
        findings.append(
            ResearchFinding(
                id=lead.id,
                agent_type="leads",
                title=f"Lead: {lead.organization_name} (Score {lead.qualification_score}/100)",
                summary=f"{lead.industry_fit} Geography: {lead.geography}.",
                sources=verified_refs,
                confidence_score=confidence,
                evidence_status=status,
                assumptions=assumptions,
                rationale="; ".join(f"{c.criterion}: {c.score}/25" for c in breakdown) or lead.industry_fit,
                metadata={"organization_name": lead.organization_name, "qualification_score": str(lead.qualification_score)},
            )
        )

    duration_ms = int((time.perf_counter() - started) * 1000)
    return AgentResult(
        agent_type="leads",
        status="completed",
        summary=draft.summary,
        findings=findings,
        leads=leads,
        unknowns=draft.unknowns,
        queries_executed=queries,
        raw_source_count=len(sources),
        model_used=usage.model,
        provider_used=usage.provider,
        token_estimate=usage.total_tokens,
        duration_ms=duration_ms,
    )

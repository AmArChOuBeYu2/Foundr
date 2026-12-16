"""Shared web research, citation grounding, and anti-hallucination guardrails."""

import asyncio
from collections.abc import Iterable
from urllib.parse import urlparse

from app.core.errors import MissingAPIKeyError, QuotaExceededError
from app.core.security import is_safe_http_url
from app.providers.search import WebSearchProvider
from app.schemas.research import EvidenceStatus, SourceReference

_UNCERTAINTY_MARKERS = (
    "uncertain",
    "unverified",
    "not publicly documented",
    "unknown",
    "estimate",
    "estimated",
    "cannot confirm",
    "could not verify",
)


def sanitize_search_query(query: str, *, max_length: int = 320) -> str:
    """Normalize whitespace and cap query length for Tavily free-plan compatibility."""
    return " ".join(query.split()).strip()[:max_length]


def dedupe_sources(sources: Iterable[SourceReference]) -> list[SourceReference]:
    """Deduplicate retrieved sources by normalized URL while preserving order."""
    seen: set[str] = set()
    unique: list[SourceReference] = []
    for src in sources:
        key = src.url.rstrip("/").lower()
        if key not in seen:
            seen.add(key)
            unique.append(src)
    return unique


async def run_search_queries(
    search_provider: WebSearchProvider,
    queries: list[str],
    *,
    max_results: int = 5,
) -> list[SourceReference]:
    """Execute multiple search queries concurrently and return deduplicated sources."""
    cleaned_queries = [sanitize_search_query(q) for q in queries if sanitize_search_query(q)]
    if not cleaned_queries:
        return []
    outcomes = await asyncio.gather(
        *(search_provider.search(q, max_results=max_results) for q in cleaned_queries),
        return_exceptions=True,
    )
    combined: list[SourceReference] = []
    errors: list[Exception] = []
    for outcome in outcomes:
        if isinstance(outcome, BaseException):
            if isinstance(outcome, (MissingAPIKeyError, QuotaExceededError)):
                raise outcome
            if isinstance(outcome, Exception):
                errors.append(outcome)
                continue
            raise outcome
        combined.extend(outcome)
    if not combined and errors:
        raise errors[0]
    return dedupe_sources(combined)


def build_source_context(sources: list[SourceReference]) -> str:
    """Format retrieved sources as numbered evidence blocks for grounded LLM synthesis."""
    if not sources:
        return "NO LIVE SOURCES RETRIEVED."
    lines: list[str] = []
    for idx, src in enumerate(sources, start=1):
        pub = src.published_date or "Unknown date"
        lines.append(
            f"[{idx}] Title: {src.title}\n"
            f"    URL: {src.url}\n"
            f"    Published: {pub}\n"
            f"    Retrieved: {src.retrieved_at.date().isoformat()}\n"
            f"    Snippet: {src.snippet}"
        )
    return "\n\n".join(lines)


_SHARED_DIRECTORY_HOSTS = frozenset(
    {
        "linkedin.com",
        "crunchbase.com",
        "github.com",
        "medium.com",
        "substack.com",
        "ycombinator.com",
        "bcorporation.net",
        "nvca.org",
        "wikipedia.org",
        "x.com",
        "twitter.com",
        "facebook.com",
        "instagram.com",
        "youtube.com",
        "pitchbook.com",
        "dealroom.co",
        "angellist.com",
        "wellfound.com",
        "g2.com",
        "capterra.com",
    }
)


def _is_shared_directory_host(host: str) -> bool:
    return any(host == shared or host.endswith(f".{shared}") for shared in _SHARED_DIRECTORY_HOSTS)


def ground_public_website(
    raw_url: str | None,
    verified_refs: list[SourceReference],
    allowed_sources: list[SourceReference],
) -> str | None:
    """
    Ensure public_website is strictly grounded in retrieved sources rather than fabricated.

    Accepts raw_url only if it matches an exact retrieved URL or points to the root domain
    of a retrieved non-directory company host; otherwise falls back to the first verified citation URL.
    """
    if raw_url and is_safe_http_url(raw_url):
        cleaned = raw_url.strip()
        norm = cleaned.rstrip("/").lower()
        allowed_urls = {src.url.rstrip("/").lower(): src.url for src in allowed_sources}
        if norm in allowed_urls:
            return allowed_urls[norm]
        parsed = urlparse(cleaned)
        raw_host = (parsed.hostname or "").lower().removeprefix("www.")
        is_root_path = parsed.path in {"", "/"} and not parsed.query
        allowed_hosts = {
            (urlparse(src.url).hostname or "").lower().removeprefix("www.")
            for src in allowed_sources
        }
        if raw_host and is_root_path and not _is_shared_directory_host(raw_host) and raw_host in allowed_hosts:
            return cleaned
    if verified_refs:
        return verified_refs[0].url
    return None


def ground_sources_and_status(
    *,
    cited_urls: list[str],
    allowed_sources: list[SourceReference],
    proposed_status: EvidenceStatus,
    proposed_confidence: float,
    assumptions: list[str],
    summary_text: str = "",
) -> tuple[list[SourceReference], EvidenceStatus, float, list[str]]:
    """
    Deterministically enforce citation integrity and uncertainty labeling.

    Any URL not present in allowed_sources is stripped so agents can never invent citations.
    """
    allowed_by_url = {src.url.rstrip("/").lower(): src for src in allowed_sources}
    verified_refs: list[SourceReference] = []
    seen: set[str] = set()
    for raw_url in cited_urls:
        norm = raw_url.strip().rstrip("/").lower()
        if norm in allowed_by_url and norm not in seen:
            seen.add(norm)
            verified_refs.append(allowed_by_url[norm])

    clamped_proposed = max(0.0, min(1.0, float(proposed_confidence)))
    updated_assumptions = list(assumptions)
    lowered_summary = summary_text.lower()
    has_uncertainty_cue = any(marker in lowered_summary for marker in _UNCERTAINTY_MARKERS)

    if len(verified_refs) == 0:
        status: EvidenceStatus = "unverified"
        confidence = min(clamped_proposed, 0.35)
        caveat = "No retrieved public source URL directly verified this claim."
        if caveat not in updated_assumptions:
            updated_assumptions.append(caveat)
    elif len(verified_refs) == 1:
        status = "unverified" if proposed_status == "unverified" else "partially_verified"
        confidence = min(clamped_proposed, 0.72)
        if status == "partially_verified":
            caveat = "Backed by a single retrieved public source; cross-check with a second primary source."
            if caveat not in updated_assumptions:
                updated_assumptions.append(caveat)
    else:
        if proposed_status == "unverified":
            status = "unverified"
            confidence = min(clamped_proposed, 0.45)
        elif proposed_status == "partially_verified" or has_uncertainty_cue:
            status = "partially_verified"
            confidence = min(clamped_proposed, 0.78)
        else:
            status = "verified"
            confidence = min(max(clamped_proposed, 0.65), 0.95)

    return verified_refs, status, round(max(0.0, min(1.0, confidence)), 2), updated_assumptions

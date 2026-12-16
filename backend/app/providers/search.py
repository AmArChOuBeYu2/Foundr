"""Web search provider abstraction with Tavily free-tier integration."""

import asyncio
from abc import ABC, abstractmethod
from datetime import UTC, datetime

from tavily import AsyncTavilyClient

from app.core.config import Settings
from app.core.errors import (
    MissingAPIKeyError,
    ProviderUnavailableError,
    QuotaExceededError,
)
from app.core.logging import redact_secrets
from app.core.security import is_safe_http_url
from app.schemas.research import SourceReference


class WebSearchProvider(ABC):
    """Abstract web search provider returning validated SourceReference entries."""

    provider_name: str = "abstract"

    @abstractmethod
    async def search(self, query: str, *, max_results: int = 5) -> list[SourceReference]:
        """Execute a search query and return normalized, safe web source references."""


class TavilySearchProvider(WebSearchProvider):
    """Tavily Search API implementation for eligible free-tier research."""

    provider_name = "tavily"

    def __init__(self, api_key: str, *, timeout_seconds: float = 30.0) -> None:
        if not api_key:
            raise MissingAPIKeyError("Tavily", "TAVILY_API_KEY")
        self._client = AsyncTavilyClient(api_key=api_key)
        self._timeout_seconds = timeout_seconds

    async def search(self, query: str, *, max_results: int = 5) -> list[SourceReference]:
        """Search live public web pages via Tavily and normalize results into SourceReference."""
        cleaned_query = " ".join(query.split()).strip()[:350]
        if not cleaned_query:
            return []
        try:
            response = await asyncio.wait_for(
                self._client.search(
                    query=cleaned_query,
                    search_depth="basic",
                    max_results=max_results,
                    include_raw_content=False,
                ),
                timeout=self._timeout_seconds,
            )
        except TimeoutError as exc:
            raise ProviderUnavailableError("Tavily", "Web search request timed out.") from exc
        except Exception as exc:
            detail = redact_secrets(str(exc))
            lowered = detail.lower()
            if "429" in lowered or "rate limit" in lowered or "quota" in lowered or "credit" in lowered:
                raise QuotaExceededError("Tavily", detail) from exc
            if "401" in lowered or "403" in lowered or "invalid api key" in lowered or "unauthorized" in lowered:
                raise ProviderUnavailableError("Tavily", "Invalid or unauthorized TAVILY_API_KEY.") from exc
            raise ProviderUnavailableError("Tavily", detail or "Search request failed") from exc

        now = datetime.now(UTC)
        references: list[SourceReference] = []
        raw_results = response.get("results", []) if isinstance(response, dict) else []
        for item in raw_results or []:
            url = (item.get("url") or "").strip()
            if not is_safe_http_url(url):
                continue
            title = (item.get("title") or url).strip()
            snippet = (item.get("content") or "").strip()
            published_date = item.get("published_date")
            references.append(
                SourceReference(
                    url=url,
                    title=title[:300],
                    snippet=snippet[:1200],
                    published_date=str(published_date)[:64] if published_date else None,
                    retrieved_at=now,
                )
            )
        return references


def get_search_provider(settings: Settings) -> WebSearchProvider:
    """Create the configured web search provider."""
    return TavilySearchProvider(
        api_key=settings.tavily_api_key,
        timeout_seconds=min(settings.request_timeout_seconds, 30.0),
    )

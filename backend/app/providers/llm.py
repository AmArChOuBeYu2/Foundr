"""LLM provider abstraction supporting Google Gemini (free tier) and open-weight models."""

import asyncio
import json
import random
import re
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import ClassVar, TypeVar
from weakref import WeakKeyDictionary

import httpx
from google import genai
from google.genai import types
from pydantic import BaseModel, ValidationError

from app.core.config import Settings
from app.core.errors import (
    MissingAPIKeyError,
    ProviderUnavailableError,
    QuotaExceededError,
)
from app.core.logging import configure_logging, redact_secrets

T = TypeVar("T", bound=BaseModel)
logger = configure_logging()

_JSON_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


@dataclass(frozen=True)
class LLMUsage:
    """Token and provider accounting metadata for transparency."""

    provider: str
    model: str
    prompt_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0


class LLMProvider(ABC):
    """Abstract structured LLM provider interface."""

    provider_name: str
    model_name: str

    @abstractmethod
    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
    ) -> tuple[T, LLMUsage]:
        """Generate a validated Pydantic v2 instance from prompts."""


class GeminiProvider(LLMProvider):
    """Google Gemini API provider using verified free-tier models via google-genai."""

    provider_name = "gemini"
    _loop_semaphores: ClassVar[WeakKeyDictionary[asyncio.AbstractEventLoop, asyncio.Semaphore]] = WeakKeyDictionary()

    def __init__(self, *, api_key: str, model: str = "gemini-3.1-flash-lite", timeout_seconds: float = 45.0) -> None:
        if not api_key:
            raise MissingAPIKeyError("Google Gemini", "GEMINI_API_KEY")
        self.model_name = model
        self._timeout_seconds = timeout_seconds
        self._client = genai.Client(api_key=api_key)

    @classmethod
    def _get_semaphore(cls) -> asyncio.Semaphore:
        loop = asyncio.get_running_loop()
        sem = cls._loop_semaphores.get(loop)
        if sem is None:
            sem = asyncio.Semaphore(2)
            cls._loop_semaphores[loop] = sem
        return sem

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
    ) -> tuple[T, LLMUsage]:
        config = types.GenerateContentConfig(
            system_instruction=system_prompt,
            temperature=0.2,
            response_mime_type="application/json",
            response_schema=response_model,
        )
        last_error: Exception | None = None
        for attempt in range(4):
            try:
                async with self._get_semaphore():
                    response = await asyncio.wait_for(
                        self._client.aio.models.generate_content(
                            model=self.model_name,
                            contents=user_prompt,
                            config=config,
                        ),
                        timeout=self._timeout_seconds,
                    )
                parsed = self._parse_response(response, response_model)
                usage_meta = getattr(response, "usage_metadata", None)
                usage = LLMUsage(
                    provider=self.provider_name,
                    model=self.model_name,
                    prompt_tokens=int(getattr(usage_meta, "prompt_token_count", 0) or 0),
                    output_tokens=int(getattr(usage_meta, "candidates_token_count", 0) or 0),
                    total_tokens=int(getattr(usage_meta, "total_token_count", 0) or 0),
                )
                return parsed, usage
            except Exception as exc:
                last_error = exc
                detail = redact_secrets(str(exc))
                lowered = detail.lower()
                if "429" in lowered or "resource_exhausted" in lowered or "quota" in lowered:
                    if attempt < 2:
                        await asyncio.sleep(1.5 * (attempt + 1))
                        continue
                    raise QuotaExceededError("Google Gemini", detail) from exc
                if "401" in lowered or "403" in lowered or "api_key_invalid" in lowered or "api key not valid" in lowered:
                    raise ProviderUnavailableError("Google Gemini", "Invalid or unauthorized GEMINI_API_KEY.") from exc
                if "404" in lowered and ("not_found" in lowered or "not found" in lowered):
                    raise ProviderUnavailableError(
                        "Google Gemini",
                        f"Model '{self.model_name}' was not found or is unavailable for this API key. Check GEMINI_MODEL in backend/.env.",
                    ) from exc
                if isinstance(exc, (ValueError, ValidationError)) and attempt < 1:
                    await asyncio.sleep(0.5)
                    continue
                if ("503" in lowered or "unavailable" in lowered or "timeout" in lowered or isinstance(exc, TimeoutError)) and attempt < 3:
                    await asyncio.sleep(1.5 * (attempt + 1) + random.uniform(0.2, 0.9))
                    continue
                raise ProviderUnavailableError("Google Gemini", detail or "Generation failed") from exc

        raise ProviderUnavailableError("Google Gemini", redact_secrets(str(last_error or "Unknown error")))

    @staticmethod
    def _parse_response(response: object, response_model: type[T]) -> T:
        parsed = getattr(response, "parsed", None)
        if isinstance(parsed, response_model):
            return parsed
        if isinstance(parsed, BaseModel):
            return response_model.model_validate(parsed.model_dump())
        text = getattr(response, "text", None) or ""
        cleaned = _JSON_FENCE_RE.sub("", text.strip())
        if not cleaned:
            raise ValueError("Empty JSON response returned by Gemini")
        return response_model.model_validate_json(cleaned)


class OpenWeightProvider(LLMProvider):
    """Open-weight model provider via OpenAI-compatible endpoints (e.g., Ollama, vLLM, TGI)."""

    provider_name = "open_weight"

    def __init__(
        self,
        *,
        base_url: str,
        model: str,
        api_key: str = "ollama",
        timeout_seconds: float = 60.0,
    ) -> None:
        if not base_url or not model:
            raise MissingAPIKeyError("Open-Weight LLM", "OPEN_WEIGHT_BASE_URL / OPEN_WEIGHT_MODEL")
        self.base_url = base_url.rstrip("/")
        self.model_name = model
        self._api_key = api_key or "ollama"
        self._timeout_seconds = timeout_seconds

    async def generate_structured(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        response_model: type[T],
    ) -> tuple[T, LLMUsage]:
        schema_json = json.dumps(response_model.model_json_schema(), indent=2)
        strict_system = (
            f"{system_prompt}\n\n"
            "Return ONLY valid JSON conforming strictly to this JSON Schema. Do not wrap in prose.\n"
            f"JSON Schema:\n{schema_json}"
        )
        payload = {
            "model": self.model_name,
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": strict_system},
                {"role": "user", "content": user_prompt},
            ],
        }
        headers = {"Authorization": f"Bearer {self._api_key}", "Content-Type": "application/json"}
        try:
            async with httpx.AsyncClient(timeout=self._timeout_seconds) as client:
                resp = await client.post(f"{self.base_url}/chat/completions", json=payload, headers=headers)
        except Exception as exc:
            raise ProviderUnavailableError("Open-Weight LLM", redact_secrets(str(exc))) from exc

        if resp.status_code == 429:
            raise QuotaExceededError("Open-Weight LLM", redact_secrets(resp.text[:200]))
        if resp.status_code >= 400:
            raise ProviderUnavailableError(
                "Open-Weight LLM",
                f"HTTP {resp.status_code}: {redact_secrets(resp.text[:300])}",
            )

        try:
            data = resp.json()
            content = data["choices"][0]["message"]["content"]
            if not isinstance(content, str):
                raise TypeError("Model response message content is missing or non-text")
            cleaned = _JSON_FENCE_RE.sub("", content.strip())
            parsed = response_model.model_validate_json(cleaned)
        except (AttributeError, KeyError, IndexError, ValidationError, ValueError, TypeError) as exc:
            raise ProviderUnavailableError(
                "Open-Weight LLM",
                f"Model returned invalid structured JSON: {redact_secrets(str(exc))}",
            ) from exc

        usage_obj = data.get("usage") or {}
        usage = LLMUsage(
            provider=self.provider_name,
            model=self.model_name,
            prompt_tokens=int(usage_obj.get("prompt_tokens", 0) or 0),
            output_tokens=int(usage_obj.get("completion_tokens", 0) or 0),
            total_tokens=int(usage_obj.get("total_tokens", 0) or 0),
        )
        return parsed, usage


def get_llm_provider(settings: Settings) -> LLMProvider:
    """Factory returning the configured free-tier or open-weight LLM provider (never paid fallback)."""
    if settings.llm_provider == "open_weight":
        return OpenWeightProvider(
            base_url=settings.open_weight_base_url,
            model=settings.open_weight_model,
            api_key=settings.open_weight_api_key,
            timeout_seconds=settings.request_timeout_seconds,
        )
    return GeminiProvider(
        api_key=settings.gemini_api_key,
        model=settings.gemini_model,
        timeout_seconds=settings.request_timeout_seconds,
    )

"""Tests for missing API keys, quota errors, provider switching, and secret redaction."""

import logging
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.errors import MissingAPIKeyError, ProviderUnavailableError, QuotaExceededError
from app.core.logging import SecretRedactingFilter, redact_secrets
from app.main import create_app
from app.providers.llm import GeminiProvider, OpenWeightProvider, get_llm_provider
from app.providers.search import TavilySearchProvider, get_search_provider
from app.schemas.research import SourceReference
from tests.conftest import FakeLLMProvider, FakeSearchProvider


def test_missing_api_keys_raise_explicit_errors():
    cfg = Settings(gemini_api_key="your-gemini-api-key", tavily_api_key="")
    with pytest.raises(MissingAPIKeyError) as gemini_exc:
        get_llm_provider(cfg)
    assert gemini_exc.value.code == "MISSING_API_KEY"
    assert gemini_exc.value.status_code == 503

    with pytest.raises(MissingAPIKeyError) as tavily_exc:
        get_search_provider(cfg)
    assert tavily_exc.value.code == "MISSING_API_KEY"


def test_placeholder_database_url_rejected_safely():
    cfg = Settings(
        database_url="postgresql://postgres:[YOUR-DATABASE-PASSWORD]@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"
    )
    assert cfg.database_url == ""
    assert cfg.use_postgres is False

    cfg2 = Settings(database_url="postgresql://postgres:your-db-password@db.your-project-ref.supabase.co:5432/postgres")
    assert cfg2.database_url == ""
    assert cfg2.use_postgres is False


def test_open_weight_provider_selected_without_paid_fallback():
    cfg = Settings(
        llm_provider="open_weight",
        open_weight_base_url="http://localhost:11434/v1",
        open_weight_model="llama3.1:8b",
        gemini_api_key="",
    )
    provider = get_llm_provider(cfg)
    assert isinstance(provider, OpenWeightProvider)
    assert provider.provider_name == "open_weight"
    assert provider.model_name == "llama3.1:8b"


@pytest.mark.asyncio
async def test_quota_error_propagates_cleanly_without_fallback(monkeypatch):
    provider = GeminiProvider(api_key="AIzaSyDummySecretValueForTesting123456", model="gemini-3.5-flash-lite")

    async def fake_generate(*args, **kwargs):
        raise RuntimeError("429 RESOURCE_EXHAUSTED quota exceeded for key AIzaSyDummySecretValueForTesting123456")

    monkeypatch.setattr(provider._client.aio.models, "generate_content", fake_generate)

    with pytest.raises(QuotaExceededError) as exc_info:
        await provider.generate_structured(
            system_prompt="test",
            user_prompt="test",
            response_model=SourceReference,
        )
    assert exc_info.value.code == "QUOTA_EXCEEDED"
    assert "AIzaSyDummySecretValueForTesting123456" not in exc_info.value.message


@pytest.mark.asyncio
async def test_gemini_handles_404_and_retries_invalid_json_once(monkeypatch):
    provider = GeminiProvider(api_key="AQ.Ab8DummyTestKeyValue1234567890", model="gemini-missing-test")

    async def fail_404(*args, **kwargs):
        raise RuntimeError("404 Model models/gemini-missing-test is not found")

    monkeypatch.setattr(provider._client.aio.models, "generate_content", fail_404)
    with pytest.raises(ProviderUnavailableError) as exc_404:
        await provider.generate_structured(system_prompt="s", user_prompt="u", response_model=SourceReference)
    assert "GEMINI_MODEL" in exc_404.value.message

    attempts = {"count": 0}

    async def flaky_json(*args, **kwargs):
        attempts["count"] += 1
        if attempts["count"] == 1:
            return SimpleNamespace(text="not valid json", parsed=None)
        return SimpleNamespace(
            text='{"url": "https://example.com/ok", "title": "Recovered"}',
            parsed=None,
            usage_metadata=None,
        )

    monkeypatch.setattr(provider._client.aio.models, "generate_content", flaky_json)
    parsed, _usage = await provider.generate_structured(system_prompt="s", user_prompt="u", response_model=SourceReference)
    assert attempts["count"] == 2
    assert parsed.title == "Recovered"


@pytest.mark.asyncio
async def test_open_weight_provider_handles_non_json_response_cleanly(monkeypatch):
    provider = OpenWeightProvider(base_url="http://localhost:11434/v1", model="llama3.1:8b")

    class _FakeResp:
        status_code = 200
        text = "<html>bad gateway</html>"

        def json(self):
            raise ValueError("Invalid JSON")

    async def fake_post(self, url, json=None, headers=None):
        return _FakeResp()

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)
    with pytest.raises(ProviderUnavailableError) as exc_info:
        await provider.generate_structured(system_prompt="s", user_prompt="u", response_model=SourceReference)
    assert "invalid structured JSON" in exc_info.value.message

    class _NullContentResp:
        status_code = 200
        text = "{}"

        def json(self):
            return {"choices": [{"message": {"content": None}}]}

    async def fake_null_post(self, url, json=None, headers=None):
        return _NullContentResp()

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_null_post)
    with pytest.raises(ProviderUnavailableError) as null_exc:
        await provider.generate_structured(system_prompt="s", user_prompt="u", response_model=SourceReference)
    assert "invalid structured JSON" in null_exc.value.message


@pytest.mark.asyncio
async def test_tavily_quota_and_timeout_propagate_cleanly(monkeypatch):
    search = TavilySearchProvider(api_key="tvly-secret-test-key-9999", timeout_seconds=1.0)

    async def fake_search(*args, **kwargs):
        raise RuntimeError("429 rate limit exceeded for tvly-secret-test-key-9999")

    monkeypatch.setattr(search._client, "search", fake_search)

    with pytest.raises(QuotaExceededError) as exc_info:
        await search.search("test query")
    assert "tvly-secret-test-key-9999" not in exc_info.value.message

    async def timeout_search(*args, **kwargs):
        raise TimeoutError("timed out")

    monkeypatch.setattr(search._client, "search", timeout_search)
    with pytest.raises(ProviderUnavailableError) as timeout_exc:
        await search.search("test query")
    assert "timed out" in timeout_exc.value.message


def test_secret_redaction_strips_keys_and_dsns():
    msg = (
        "Failed calling https://api with AIzaSyAbCdEfGhIjKlMnOpQrStUvWxYz123 "
        "and AQ.Ab8R_test_key_12345678901234567890 and tvly-abc1234567890 and postgresql://user:pass@host/db"
    )
    redacted = redact_secrets(msg)
    assert "AIzaSy" not in redacted
    assert "AQ.Ab8R" not in redacted
    assert "tvly-abc" not in redacted
    assert "postgresql://" not in redacted
    assert "[REDACTED]" in redacted

    record = logging.LogRecord("foundr", logging.ERROR, "", 1, msg, (), None)
    assert SecretRedactingFilter().filter(record) is True
    assert "AIzaSy" not in record.msg
    assert "AQ.Ab8R" not in record.msg


def test_security_headers_present_on_api_responses(test_settings):
    app = create_app(
        settings=test_settings,
        llm_factory=lambda: FakeLLMProvider(),
        search_factory=lambda: FakeSearchProvider(),
    )
    with TestClient(app) as client:
        for path in ("/health", "/healthz"):
            resp = client.get(path)
            assert resp.status_code == 200
            assert resp.headers.get("X-Content-Type-Options") == "nosniff"
            assert resp.headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
            assert resp.headers.get("X-Request-ID")


def test_cors_allows_deployed_vercel_origin_and_normalizes_config(test_settings):
    normalized_cfg = test_settings.model_copy(
        update={"frontend_origin": ' "https://foundr-gules.vercel.app/", http://localhost:3000 '}
    )
    assert normalized_cfg.allowed_origins == [
        "https://foundr-gules.vercel.app",
        "http://localhost:3000",
    ]
    assert "https://foundr-gules.vercel.app" in Settings(_env_file=None).allowed_origins

    app = create_app(
        settings=normalized_cfg,
        llm_factory=lambda: FakeLLMProvider(),
        search_factory=lambda: FakeSearchProvider(),
    )
    with TestClient(app) as client:
        preflight = client.options(
            "/health",
            headers={
                "Origin": "https://foundr-gules.vercel.app",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "Content-Type",
            },
        )
        assert preflight.status_code == 200
        assert preflight.headers.get("access-control-allow-origin") == "https://foundr-gules.vercel.app"

        disallowed = client.options(
            "/health",
            headers={
                "Origin": "https://untrusted.example.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert disallowed.status_code == 400
        assert disallowed.headers.get("access-control-allow-origin") is None


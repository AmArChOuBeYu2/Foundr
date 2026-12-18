"""End-to-end FastAPI API integration tests covering all required endpoints and edge cases."""

import time

from fastapi.testclient import TestClient

from app.main import create_app
from tests.conftest import FakeLLMProvider, FakeSearchProvider


def _poll_until_settled(client: TestClient, research_id: str) -> dict:
    for _ in range(50):
        data = client.get(f"/api/v1/research/{research_id}").json()
        if data["status"] not in {"pending", "running"}:
            return data
        time.sleep(0.02)
    return client.get(f"/api/v1/research/{research_id}").json()


def test_health_and_full_api_e2e_workflow(test_settings):
    llm = FakeLLMProvider()
    search = FakeSearchProvider()
    app = create_app(
        settings=test_settings,
        llm_factory=lambda: llm,
        search_factory=lambda: search,
    )

    with TestClient(app) as client:
        # 1. Health check
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"
        assert "X-Request-ID" in health.headers

        # 2. Create and list projects
        proj_resp = client.post(
            "/api/v1/projects",
            json={
                "name": "AuditFlow",
                "idea": "AI-assisted supplier compliance workspace with human review gates.",
                "industry": "B2B Compliance SaaS",
                "geography": "France",
                "target_customers": "Mid-market logistics teams",
                "business_stage": "mvp",
                "budget": "$5,000",
            },
        )
        assert proj_resp.status_code == 201
        project_id = proj_resp.json()["id"]

        assert len(client.get("/api/v1/projects").json()) == 1
        assert client.get(f"/api/v1/projects/{project_id}").json()["name"] == "AuditFlow"

        # 3. Start research
        start_resp = client.post("/api/v1/research/start", json={"project_id": project_id})
        assert start_resp.status_code == 202
        research_id = start_resp.json()["research_id"]
        thread_id = start_resp.json()["thread_id"]
        assert thread_id.startswith("foundr-")

        # 4. Poll status until awaiting_human_review
        status_data = _poll_until_settled(client, research_id)
        assert status_data["status"] == "awaiting_human_review"
        assert status_data["report_id"] is None

        # 5. Fetch review packet
        review_data = client.get(f"/api/v1/research/{research_id}/review").json()
        assert review_data["stats"]["total_findings"] >= 4
        assert review_data["stats"]["unverified_count"] >= 1

        # 6. Approve and resume
        approve_resp = client.post(
            f"/api/v1/research/{research_id}/review",
            json={"action": "approve", "founder_notes": "Proceed with Week 1 discovery."},
        )
        assert approve_resp.status_code == 200
        approved_payload = approve_resp.json()
        assert approved_payload["status"] == "completed"
        report_id = approved_payload["report_id"]
        assert report_id is not None

        # 7. Duplicate review submission must fail cleanly with 409 Conflict (idempotency guard)
        dup_resp = client.post(
            f"/api/v1/research/{research_id}/review",
            json={"action": "approve"},
        )
        assert dup_resp.status_code == 409

        # 8. Fetch final report and export markdown + json
        report_resp = client.get(f"/api/v1/reports/{report_id}")
        assert report_resp.status_code == 200
        assert report_resp.json()["approved_by_human"] is True

        export_md = client.get(f"/api/v1/reports/{report_id}/export?format=markdown")
        assert export_md.status_code == 200
        assert "AuditFlow" in export_md.json()["markdown"]

        export_json = client.get(f"/api/v1/reports/{report_id}/export?format=json")
        assert export_json.status_code == 200
        assert export_json.headers["content-type"].startswith("application/json")


def test_api_missing_keys_and_demo_fixture_mode(test_settings):
    missing_cfg = test_settings.model_copy(update={"gemini_api_key": "", "tavily_api_key": ""})
    app = create_app(settings=missing_cfg)

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/research/start",
            json={
                "venture": {
                    "name": "NoKeyTest",
                    "idea": "Testing missing API keys surfaces clear safe error without fake data.",
                    "industry": "FinTech",
                    "geography": "UK",
                    "target_customers": "Accounting firms",
                }
            },
        )
        assert resp.status_code == 503
        assert resp.json()["error"]["code"] == "MISSING_API_KEY"

        # Explicitly labeled static demo fixture still requires human approval gate
        demo_resp = client.post(
            "/api/v1/research/start",
            json={
                "use_demo_fixture": True,
                "venture": {
                    "name": "DemoVenture",
                    "idea": "Testing explicitly labeled static demo fixture end-to-end.",
                    "industry": "FinTech",
                    "geography": "UK",
                    "target_customers": "Accounting firms",
                },
            },
        )
        assert demo_resp.status_code == 202
        assert demo_resp.json()["is_demo_fixture"] is True
        run_id = demo_resp.json()["research_id"]

        run_status = _poll_until_settled(client, run_id)
        assert run_status["status"] == "awaiting_human_review"

        approved = client.post(
            f"/api/v1/research/{run_id}/review",
            json={"action": "approve", "founder_notes": "Demo sign-off"},
        ).json()
        assert approved["status"] == "completed"
        report = client.get(f"/api/v1/reports/{approved['report_id']}").json()
        assert report["is_demo_fixture"] is True


def test_api_surfaces_quota_error_in_run_status(test_settings):
    app = create_app(
        settings=test_settings,
        llm_factory=lambda: FakeLLMProvider(fail_quota=True),
        search_factory=lambda: FakeSearchProvider(),
    )
    with TestClient(app) as client:
        start_resp = client.post(
            "/api/v1/research/start",
            json={
                "venture": {
                    "name": "QuotaTest",
                    "idea": "Testing quota exceeded error propagation cleanly.",
                    "industry": "HealthTech",
                    "geography": "Germany",
                    "target_customers": "Outpatient clinics",
                }
            },
        )
        assert start_resp.status_code == 202
        run_id = start_resp.json()["research_id"]
        status_payload = _poll_until_settled(client, run_id)
        assert status_payload["status"] == "failed"
        assert status_payload["error_code"] == "QUOTA_EXCEEDED"


def test_api_rate_limit_enforced_on_research_start(test_settings):
    tight_cfg = test_settings.model_copy(update={"rate_limit_research_per_minute": 2})
    app = create_app(
        settings=tight_cfg,
        llm_factory=lambda: FakeLLMProvider(),
        search_factory=lambda: FakeSearchProvider(),
    )
    payload = {
        "use_demo_fixture": True,
        "venture": {
            "name": "RateLimitVenture",
            "idea": "Checking per-minute rate limiter on expensive research endpoints.",
            "industry": "DevTools",
            "geography": "USA",
            "target_customers": "Engineering teams",
        },
    }
    with TestClient(app) as client:
        assert client.post("/api/v1/research/start", json=payload).status_code == 202
        assert client.post("/api/v1/research/start", json=payload).status_code == 202
        blocked = client.post("/api/v1/research/start", json=payload)
        assert blocked.status_code == 429


def test_healthz_liveness_endpoint_returns_minimal_ok(test_settings):
    app = create_app(
        settings=test_settings,
        llm_factory=lambda: FakeLLMProvider(),
        search_factory=lambda: FakeSearchProvider(),
    )
    with TestClient(app) as client:
        resp = client.get("/healthz")
        assert resp.status_code == 200
        assert resp.json() == {"status": "ok"}
        assert set(resp.json().keys()) == {"status"}
        assert "X-Request-ID" in resp.headers


"""Persistence, Postgres repository contract, checkpointer lifecycle, and app-restart resumption tests."""

from contextlib import asynccontextmanager
from datetime import UTC, datetime
from typing import Any
from uuid import uuid4

import pytest
from langgraph.checkpoint.memory import MemorySaver

from app.core.config import Settings
from app.core.errors import ResourceNotFoundError
from app.db.checkpointer import create_checkpointer
from app.db.repository import InMemoryRepository, PostgresRepository
from app.schemas.report import (
    ActionPlanItem,
    EvidenceSummary,
    RiskItem,
    ValidationExperiment,
    VentureReport,
)
from app.schemas.research import AgentResult, AgentRunState, ResearchFinding, ResearchRunStatus
from app.schemas.review import HumanReview, ReviewDecisionRequest
from app.schemas.venture import ProjectCreate, VentureInput
from app.workflow.graph import AGENT_LABELS
from app.workflow.runner import WorkflowService
from tests.conftest import FakeLLMProvider, FakeSearchProvider


def _real_postgres_url() -> str:
    cfg = Settings()
    return cfg.database_url if cfg.use_postgres else ""


class _FakeAsyncCursor:
    def __init__(self, state: dict[str, Any]) -> None:
        self._state = state
        self._rows: list[dict[str, Any]] = []

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False

    async def execute(self, sql: str, params: tuple[Any, ...] = ()) -> None:
        normalized = " ".join(sql.split()).lower()
        if "from projects" in normalized and "where p.id =" in normalized:
            proj = self._state["projects"].get(params[0])
            self._rows = [self._project_row(proj)] if proj else []
        elif "from projects" in normalized:
            projects = sorted(self._state["projects"].values(), key=lambda p: p["created_at"], reverse=True)
            self._rows = [self._project_row(p) for p in projects]
        elif "from research_runs" in normalized and "where r.id =" in normalized:
            run = self._state["runs"].get(params[0])
            self._rows = [self._run_row(run)] if run else []
        elif "from research_runs" in normalized:
            runs = sorted(self._state["runs"].values(), key=lambda r: r["created_at"], reverse=True)[: params[0]]
            self._rows = [self._run_row(r) for r in runs]
        elif "from agent_results" in normalized:
            self._rows = [
                {"agent_type": agent_type, "payload": payload}
                for agent_type, payload in self._state["agent_results"].get(params[0], {}).items()
            ]
        elif "from human_reviews" in normalized:
            reviews = sorted(
                self._state["reviews"].get(params[0], []),
                key=lambda r: r["decided_at"],
                reverse=True,
            )
            self._rows = list(reviews)
        elif "from reports where id =" in normalized:
            rep = self._state["reports"].get(params[0])
            self._rows = [{"payload": rep["payload"]}] if rep else []
        elif "from reports where research_run_id =" in normalized:
            match = next(
                (rep for rep in self._state["reports"].values() if rep["research_run_id"] == params[0]),
                None,
            )
            self._rows = [{"payload": match["payload"]}] if match else []

    async def fetchone(self) -> dict[str, Any] | None:
        return self._rows[0] if self._rows else None

    async def fetchall(self) -> list[dict[str, Any]]:
        return list(self._rows)

    def _project_row(self, proj: dict[str, Any]) -> dict[str, Any]:
        runs = sorted(
            [r for r in self._state["runs"].values() if r["project_id"] == proj["id"]],
            key=lambda r: r["created_at"],
            reverse=True,
        )
        return {
            **proj,
            "latest_run_id": runs[0]["id"] if runs else None,
            "latest_run_status": runs[0]["status"] if runs else None,
        }

    def _run_row(self, run: dict[str, Any]) -> dict[str, Any]:
        proj = self._state["projects"][run["project_id"]]
        rep = next(
            (r for r in self._state["reports"].values() if r["research_run_id"] == run["id"]),
            None,
        )
        return {
            **run,
            "p_name": proj["name"],
            "p_industry": proj["industry"],
            "p_geography": proj["geography"],
            "p_stage": proj["business_stage"],
            "report_id": rep["id"] if rep else None,
        }


class _FakeAsyncConnection:
    def __init__(self, state: dict[str, Any]) -> None:
        self._state = state

    def cursor(self, row_factory=None) -> _FakeAsyncCursor:
        return _FakeAsyncCursor(self._state)

    async def execute(self, sql: str, params: tuple[Any, ...] = ()) -> None:
        import json

        normalized = " ".join(sql.split()).lower()
        if "create table if not exists projects" in normalized:
            self._state["schema_runs"] += 1
            return
        if normalized.startswith("insert into projects"):
            (
                proj_id,
                name,
                idea,
                industry,
                geography,
                target_customers,
                business_stage,
                budget,
                criteria_json,
                created_at,
                updated_at,
            ) = params
            self._state["projects"][proj_id] = {
                "id": proj_id,
                "name": name,
                "idea": idea,
                "industry": industry,
                "geography": geography,
                "target_customers": target_customers,
                "business_stage": business_stage,
                "budget": budget,
                "qualification_criteria": json.loads(criteria_json),
                "created_at": created_at,
                "updated_at": updated_at,
            }
        elif normalized.startswith("insert into research_runs"):
            (
                run_id,
                project_id,
                thread_id,
                status,
                is_demo_fixture,
                provider,
                model,
                revision_count,
                error_code,
                error_message,
                agents_json,
                created_at,
                updated_at,
            ) = params
            self._state["runs"][run_id] = {
                "id": run_id,
                "project_id": project_id,
                "thread_id": thread_id,
                "status": status,
                "is_demo_fixture": is_demo_fixture,
                "provider": provider,
                "model": model,
                "revision_count": revision_count,
                "error_code": error_code,
                "error_message": error_message,
                "agent_states": json.loads(agents_json),
                "created_at": created_at,
                "updated_at": updated_at,
            }
        elif normalized.startswith("update research_runs set status"):
            status, error_code, error_message, revision_count, updated_at, run_id = params
            if run_id in self._state["runs"]:
                run = self._state["runs"][run_id]
                run["status"] = status
                run["error_code"] = error_code
                run["error_message"] = error_message
                if revision_count is not None:
                    run["revision_count"] = revision_count
                run["updated_at"] = updated_at
        elif normalized.startswith("update research_runs set agent_states"):
            agent_type, state_json, updated_at, run_id = params
            if run_id in self._state["runs"]:
                self._state["runs"][run_id]["agent_states"][agent_type] = json.loads(state_json)
                self._state["runs"][run_id]["updated_at"] = updated_at
        elif normalized.startswith("insert into agent_results"):
            _, run_id, agent_type, _status, payload_json, *_rest = params
            self._state["agent_results"].setdefault(run_id, {})[agent_type] = json.loads(payload_json)
        elif normalized.startswith("insert into human_reviews"):
            (
                rev_id,
                run_id,
                action,
                notes,
                targets_json,
                approved_json,
                rejected_json,
                edited_json,
                decided_at,
            ) = params
            self._state["reviews"].setdefault(run_id, []).append(
                {
                    "id": rev_id,
                    "research_run_id": run_id,
                    "action": action,
                    "founder_notes": notes,
                    "revision_targets": json.loads(targets_json),
                    "approved_finding_ids": json.loads(approved_json),
                    "rejected_finding_ids": json.loads(rejected_json),
                    "edited_finding_ids": json.loads(edited_json),
                    "decided_at": decided_at,
                }
            )
        elif normalized.startswith("insert into reports"):
            (
                rep_id,
                run_id,
                project_id,
                approved_by_human,
                approval_action,
                approval_timestamp,
                is_demo_fixture,
                payload_json,
                created_at,
            ) = params
            self._state["reports"][rep_id] = {
                "id": rep_id,
                "research_run_id": run_id,
                "project_id": project_id,
                "approved_by_human": approved_by_human,
                "approval_action": approval_action,
                "approval_timestamp": approval_timestamp,
                "is_demo_fixture": is_demo_fixture,
                "payload": json.loads(payload_json),
                "created_at": created_at,
            }


class _FakeAsyncPool:
    def __init__(self) -> None:
        self.state: dict[str, Any] = {
            "schema_runs": 0,
            "projects": {},
            "runs": {},
            "agent_results": {},
            "reviews": {},
            "reports": {},
        }

    @asynccontextmanager
    async def connection(self):
        yield _FakeAsyncConnection(self.state)


@pytest.mark.asyncio
async def test_in_memory_repo_enriches_venture_matching_postgres(sample_venture):
    repo = InMemoryRepository()
    project = await repo.create_project(ProjectCreate(**sample_venture.model_dump()))
    run_id = uuid4()
    now = datetime.now(UTC)
    await repo.create_run(
        ResearchRunStatus(
            id=run_id,
            project_id=project.id,
            thread_id=f"foundr-{run_id}",
            status="pending",
            agents={k: AgentRunState(agent_type=k, label=v, status="pending") for k, v in AGENT_LABELS.items()},
            created_at=now,
            updated_at=now,
        )
    )

    fetched = await repo.get_run(run_id)
    listed = await repo.list_runs()
    assert fetched.venture is not None
    assert fetched.venture.name == sample_venture.name
    assert listed[0].venture is not None
    assert listed[0].venture.industry == sample_venture.industry

    # Human reviews must return newest-first matching PostgresRepository ORDER BY decided_at DESC
    from datetime import timedelta

    t_old = now - timedelta(minutes=5)
    await repo.add_human_review(HumanReview(research_run_id=run_id, action="request_revision", decided_at=t_old))
    await repo.add_human_review(HumanReview(research_run_id=run_id, action="approve", decided_at=now))
    reviews = await repo.get_human_reviews(run_id)
    assert [r.action for r in reviews] == ["approve", "request_revision"]


@pytest.mark.asyncio
async def test_multiple_runs_for_same_project_use_fresh_run_timestamps(sample_venture, test_settings):
    import asyncio

    repo = InMemoryRepository()
    checkpointer = MemorySaver()
    svc = WorkflowService(
        settings=test_settings,
        repo=repo,
        checkpointer=checkpointer,
        llm_factory=FakeLLMProvider,
        search_factory=FakeSearchProvider,
    )
    from app.schemas.venture import ResearchStartRequest

    project = await repo.create_project(ProjectCreate(**sample_venture.model_dump()))
    await asyncio.sleep(0.01)
    run1 = await svc.start_research(ResearchStartRequest(project_id=project.id, use_demo_fixture=True))
    await svc.wait_for_run(run1.id)
    await asyncio.sleep(0.01)
    run2 = await svc.start_research(ResearchStartRequest(project_id=project.id, use_demo_fixture=True))
    await svc.wait_for_run(run2.id)

    assert run1.created_at > project.created_at
    assert run2.created_at > run1.created_at
    fetched_proj = await repo.get_project(project.id)
    assert fetched_proj.latest_run_id == run2.id
    await svc.shutdown()


@pytest.mark.asyncio
async def test_workflow_survives_service_restart_and_resumes_same_thread(sample_venture, test_settings):
    repo = InMemoryRepository()
    checkpointer = MemorySaver()
    llm = FakeLLMProvider()
    search = FakeSearchProvider()

    service_before_restart = WorkflowService(
        settings=test_settings,
        repo=repo,
        checkpointer=checkpointer,
        llm_factory=lambda: llm,
        search_factory=lambda: search,
    )
    from app.schemas.venture import ResearchStartRequest

    started = await service_before_restart.start_research(ResearchStartRequest(venture=sample_venture))
    paused = await service_before_restart.wait_for_run(started.id)
    assert paused.status == "awaiting_human_review"
    await service_before_restart.shutdown()

    # Simulate application restart: new WorkflowService instance sharing persisted repo + checkpointer
    service_after_restart = WorkflowService(
        settings=test_settings,
        repo=repo,
        checkpointer=checkpointer,
        llm_factory=lambda: llm,
        search_factory=lambda: search,
    )
    calls_before = len(llm.calls)
    completed = await service_after_restart.submit_review(
        started.id,
        ReviewDecisionRequest(action="approve", founder_notes="Resumed cleanly after restart."),
    )
    assert completed.status == "completed"
    assert completed.report_id is not None
    assert llm.calls[calls_before:] == ["_SynthesisDraft"]
    report = await repo.get_report(completed.report_id)
    assert report.founder_notes == "Resumed cleanly after restart."
    await service_after_restart.shutdown()


@pytest.mark.asyncio
async def test_postgres_repository_crud_and_duplicate_init_with_fake_pool(sample_venture):
    pool = _FakeAsyncPool()
    repo = PostgresRepository("postgresql://unused", pool=pool)  # type: ignore[arg-type]

    # Duplicate schema initialization must be idempotent
    await repo.open()
    await repo.open()
    assert pool.state["schema_runs"] == 2

    project = await repo.create_project(ProjectCreate(**sample_venture.model_dump()))
    assert (await repo.get_project(project.id)).name == sample_venture.name
    assert len(await repo.list_projects()) == 1

    run_id = uuid4()
    now = datetime.now(UTC)
    run = ResearchRunStatus(
        id=run_id,
        project_id=project.id,
        thread_id=f"foundr-{run_id}",
        status="pending",
        agents={k: AgentRunState(agent_type=k, label=v, status="pending") for k, v in AGENT_LABELS.items()},
        provider="gemini",
        model="gemini-3.5-flash-lite",
        created_at=now,
        updated_at=now,
    )
    await repo.create_run(run)
    await repo.update_run_status(run_id, status="running")
    await repo.update_agent_state(
        run_id,
        AgentRunState(agent_type="market", label="Market Intelligence", status="completed", findings_count=1),
    )
    await repo.upsert_agent_result(
        run_id,
        AgentResult(
            agent_type="market",
            summary="Market summary",
            findings=[
                ResearchFinding(
                    agent_type="market",
                    title="Verified demand signal",
                    summary="Public sources document compliance demand.",
                    confidence_score=0.8,
                    evidence_status="verified",
                )
            ],
        ),
    )
    await repo.add_human_review(HumanReview(research_run_id=run_id, action="approve", founder_notes="LGTM"))

    report = VentureReport(
        research_run_id=run_id,
        project_id=project.id,
        venture_name=project.name,
        executive_summary="Exec summary",
        market_synthesis="Market synth",
        competitor_synthesis="Comp synth",
        risks=[RiskItem(title="Pricing risk", severity="medium", evidence_basis="Needs calls", mitigation="Interview 10 buyers")],
        validation_experiments=[ValidationExperiment(hypothesis="H1", experiment_design="E1", success_metric="S1")],
        action_plan_30_days=[ActionPlanItem(week="Week 1", focus_area="Discovery", action="Talk to users")],
        evidence_summary=EvidenceSummary(verified_findings=1, total_unique_sources=2),
    )
    await repo.save_report(report)
    await repo.update_run_status(run_id, status="completed", report_id=report.id)

    fetched_run = await repo.get_run(run_id)
    assert fetched_run.status == "completed"
    assert fetched_run.report_id == report.id
    assert fetched_run.agents["market"].status == "completed"
    assert "market" in await repo.get_agent_results(run_id)
    assert len(await repo.get_human_reviews(run_id)) == 1
    assert (await repo.get_report(report.id)).venture_name == project.name
    assert (await repo.get_report_by_run(run_id)) is not None

    with pytest.raises(ResourceNotFoundError):
        await repo.get_project(uuid4())
    with pytest.raises(ResourceNotFoundError):
        await repo.get_report(uuid4())


@pytest.mark.asyncio
async def test_create_checkpointer_uses_memory_saver_when_unconfigured_or_placeholder():
    cfg = Settings(database_url="postgresql://postgres:[YOUR-DATABASE-PASSWORD]@aws-0-eu-west-1.pooler.supabase.com:5432/postgres")
    assert cfg.use_postgres is False
    async with create_checkpointer(cfg) as cp:
        assert isinstance(cp, MemorySaver)


@pytest.mark.asyncio
@pytest.mark.skipif(not _real_postgres_url(), reason="Real non-placeholder DATABASE_URL not configured")
async def test_live_postgres_persistence_and_restart_when_configured():
    cfg = Settings()
    venture = VentureInput(
        name="PgSmokeVenture",
        idea="Automated compliance check smoke test against real Postgres.",
        industry="Compliance SaaS",
        geography="EU",
        target_customers="Logistics operators",
    )
    from app.schemas.venture import ResearchStartRequest

    # Process 1: initialize schema, checkpointer, run 4 agents, pause at interrupt(), then shut down completely
    repo1 = PostgresRepository(cfg.database_url)
    await repo1.open()
    try:
        async with create_checkpointer(cfg) as cp1:
            svc1 = WorkflowService(
                settings=cfg,
                repo=repo1,
                checkpointer=cp1,
                llm_factory=FakeLLMProvider,
                search_factory=FakeSearchProvider,
            )
            started = await svc1.start_research(ResearchStartRequest(venture=venture))
            paused = await svc1.wait_for_run(started.id)
            assert paused.status == "awaiting_human_review"
            await svc1.shutdown()
    finally:
        await repo1.close()

    # Process 2 (simulated full restart): brand-new repo + checkpointer pool, idempotent duplicate schema init
    repo2 = PostgresRepository(cfg.database_url)
    await repo2.open()
    try:
        async with create_checkpointer(cfg) as cp2:
            svc2 = WorkflowService(
                settings=cfg,
                repo=repo2,
                checkpointer=cp2,
                llm_factory=FakeLLMProvider,
                search_factory=FakeSearchProvider,
            )
            resumed = await svc2.submit_review(
                started.id,
                ReviewDecisionRequest(action="approve", founder_notes="Live PG resume test"),
            )
            assert resumed.status == "completed"
            assert resumed.report_id is not None

            persisted_report = await repo2.get_report(resumed.report_id)
            assert persisted_report.approved_by_human is True
            assert persisted_report.founder_notes == "Live PG resume test"
            assert len(await repo2.get_human_reviews(started.id)) == 1
            assert set(await repo2.get_agent_results(started.id)) == {"market", "competitor", "leads", "investor"}
            await svc2.shutdown()
    finally:
        await repo2.close()


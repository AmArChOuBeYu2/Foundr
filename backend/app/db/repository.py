"""Persistence repository for projects, runs, agent results, human reviews, and reports."""

import asyncio
import json
from abc import ABC, abstractmethod
from datetime import UTC, datetime
from pathlib import Path
from typing import Any
from uuid import UUID, uuid4

from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.core.errors import DatabaseUnavailableError, ResourceNotFoundError
from app.core.logging import configure_logging, redact_secrets
from app.schemas.report import VentureReport
from app.schemas.research import (
    AgentResult,
    AgentRunState,
    AgentType,
    ResearchRunStatus,
    RunLifecycleStatus,
    VentureInputRef,
)
from app.schemas.review import HumanReview
from app.schemas.venture import ProjectCreate, ProjectResponse

logger = configure_logging()


class ResearchRepository(ABC):
    """Abstract async repository shared by local in-memory and Supabase Postgres backends."""

    async def ensure_ready(self) -> None:
        """Verify repository initialization and schema readiness before database operations."""

    @abstractmethod
    async def create_project(self, data: ProjectCreate) -> ProjectResponse: ...

    @abstractmethod
    async def list_projects(self) -> list[ProjectResponse]: ...

    @abstractmethod
    async def get_project(self, project_id: UUID) -> ProjectResponse: ...

    @abstractmethod
    async def create_run(self, run: ResearchRunStatus) -> ResearchRunStatus: ...

    @abstractmethod
    async def get_run(self, run_id: UUID) -> ResearchRunStatus: ...

    @abstractmethod
    async def list_runs(self, limit: int = 25) -> list[ResearchRunStatus]: ...

    @abstractmethod
    async def update_run_status(
        self,
        run_id: UUID,
        *,
        status: RunLifecycleStatus,
        report_id: UUID | None = None,
        error_code: str | None = None,
        error_message: str | None = None,
        revision_count: int | None = None,
    ) -> ResearchRunStatus: ...

    @abstractmethod
    async def update_agent_state(self, run_id: UUID, agent_state: AgentRunState) -> None: ...

    @abstractmethod
    async def upsert_agent_result(self, run_id: UUID, result: AgentResult) -> None: ...

    @abstractmethod
    async def get_agent_results(self, run_id: UUID) -> dict[AgentType, AgentResult]: ...

    @abstractmethod
    async def add_human_review(self, review: HumanReview) -> HumanReview: ...

    @abstractmethod
    async def get_human_reviews(self, run_id: UUID) -> list[HumanReview]: ...

    @abstractmethod
    async def save_report(self, report: VentureReport) -> VentureReport: ...

    @abstractmethod
    async def get_report(self, report_id: UUID) -> VentureReport: ...

    @abstractmethod
    async def get_report_by_run(self, run_id: UUID) -> VentureReport | None: ...


class InMemoryRepository(ResearchRepository):
    """Thread-safe in-memory repository for local development and automated tests."""

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._projects: dict[UUID, ProjectResponse] = {}
        self._runs: dict[UUID, ResearchRunStatus] = {}
        self._agent_results: dict[UUID, dict[AgentType, AgentResult]] = {}
        self._reviews: dict[UUID, list[HumanReview]] = {}
        self._reports: dict[UUID, VentureReport] = {}

    async def create_project(self, data: ProjectCreate) -> ProjectResponse:
        async with self._lock:
            now = datetime.now(UTC)
            project = ProjectResponse(
                id=uuid4(),
                created_at=now,
                updated_at=now,
                **data.model_dump(),
            )
            self._projects[project.id] = project
            return project.model_copy(deep=True)

    async def list_projects(self) -> list[ProjectResponse]:
        async with self._lock:
            projects = sorted(self._projects.values(), key=lambda p: p.created_at, reverse=True)
            enriched: list[ProjectResponse] = []
            for proj in projects:
                proj_runs = [r for r in self._runs.values() if r.project_id == proj.id]
                proj_runs.sort(key=lambda r: r.created_at, reverse=True)
                copy = proj.model_copy(deep=True)
                if proj_runs:
                    copy.latest_run_id = proj_runs[0].id
                    copy.latest_run_status = proj_runs[0].status
                enriched.append(copy)
            return enriched

    async def get_project(self, project_id: UUID) -> ProjectResponse:
        async with self._lock:
            proj = self._projects.get(project_id)
            if not proj:
                raise ResourceNotFoundError("Project", str(project_id))
            proj_runs = [r for r in self._runs.values() if r.project_id == proj.id]
            proj_runs.sort(key=lambda r: r.created_at, reverse=True)
            copy = proj.model_copy(deep=True)
            if proj_runs:
                copy.latest_run_id = proj_runs[0].id
                copy.latest_run_status = proj_runs[0].status
            return copy

    async def create_run(self, run: ResearchRunStatus) -> ResearchRunStatus:
        async with self._lock:
            self._runs[run.id] = run.model_copy(deep=True)
            self._agent_results.setdefault(run.id, {})
            self._reviews.setdefault(run.id, [])
            return run.model_copy(deep=True)

    def _attach_venture(self, run: ResearchRunStatus) -> ResearchRunStatus:
        copy = run.model_copy(deep=True)
        if not copy.venture:
            proj = self._projects.get(copy.project_id)
            if proj:
                copy.venture = VentureInputRef(
                    name=proj.name,
                    industry=proj.industry,
                    geography=proj.geography,
                    business_stage=proj.business_stage,
                )
        return copy

    async def get_run(self, run_id: UUID) -> ResearchRunStatus:
        async with self._lock:
            run = self._runs.get(run_id)
            if not run:
                raise ResourceNotFoundError("ResearchRun", str(run_id))
            return self._attach_venture(run)

    async def list_runs(self, limit: int = 25) -> list[ResearchRunStatus]:
        async with self._lock:
            runs = sorted(self._runs.values(), key=lambda r: r.created_at, reverse=True)
            return [self._attach_venture(r) for r in runs[:limit]]

    async def update_run_status(
        self,
        run_id: UUID,
        *,
        status: RunLifecycleStatus,
        report_id: UUID | None = None,
        error_code: str | None = None,
        error_message: str | None = None,
        revision_count: int | None = None,
    ) -> ResearchRunStatus:
        async with self._lock:
            run = self._runs.get(run_id)
            if not run:
                raise ResourceNotFoundError("ResearchRun", str(run_id))
            run.status = status
            if report_id is not None:
                run.report_id = report_id
            run.error_code = error_code
            run.error_message = error_message
            if revision_count is not None:
                run.revision_count = revision_count
            run.updated_at = datetime.now(UTC)
            return run.model_copy(deep=True)

    async def update_agent_state(self, run_id: UUID, agent_state: AgentRunState) -> None:
        async with self._lock:
            run = self._runs.get(run_id)
            if not run:
                return
            run.agents[agent_state.agent_type] = agent_state.model_copy(deep=True)
            run.updated_at = datetime.now(UTC)

    async def upsert_agent_result(self, run_id: UUID, result: AgentResult) -> None:
        async with self._lock:
            bucket = self._agent_results.setdefault(run_id, {})
            bucket[result.agent_type] = result.model_copy(deep=True)

    async def get_agent_results(self, run_id: UUID) -> dict[AgentType, AgentResult]:
        async with self._lock:
            if run_id not in self._runs:
                raise ResourceNotFoundError("ResearchRun", str(run_id))
            return {k: v.model_copy(deep=True) for k, v in self._agent_results.get(run_id, {}).items()}

    async def add_human_review(self, review: HumanReview) -> HumanReview:
        async with self._lock:
            self._reviews.setdefault(review.research_run_id, []).append(review.model_copy(deep=True))
            return review.model_copy(deep=True)

    async def get_human_reviews(self, run_id: UUID) -> list[HumanReview]:
        async with self._lock:
            reviews = sorted(
                self._reviews.get(run_id, []),
                key=lambda r: r.decided_at,
                reverse=True,
            )
            return [r.model_copy(deep=True) for r in reviews]

    async def save_report(self, report: VentureReport) -> VentureReport:
        async with self._lock:
            self._reports[report.id] = report.model_copy(deep=True)
            return report.model_copy(deep=True)

    async def get_report(self, report_id: UUID) -> VentureReport:
        async with self._lock:
            report = self._reports.get(report_id)
            if not report:
                raise ResourceNotFoundError("Report", str(report_id))
            return report.model_copy(deep=True)

    async def get_report_by_run(self, run_id: UUID) -> VentureReport | None:
        async with self._lock:
            for report in self._reports.values():
                if report.research_run_id == run_id:
                    return report.model_copy(deep=True)
            return None


class PostgresRepository(ResearchRepository):
    """Supabase PostgreSQL repository using psycopg3 AsyncConnectionPool."""

    def __init__(self, dsn: str, *, pool: AsyncConnectionPool | None = None) -> None:
        self._owns_pool = pool is None
        self._pool_opened = pool is not None
        self._initialized = False
        self._init_lock = asyncio.Lock()
        self._pool = pool or AsyncConnectionPool(
            conninfo=dsn,
            min_size=0,
            max_size=5,
            timeout=8.0,
            max_idle=300.0,
            check=AsyncConnectionPool.check_connection,
            open=False,
            kwargs={"autocommit": True, "prepare_threshold": None, "connect_timeout": 5},
        )

    @property
    def pool(self) -> AsyncConnectionPool:
        """Expose the underlying async connection pool for shared persistence/checkpointing."""
        return self._pool

    async def _ensure_pool_open(self) -> None:
        if not self._owns_pool or self._pool_opened:
            return
        proactor = getattr(asyncio, "ProactorEventLoop", None)
        if proactor is not None and isinstance(asyncio.get_running_loop(), proactor):
            raise RuntimeError(
                "Psycopg async pool requires SelectorEventLoop on Windows. "
                "Start with 'uvicorn app.main:app --reload' or 'python -m app'."
            )
        await self._pool.open()
        self._pool_opened = True

    async def ensure_ready(self) -> None:
        """Lazily open the pool and ensure all application tables exist without redundant DDL."""
        if self._initialized:
            return
        async with self._init_lock:
            if self._initialized:
                return
            try:
                await self._ensure_pool_open()
                async with self._pool.connection() as conn:
                    async with conn.cursor(row_factory=dict_row) as cur:
                        await cur.execute(
                            """
                            SELECT
                                to_regclass('projects') IS NOT NULL AS has_projects,
                                to_regclass('research_runs') IS NOT NULL AS has_runs,
                                to_regclass('agent_results') IS NOT NULL AS has_results,
                                to_regclass('human_reviews') IS NOT NULL AS has_reviews,
                                to_regclass('reports') IS NOT NULL AS has_reports
                            """
                        )
                        row = await cur.fetchone()
                    if not row or not all(row.values()):
                        schema_path = Path(__file__).with_name("schema.sql")
                        sql = schema_path.read_text(encoding="utf-8")
                        await conn.execute(sql)
                self._initialized = True
            except Exception as exc:
                safe_msg = redact_secrets(str(exc))
                logger.error("PostgreSQL repository initialization failed: %s", safe_msg)
                raise DatabaseUnavailableError(safe_msg) from exc

    async def open(self) -> None:
        await self._ensure_pool_open()
        schema_path = Path(__file__).with_name("schema.sql")
        sql = schema_path.read_text(encoding="utf-8")
        try:
            async with self._pool.connection() as conn:
                await conn.execute(sql)
            self._initialized = True
        except Exception:
            if self._owns_pool and self._pool_opened:
                await self._pool.close()
                self._pool_opened = False
            raise

    async def close(self) -> None:
        self._initialized = False
        if self._owns_pool and self._pool_opened:
            await self._pool.close()
            self._pool_opened = False

    async def create_project(self, data: ProjectCreate) -> ProjectResponse:
        await self.ensure_ready()
        now = datetime.now(UTC)
        proj_id = uuid4()
        async with self._pool.connection() as conn:
            await conn.execute(
                """
                INSERT INTO projects (
                    id, name, idea, industry, geography, target_customers,
                    business_stage, budget, qualification_criteria, created_at, updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s)
                """,
                (
                    proj_id,
                    data.name,
                    data.idea,
                    data.industry,
                    data.geography,
                    data.target_customers,
                    data.business_stage,
                    data.budget,
                    json.dumps(data.qualification_criteria),
                    now,
                    now,
                ),
            )
        return ProjectResponse(id=proj_id, created_at=now, updated_at=now, **data.model_dump())

    async def list_projects(self) -> list[ProjectResponse]:
        await self.ensure_ready()
        async with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    SELECT p.*, r.id AS latest_run_id, r.status AS latest_run_status
                    FROM projects p
                    LEFT JOIN LATERAL (
                        SELECT id, status
                        FROM research_runs
                        WHERE project_id = p.id
                        ORDER BY created_at DESC
                        LIMIT 1
                    ) r ON TRUE
                    ORDER BY p.created_at DESC
                    """
                )
                rows = await cur.fetchall()
        return [self._row_to_project(row) for row in rows]

    async def get_project(self, project_id: UUID) -> ProjectResponse:
        await self.ensure_ready()
        async with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    SELECT p.*, r.id AS latest_run_id, r.status AS latest_run_status
                    FROM projects p
                    LEFT JOIN LATERAL (
                        SELECT id, status
                        FROM research_runs
                        WHERE project_id = p.id
                        ORDER BY created_at DESC
                        LIMIT 1
                    ) r ON TRUE
                    WHERE p.id = %s
                    """,
                    (project_id,),
                )
                row = await cur.fetchone()
        if not row:
            raise ResourceNotFoundError("Project", str(project_id))
        return self._row_to_project(row)

    async def create_run(self, run: ResearchRunStatus) -> ResearchRunStatus:
        await self.ensure_ready()
        agents_json = json.dumps({k: v.model_dump(mode="json") for k, v in run.agents.items()})
        async with self._pool.connection() as conn:
            await conn.execute(
                """
                INSERT INTO research_runs (
                    id, project_id, thread_id, status, is_demo_fixture, provider, model,
                    revision_count, error_code, error_message, agent_states, created_at, updated_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s, %s)
                """,
                (
                    run.id,
                    run.project_id,
                    run.thread_id,
                    run.status,
                    run.is_demo_fixture,
                    run.provider,
                    run.model,
                    run.revision_count,
                    run.error_code,
                    run.error_message,
                    agents_json,
                    run.created_at,
                    run.updated_at,
                ),
            )
        return run

    async def get_run(self, run_id: UUID) -> ResearchRunStatus:
        await self.ensure_ready()
        async with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    SELECT r.*, p.name AS p_name, p.industry AS p_industry,
                           p.geography AS p_geography, p.business_stage AS p_stage,
                           rep.id AS report_id
                    FROM research_runs r
                    JOIN projects p ON p.id = r.project_id
                    LEFT JOIN reports rep ON rep.research_run_id = r.id
                    WHERE r.id = %s
                    """,
                    (run_id,),
                )
                row = await cur.fetchone()
        if not row:
            raise ResourceNotFoundError("ResearchRun", str(run_id))
        return self._row_to_run(row)

    async def list_runs(self, limit: int = 25) -> list[ResearchRunStatus]:
        await self.ensure_ready()
        async with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    """
                    SELECT r.*, p.name AS p_name, p.industry AS p_industry,
                           p.geography AS p_geography, p.business_stage AS p_stage,
                           rep.id AS report_id
                    FROM research_runs r
                    JOIN projects p ON p.id = r.project_id
                    LEFT JOIN reports rep ON rep.research_run_id = r.id
                    ORDER BY r.created_at DESC
                    LIMIT %s
                    """,
                    (limit,),
                )
                rows = await cur.fetchall()
        return [self._row_to_run(row) for row in rows]

    async def update_run_status(
        self,
        run_id: UUID,
        *,
        status: RunLifecycleStatus,
        report_id: UUID | None = None,
        error_code: str | None = None,
        error_message: str | None = None,
        revision_count: int | None = None,
    ) -> ResearchRunStatus:
        await self.ensure_ready()
        now = datetime.now(UTC)
        async with self._pool.connection() as conn:
            await conn.execute(
                """
                UPDATE research_runs
                SET status = %s,
                    error_code = %s,
                    error_message = %s,
                    revision_count = COALESCE(%s, revision_count),
                    updated_at = %s
                WHERE id = %s
                """,
                (status, error_code, error_message, revision_count, now, run_id),
            )
        return await self.get_run(run_id)

    async def update_agent_state(self, run_id: UUID, agent_state: AgentRunState) -> None:
        await self.ensure_ready()
        now = datetime.now(UTC)
        async with self._pool.connection() as conn:
            await conn.execute(
                """
                UPDATE research_runs
                SET agent_states = jsonb_set(
                    COALESCE(agent_states, '{}'::jsonb),
                    ARRAY[%s],
                    %s::jsonb,
                    true
                ),
                updated_at = %s
                WHERE id = %s
                """,
                (
                    agent_state.agent_type,
                    json.dumps(agent_state.model_dump(mode="json")),
                    now,
                    run_id,
                ),
            )

    async def upsert_agent_result(self, run_id: UUID, result: AgentResult) -> None:
        await self.ensure_ready()
        now = datetime.now(UTC)
        async with self._pool.connection() as conn:
            await conn.execute(
                """
                INSERT INTO agent_results (
                    id, research_run_id, agent_type, status, payload,
                    raw_source_count, duration_ms, created_at, updated_at
                )
                VALUES (%s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s)
                ON CONFLICT (research_run_id, agent_type)
                DO UPDATE SET
                    status = EXCLUDED.status,
                    payload = EXCLUDED.payload,
                    raw_source_count = EXCLUDED.raw_source_count,
                    duration_ms = EXCLUDED.duration_ms,
                    updated_at = EXCLUDED.updated_at
                """,
                (
                    uuid4(),
                    run_id,
                    result.agent_type,
                    result.status,
                    json.dumps(result.model_dump(mode="json")),
                    result.raw_source_count,
                    result.duration_ms,
                    now,
                    now,
                ),
            )

    async def get_agent_results(self, run_id: UUID) -> dict[AgentType, AgentResult]:
        await self.ensure_ready()
        await self.get_run(run_id)
        async with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    "SELECT agent_type, payload FROM agent_results WHERE research_run_id = %s",
                    (run_id,),
                )
                rows = await cur.fetchall()
        return {row["agent_type"]: AgentResult.model_validate(row["payload"]) for row in rows}

    async def add_human_review(self, review: HumanReview) -> HumanReview:
        await self.ensure_ready()
        async with self._pool.connection() as conn:
            await conn.execute(
                """
                INSERT INTO human_reviews (
                    id, research_run_id, action, founder_notes, revision_targets,
                    approved_finding_ids, rejected_finding_ids, edited_finding_ids, decided_at
                )
                VALUES (%s, %s, %s, %s, %s::jsonb, %s::jsonb, %s::jsonb, %s::jsonb, %s)
                """,
                (
                    review.id,
                    review.research_run_id,
                    review.action,
                    review.founder_notes,
                    json.dumps(review.revision_targets),
                    json.dumps(review.approved_finding_ids),
                    json.dumps(review.rejected_finding_ids),
                    json.dumps(review.edited_finding_ids),
                    review.decided_at,
                ),
            )
        return review

    async def get_human_reviews(self, run_id: UUID) -> list[HumanReview]:
        await self.ensure_ready()
        async with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
                await cur.execute(
                    "SELECT * FROM human_reviews WHERE research_run_id = %s ORDER BY decided_at DESC",
                    (run_id,),
                )
                rows = await cur.fetchall()
        return [HumanReview.model_validate(row) for row in rows]

    async def save_report(self, report: VentureReport) -> VentureReport:
        await self.ensure_ready()
        async with self._pool.connection() as conn:
            await conn.execute(
                """
                INSERT INTO reports (
                    id, research_run_id, project_id, approved_by_human, approval_action,
                    approval_timestamp, is_demo_fixture, payload, created_at
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s::jsonb, %s)
                ON CONFLICT (research_run_id)
                DO UPDATE SET
                    id = EXCLUDED.id,
                    payload = EXCLUDED.payload,
                    approval_action = EXCLUDED.approval_action,
                    approval_timestamp = EXCLUDED.approval_timestamp
                """,
                (
                    report.id,
                    report.research_run_id,
                    report.project_id,
                    report.approved_by_human,
                    report.approval_action,
                    report.approval_timestamp,
                    report.is_demo_fixture,
                    json.dumps(report.model_dump(mode="json")),
                    report.created_at,
                ),
            )
        return report

    async def get_report(self, report_id: UUID) -> VentureReport:
        await self.ensure_ready()
        async with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
                await cur.execute("SELECT payload FROM reports WHERE id = %s", (report_id,))
                row = await cur.fetchone()
        if not row:
            raise ResourceNotFoundError("Report", str(report_id))
        return VentureReport.model_validate(row["payload"])

    async def get_report_by_run(self, run_id: UUID) -> VentureReport | None:
        await self.ensure_ready()
        async with self._pool.connection() as conn, conn.cursor(row_factory=dict_row) as cur:
                await cur.execute("SELECT payload FROM reports WHERE research_run_id = %s", (run_id,))
                row = await cur.fetchone()
        return VentureReport.model_validate(row["payload"]) if row else None

    @staticmethod
    def _row_to_project(row: dict[str, Any]) -> ProjectResponse:
        return ProjectResponse(
            id=row["id"],
            name=row["name"],
            idea=row["idea"],
            industry=row["industry"],
            geography=row["geography"],
            target_customers=row["target_customers"],
            business_stage=row["business_stage"],
            budget=row["budget"],
            qualification_criteria=row["qualification_criteria"] or [],
            latest_run_id=row.get("latest_run_id"),
            latest_run_status=row.get("latest_run_status"),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

    @staticmethod
    def _row_to_run(row: dict[str, Any]) -> ResearchRunStatus:
        raw_agents = row.get("agent_states") or {}
        agents = {k: AgentRunState.model_validate(v) for k, v in raw_agents.items()}
        venture = None
        if row.get("p_name"):
            venture = VentureInputRef(
                name=row["p_name"],
                industry=row["p_industry"],
                geography=row["p_geography"],
                business_stage=row["p_stage"],
            )
        return ResearchRunStatus(
            id=row["id"],
            project_id=row["project_id"],
            thread_id=row["thread_id"],
            status=row["status"],
            venture=venture,
            agents=agents,
            report_id=row.get("report_id"),
            is_demo_fixture=row["is_demo_fixture"],
            provider=row["provider"],
            model=row["model"],
            error_code=row.get("error_code"),
            error_message=row.get("error_message"),
            revision_count=row["revision_count"],
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )

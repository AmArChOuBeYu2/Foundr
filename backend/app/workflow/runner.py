"""Workflow service coordinating background research runs and idempotent human-review resumes."""

import asyncio
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from uuid import UUID, uuid4

from app.core.config import Settings
from app.core.errors import WorkflowConflictError
from app.core.logging import configure_logging, redact_secrets
from app.db.repository import ResearchRepository
from app.providers.llm import LLMProvider, get_llm_provider
from app.providers.search import WebSearchProvider, get_search_provider
from app.schemas.research import AgentRunState, AgentType, ResearchRunStatus
from app.schemas.review import ReviewDecisionRequest
from app.schemas.venture import ProjectCreate, ResearchStartRequest
from app.workflow.graph import AGENT_LABELS, build_research_graph, resume_command

logger = configure_logging()


class WorkflowService:
    """Facade managing LangGraph lifecycle, concurrency locks, and background run tasks."""

    def __init__(
        self,
        *,
        settings: Settings,
        repo: ResearchRepository,
        checkpointer,
        ensure_ready: Callable[[], Awaitable[None]] | None = None,
        llm_factory: Callable[[], LLMProvider] | None = None,
        search_factory: Callable[[], WebSearchProvider] | None = None,
    ) -> None:
        self.settings = settings
        self.repo = repo
        self.checkpointer = checkpointer
        self._ensure_ready = ensure_ready
        self.llm_factory = llm_factory or (lambda: get_llm_provider(self.settings))
        self.search_factory = search_factory or (lambda: get_search_provider(self.settings))
        self.graph = build_research_graph(
            checkpointer=checkpointer,
            repo=repo,
            llm_factory=self.llm_factory,
            search_factory=self.search_factory,
        )
        self._tasks: dict[UUID, asyncio.Task] = {}
        self._run_locks: dict[UUID, asyncio.Lock] = {}

    async def start_research(self, payload: ResearchStartRequest) -> ResearchRunStatus:
        """Validate input, verify provider readiness (unless demo fixture), and start graph asynchronously."""
        if not payload.use_demo_fixture:
            # Fail fast with MissingAPIKeyError if required keys are not configured.
            self.llm_factory()
            self.search_factory()

        if self._ensure_ready is not None:
            await self._ensure_ready()

        if payload.project_id is not None:
            project = await self.repo.get_project(payload.project_id)
        elif payload.venture is not None:
            project = await self.repo.create_project(ProjectCreate(**payload.venture.model_dump()))
        else:
            raise WorkflowConflictError("Provide either project_id or venture details to start research.")

        run_id = uuid4()
        thread_id = f"foundr-{run_id}"
        now = datetime.now(UTC)
        provider_name = "demo_fixture" if payload.use_demo_fixture else self.settings.llm_provider
        model_name = (
            "static-demo-fixture"
            if payload.use_demo_fixture
            else (
                self.settings.gemini_model
                if self.settings.llm_provider == "gemini"
                else self.settings.open_weight_model
            )
        )

        initial_agents: dict[AgentType, AgentRunState] = {
            agent_type: AgentRunState(agent_type=agent_type, label=label, status="pending")
            for agent_type, label in AGENT_LABELS.items()
        }

        run = ResearchRunStatus(
            id=run_id,
            project_id=project.id,
            thread_id=thread_id,
            status="pending",
            agents=initial_agents,
            is_demo_fixture=payload.use_demo_fixture,
            provider=provider_name,
            model=model_name,
            created_at=now,
            updated_at=now,
        )
        await self.repo.create_run(run)

        initial_state = {
            "research_run_id": str(run_id),
            "project_id": str(project.id),
            "venture": project.model_dump(
                include={
                    "name",
                    "idea",
                    "industry",
                    "geography",
                    "target_customers",
                    "business_stage",
                    "budget",
                    "qualification_criteria",
                },
                mode="json",
            ),
            "is_demo_fixture": payload.use_demo_fixture,
            "agent_results": {},
            "revision_targets": [],
            "revision_feedback": "",
            "revision_count": 0,
            "approval_status": "pending",
        }

        task = asyncio.create_task(self._execute_initial_run(run_id, thread_id, initial_state))
        self._tasks[run_id] = task
        task.add_done_callback(lambda _t: self._tasks.pop(run_id, None))
        return await self.repo.get_run(run_id)

    async def _execute_initial_run(self, run_id: UUID, thread_id: str, initial_state: dict) -> None:
        config = {"configurable": {"thread_id": thread_id}}
        try:
            await self.graph.ainvoke(initial_state, config=config)
        except Exception as exc:
            safe = redact_secrets(str(exc)) or "Research workflow execution failed."
            logger.exception("Workflow execution error for run %s: %s", run_id, safe)
            await self.repo.update_run_status(
                run_id,
                status="failed",
                error_code="WORKFLOW_ERROR",
                error_message=safe,
            )

    async def submit_review(self, run_id: UUID, decision: ReviewDecisionRequest) -> ResearchRunStatus:
        """Idempotently resume the interrupted LangGraph thread with Command(resume=...)."""
        lock = self._run_locks.setdefault(run_id, asyncio.Lock())
        if lock.locked():
            raise WorkflowConflictError("A review submission for this research run is already in progress.")

        async with lock:
            if self._ensure_ready is not None:
                await self._ensure_ready()
            run = await self.repo.get_run(run_id)
            if run.status != "awaiting_human_review":
                raise WorkflowConflictError(
                    f"Run '{run_id}' is currently '{run.status}' and cannot accept a review decision."
                )

            config = {"configurable": {"thread_id": run.thread_id}}
            try:
                await self.graph.ainvoke(resume_command(decision), config=config)
            except Exception as exc:
                safe = redact_secrets(str(exc)) or "Failed to resume workflow after human review."
                logger.exception("Resume failed for run %s: %s", run_id, safe)
                await self.repo.update_run_status(
                    run_id,
                    status="failed",
                    error_code="RESUME_ERROR",
                    error_message=safe,
                )
            return await self.repo.get_run(run_id)

    async def wait_for_run(self, run_id: UUID, timeout: float = 15.0) -> ResearchRunStatus:
        """Await an active background task (primarily used by tests and synchronous checks)."""
        task = self._tasks.get(run_id)
        if task:
            await asyncio.wait_for(asyncio.shield(task), timeout=timeout)
        return await self.repo.get_run(run_id)

    async def shutdown(self) -> None:
        """Cancel any unfinished background tasks cleanly on app shutdown."""
        pending = list(self._tasks.values())
        for task in pending:
            task.cancel()
        if pending:
            await asyncio.gather(*pending, return_exceptions=True)

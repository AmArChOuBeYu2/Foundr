"""FastAPI application factory, middleware, error handling, and lifecycle management."""

import asyncio
from collections.abc import Callable
from contextlib import asynccontextmanager
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.health import router as health_router
from app.api.v1.projects import router as projects_router
from app.api.v1.reports import router as reports_router
from app.api.v1.research import router as research_router
from app.core.config import Settings, get_settings
from app.core.errors import DatabaseUnavailableError, FoundrError
from app.core.logging import configure_logging, redact_secrets
from app.core.security import SlidingWindowRateLimiter
from app.db.checkpointer import create_checkpointer, setup_checkpointer_idempotent
from app.db.repository import InMemoryRepository, PostgresRepository, ResearchRepository
from app.providers.llm import LLMProvider
from app.providers.search import WebSearchProvider
from app.workflow.runner import WorkflowService

logger = configure_logging()


def create_app(
    *,
    settings: Settings | None = None,
    repo_override: ResearchRepository | None = None,
    llm_factory: Callable[[], LLMProvider] | None = None,
    search_factory: Callable[[], WebSearchProvider] | None = None,
) -> FastAPI:
    """Create configured FastAPI application with LangGraph checkpointer lifecycle."""
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app_instance: FastAPI):
        repo: ResearchRepository
        pg_repo: PostgresRepository | None = None
        init_task: asyncio.Task[None] | None = None
        init_lock = asyncio.Lock()
        persistence_ready = False

        try:
            if repo_override is not None:
                repo = repo_override
            elif cfg.use_postgres:
                pg_repo = PostgresRepository(cfg.database_url)
                repo = pg_repo
            else:
                repo = InMemoryRepository()

            shared_pool = pg_repo.pool if pg_repo is not None else None
            async with create_checkpointer(cfg, pool=shared_pool, defer_setup=True) as checkpointer:
                async def ensure_persistence_ready() -> None:
                    nonlocal persistence_ready
                    if persistence_ready:
                        return
                    async with init_lock:
                        if persistence_ready:
                            return
                        try:
                            if pg_repo is not None:
                                await pg_repo.ensure_ready()
                            await setup_checkpointer_idempotent(checkpointer)
                            persistence_ready = True
                        except FoundrError:
                            raise
                        except Exception as exc:
                            safe = redact_secrets(str(exc)) or type(exc).__name__
                            raise DatabaseUnavailableError(safe) from exc

                async def bootstrap_persistence() -> None:
                    try:
                        await ensure_persistence_ready()
                    except FoundrError as exc:
                        logger.error(
                            "PostgreSQL startup initialization failed: %s",
                            redact_secrets(str(exc)),
                        )

                workflow = WorkflowService(
                    settings=cfg,
                    repo=repo,
                    checkpointer=checkpointer,
                    ensure_ready=ensure_persistence_ready if pg_repo is not None else None,
                    llm_factory=llm_factory,
                    search_factory=search_factory,
                )
                app_instance.state.settings = cfg
                app_instance.state.repo = repo
                app_instance.state.workflow = workflow
                app_instance.state.rate_limiter = SlidingWindowRateLimiter(
                    max_requests=cfg.rate_limit_research_per_minute,
                    window_seconds=60,
                )

                if pg_repo is not None:
                    init_task = asyncio.create_task(bootstrap_persistence())

                try:
                    yield
                finally:
                    if init_task is not None and not init_task.done():
                        init_task.cancel()
                        await asyncio.gather(init_task, return_exceptions=True)
                    await workflow.shutdown()
        finally:
            if pg_repo is not None:
                await pg_repo.close()

    application = FastAPI(
        title=cfg.app_name,
        version=cfg.app_version,
        description="FOUNDR AI-powered venture intelligence API with human-in-the-loop governance.",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type", "Authorization", "X-Request-ID"],
    )

    @application.middleware("http")
    async def request_id_middleware(request: Request, call_next):
        request_id = request.headers.get("X-Request-ID") or str(uuid4())
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    @application.exception_handler(FoundrError)
    async def foundr_error_handler(request: Request, exc: FoundrError):
        req_id = getattr(request.state, "request_id", str(uuid4()))
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": {
                    "code": exc.code,
                    "message": redact_secrets(exc.message),
                    "request_id": req_id,
                }
            },
            headers={"X-Request-ID": req_id},
        )

    @application.exception_handler(HTTPException)
    async def http_error_handler(request: Request, exc: HTTPException):
        req_id = getattr(request.state, "request_id", str(uuid4()))
        safe_detail = redact_secrets(exc.detail) if isinstance(exc.detail, str) else exc.detail
        message = safe_detail if isinstance(safe_detail, str) else "Request failed."
        code = "RATE_LIMITED" if exc.status_code == 429 else "HTTP_ERROR"
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "detail": safe_detail,
                "error": {
                    "code": code,
                    "message": message,
                    "request_id": req_id,
                },
            },
            headers={"X-Request-ID": req_id},
        )

    @application.exception_handler(Exception)
    async def unhandled_error_handler(request: Request, exc: Exception):
        req_id = getattr(request.state, "request_id", str(uuid4()))
        logger.exception("Unhandled exception [request_id=%s]: %s", req_id, redact_secrets(str(exc)))
        return JSONResponse(
            status_code=500,
            content={
                "error": {
                    "code": "INTERNAL_ERROR",
                    "message": "An unexpected server error occurred.",
                    "request_id": req_id,
                }
            },
            headers={"X-Request-ID": req_id},
        )

    application.include_router(health_router)
    application.include_router(projects_router, prefix="/api/v1")
    application.include_router(research_router, prefix="/api/v1")
    application.include_router(reports_router, prefix="/api/v1")

    return application


app = create_app()

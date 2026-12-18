"""LangGraph checkpointer lifecycle (MemorySaver locally, AsyncPostgresSaver in production)."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import psycopg
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import MemorySaver
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool

from app.core.config import Settings
from app.core.logging import configure_logging, redact_secrets

logger = configure_logging()


async def setup_checkpointer_idempotent(checkpointer: BaseCheckpointSaver) -> None:
    """Run checkpointer schema migrations only when checkpoint_migrations is missing or behind."""
    if not isinstance(checkpointer, AsyncPostgresSaver):
        return

    expected_latest = len(checkpointer.MIGRATIONS) - 1
    try:
        async with checkpointer._cursor() as cur:
            await cur.execute(
                "SELECT CASE WHEN to_regclass('public.checkpoint_migrations') IS NOT NULL "
                "THEN (SELECT COALESCE(MAX(v), -1) FROM checkpoint_migrations) ELSE -1 END AS v"
            )
            row = await cur.fetchone()
            if row is not None and isinstance(row, dict) and (row.get("v") or -1) >= expected_latest:
                return
    except (psycopg.Error, TimeoutError, OSError) as exc:
        # Fall back cleanly to upstream setup() if version probe is inconclusive.
        logger.debug("Checkpointer migration probe skipped: %s", redact_secrets(str(exc)))

    await checkpointer.setup()


@asynccontextmanager
async def create_checkpointer(
    settings: Settings,
    *,
    pool: AsyncConnectionPool | None = None,
    defer_setup: bool = False,
) -> AsyncIterator[BaseCheckpointSaver]:
    """Yield persistent AsyncPostgresSaver when DATABASE_URL is configured, else MemorySaver."""
    if settings.use_postgres:
        logger.info("Initializing persistent LangGraph AsyncPostgresSaver checkpointer.")
        if pool is not None:
            checkpointer = AsyncPostgresSaver(pool)
            if not defer_setup:
                await setup_checkpointer_idempotent(checkpointer)
            yield checkpointer
            return

        async with AsyncConnectionPool(
            conninfo=settings.database_url,
            min_size=0,
            max_size=5,
            timeout=15.0,
            max_idle=300.0,
            check=AsyncConnectionPool.check_connection,
            open=False,
            kwargs={"autocommit": True, "prepare_threshold": None, "connect_timeout": 5},
        ) as owned_pool:
            await owned_pool.open(wait=False)
            checkpointer = AsyncPostgresSaver(owned_pool)
            if not defer_setup:
                await setup_checkpointer_idempotent(checkpointer)
            yield checkpointer
    else:
        logger.info("DATABASE_URL not set; using in-memory LangGraph MemorySaver (local dev only).")
        yield MemorySaver()

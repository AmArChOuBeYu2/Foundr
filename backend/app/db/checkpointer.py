"""LangGraph checkpointer lifecycle (MemorySaver locally, AsyncPostgresSaver in production)."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import MemorySaver
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool

from app.core.config import Settings
from app.core.logging import configure_logging

logger = configure_logging()


@asynccontextmanager
async def create_checkpointer(settings: Settings) -> AsyncIterator[BaseCheckpointSaver]:
    """Yield persistent AsyncPostgresSaver when DATABASE_URL is configured, else MemorySaver."""
    if settings.use_postgres:
        logger.info("Initializing persistent LangGraph AsyncPostgresSaver checkpointer.")
        async with AsyncConnectionPool(
            conninfo=settings.database_url,
            min_size=1,
            max_size=5,
            timeout=15.0,
            max_idle=300.0,
            check=AsyncConnectionPool.check_connection,
            open=False,
            kwargs={"autocommit": True, "prepare_threshold": None},
        ) as pool:
            await pool.open()
            checkpointer = AsyncPostgresSaver(pool)
            await checkpointer.setup()
            yield checkpointer
    else:
        logger.info("DATABASE_URL not set; using in-memory LangGraph MemorySaver (local dev only).")
        yield MemorySaver()

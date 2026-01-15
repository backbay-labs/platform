"""Database session management and engine creation.

Provides async SQLAlchemy engine and session factory using
the commons infrastructure helpers.
"""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import TYPE_CHECKING

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from segrada_commons.infra.db import create_async_engine_from_config, create_session_factory
from segrada_commons import get_logger

from backend.config import get_settings

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncEngine

logger = get_logger(__name__)

# Module-level engine and session factory (created on first access)
_engine: "AsyncEngine | None" = None
_session_factory: async_sessionmaker[AsyncSession] | None = None


def get_engine() -> "AsyncEngine":
    """Get or create the async database engine.

    Returns:
        The SQLAlchemy async engine.

    Raises:
        RuntimeError: If engine creation fails.
    """
    global _engine
    if _engine is None:
        settings = get_settings()
        logger.info("creating_db_engine dsn_preview=%s...", settings.db.dsn[:50])
        _engine = create_async_engine_from_config(settings.db)
    return _engine


def get_session_factory() -> async_sessionmaker[AsyncSession]:
    """Get or create the session factory.

    Returns:
        Async session factory for creating database sessions.
    """
    global _session_factory
    if _session_factory is None:
        engine = get_engine()
        _session_factory = create_session_factory(engine)
        logger.info("session_factory_created")
    return _session_factory


async def get_db_session() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency for database sessions.

    Yields:
        An async database session that auto-commits on success
        or rolls back on exception.

    Example:
        @router.get("/items")
        async def list_items(db: AsyncSession = Depends(get_db_session)):
            result = await db.execute(select(Item))
            return result.scalars().all()
    """
    factory = get_session_factory()
    async with factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


@asynccontextmanager
async def session_scope() -> AsyncGenerator[AsyncSession, None]:
    """Context manager for database sessions outside of FastAPI.

    Useful for background tasks, tests, or scripts that need
    database access without FastAPI's dependency injection.

    Example:
        async with session_scope() as session:
            result = await session.execute(select(User))
    """
    factory = get_session_factory()
    async with factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


async def check_db_connection() -> bool:
    """Check if the database is reachable.

    Used by health checks to verify database connectivity.

    Returns:
        True if connection succeeds, False otherwise.
    """
    try:
        engine = get_engine()
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return True
    except Exception as e:
        logger.warning("db_connection_check_failed error=%s", str(e))
        return False


async def dispose_engine() -> None:
    """Dispose the database engine.

    Should be called during application shutdown to clean up
    connection pools.
    """
    global _engine, _session_factory
    if _engine is not None:
        logger.info("disposing_db_engine")
        await _engine.dispose()
        _engine = None
        _session_factory = None


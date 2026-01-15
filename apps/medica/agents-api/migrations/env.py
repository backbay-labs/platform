"""Alembic environment configuration.

Configures async migrations with SQLAlchemy and loads
connection string from environment variables.
"""

import asyncio
import os
from logging.config import fileConfig

from alembic import context
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

# Import the models to ensure they're registered with Base.metadata
from backend.models import Base

# this is the Alembic Config object
config = context.config

# Interpret the config file for Python logging.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# Model's MetaData object for 'autogenerate' support
target_metadata = Base.metadata


def get_url() -> str:
    """Get database URL from environment or alembic.ini.

    Priority:
    1. DATABASE_URL environment variable
    2. DATABASE_DIRECT_URL environment variable (for migrations)
    3. sqlalchemy.url from alembic.ini

    Note: For migrations, prefer a direct (non-pooled) connection,
    especially when using connection poolers like PgBouncer.
    """
    # Try direct URL first (preferred for migrations)
    url = os.environ.get("DATABASE_DIRECT_URL")
    if url:
        # Alembic uses sync driver, convert asyncpg to psycopg
        if "+asyncpg" in url:
            url = url.replace("+asyncpg", "")
        return url

    # Fall back to standard DATABASE_URL
    url = os.environ.get("DATABASE_URL")
    if url:
        # Alembic uses sync driver, convert asyncpg to psycopg
        if "+asyncpg" in url:
            url = url.replace("+asyncpg", "")
        return url

    # Fall back to alembic.ini config
    ini_url = config.get_main_option("sqlalchemy.url")
    if ini_url:
        return ini_url

    raise RuntimeError(
        "No database URL found. Set DATABASE_URL or DATABASE_DIRECT_URL "
        "environment variable, or configure sqlalchemy.url in alembic.ini"
    )


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode.

    This configures the context with just a URL and not an Engine,
    though an Engine is acceptable here as well. By skipping the Engine
    creation we don't even need a DBAPI to be available.

    Calls to context.execute() here emit the given string to the
    script output.
    """
    url = get_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    """Run migrations with the given connection."""
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
        compare_server_default=True,
    )

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """Run migrations in 'online' mode using async engine."""
    configuration = config.get_section(config.config_ini_section, {})
    configuration["sqlalchemy.url"] = get_url()

    connectable = async_engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode.

    In this scenario we need to create an Engine and associate a
    connection with the context.
    """
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()

"""Admin API endpoints.

Provides administrative and debugging endpoints.
"""

from fastapi import APIRouter
from pydantic import BaseModel

from segrada_commons import get_logger

from backend.config import get_settings
from backend.services.db import check_db_connection

logger = get_logger(__name__)
router = APIRouter()


class DbHealthResponse(BaseModel):
    """Database health check response."""

    status: str
    message: str


class ConfigResponse(BaseModel):
    """Sanitized configuration response."""

    env: str
    debug: bool
    auth_required: bool
    db_pool_size: int
    telemetry_log_level: str
    openai_model: str


@router.get(
    "/db-health",
    response_model=DbHealthResponse,
    summary="Database health",
    description="Check database connectivity.",
)
async def db_health() -> DbHealthResponse:
    """Check database health."""
    is_healthy = await check_db_connection()

    if is_healthy:
        return DbHealthResponse(
            status="ok",
            message="Database connection successful",
        )
    else:
        return DbHealthResponse(
            status="error",
            message="Database connection failed",
        )


@router.get(
    "/config",
    response_model=ConfigResponse,
    summary="View configuration",
    description="View sanitized (no secrets) configuration.",
)
async def view_config() -> ConfigResponse:
    """View sanitized configuration."""
    settings = get_settings()

    return ConfigResponse(
        env=settings.env,
        debug=settings.debug,
        auth_required=settings.auth_required,
        db_pool_size=settings.db.pool_size,
        telemetry_log_level=settings.telemetry.log_level,
        openai_model=settings.openai.default.model,
    )


@router.get(
    "/ping",
    summary="Ping",
    description="Simple ping endpoint for basic connectivity testing.",
)
async def ping() -> dict[str, str]:
    """Simple ping."""
    return {"message": "pong"}

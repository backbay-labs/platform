"""Health check endpoints.

Provides liveness and readiness probes for Kubernetes/Docker
and infrastructure monitoring.
"""

from fastapi import APIRouter, status
from pydantic import BaseModel

from segrada_commons import get_logger

from backend.services.db import check_db_connection

logger = get_logger(__name__)
router = APIRouter()


class HealthStatus(BaseModel):
    """Health check response model."""

    status: str
    details: dict[str, str] | None = None


@router.get(
    "/live",
    response_model=HealthStatus,
    summary="Liveness probe",
    description="Returns OK if the service is running. Does not check dependencies.",
)
async def liveness() -> HealthStatus:
    """Liveness probe - checks if the service is running.

    This endpoint should return quickly and does not check
    external dependencies. Use for Kubernetes liveness probes.
    """
    return HealthStatus(status="ok")


@router.get(
    "/ready",
    response_model=HealthStatus,
    summary="Readiness probe",
    description="Returns OK if the service is ready to handle requests.",
    responses={
        200: {"description": "Service is ready"},
        503: {"description": "Service is not ready"},
    },
)
async def readiness() -> HealthStatus:
    """Readiness probe - checks if the service can handle requests.

    Verifies connectivity to required dependencies:
    - Database connection

    Use for Kubernetes readiness probes.
    """
    details: dict[str, str] = {}
    is_ready = True

    # Check database
    if await check_db_connection():
        details["database"] = "ok"
    else:
        details["database"] = "unavailable"
        is_ready = False

    status_value = "ok" if is_ready else "degraded"

    if not is_ready:
        logger.warning("readiness_check_failed details=%s", details)

    return HealthStatus(status=status_value, details=details)


@router.get(
    "",
    response_model=HealthStatus,
    summary="Basic health check",
    description="Alias for liveness check.",
)
async def health() -> HealthStatus:
    """Basic health check - alias for liveness."""
    return await liveness()

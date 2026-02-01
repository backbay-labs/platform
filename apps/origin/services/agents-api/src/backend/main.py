"""FastAPI application factory and configuration.

Creates and configures the FastAPI app with routers, middleware,
exception handlers, and lifecycle events.
"""

from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from segrada_commons import (
    ErrorCode,
    ErrorPayload,
    ServiceError,
    clear_context,
    configure_logging,
    get_logger,
    new_correlation_id,
    set_request_id,
)

from backend.config import get_settings
from backend.endpoints import (
    admin,
    agent,
    agent_ui,
    blocks,
    episodes,
    health,
    kernel_orchestrator,
    missions,
)
from backend.services.db import check_db_connection, dispose_engine

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None]:
    """Application lifespan manager.

    Handles startup and shutdown tasks:
    - Startup: Configure logging, verify DB connection
    - Shutdown: Dispose database engine
    """
    settings = get_settings()

    # Startup
    logger.info("app_starting env=%s debug=%s", settings.env, settings.debug)

    # Check database connection on startup
    if await check_db_connection():
        logger.info("db_connection_verified")
    else:
        logger.warning("db_connection_failed_on_startup")

    yield

    # Shutdown
    logger.info("app_shutting_down")
    await dispose_engine()
    logger.info("app_shutdown_complete")


def create_app() -> FastAPI:
    """Create and configure the FastAPI application.

    Returns:
        Configured FastAPI application instance.
    """
    settings = get_settings()

    # Configure logging first
    configure_logging(settings.telemetry)

    # Create the app
    app = FastAPI(
        title="Segrada Agent Backend",
        description="FastAPI backend for Segrada's agent system (Glyph)",
        version="0.1.0",
        lifespan=lifespan,
        debug=settings.debug,
    )

    # Configure CORS
    allow_origins: list[str] = []
    allow_origin_regex: str | None = None
    if settings.env == "dev":
        # Allow local dev origins while still supporting credentials (wildcard origins
        # are invalid when allow_credentials=True).
        allow_origin_regex = r"^https?://(localhost|127\\.0\\.0\\.1)(:\\d+)?$"

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allow_origins,
        allow_origin_regex=allow_origin_regex,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Register exception handlers
    _register_exception_handlers(app)

    # Register middleware
    _register_middleware(app)

    # Register routers
    app.include_router(health.router, prefix="/health", tags=["health"])
    app.include_router(missions.router, prefix="/missions", tags=["missions"])
    app.include_router(blocks.router, prefix="/blocks", tags=["blocks"])
    app.include_router(episodes.router, prefix="/episodes", tags=["episodes"])
    app.include_router(agent.router, prefix="/agent", tags=["agent"])
    app.include_router(agent_ui.router, prefix="/agent-ui", tags=["agent-ui"])
    app.include_router(
        kernel_orchestrator.router, prefix="/kernel", tags=["kernel-orchestrator"]
    )
    app.include_router(admin.router, prefix="/admin", tags=["admin"])

    logger.info("app_created routes=%d", len(app.routes))

    return app


def _register_exception_handlers(app: FastAPI) -> None:
    """Register global exception handlers."""

    @app.exception_handler(ServiceError)
    async def service_error_handler(
        request: Request, exc: ServiceError
    ) -> JSONResponse:
        """Handle ServiceError exceptions."""
        request_id = getattr(request.state, "request_id", None)
        payload = exc.to_payload(request_id=request_id)

        status_code = _error_code_to_status(exc.code)

        logger.warning(
            "service_error error_code=%s message=%s status_code=%d",
            exc.code.value,
            exc.message,
            status_code,
        )

        return JSONResponse(
            status_code=status_code,
            content=payload.model_dump(mode="json"),
        )

    @app.exception_handler(Exception)
    async def generic_exception_handler(
        request: Request, exc: Exception
    ) -> JSONResponse:
        """Handle unexpected exceptions."""
        request_id = getattr(request.state, "request_id", None)

        logger.exception(
            "unhandled_exception error=%s request_id=%s",
            str(exc),
            request_id,
        )

        payload = ErrorPayload(
            code=ErrorCode.INTERNAL_ERROR,
            message="An internal error occurred",
            request_id=request_id,
        )

        return JSONResponse(
            status_code=500,
            content=payload.model_dump(mode="json"),
        )


def _register_middleware(app: FastAPI) -> None:
    """Register custom middleware."""

    @app.middleware("http")
    async def correlation_id_middleware(request: Request, call_next: Any) -> Any:
        """Add correlation ID to all requests."""
        # Check for existing correlation ID in header
        correlation_id = request.headers.get("X-Correlation-ID")
        if not correlation_id:
            correlation_id = new_correlation_id()
        else:
            # Set it in context if provided
            from segrada_commons import set_correlation_id

            set_correlation_id(correlation_id)

        # Also set as request ID
        set_request_id(correlation_id)
        request.state.request_id = correlation_id

        try:
            response = await call_next(request)
            response.headers["X-Correlation-ID"] = correlation_id
            return response
        finally:
            clear_context()


def _error_code_to_status(code: ErrorCode) -> int:
    """Map ErrorCode to HTTP status code."""
    mapping = {
        ErrorCode.VALIDATION_ERROR: 400,
        ErrorCode.UNAUTHENTICATED: 401,
        ErrorCode.PERMISSION_DENIED: 403,
        ErrorCode.NOT_FOUND: 404,
        ErrorCode.CONFLICT: 409,
        ErrorCode.RATE_LIMITED: 429,
        ErrorCode.INTERNAL_ERROR: 500,
        ErrorCode.DEPENDENCY_FAILURE: 503,
    }
    return mapping.get(code, 500)


# Create the app instance
app = create_app()

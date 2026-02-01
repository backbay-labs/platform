"""
HTTP API Server for Cyntra kernel.

Provides REST endpoints for issues CRUD, dispatch, and real-time streaming.
Wraps existing kernel components (StateManager, Dispatcher, EventReader).
"""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path
from typing import TYPE_CHECKING, Any, AsyncGenerator

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from cyntra.infra.api.auth import verify_api_key

if TYPE_CHECKING:
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.infra.observability.events import EventReader
    from cyntra.core.state.manager import StateManager


class AppState:
    """Application state container for dependency injection."""

    def __init__(self) -> None:
        self.config: KernelConfig | None = None
        self.state_manager: StateManager | None = None
        self.event_reader: EventReader | None = None
        self.config_path: Path = Path(".cyntra/config.yaml")


# Global state instance
_state = AppState()


def get_state() -> AppState:
    """Get the application state."""
    return _state


def get_config() -> "KernelConfig":
    """Get the kernel configuration."""
    state = get_state()
    if state.config is None:
        from cyntra.core.scheduler.routing import KernelConfig

        state.config = KernelConfig.load(state.config_path)
    return state.config


def get_state_manager() -> "StateManager":
    """Get the state manager."""
    state = get_state()
    if state.state_manager is None:
        from cyntra.core.state.manager import StateManager

        state.state_manager = StateManager(get_config())
    return state.state_manager


def get_event_reader() -> "EventReader":
    """Get the event reader."""
    state = get_state()
    if state.event_reader is None:
        from cyntra.infra.observability.events import EventReader

        config = get_config()
        state.event_reader = EventReader(config.logs_dir)
    return state.event_reader


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    """Application lifespan manager."""
    # Startup
    state = get_state()

    # Load config from environment or default
    import os

    config_path = os.environ.get("CYNTRA_CONFIG", ".cyntra/config.yaml")
    state.config_path = Path(config_path)

    # Lazy initialization - components created on first access
    yield

    # Shutdown
    state.config = None
    state.state_manager = None
    state.event_reader = None


def create_app(config_path: str | Path | None = None) -> FastAPI:
    """
    Create the FastAPI application.

    Args:
        config_path: Path to .cyntra/config.yaml

    Returns:
        Configured FastAPI application
    """
    if config_path:
        get_state().config_path = Path(config_path)

    app = FastAPI(
        title="Cyntra Kernel API",
        description="REST + WebSocket interface for Cyntra kernel orchestration",
        version="1.0.0",
        lifespan=lifespan,
    )

    # CORS middleware for browser clients
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://localhost:*",
            "http://127.0.0.1:*",
            "https://*.anthropic.com",
        ],
        allow_origin_regex=r"^https?://(localhost|127\\.0\\.0\\.1)(:\\d+)?$|^https://.*\\.anthropic\\.com$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Import and register routes
    from cyntra.infra.api.routes import (
        audio,
        dispatch,
        events,
        gates,
        issues,
        marketplace,
        render,
        runs,
        sentinel,
        status,
    )

    # Public endpoints (no auth required)
    app.include_router(
        status.router,
        prefix="/api",
        tags=["status"],
    )

    # Protected endpoints (require API key)
    app.include_router(
        issues.router,
        prefix="/api/issues",
        tags=["issues"],
        dependencies=[Depends(verify_api_key)],
    )
    app.include_router(
        dispatch.router,
        prefix="/api",
        tags=["dispatch"],
        dependencies=[Depends(verify_api_key)],
    )
    app.include_router(
        runs.router,
        prefix="/api/runs",
        tags=["runs"],
        dependencies=[Depends(verify_api_key)],
    )
    app.include_router(
        gates.router,
        prefix="/api/gates",
        tags=["gates"],
        dependencies=[Depends(verify_api_key)],
    )
    app.include_router(
        events.router,
        prefix="/api/events",
        tags=["events"],
        dependencies=[Depends(verify_api_key)],
    )

    # Audio endpoints (bb-audio service)
    app.include_router(
        audio.router,
        prefix="/v1",
        tags=["audio"],
        dependencies=[Depends(verify_api_key)],
    )
    
    # Marketplace endpoints (Aegis Net)
    app.include_router(
        marketplace.router,
        prefix="/api/market",
        tags=["marketplace"],
        dependencies=[Depends(verify_api_key)],
    )

    # Render endpoints (Run Film video generation)
    app.include_router(
        render.router,
        prefix="/api/render",
        tags=["render"],
        dependencies=[Depends(verify_api_key)],
    )

    # Sentinel endpoints (BayChat sentinel gateway)
    # Sentinel requests use Ed25519 signatures for auth instead of API keys
    app.include_router(
        sentinel.router,
        prefix="/api/sentinel",
        tags=["sentinel"],
    )

    @app.get("/", include_in_schema=False)
    async def root() -> dict[str, str]:
        """Root endpoint with API info."""
        return {
            "name": "Cyntra Kernel API",
            "version": "1.0.0",
            "docs": "/docs",
            "openapi": "/openapi.json",
        }

    return app


def run_server(
    host: str = "0.0.0.0",
    port: int = 8080,
    reload: bool = False,
    config_path: str | Path | None = None,
) -> None:
    """
    Run the API server using uvicorn.

    Args:
        host: Host to bind to
        port: Port to listen on
        reload: Enable auto-reload for development
        config_path: Path to kernel config
    """
    import uvicorn

    if config_path:
        get_state().config_path = Path(config_path)

    uvicorn.run(
        "cyntra.infra.api.server:create_app",
        host=host,
        port=port,
        reload=reload,
        factory=True,
    )

"""FastAPI dependencies for the backend service.

Provides injectable dependencies for routes including:
- Database sessions
- Application settings
- Current user context
- Agent service
"""

from collections.abc import AsyncGenerator
from typing import Annotated

from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from segrada_commons import get_logger, set_user_id
from pathlib import Path

from segrada_agents import (
    AgentSettings,
    GlyphAgentService,
    KernelOrchestratorService,
    RepositoryBundle,
    InMemoryBlocksRepository,
    InMemoryEpisodesRepository,
    InMemoryGraphRepository,
    InMemoryMissionsRepository,
    InMemorySemanticMemory,
    InMemoryUserProfileRepository,
)

from backend.config import AppSettings, get_settings
from backend.services.db import get_db_session

logger = get_logger(__name__)

# Type aliases for cleaner dependency injection
SettingsDep = Annotated[AppSettings, Depends(get_settings)]
DbSessionDep = Annotated[AsyncSession, Depends(get_db_session)]


async def get_app_settings() -> AppSettings:
    """Get application settings.

    This is a thin wrapper around get_settings() that can be
    used as a FastAPI dependency.
    """
    return get_settings()


async def get_current_user(
    settings: SettingsDep,
    x_user_id: Annotated[str | None, Header()] = None,
) -> str:
    """Extract and validate the current user.

    MVP Implementation:
    - If auth_required is False, accepts X-User-Id header or returns dev user
    - If auth_required is True, JWT validation would go here

    Args:
        settings: Application settings
        x_user_id: Optional user ID from header (for dev/testing)

    Returns:
        The authenticated user's ID

    Raises:
        HTTPException: If auth is required and no valid credentials
    """
    if not settings.auth_required:
        # Development mode: accept header or use default
        user_id = x_user_id or "dev-user"
        set_user_id(user_id)
        return user_id

    # Production mode: require authentication
    # TODO: Implement JWT validation
    if not x_user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )

    set_user_id(x_user_id)
    return x_user_id


# Dependency type alias
CurrentUserDep = Annotated[str, Depends(get_current_user)]


# Agent service singleton
_agent_service: GlyphAgentService | None = None
_kernel_orchestrator_service: KernelOrchestratorService | None = None
_repos: RepositoryBundle | None = None


def _get_or_create_repos() -> RepositoryBundle:
    """Get or create the repository bundle.

    For MVP, uses in-memory repositories. Can be replaced with
    database-backed repos later.
    """
    global _repos
    if _repos is None:
        logger.info("creating_in_memory_repos")
        _repos = RepositoryBundle(
            missions=InMemoryMissionsRepository(),
            blocks=InMemoryBlocksRepository(),
            episodes=InMemoryEpisodesRepository(),
            profiles=InMemoryUserProfileRepository(),
            semantic_memory=InMemorySemanticMemory(),
            graph=InMemoryGraphRepository(),
        )
    return _repos


def _discover_repo_root(start: Path) -> Path:
    for candidate in (start,) + tuple(start.parents):
        if (candidate / ".cyntra" / "config.yaml").exists():
            return candidate
        if (candidate / ".git").exists():
            return candidate
    return start


def _get_or_create_agent_service(settings: AppSettings) -> GlyphAgentService:
    """Get or create the agent service singleton.

    Creates the GlyphAgentService with appropriate settings and
    repository implementations.
    """
    global _agent_service
    if _agent_service is None:
        logger.info("creating_agent_service")
        agent_settings = settings.to_agent_settings()
        repos = _get_or_create_repos()

        # Create OpenAI client if API key is available
        openai_client = None
        api_key = settings.openai.default.api_key
        if api_key:
            try:
                from openai import AsyncOpenAI

                openai_client = AsyncOpenAI(api_key=api_key)
                logger.info("openai_client_created")
            except ImportError:
                logger.warning("openai_package_not_installed")
            except Exception as e:
                logger.warning("openai_client_creation_failed error=%s", str(e))

        _agent_service = GlyphAgentService(
            config=agent_settings,
            repos=repos,
            openai_client=openai_client,
        )

    return _agent_service


def _get_or_create_kernel_orchestrator_service(
    settings: AppSettings,
) -> KernelOrchestratorService:
    """Get or create the Kernel Orchestrator service singleton."""
    global _kernel_orchestrator_service
    if _kernel_orchestrator_service is None:
        logger.info("creating_kernel_orchestrator_service")
        agent_settings = settings.to_agent_settings()
        repo_root = _discover_repo_root(Path(__file__).resolve())
        config_path = repo_root / ".cyntra" / "config.yaml"
        _kernel_orchestrator_service = KernelOrchestratorService(
            config=agent_settings,
            repo_root=repo_root,
            config_path=config_path if config_path.exists() else None,
        )
    return _kernel_orchestrator_service


async def get_agent_service(settings: SettingsDep) -> GlyphAgentService:
    """Get the agent service.

    FastAPI dependency that provides access to the GlyphAgentService.
    The service is created once and reused across requests.
    """
    return _get_or_create_agent_service(settings)


AgentServiceDep = Annotated[GlyphAgentService, Depends(get_agent_service)]


async def get_kernel_orchestrator_service(
    settings: SettingsDep,
) -> KernelOrchestratorService:
    """FastAPI dependency for the Kernel Orchestrator service."""
    return _get_or_create_kernel_orchestrator_service(settings)


KernelOrchestratorServiceDep = Annotated[
    KernelOrchestratorService, Depends(get_kernel_orchestrator_service)
]


async def get_repos() -> RepositoryBundle:
    """Get the repository bundle.

    FastAPI dependency for direct repository access.
    """
    return _get_or_create_repos()


ReposDep = Annotated[RepositoryBundle, Depends(get_repos)]


def reset_singletons() -> None:
    """Reset singleton instances.

    Useful for testing to ensure clean state between tests.
    """
    global _agent_service, _kernel_orchestrator_service, _repos
    _agent_service = None
    _kernel_orchestrator_service = None
    _repos = None
    logger.debug("singletons_reset")

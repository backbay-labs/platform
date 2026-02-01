"""Episodes API endpoints.

Provides query operations for episodes (session memories).
"""

from datetime import date

from fastapi import APIRouter, Query
from pydantic import BaseModel

from segrada_agents import Episode, EpisodeKind

from backend.deps import CurrentUserDep, ReposDep
from backend.services.episodes_service import EpisodeFilters, EpisodesService

router = APIRouter()


# Response models
class EpisodeResponse(BaseModel):
    """Response containing a single episode."""

    episode: Episode


class ListEpisodesResponse(BaseModel):
    """Response containing a list of episodes."""

    items: list[Episode]
    total: int
    limit: int
    offset: int


@router.get(
    "",
    response_model=ListEpisodesResponse,
    summary="List episodes",
    description="List user's episodes with optional filters.",
)
async def list_episodes(
    user_id: CurrentUserDep,
    repos: ReposDep,
    kind: EpisodeKind | None = None,
    mission_id: str | None = None,
    from_date: date | None = Query(None, alias="from"),
    to_date: date | None = Query(None, alias="to"),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> ListEpisodesResponse:
    """List episodes with filters."""
    service = EpisodesService(repos)

    filters = EpisodeFilters(
        kind=kind,
        mission_id=mission_id,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
        offset=offset,
    )

    episodes, total = await service.list_episodes(user_id, filters)

    return ListEpisodesResponse(
        items=episodes,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/recent",
    response_model=ListEpisodesResponse,
    summary="Get recent episodes",
    description="Get the most recent episodes.",
)
async def get_recent_episodes(
    user_id: CurrentUserDep,
    repos: ReposDep,
    limit: int = Query(10, ge=1, le=50),
) -> ListEpisodesResponse:
    """Get recent episodes."""
    service = EpisodesService(repos)
    episodes = await service.get_recent_episodes(user_id, limit)

    return ListEpisodesResponse(
        items=episodes,
        total=len(episodes),
        limit=limit,
        offset=0,
    )


@router.get(
    "/sessions",
    response_model=ListEpisodesResponse,
    summary="Get session episodes",
    description="Get session-type episodes.",
)
async def get_session_episodes(
    user_id: CurrentUserDep,
    repos: ReposDep,
    limit: int = Query(20, ge=1, le=100),
) -> ListEpisodesResponse:
    """Get session episodes."""
    service = EpisodesService(repos)
    episodes = await service.get_session_episodes(user_id, limit)

    return ListEpisodesResponse(
        items=episodes,
        total=len(episodes),
        limit=limit,
        offset=0,
    )


@router.get(
    "/{episode_id}",
    response_model=EpisodeResponse,
    summary="Get an episode",
    description="Get a single episode by ID.",
)
async def get_episode(
    episode_id: str,
    user_id: CurrentUserDep,
    repos: ReposDep,
) -> EpisodeResponse:
    """Get an episode by ID."""
    service = EpisodesService(repos)
    episode = await service.get_episode(user_id, episode_id)
    return EpisodeResponse(episode=episode)

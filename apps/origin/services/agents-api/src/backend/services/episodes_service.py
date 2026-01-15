"""Episodes service - business logic for episode operations.

Provides query operations for episodes (memory units recorded
by the agent after sessions, days, or reflections).
"""

from datetime import date, datetime

from segrada_commons import ErrorCode, ServiceError, get_logger
from segrada_agents import Episode, EpisodeKind, RepositoryBundle

logger = get_logger(__name__)


class EpisodeFilters:
    """Filters for listing episodes."""

    def __init__(
        self,
        kind: EpisodeKind | None = None,
        mission_id: str | None = None,
        from_date: date | None = None,
        to_date: date | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> None:
        self.kind = kind
        self.mission_id = mission_id
        self.from_date = from_date
        self.to_date = to_date
        self.limit = limit
        self.offset = offset


class EpisodesService:
    """Service for episode operations."""

    def __init__(self, repos: RepositoryBundle) -> None:
        """Initialize the service.

        Args:
            repos: Repository bundle for data access.
        """
        self._repos = repos

    async def get_episode(
        self,
        user_id: str,
        episode_id: str,
    ) -> Episode:
        """Get an episode by ID.

        Args:
            user_id: The user requesting the episode.
            episode_id: The episode ID.

        Returns:
            The episode.

        Raises:
            ServiceError: If episode not found or not owned by user.
        """
        episode = await self._repos.episodes.get(episode_id)

        if episode is None:
            raise ServiceError(
                code=ErrorCode.NOT_FOUND,
                message="Episode not found",
                details={"episode_id": episode_id},
            )

        if episode.user_id != user_id:
            raise ServiceError(
                code=ErrorCode.PERMISSION_DENIED,
                message="Not authorized to access this episode",
                details={"episode_id": episode_id},
            )

        return episode

    async def list_episodes(
        self,
        user_id: str,
        filters: EpisodeFilters | None = None,
    ) -> tuple[list[Episode], int]:
        """List episodes for a user.

        Args:
            user_id: The user whose episodes to list.
            filters: Optional filters.

        Returns:
            Tuple of (episodes, total_count).
        """
        if filters is None:
            filters = EpisodeFilters()

        # Get all episodes for user
        all_episodes = await self._repos.episodes.list_for_user(user_id)

        # Apply filters
        filtered = []
        for e in all_episodes:
            if filters.kind and e.kind != filters.kind:
                continue
            if filters.mission_id and e.mission_id != filters.mission_id:
                continue
            if filters.from_date:
                if e.created_at.date() < filters.from_date:
                    continue
            if filters.to_date:
                if e.created_at.date() > filters.to_date:
                    continue
            filtered.append(e)

        # Sort by created_at descending (most recent first)
        filtered.sort(key=lambda x: x.created_at, reverse=True)

        total = len(filtered)

        # Apply pagination
        start = filters.offset
        end = start + filters.limit
        paginated = filtered[start:end]

        return paginated, total

    async def get_recent_episodes(
        self,
        user_id: str,
        limit: int = 10,
    ) -> list[Episode]:
        """Get the most recent episodes for a user.

        Args:
            user_id: The user ID.
            limit: Maximum number of episodes to return.

        Returns:
            List of recent episodes.
        """
        episodes, _ = await self.list_episodes(
            user_id,
            EpisodeFilters(limit=limit),
        )
        return episodes

    async def get_session_episodes(
        self,
        user_id: str,
        limit: int = 20,
    ) -> list[Episode]:
        """Get session episodes for a user.

        Args:
            user_id: The user ID.
            limit: Maximum number of episodes to return.

        Returns:
            List of session episodes.
        """
        episodes, _ = await self.list_episodes(
            user_id,
            EpisodeFilters(kind=EpisodeKind.SESSION, limit=limit),
        )
        return episodes

    async def get_mission_episodes(
        self,
        user_id: str,
        mission_id: str,
    ) -> list[Episode]:
        """Get all episodes for a specific mission.

        Args:
            user_id: The user ID.
            mission_id: The mission ID.

        Returns:
            List of mission episodes.
        """
        episodes, _ = await self.list_episodes(
            user_id,
            EpisodeFilters(mission_id=mission_id, limit=1000),
        )
        return episodes

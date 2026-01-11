"""Missions service - business logic for mission operations.

Provides CRUD operations and business rules for missions,
bridging the API layer with the repository/agent layer.
"""

from datetime import date
from typing import Any

from segrada_commons import ErrorCode, ServiceError, get_logger, new_id, now_utc
from segrada_agents import (
    Mission,
    MissionKind,
    MissionStatus,
    RepositoryBundle,
)
from segrada_agents.schemas.core import MissionPriority
from segrada_agents.schemas.core import MissionConstraints, MissionPreferences

logger = get_logger(__name__)


class MissionFilters:
    """Filters for listing missions."""

    def __init__(
        self,
        status: MissionStatus | None = None,
        kind: MissionKind | None = None,
        archived: bool = False,
        search: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> None:
        self.status = status
        self.kind = kind
        self.archived = archived
        self.search = search
        self.limit = limit
        self.offset = offset


class MissionCreateRequest:
    """Request to create a new mission."""

    def __init__(
        self,
        title: str,
        description: str | None = None,
        kind: MissionKind = MissionKind.OTHER,
        priority: MissionPriority = MissionPriority.MEDIUM,
        planned_start_date: date | None = None,
        deadline_date: date | None = None,
        estimated_total_minutes: int | None = None,
        tags: list[str] | None = None,
        constraints: dict[str, Any] | None = None,
        preferences: dict[str, Any] | None = None,
    ) -> None:
        self.title = title
        self.description = description
        self.kind = kind
        self.priority = priority
        self.planned_start_date = planned_start_date
        self.deadline_date = deadline_date
        self.estimated_total_minutes = estimated_total_minutes
        self.tags = tags or []
        self.constraints = constraints or {}
        self.preferences = preferences or {}


class MissionUpdateRequest:
    """Request to update a mission."""

    def __init__(
        self,
        title: str | None = None,
        description: str | None = None,
        status: MissionStatus | None = None,
        priority: MissionPriority | None = None,
        planned_start_date: date | None = None,
        deadline_date: date | None = None,
        estimated_total_minutes: int | None = None,
        tags: list[str] | None = None,
        archived: bool | None = None,
    ) -> None:
        self.title = title
        self.description = description
        self.status = status
        self.priority = priority
        self.planned_start_date = planned_start_date
        self.deadline_date = deadline_date
        self.estimated_total_minutes = estimated_total_minutes
        self.tags = tags
        self.archived = archived


class MissionsService:
    """Service for mission operations."""

    def __init__(self, repos: RepositoryBundle) -> None:
        """Initialize the service.

        Args:
            repos: Repository bundle for data access.
        """
        self._repos = repos

    async def create_mission(
        self,
        user_id: str,
        request: MissionCreateRequest,
    ) -> Mission:
        """Create a new mission.

        Args:
            user_id: The user creating the mission.
            request: Mission creation request.

        Returns:
            The created mission.
        """
        now = now_utc()
        mission = Mission(
            id=new_id(),
            user_id=user_id,
            title=request.title,
            description=request.description,
            kind=request.kind,
            status=MissionStatus.ACTIVE,
            priority=request.priority,
            created_at=now,
            updated_at=now,
            planned_start_date=request.planned_start_date,
            deadline_date=request.deadline_date,
            estimated_total_minutes=request.estimated_total_minutes,
            tags=request.tags,
            constraints=MissionConstraints(**request.constraints),
            preferences=MissionPreferences(**request.preferences),
        )

        created = await self._repos.missions.create(mission)

        logger.info(
            "mission_created mission_id=%s user_id=%s kind=%s",
            created.id,
            user_id,
            created.kind.value,
        )

        return created

    async def get_mission(
        self,
        user_id: str,
        mission_id: str,
    ) -> Mission:
        """Get a mission by ID.

        Args:
            user_id: The user requesting the mission.
            mission_id: The mission ID.

        Returns:
            The mission.

        Raises:
            ServiceError: If mission not found or not owned by user.
        """
        mission = await self._repos.missions.get(mission_id)

        if mission is None:
            raise ServiceError(
                code=ErrorCode.NOT_FOUND,
                message="Mission not found",
                details={"mission_id": mission_id},
            )

        if mission.user_id != user_id:
            raise ServiceError(
                code=ErrorCode.PERMISSION_DENIED,
                message="Not authorized to access this mission",
                details={"mission_id": mission_id},
            )

        return mission

    async def list_missions(
        self,
        user_id: str,
        filters: MissionFilters | None = None,
    ) -> tuple[list[Mission], int]:
        """List missions for a user.

        Args:
            user_id: The user whose missions to list.
            filters: Optional filters.

        Returns:
            Tuple of (missions, total_count).
        """
        if filters is None:
            filters = MissionFilters()

        # Get all missions for user
        all_missions = await self._repos.missions.list_for_user(user_id)

        # Apply filters
        filtered = []
        for m in all_missions:
            if filters.archived is not None and m.archived != filters.archived:
                continue
            if filters.status and m.status != filters.status:
                continue
            if filters.kind and m.kind != filters.kind:
                continue
            if filters.search:
                search_lower = filters.search.lower()
                if search_lower not in m.title.lower():
                    if not m.description or search_lower not in m.description.lower():
                        continue
            filtered.append(m)

        total = len(filtered)

        # Apply pagination
        start = filters.offset
        end = start + filters.limit
        paginated = filtered[start:end]

        return paginated, total

    async def update_mission(
        self,
        user_id: str,
        mission_id: str,
        request: MissionUpdateRequest,
    ) -> Mission:
        """Update a mission.

        Args:
            user_id: The user updating the mission.
            mission_id: The mission ID.
            request: Update request.

        Returns:
            The updated mission.
        """
        mission = await self.get_mission(user_id, mission_id)

        # Apply updates
        if request.title is not None:
            mission = Mission(**{**mission.model_dump(), "title": request.title})
        if request.description is not None:
            mission = Mission(
                **{**mission.model_dump(), "description": request.description}
            )
        if request.status is not None:
            mission = Mission(**{**mission.model_dump(), "status": request.status})
        if request.priority is not None:
            mission = Mission(**{**mission.model_dump(), "priority": request.priority})
        if request.planned_start_date is not None:
            mission = Mission(
                **{
                    **mission.model_dump(),
                    "planned_start_date": request.planned_start_date,
                }
            )
        if request.deadline_date is not None:
            mission = Mission(
                **{**mission.model_dump(), "deadline_date": request.deadline_date}
            )
        if request.estimated_total_minutes is not None:
            mission = Mission(
                **{
                    **mission.model_dump(),
                    "estimated_total_minutes": request.estimated_total_minutes,
                }
            )
        if request.tags is not None:
            mission = Mission(**{**mission.model_dump(), "tags": request.tags})
        if request.archived is not None:
            mission = Mission(**{**mission.model_dump(), "archived": request.archived})

        # Update timestamp
        mission = Mission(**{**mission.model_dump(), "updated_at": now_utc()})

        updated = await self._repos.missions.update(mission)

        logger.info("mission_updated mission_id=%s user_id=%s", mission_id, user_id)

        return updated

    async def delete_mission(
        self,
        user_id: str,
        mission_id: str,
    ) -> None:
        """Delete (archive) a mission.

        Args:
            user_id: The user deleting the mission.
            mission_id: The mission ID.
        """
        mission = await self.get_mission(user_id, mission_id)

        # Soft delete by archiving
        mission = Mission(
            **{**mission.model_dump(), "archived": True, "updated_at": now_utc()}
        )
        await self._repos.missions.update(mission)

        logger.info("mission_archived mission_id=%s user_id=%s", mission_id, user_id)

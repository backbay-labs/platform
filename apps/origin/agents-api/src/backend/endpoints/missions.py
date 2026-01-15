"""Missions API endpoints.

Provides CRUD operations for missions.
"""

from datetime import date
from typing import Any

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from segrada_agents import Mission, MissionKind, MissionStatus
from segrada_agents.schemas.core import MissionPriority

from backend.deps import CurrentUserDep, ReposDep
from backend.services.missions_service import (
    MissionCreateRequest,
    MissionFilters,
    MissionsService,
    MissionUpdateRequest,
)

router = APIRouter()


# Request/Response models
class CreateMissionBody(BaseModel):
    """Request body for creating a mission."""

    title: str = Field(..., min_length=1, max_length=500)
    description: str | None = None
    kind: MissionKind = MissionKind.OTHER
    priority: MissionPriority = MissionPriority.MEDIUM
    planned_start_date: date | None = None
    deadline_date: date | None = None
    estimated_total_minutes: int | None = Field(None, ge=0)
    tags: list[str] = Field(default_factory=list)
    constraints: dict[str, Any] = Field(default_factory=dict)
    preferences: dict[str, Any] = Field(default_factory=dict)
    auto_plan: bool = False


class UpdateMissionBody(BaseModel):
    """Request body for updating a mission."""

    title: str | None = Field(None, min_length=1, max_length=500)
    description: str | None = None
    status: MissionStatus | None = None
    priority: MissionPriority | None = None
    planned_start_date: date | None = None
    deadline_date: date | None = None
    estimated_total_minutes: int | None = Field(None, ge=0)
    tags: list[str] | None = None
    archived: bool | None = None


class MissionResponse(BaseModel):
    """Response containing a single mission."""

    mission: Mission


class ListMissionsResponse(BaseModel):
    """Response containing a list of missions."""

    items: list[Mission]
    total: int
    limit: int
    offset: int


@router.post(
    "",
    response_model=MissionResponse,
    summary="Create a mission",
    description="Create a new mission. Optionally auto-plan blocks.",
)
async def create_mission(
    body: CreateMissionBody,
    user_id: CurrentUserDep,
    repos: ReposDep,
) -> MissionResponse:
    """Create a new mission."""
    service = MissionsService(repos)

    request = MissionCreateRequest(
        title=body.title,
        description=body.description,
        kind=body.kind,
        priority=body.priority,
        planned_start_date=body.planned_start_date,
        deadline_date=body.deadline_date,
        estimated_total_minutes=body.estimated_total_minutes,
        tags=body.tags,
        constraints=body.constraints,
        preferences=body.preferences,
    )

    mission = await service.create_mission(user_id, request)

    # TODO: If body.auto_plan, call agent to plan blocks

    return MissionResponse(mission=mission)


@router.get(
    "",
    response_model=ListMissionsResponse,
    summary="List missions",
    description="List user's missions with optional filters.",
)
async def list_missions(
    user_id: CurrentUserDep,
    repos: ReposDep,
    status: MissionStatus | None = None,
    kind: MissionKind | None = None,
    archived: bool = False,
    search: str | None = Query(None, max_length=200),
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> ListMissionsResponse:
    """List missions with filters."""
    service = MissionsService(repos)

    filters = MissionFilters(
        status=status,
        kind=kind,
        archived=archived,
        search=search,
        limit=limit,
        offset=offset,
    )

    missions, total = await service.list_missions(user_id, filters)

    return ListMissionsResponse(
        items=missions,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/{mission_id}",
    response_model=MissionResponse,
    summary="Get a mission",
    description="Get a single mission by ID.",
)
async def get_mission(
    mission_id: str,
    user_id: CurrentUserDep,
    repos: ReposDep,
) -> MissionResponse:
    """Get a mission by ID."""
    service = MissionsService(repos)
    mission = await service.get_mission(user_id, mission_id)
    return MissionResponse(mission=mission)


@router.patch(
    "/{mission_id}",
    response_model=MissionResponse,
    summary="Update a mission",
    description="Update mission fields.",
)
async def update_mission(
    mission_id: str,
    body: UpdateMissionBody,
    user_id: CurrentUserDep,
    repos: ReposDep,
) -> MissionResponse:
    """Update a mission."""
    service = MissionsService(repos)

    request = MissionUpdateRequest(
        title=body.title,
        description=body.description,
        status=body.status,
        priority=body.priority,
        planned_start_date=body.planned_start_date,
        deadline_date=body.deadline_date,
        estimated_total_minutes=body.estimated_total_minutes,
        tags=body.tags,
        archived=body.archived,
    )

    mission = await service.update_mission(user_id, mission_id, request)
    return MissionResponse(mission=mission)


@router.delete(
    "/{mission_id}",
    status_code=204,
    summary="Delete a mission",
    description="Archive a mission (soft delete).",
)
async def delete_mission(
    mission_id: str,
    user_id: CurrentUserDep,
    repos: ReposDep,
) -> None:
    """Delete (archive) a mission."""
    service = MissionsService(repos)
    await service.delete_mission(user_id, mission_id)

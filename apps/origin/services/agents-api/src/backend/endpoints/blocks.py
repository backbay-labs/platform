"""Blocks API endpoints.

Provides operations for focus blocks (sessions).
"""

from datetime import date, datetime

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from segrada_agents import Block, BlockStatus

from backend.deps import CurrentUserDep, ReposDep
from backend.services.blocks_service import (
    BlockCreateRequest,
    BlockFilters,
    BlocksService,
    EndBlockRequest,
    StartBlockRequest,
)

router = APIRouter()


# Request/Response models
class CreateBlockBody(BaseModel):
    """Request body for creating a block."""

    mission_id: str
    title: str | None = Field(None, max_length=500)
    plan_note: str | None = None
    scheduled_start: datetime | None = None
    planned_duration_minutes: int = Field(25, ge=5, le=480)
    sequence_index: int | None = None


class StartBlockBody(BaseModel):
    """Request body for starting a block."""

    location_hint: str | None = Field(None, max_length=255)
    device_hint: str | None = Field(None, max_length=255)


class EndBlockBody(BaseModel):
    """Request body for ending a block."""

    outcome_note: str | None = None
    completion_ratio: float | None = Field(None, ge=0.0, le=1.0)
    cancelled: bool = False


class BlockResponse(BaseModel):
    """Response containing a single block."""

    block: Block


class ListBlocksResponse(BaseModel):
    """Response containing a list of blocks."""

    items: list[Block]
    total: int
    limit: int
    offset: int


class StartBlockResponse(BaseModel):
    """Response after starting a block."""

    block: Block
    brief: str | None = None


class EndBlockResponse(BaseModel):
    """Response after ending a block."""

    block: Block
    episode_id: str | None = None


@router.post(
    "",
    response_model=BlockResponse,
    summary="Create a block",
    description="Create a new focus block for a mission.",
)
async def create_block(
    body: CreateBlockBody,
    user_id: CurrentUserDep,
    repos: ReposDep,
) -> BlockResponse:
    """Create a new block."""
    service = BlocksService(repos)

    request = BlockCreateRequest(
        mission_id=body.mission_id,
        title=body.title,
        plan_note=body.plan_note,
        scheduled_start=body.scheduled_start,
        planned_duration_minutes=body.planned_duration_minutes,
        sequence_index=body.sequence_index,
    )

    block = await service.create_block(user_id, request)
    return BlockResponse(block=block)


@router.get(
    "",
    response_model=ListBlocksResponse,
    summary="List blocks",
    description="List blocks with optional filters.",
)
async def list_blocks(
    user_id: CurrentUserDep,
    repos: ReposDep,
    mission_id: str | None = None,
    status: BlockStatus | None = None,
    day: date | None = None,
    limit: int = Query(50, ge=1, le=100),
    offset: int = Query(0, ge=0),
) -> ListBlocksResponse:
    """List blocks with filters."""
    service = BlocksService(repos)

    filters = BlockFilters(
        mission_id=mission_id,
        status=status,
        day=day,
        limit=limit,
        offset=offset,
    )

    blocks, total = await service.list_blocks(user_id, filters)

    return ListBlocksResponse(
        items=blocks,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/current",
    response_model=BlockResponse | None,
    summary="Get current block",
    description="Get the user's current in-progress block.",
)
async def get_current_block(
    user_id: CurrentUserDep,
    repos: ReposDep,
) -> BlockResponse | None:
    """Get the current in-progress block."""
    service = BlocksService(repos)
    block = await service.get_current_block(user_id)

    if block is None:
        return None

    return BlockResponse(block=block)


@router.get(
    "/today",
    response_model=ListBlocksResponse,
    summary="Get today's blocks",
    description="Get blocks scheduled for today.",
)
async def get_today_blocks(
    user_id: CurrentUserDep,
    repos: ReposDep,
) -> ListBlocksResponse:
    """Get today's blocks."""
    service = BlocksService(repos)
    blocks = await service.get_today_blocks(user_id)

    return ListBlocksResponse(
        items=blocks,
        total=len(blocks),
        limit=100,
        offset=0,
    )


@router.get(
    "/{block_id}",
    response_model=BlockResponse,
    summary="Get a block",
    description="Get a single block by ID.",
)
async def get_block(
    block_id: str,
    user_id: CurrentUserDep,
    repos: ReposDep,
) -> BlockResponse:
    """Get a block by ID."""
    service = BlocksService(repos)
    block = await service.get_block(user_id, block_id)
    return BlockResponse(block=block)


@router.post(
    "/{block_id}/start",
    response_model=StartBlockResponse,
    summary="Start a block",
    description="Start a focus session for a block.",
)
async def start_block(
    block_id: str,
    user_id: CurrentUserDep,
    repos: ReposDep,
    body: StartBlockBody | None = None,
) -> StartBlockResponse:
    """Start a block (begin focus session)."""
    service = BlocksService(repos)

    request = None
    if body:
        request = StartBlockRequest(
            location_hint=body.location_hint,
            device_hint=body.device_hint,
        )

    block = await service.start_block(user_id, block_id, request)

    # TODO: Optionally call agent for session brief
    return StartBlockResponse(
        block=block,
        brief="Focus session started. Stay focused!",
    )


@router.post(
    "/{block_id}/end",
    response_model=EndBlockResponse,
    summary="End a block",
    description="End a focus session for a block.",
)
async def end_block(
    block_id: str,
    user_id: CurrentUserDep,
    repos: ReposDep,
    body: EndBlockBody | None = None,
) -> EndBlockResponse:
    """End a block (complete focus session)."""
    service = BlocksService(repos)

    request = None
    if body:
        request = EndBlockRequest(
            outcome_note=body.outcome_note,
            completion_ratio=body.completion_ratio,
            cancelled=body.cancelled,
        )

    block = await service.end_block(user_id, block_id, request)

    # TODO: Create episode via agent reflection
    return EndBlockResponse(
        block=block,
        episode_id=None,
    )

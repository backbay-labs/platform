"""Blocks service - business logic for focus block operations.

Provides CRUD operations and lifecycle management for blocks,
including starting and completing focus sessions.
"""

from datetime import date, datetime, timedelta

from segrada_commons import ErrorCode, ServiceError, get_logger, new_id, now_utc
from segrada_agents import Block, BlockStatus, RepositoryBundle

logger = get_logger(__name__)


class BlockFilters:
    """Filters for listing blocks."""

    def __init__(
        self,
        mission_id: str | None = None,
        status: BlockStatus | None = None,
        day: date | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> None:
        self.mission_id = mission_id
        self.status = status
        self.day = day
        self.limit = limit
        self.offset = offset


class BlockCreateRequest:
    """Request to create a new block."""

    def __init__(
        self,
        mission_id: str,
        title: str | None = None,
        plan_note: str | None = None,
        scheduled_start: datetime | None = None,
        planned_duration_minutes: int = 25,
        sequence_index: int | None = None,
    ) -> None:
        self.mission_id = mission_id
        self.title = title
        self.plan_note = plan_note
        self.scheduled_start = scheduled_start
        self.planned_duration_minutes = planned_duration_minutes
        self.sequence_index = sequence_index


class StartBlockRequest:
    """Request to start a block."""

    def __init__(
        self,
        location_hint: str | None = None,
        device_hint: str | None = None,
    ) -> None:
        self.location_hint = location_hint
        self.device_hint = device_hint


class EndBlockRequest:
    """Request to end a block."""

    def __init__(
        self,
        outcome_note: str | None = None,
        completion_ratio: float | None = None,
        cancelled: bool = False,
    ) -> None:
        self.outcome_note = outcome_note
        self.completion_ratio = completion_ratio
        self.cancelled = cancelled


class BlocksService:
    """Service for block operations."""

    def __init__(self, repos: RepositoryBundle) -> None:
        """Initialize the service.

        Args:
            repos: Repository bundle for data access.
        """
        self._repos = repos

    async def create_block(
        self,
        user_id: str,
        request: BlockCreateRequest,
    ) -> Block:
        """Create a new block.

        Args:
            user_id: The user creating the block.
            request: Block creation request.

        Returns:
            The created block.
        """
        # Calculate scheduled_end if start and duration provided
        scheduled_end = None
        if request.scheduled_start and request.planned_duration_minutes:
            scheduled_end = request.scheduled_start + timedelta(
                minutes=request.planned_duration_minutes
            )

        block = Block(
            id=new_id(),
            user_id=user_id,
            mission_id=request.mission_id,
            title=request.title,
            plan_note=request.plan_note,
            scheduled_start=request.scheduled_start,
            scheduled_end=scheduled_end,
            planned_duration_minutes=request.planned_duration_minutes,
            sequence_index=request.sequence_index,
            status=BlockStatus.PLANNED,
        )

        created = await self._repos.blocks.create(block)

        logger.info(
            "block_created block_id=%s mission_id=%s user_id=%s",
            created.id,
            request.mission_id,
            user_id,
        )

        return created

    async def get_block(
        self,
        user_id: str,
        block_id: str,
    ) -> Block:
        """Get a block by ID.

        Args:
            user_id: The user requesting the block.
            block_id: The block ID.

        Returns:
            The block.

        Raises:
            ServiceError: If block not found or not owned by user.
        """
        block = await self._repos.blocks.get(block_id)

        if block is None:
            raise ServiceError(
                code=ErrorCode.NOT_FOUND,
                message="Block not found",
                details={"block_id": block_id},
            )

        if block.user_id != user_id:
            raise ServiceError(
                code=ErrorCode.PERMISSION_DENIED,
                message="Not authorized to access this block",
                details={"block_id": block_id},
            )

        return block

    async def list_blocks(
        self,
        user_id: str,
        filters: BlockFilters | None = None,
    ) -> tuple[list[Block], int]:
        """List blocks for a user.

        Args:
            user_id: The user whose blocks to list.
            filters: Optional filters.

        Returns:
            Tuple of (blocks, total_count).
        """
        if filters is None:
            filters = BlockFilters()

        # Get blocks based on filters
        if filters.mission_id:
            all_blocks = await self._repos.blocks.list_for_mission(filters.mission_id)
        else:
            # List all blocks for user by getting today's blocks (workaround)
            # The interface doesn't have list_for_user, so we'll get by date
            from datetime import date as date_type

            all_blocks = await self._repos.blocks.list_for_user_date(
                user_id, date_type.today()
            )

        # Apply additional filters
        filtered = []
        for b in all_blocks:
            if filters.status and b.status != filters.status:
                continue
            if filters.day and b.scheduled_start:
                if b.scheduled_start.date() != filters.day:
                    continue
            filtered.append(b)

        total = len(filtered)

        # Apply pagination
        start = filters.offset
        end = start + filters.limit
        paginated = filtered[start:end]

        return paginated, total

    async def start_block(
        self,
        user_id: str,
        block_id: str,
        request: StartBlockRequest | None = None,
    ) -> Block:
        """Start a block (begin focus session).

        Args:
            user_id: The user starting the block.
            block_id: The block ID.
            request: Optional start request with context.

        Returns:
            The updated block.
        """
        block = await self.get_block(user_id, block_id)

        if block.status == BlockStatus.IN_PROGRESS:
            raise ServiceError(
                code=ErrorCode.CONFLICT,
                message="Block is already in progress",
                details={"block_id": block_id},
            )

        if block.status in (BlockStatus.COMPLETED, BlockStatus.CANCELLED):
            raise ServiceError(
                code=ErrorCode.CONFLICT,
                message="Cannot start a completed or cancelled block",
                details={"block_id": block_id, "status": block.status.value},
            )

        # Update block
        updates = {
            **block.model_dump(),
            "status": BlockStatus.IN_PROGRESS,
            "actual_start": now_utc(),
        }

        if request:
            if request.location_hint:
                updates["location_hint"] = request.location_hint
            if request.device_hint:
                updates["device_hint"] = request.device_hint

        updated_block = Block(**updates)
        updated_block = await self._repos.blocks.update(updated_block)

        logger.info(
            "block_started block_id=%s user_id=%s mission_id=%s",
            block_id,
            user_id,
            block.mission_id,
        )

        return updated_block

    async def end_block(
        self,
        user_id: str,
        block_id: str,
        request: EndBlockRequest | None = None,
    ) -> Block:
        """End a block (complete focus session).

        Args:
            user_id: The user ending the block.
            block_id: The block ID.
            request: Optional end request with outcome.

        Returns:
            The updated block.
        """
        block = await self.get_block(user_id, block_id)

        if block.status not in (BlockStatus.PLANNED, BlockStatus.IN_PROGRESS):
            raise ServiceError(
                code=ErrorCode.CONFLICT,
                message="Block is not in a state that can be ended",
                details={"block_id": block_id, "status": block.status.value},
            )

        # Determine final status
        if request and request.cancelled:
            new_status = BlockStatus.CANCELLED
        else:
            new_status = BlockStatus.COMPLETED

        # Update block
        updates = {
            **block.model_dump(),
            "status": new_status,
            "actual_end": now_utc(),
        }

        if request:
            if request.outcome_note:
                updates["outcome_note"] = request.outcome_note
            if request.completion_ratio is not None:
                updates["completion_ratio"] = request.completion_ratio

        updated_block = Block(**updates)
        updated_block = await self._repos.blocks.update(updated_block)

        logger.info(
            "block_ended block_id=%s user_id=%s status=%s",
            block_id,
            user_id,
            new_status.value,
        )

        return updated_block

    async def get_current_block(self, user_id: str) -> Block | None:
        """Get the user's current in-progress block.

        Args:
            user_id: The user ID.

        Returns:
            The current block or None.
        """
        return await self._repos.blocks.get_current_block(user_id)

    async def get_today_blocks(self, user_id: str) -> list[Block]:
        """Get blocks scheduled for today.

        Args:
            user_id: The user ID.

        Returns:
            List of today's blocks.
        """
        from datetime import date as date_type

        today = date_type.today()
        return await self._repos.blocks.list_for_user_date(user_id, today)

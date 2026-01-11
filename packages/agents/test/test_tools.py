"""Tests for agent tools."""

from datetime import datetime

import pytest

from segrada_agents.memory import (
    InMemoryBlocksRepository,
    InMemoryEpisodesRepository,
    InMemoryMissionsRepository,
    InMemorySemanticMemory,
    InMemoryUserProfileRepository,
)
from segrada_agents.schemas import (
    BlockStatus,
    EpisodeKind,
    Mission,
    MissionKind,
    MissionStatus,
)
from segrada_agents.tools import (
    MemoryTools,
    MissionTools,
    NotificationType,
    TimelineTools,
    UITools,
)


class TestMissionTools:
    """Tests for MissionTools."""

    @pytest.fixture
    def mission_tools(self) -> MissionTools:
        """Create MissionTools with in-memory repo."""
        missions_repo = InMemoryMissionsRepository()
        semantic = InMemorySemanticMemory()
        return MissionTools(missions_repo, semantic)

    @pytest.mark.asyncio
    async def test_create_mission(self, mission_tools: MissionTools) -> None:
        """Test creating a mission."""
        mission = await mission_tools.create_mission(
            user_id="user-001",
            title="Test Mission",
            description="A test mission",
            kind=MissionKind.PROJECT,
        )

        assert mission.id is not None
        assert mission.title == "Test Mission"
        assert mission.kind == MissionKind.PROJECT
        assert mission.status == MissionStatus.ACTIVE

    @pytest.mark.asyncio
    async def test_get_mission(self, mission_tools: MissionTools) -> None:
        """Test getting a mission by ID."""
        created = await mission_tools.create_mission(
            user_id="user-001",
            title="Test Mission",
        )

        retrieved = await mission_tools.get_mission(created.id)
        assert retrieved is not None
        assert retrieved.id == created.id
        assert retrieved.title == "Test Mission"

    @pytest.mark.asyncio
    async def test_update_mission(self, mission_tools: MissionTools) -> None:
        """Test updating a mission."""
        created = await mission_tools.create_mission(
            user_id="user-001",
            title="Original Title",
        )

        updated = await mission_tools.update_mission(
            created.id,
            title="Updated Title",
            status=MissionStatus.PAUSED,
        )

        assert updated is not None
        assert updated.title == "Updated Title"
        assert updated.status == MissionStatus.PAUSED

    @pytest.mark.asyncio
    async def test_complete_mission(self, mission_tools: MissionTools) -> None:
        """Test completing a mission."""
        created = await mission_tools.create_mission(
            user_id="user-001",
            title="Test Mission",
        )

        completed = await mission_tools.complete_mission(created.id)
        assert completed is not None
        assert completed.status == MissionStatus.COMPLETED

    @pytest.mark.asyncio
    async def test_list_missions_for_user(self, mission_tools: MissionTools) -> None:
        """Test listing missions for a user."""
        await mission_tools.create_mission(user_id="user-001", title="Mission 1")
        await mission_tools.create_mission(user_id="user-001", title="Mission 2")
        await mission_tools.create_mission(user_id="user-002", title="Other User")

        missions = await mission_tools.list_missions_for_user("user-001")
        assert len(missions) == 2

    @pytest.mark.asyncio
    async def test_get_active_mission(self, mission_tools: MissionTools) -> None:
        """Test getting active mission."""
        await mission_tools.create_mission(user_id="user-001", title="Mission 1")

        active = await mission_tools.get_active_mission("user-001")
        assert active is not None
        assert active.status == MissionStatus.ACTIVE


class TestTimelineTools:
    """Tests for TimelineTools."""

    @pytest.fixture
    def timeline_tools(self) -> TimelineTools:
        """Create TimelineTools with in-memory repos."""
        blocks_repo = InMemoryBlocksRepository()
        missions_repo = InMemoryMissionsRepository()
        return TimelineTools(blocks_repo, missions_repo)

    @pytest.fixture
    async def mission_with_tools(
        self, timeline_tools: TimelineTools
    ) -> tuple[TimelineTools, Mission]:
        """Create a mission for timeline testing."""
        # Create mission in the missions repo
        now = datetime.now()
        mission = Mission(
            id="mission-001",
            user_id="user-001",
            title="Test Mission",
            kind=MissionKind.PROJECT,
            status=MissionStatus.ACTIVE,
            created_at=now,
            updated_at=now,
        )
        await timeline_tools._missions.create(mission)
        return timeline_tools, mission

    @pytest.mark.asyncio
    async def test_create_block(
        self, mission_with_tools: tuple[TimelineTools, Mission]
    ) -> None:
        """Test creating a block."""
        tools, mission = mission_with_tools

        block = await tools.create_block(
            user_id="user-001",
            mission_id=mission.id,
            title="Test Block",
            planned_duration_minutes=30,
        )

        assert block.id is not None
        assert block.mission_id == mission.id
        assert block.status == BlockStatus.PLANNED

    @pytest.mark.asyncio
    async def test_start_and_complete_block(
        self, mission_with_tools: tuple[TimelineTools, Mission]
    ) -> None:
        """Test starting and completing a block."""
        tools, mission = mission_with_tools

        block = await tools.create_block(
            user_id="user-001",
            mission_id=mission.id,
        )

        # Start the block
        started = await tools.start_block(block.id)
        assert started is not None
        assert started.status == BlockStatus.IN_PROGRESS
        assert started.actual_start is not None

        # Complete the block
        completed = await tools.complete_block(
            block.id,
            outcome_note="Finished the work",
            completion_ratio=0.9,
        )
        assert completed is not None
        assert completed.status == BlockStatus.COMPLETED
        assert completed.actual_end is not None
        assert completed.completion_ratio == 0.9

    @pytest.mark.asyncio
    async def test_propose_blocks(
        self, mission_with_tools: tuple[TimelineTools, Mission]
    ) -> None:
        """Test proposing blocks for a mission."""
        tools, mission = mission_with_tools

        proposed = await tools.propose_blocks_for_mission(
            mission.id,
            num_blocks=3,
            default_duration_minutes=25,
        )

        assert len(proposed) == 3
        for block in proposed:
            assert block.mission_id == mission.id
            assert block.planned_duration_minutes == 25


class TestMemoryTools:
    """Tests for MemoryTools."""

    @pytest.fixture
    def memory_tools(self) -> MemoryTools:
        """Create MemoryTools with in-memory repos."""
        episodes_repo = InMemoryEpisodesRepository()
        profiles_repo = InMemoryUserProfileRepository()
        semantic = InMemorySemanticMemory()
        return MemoryTools(episodes_repo, profiles_repo, semantic)

    @pytest.mark.asyncio
    async def test_save_episode(self, memory_tools: MemoryTools) -> None:
        """Test saving an episode."""
        episode = await memory_tools.save_episode(
            user_id="user-001",
            kind=EpisodeKind.SESSION,
            summary="Completed study session",
            focus_score=4,
            time_focused_minutes=25,
        )

        assert episode.id is not None
        assert episode.summary == "Completed study session"
        assert episode.focus_score == 4

    @pytest.mark.asyncio
    async def test_get_recent_episodes(self, memory_tools: MemoryTools) -> None:
        """Test getting recent episodes."""
        await memory_tools.save_episode(
            user_id="user-001",
            kind=EpisodeKind.SESSION,
            summary="Session 1",
        )
        await memory_tools.save_episode(
            user_id="user-001",
            kind=EpisodeKind.SESSION,
            summary="Session 2",
        )

        recent = await memory_tools.get_recent_episodes("user-001", limit=5)
        assert len(recent) == 2

    @pytest.mark.asyncio
    async def test_get_user_profile(self, memory_tools: MemoryTools) -> None:
        """Test getting/creating user profile."""
        profile = await memory_tools.get_user_profile("user-001")

        assert profile.user_id == "user-001"
        assert profile.preferences is not None
        assert profile.stats is not None

    @pytest.mark.asyncio
    async def test_update_user_stats(self, memory_tools: MemoryTools) -> None:
        """Test updating user stats."""
        updated = await memory_tools.update_user_stats(
            "user-001",
            blocks_completed_delta=2,
            focused_minutes_delta=50,
        )

        assert updated.stats.total_blocks_completed == 2
        assert updated.stats.total_focused_minutes == 50


class TestUITools:
    """Tests for UITools."""

    def test_show_notification(self) -> None:
        """Test showing a notification."""
        ui = UITools()

        notif_id = ui.show_notification(
            title="Test",
            message="Test notification",
            notification_type=NotificationType.INFO,
        )

        assert notif_id is not None

        # Pop notifications
        notifications = ui.pop_notifications()
        assert len(notifications) == 1
        assert notifications[0].title == "Test"

        # Should be empty now
        assert len(ui.pop_notifications()) == 0

    def test_focus_mode(self) -> None:
        """Test focus mode control."""
        ui = UITools()

        assert not ui.state.focus_mode_active

        ui.focus_mode_on(block_id="block-001", duration_minutes=25)

        assert ui.state.focus_mode_active
        assert ui.state.current_block_id == "block-001"
        assert ui.state.timer_running
        assert ui.state.timer_remaining_seconds == 25 * 60

        ui.focus_mode_off()

        assert not ui.state.focus_mode_active
        assert ui.state.current_block_id is None

    def test_nudge(self) -> None:
        """Test sending a nudge."""
        ui = UITools()

        ui.send_nudge("Hey, you seem distracted")

        notifications = ui.pop_notifications()
        assert len(notifications) == 1
        assert notifications[0].notification_type == NotificationType.NUDGE

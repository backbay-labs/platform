"""Tests for Pydantic schemas."""

from datetime import date, datetime

from segrada_agents.schemas import (
    Block,
    BlockStatus,
    EdgeType,
    EnergyLevel,
    Episode,
    EpisodeKind,
    GraphEdge,
    # Graph
    GraphNode,
    LeakCategory,
    LeakEvent,
    MasteryLevel,
    # Core
    Mission,
    MissionConstraints,
    MissionKind,
    MissionPreferences,
    MissionStatus,
    NodeType,
    # API
    PlanMissionRequest,
    PlanMissionResponse,
    ProposedBlock,
    ReflectPeriodKind,
    ReflectPeriodRequest,
    RunSessionRequest,
    RunSessionResponse,
    SessionAction,
    SurfaceType,
)


class TestMissionSchemas:
    """Tests for Mission-related schemas."""

    def test_mission_creation(self, sample_mission: Mission) -> None:
        """Test creating a Mission."""
        assert sample_mission.id == "mission-001"
        assert sample_mission.user_id == "user-001"
        assert sample_mission.title == "Study Organic Chemistry"
        assert sample_mission.kind == MissionKind.EXAM
        assert sample_mission.status == MissionStatus.ACTIVE

    def test_mission_constraints(self) -> None:
        """Test MissionConstraints."""
        constraints = MissionConstraints(
            max_daily_minutes=120,
            no_nights_after=22,
            days_off=[5, 6],  # Weekend
        )
        assert constraints.max_daily_minutes == 120
        assert constraints.days_off == [5, 6]

    def test_mission_preferences(self) -> None:
        """Test MissionPreferences."""
        prefs = MissionPreferences(
            preferred_block_lengths=[25, 40, 60],
            intensity="sprint",
            notes_for_glyph="I work better in the morning",
        )
        assert prefs.preferred_block_lengths == [25, 40, 60]
        assert prefs.intensity == "sprint"

    def test_mission_serialization(self, sample_mission: Mission) -> None:
        """Test Mission serialization/deserialization."""
        data = sample_mission.model_dump()
        restored = Mission(**data)
        assert restored.id == sample_mission.id
        assert restored.title == sample_mission.title


class TestBlockSchemas:
    """Tests for Block-related schemas."""

    def test_block_creation(self, sample_block: Block) -> None:
        """Test creating a Block."""
        assert sample_block.id == "block-001"
        assert sample_block.status == BlockStatus.PLANNED
        assert sample_block.planned_duration_minutes == 25

    def test_block_status_transitions(self) -> None:
        """Test block status values."""
        assert BlockStatus.PLANNED.value == "planned"
        assert BlockStatus.IN_PROGRESS.value == "in_progress"
        assert BlockStatus.COMPLETED.value == "completed"
        assert BlockStatus.CANCELLED.value == "cancelled"


class TestEpisodeSchemas:
    """Tests for Episode-related schemas."""

    def test_episode_creation(self, sample_episode: Episode) -> None:
        """Test creating an Episode."""
        assert sample_episode.id == "episode-001"
        assert sample_episode.kind == EpisodeKind.SESSION
        assert sample_episode.focus_score == 4

    def test_episode_with_leaks(self) -> None:
        """Test Episode with leak events."""
        leak = LeakEvent(
            timestamp=datetime.now(),
            category=LeakCategory.SOCIAL,
            source="twitter.com",
            duration_seconds=300,
        )
        episode = Episode(
            id="ep-002",
            user_id="user-001",
            kind=EpisodeKind.SESSION,
            created_at=datetime.now(),
            summary="Session with distractions",
            leaks=[leak],
        )
        assert len(episode.leaks) == 1
        assert episode.leaks[0].category == LeakCategory.SOCIAL


class TestAPISchemas:
    """Tests for API request/response schemas."""

    def test_plan_mission_request(self) -> None:
        """Test PlanMissionRequest."""
        request = PlanMissionRequest(
            raw_input="I need to study for my organic chemistry final on Monday",
            kind=MissionKind.EXAM,
            deadline=date.today(),
            estimated_hours=10.0,
        )
        assert "organic chemistry" in request.raw_input
        assert request.kind == MissionKind.EXAM

    def test_plan_mission_response(self, sample_mission: Mission) -> None:
        """Test PlanMissionResponse."""
        response = PlanMissionResponse(
            mission=sample_mission,
            proposed_blocks=[
                ProposedBlock(
                    title="Session 1",
                    suggested_duration_minutes=25,
                    sequence_index=0,
                ),
            ],
            summary="Created mission for Org Chem",
        )
        assert response.mission.id == sample_mission.id
        assert len(response.proposed_blocks) == 1

    def test_run_session_request(self) -> None:
        """Test RunSessionRequest."""
        request = RunSessionRequest(
            mission_id="mission-001",
            available_minutes=60,
            energy_level=EnergyLevel.MEDIUM,
            surface=SurfaceType.FOCUS_DOCK,
        )
        assert request.mission_id == "mission-001"
        assert request.energy_level == EnergyLevel.MEDIUM

    def test_run_session_response(self, sample_block: Block) -> None:
        """Test RunSessionResponse."""
        response = RunSessionResponse(
            block=sample_block,
            actions=[
                SessionAction(
                    description="Work through problems",
                    estimated_minutes=20,
                ),
            ],
            brief="Let's do a 25-minute block",
            recommended_duration_minutes=25,
        )
        assert response.block.id == sample_block.id
        assert len(response.actions) == 1

    def test_reflect_period_request(self) -> None:
        """Test ReflectPeriodRequest."""
        request = ReflectPeriodRequest(
            kind=ReflectPeriodKind.DAY,
            user_reflection="It was a productive day",
            focus_score=4,
        )
        assert request.kind == ReflectPeriodKind.DAY
        assert request.focus_score == 4


class TestGraphSchemas:
    """Tests for graph-related schemas."""

    def test_graph_node(self) -> None:
        """Test GraphNode."""
        node = GraphNode(
            id="node-001",
            graph_id="semester-2025",
            type=NodeType.CONCEPT,
            title="Organic Chemistry",
            importance=0.9,
        )
        assert node.id == "node-001"
        assert node.type == NodeType.CONCEPT

    def test_graph_edge(self) -> None:
        """Test GraphEdge."""
        edge = GraphEdge(
            id="edge-001",
            graph_id="semester-2025",
            source_id="node-001",
            target_id="node-002",
            edge_type=EdgeType.PREREQUISITE,
            weight=1.0,
        )
        assert edge.edge_type == EdgeType.PREREQUISITE

    def test_mastery_levels(self) -> None:
        """Test MasteryLevel enum."""
        assert MasteryLevel.NOT_STARTED.value == "not_started"
        assert MasteryLevel.MASTERED.value == "mastered"


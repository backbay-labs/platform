"""Tests for GlyphAgentService."""

import pytest

from segrada_agents import (
    AgentSettings,
    GlyphAgentService,
    MissionKind,
    PlanMissionRequest,
    ReflectPeriodKind,
    ReflectPeriodRequest,
    RepositoryBundle,
    RunSessionRequest,
    SurfaceType,
)
from segrada_agents.memory import create_in_memory_repos


class TestGlyphAgentService:
    """Tests for the main GlyphAgentService."""

    @pytest.fixture
    def service(self) -> GlyphAgentService:
        """Create a GlyphAgentService with in-memory repos."""
        settings = AgentSettings()
        (
            missions_repo,
            blocks_repo,
            episodes_repo,
            profiles_repo,
            semantic_memory,
            graph_repo,
        ) = create_in_memory_repos()

        repos = RepositoryBundle(
            missions=missions_repo,
            blocks=blocks_repo,
            episodes=episodes_repo,
            profiles=profiles_repo,
            semantic_memory=semantic_memory,
            graph=graph_repo,
        )

        return GlyphAgentService(
            config=settings,
            repos=repos,
            semantic_memory=semantic_memory,
            openai_client=None,  # No LLM for tests
        )

    @pytest.mark.asyncio
    async def test_plan_mission(self, service: GlyphAgentService) -> None:
        """Test planning a mission."""
        request = PlanMissionRequest(
            raw_input="I need to study for my organic chemistry final",
            kind=MissionKind.EXAM,
        )

        response = await service.plan_mission("user-001", request)

        assert response.mission is not None
        assert response.mission.user_id == "user-001"
        assert response.summary is not None

    @pytest.mark.asyncio
    async def test_run_session(self, service: GlyphAgentService) -> None:
        """Test running a session."""
        # First create a mission
        plan_request = PlanMissionRequest(
            raw_input="Study for exam",
        )
        plan_response = await service.plan_mission("user-001", plan_request)

        # Now run a session
        session_request = RunSessionRequest(
            mission_id=plan_response.mission.id,
            available_minutes=30,
            surface=SurfaceType.FOCUS_DOCK,
        )

        response = await service.run_session("user-001", session_request)

        assert response.block is not None
        assert response.brief is not None
        assert response.recommended_duration_minutes > 0

    @pytest.mark.asyncio
    async def test_reflect_period(self, service: GlyphAgentService) -> None:
        """Test reflecting on a period."""
        request = ReflectPeriodRequest(
            kind=ReflectPeriodKind.DAY,
            user_reflection="It was a productive day",
            focus_score=4,
        )

        response = await service.reflect_period("user-001", request)

        assert response.episode is not None
        assert response.summary is not None

    @pytest.mark.asyncio
    async def test_chat_without_llm(self, service: GlyphAgentService) -> None:
        """Test chat returns stub when no LLM configured."""
        response = await service.chat(
            user_id="user-001",
            message="Hello Glyph!",
        )

        assert response.message is not None
        assert response.conversation_id is not None

    @pytest.mark.asyncio
    async def test_get_active_mission(self, service: GlyphAgentService) -> None:
        """Test getting active mission."""
        # Create a mission first
        request = PlanMissionRequest(raw_input="Test mission")
        await service.plan_mission("user-001", request)

        # Get active mission
        active = await service.get_active_mission("user-001")
        assert active is not None

    @pytest.mark.asyncio
    async def test_complete_block(self, service: GlyphAgentService) -> None:
        """Test completing a block."""
        # Create mission and get a block
        plan_request = PlanMissionRequest(raw_input="Test")
        plan_response = await service.plan_mission("user-001", plan_request)

        session_request = RunSessionRequest(
            mission_id=plan_response.mission.id,
        )
        session_response = await service.run_session("user-001", session_request)

        # Complete the block
        completed = await service.complete_block(
            session_response.block.id,
            outcome_note="Done!",
            completion_ratio=1.0,
        )

        assert completed is not None

    @pytest.mark.asyncio
    async def test_user_profile(self, service: GlyphAgentService) -> None:
        """Test getting user profile."""
        profile = await service.get_user_profile("user-001")

        assert profile is not None
        assert profile.user_id == "user-001"

    def test_session_management(self, service: GlyphAgentService) -> None:
        """Test session clearing."""
        service._sessions["test-session"] = object()  # type: ignore

        service.clear_session("test-session")
        assert "test-session" not in service._sessions

        service._sessions["session-1"] = object()  # type: ignore
        service._sessions["session-2"] = object()  # type: ignore
        service.clear_all_sessions()
        assert len(service._sessions) == 0

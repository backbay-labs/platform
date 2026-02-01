"""Pytest configuration and fixtures for agents package tests."""

import pytest
from segrada_commons import now_utc

from segrada_agents.config import AgentSettings
from segrada_agents.memory import (
    RepositoryBundle,
    create_in_memory_repos,
)
from segrada_agents.schemas import (
    Block,
    BlockStatus,
    Episode,
    EpisodeKind,
    Mission,
    MissionConstraints,
    MissionKind,
    MissionPreferences,
    MissionPriority,
    MissionStatus,
    UserPreferences,
    UserProfile,
    UserStats,
)


@pytest.fixture
def settings() -> AgentSettings:
    """Create test settings."""
    return AgentSettings()


@pytest.fixture
def repos() -> RepositoryBundle:
    """Create in-memory repositories for testing."""
    (
        missions_repo,
        blocks_repo,
        episodes_repo,
        profiles_repo,
        semantic_memory,
        graph_repo,
    ) = create_in_memory_repos()

    return RepositoryBundle(
        missions=missions_repo,
        blocks=blocks_repo,
        episodes=episodes_repo,
        profiles=profiles_repo,
        semantic_memory=semantic_memory,
        graph=graph_repo,
    )


@pytest.fixture
def sample_mission() -> Mission:
    """Create a sample mission for testing."""
    now = now_utc()
    return Mission(
        id="mission-001",
        user_id="user-001",
        title="Study Organic Chemistry",
        description="Prepare for the organic chemistry final exam",
        kind=MissionKind.EXAM,
        status=MissionStatus.ACTIVE,
        priority=MissionPriority.HIGH,
        created_at=now,
        updated_at=now,
        estimated_total_minutes=600,
        tags=["chemistry", "exam", "finals"],
        constraints=MissionConstraints(
            max_daily_minutes=120,
            no_nights_after=23,
        ),
        preferences=MissionPreferences(
            preferred_block_lengths=[25, 40],
        ),
    )


@pytest.fixture
def sample_block(sample_mission: Mission) -> Block:
    """Create a sample block for testing."""
    return Block(
        id="block-001",
        user_id="user-001",
        mission_id=sample_mission.id,
        sequence_index=0,
        planned_duration_minutes=25,
        status=BlockStatus.PLANNED,
        title="Org Chem Ch. 5 Practice Problems",
        plan_note="Work through problems 1-20",
    )


@pytest.fixture
def sample_episode() -> Episode:
    """Create a sample episode for testing."""
    return Episode(
        id="episode-001",
        user_id="user-001",
        kind=EpisodeKind.SESSION,
        created_at=now_utc(),
        mission_id="mission-001",
        block_id="block-001",
        title="Study session",
        summary="Completed chapter 5 practice problems",
        focus_score=4,
        energy_score=3,
        time_focused_minutes=25,
    )


@pytest.fixture
def sample_profile() -> UserProfile:
    """Create a sample user profile for testing."""
    now = now_utc()
    return UserProfile(
        user_id="user-001",
        created_at=now,
        updated_at=now,
        display_name="Test User",
        preferences=UserPreferences(
            timezone="America/New_York",
            preferred_block_lengths=[25, 40],
            typical_wake_hour=7,
            typical_sleep_hour=23,
        ),
        stats=UserStats(
            total_missions_created=5,
            total_blocks_completed=20,
            total_focused_minutes=500,
        ),
    )

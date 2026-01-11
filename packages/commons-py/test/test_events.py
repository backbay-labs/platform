"""Tests for events module."""


from segrada_commons.events.base import EventEnvelope
from segrada_commons.events.focus_events import (
    BlockCompletedEvent,
    EpisodeWrittenEvent,
    MissionCreatedEvent,
    SessionEndedEvent,
    SessionStartedEvent,
)
from segrada_commons.time.utils import now_utc


class TestEventEnvelope:
    """Tests for EventEnvelope."""

    def test_basic_envelope(self) -> None:
        """EventEnvelope accepts basic fields."""
        envelope = EventEnvelope(
            id="evt-123",
            type="test.event",
            created_at=now_utc(),
            source="test-service",
            payload={"key": "value"},
        )
        assert envelope.id == "evt-123"
        assert envelope.type == "test.event"
        assert envelope.source == "test-service"
        assert envelope.payload == {"key": "value"}
        assert envelope.version == "v1"

    def test_create_factory(self) -> None:
        """EventEnvelope.create generates id and created_at."""
        envelope = EventEnvelope.create(
            type="test.event",
            source="test-service",
            payload={"key": "value"},
        )
        assert envelope.id is not None
        assert len(envelope.id) > 0
        assert envelope.created_at is not None
        assert envelope.type == "test.event"

    def test_create_with_correlation_id(self) -> None:
        """EventEnvelope.create accepts correlation_id."""
        envelope = EventEnvelope.create(
            type="test.event",
            source="test-service",
            payload={},
            correlation_id="corr-123",
        )
        assert envelope.correlation_id == "corr-123"

    def test_serialization(self) -> None:
        """EventEnvelope can be serialized to dict."""
        envelope = EventEnvelope.create(
            type="test.event",
            source="test-service",
            payload={"key": "value"},
        )
        data = envelope.to_dict()
        assert data["type"] == "test.event"
        assert data["source"] == "test-service"
        assert data["payload"] == {"key": "value"}


class TestMissionCreatedEvent:
    """Tests for MissionCreatedEvent."""

    def test_basic_event(self) -> None:
        """MissionCreatedEvent accepts required fields."""
        event = MissionCreatedEvent(
            mission_id="mission-123",
            user_id="user-456",
            created_at=now_utc(),
        )
        assert event.mission_id == "mission-123"
        assert event.user_id == "user-456"
        assert event.title is None

    def test_with_title(self) -> None:
        """MissionCreatedEvent accepts optional title."""
        event = MissionCreatedEvent(
            mission_id="mission-123",
            user_id="user-456",
            created_at=now_utc(),
            title="Learn Python",
        )
        assert event.title == "Learn Python"


class TestBlockCompletedEvent:
    """Tests for BlockCompletedEvent."""

    def test_basic_event(self) -> None:
        """BlockCompletedEvent accepts required fields."""
        event = BlockCompletedEvent(
            block_id="block-123",
            mission_id="mission-456",
            user_id="user-789",
            completed_at=now_utc(),
        )
        assert event.block_id == "block-123"
        assert event.focused_minutes is None

    def test_with_focused_minutes(self) -> None:
        """BlockCompletedEvent accepts focused_minutes."""
        event = BlockCompletedEvent(
            block_id="block-123",
            mission_id="mission-456",
            user_id="user-789",
            completed_at=now_utc(),
            focused_minutes=25,
        )
        assert event.focused_minutes == 25


class TestEpisodeWrittenEvent:
    """Tests for EpisodeWrittenEvent."""

    def test_basic_event(self) -> None:
        """EpisodeWrittenEvent accepts required fields."""
        event = EpisodeWrittenEvent(
            episode_id="ep-123",
            user_id="user-456",
            kind="reflection",
            created_at=now_utc(),
        )
        assert event.episode_id == "ep-123"
        assert event.kind == "reflection"
        assert event.mission_id is None


class TestSessionEvents:
    """Tests for session-related events."""

    def test_session_started(self) -> None:
        """SessionStartedEvent works."""
        event = SessionStartedEvent(
            session_id="sess-123",
            user_id="user-456",
            started_at=now_utc(),
            surface="focus_dock",
        )
        assert event.session_id == "sess-123"
        assert event.surface == "focus_dock"

    def test_session_ended(self) -> None:
        """SessionEndedEvent works."""
        event = SessionEndedEvent(
            session_id="sess-123",
            user_id="user-456",
            ended_at=now_utc(),
            duration_seconds=1500,
        )
        assert event.duration_seconds == 1500


"""Event emission service.

Provides helpers for emitting domain events. For MVP,
events are logged; later they can be published to a queue.
"""

from typing import Any

from segrada_commons import EventEnvelope, get_logger, new_id, now_utc

logger = get_logger(__name__)


class EventEmitter:
    """Service for emitting domain events.

    MVP implementation logs events. Can be extended to
    publish to Kafka, SQS, etc.
    """

    def __init__(self, service_name: str = "backend") -> None:
        """Initialize the event emitter.

        Args:
            service_name: Name of the service emitting events.
        """
        self._service_name = service_name

    async def emit(
        self,
        event_type: str,
        payload: dict[str, Any],
        user_id: str | None = None,
    ) -> EventEnvelope:
        """Emit an event.

        Args:
            event_type: Type of event (e.g., 'mission.created').
            payload: Event payload data.
            user_id: Optional user ID associated with event.

        Returns:
            The event envelope that was emitted.
        """
        envelope = EventEnvelope(
            event_id=new_id(),
            event_type=event_type,
            timestamp=now_utc(),
            source=self._service_name,
            payload=payload,
        )

        # MVP: Log the event
        logger.info(
            "event_emitted event_id=%s event_type=%s user_id=%s payload=%s",
            envelope.event_id,
            event_type,
            user_id,
            payload,
        )

        return envelope

    # Convenience methods for common events

    async def mission_created(
        self,
        mission_id: str,
        user_id: str,
        title: str,
    ) -> EventEnvelope:
        """Emit mission.created event."""
        return await self.emit(
            "mission.created",
            {"mission_id": mission_id, "title": title},
            user_id=user_id,
        )

    async def mission_status_changed(
        self,
        mission_id: str,
        user_id: str,
        old_status: str,
        new_status: str,
    ) -> EventEnvelope:
        """Emit mission.status_changed event."""
        return await self.emit(
            "mission.status_changed",
            {
                "mission_id": mission_id,
                "old_status": old_status,
                "new_status": new_status,
            },
            user_id=user_id,
        )

    async def block_started(
        self,
        block_id: str,
        mission_id: str,
        user_id: str,
    ) -> EventEnvelope:
        """Emit block.started event."""
        return await self.emit(
            "block.started",
            {"block_id": block_id, "mission_id": mission_id},
            user_id=user_id,
        )

    async def block_completed(
        self,
        block_id: str,
        mission_id: str,
        user_id: str,
        duration_minutes: int | None = None,
    ) -> EventEnvelope:
        """Emit block.completed event."""
        return await self.emit(
            "block.completed",
            {
                "block_id": block_id,
                "mission_id": mission_id,
                "duration_minutes": duration_minutes,
            },
            user_id=user_id,
        )

    async def episode_written(
        self,
        episode_id: str,
        user_id: str,
        kind: str,
    ) -> EventEnvelope:
        """Emit episode.written event."""
        return await self.emit(
            "episode.written",
            {"episode_id": episode_id, "kind": kind},
            user_id=user_id,
        )


# Default emitter instance
default_emitter = EventEmitter()

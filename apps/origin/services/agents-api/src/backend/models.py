"""SQLAlchemy ORM models for the backend service.

These models define the database schema and are used by Alembic
for migrations. They correspond to the Pydantic schemas in
segrada_agents.schemas.core.
"""

from datetime import UTC, date, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Date,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from segrada_agents.schemas.core import (
    BlockStatus,
    EpisodeKind,
    MissionKind,
    MissionPriority,
    MissionStatus,
)


class Base(DeclarativeBase):
    """Base class for all ORM models."""

    pass


def utc_now() -> datetime:
    """Get current UTC datetime."""
    return datetime.now(UTC)


class UserModel(Base):
    """User table - minimal for MVP, mainly a reference for FKs."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    display_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True, unique=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    # Relationships
    missions: Mapped[list["MissionModel"]] = relationship(
        "MissionModel", back_populates="user", cascade="all, delete-orphan"
    )
    profile: Mapped["UserProfileModel | None"] = relationship(
        "UserProfileModel",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )


class MissionModel(Base):
    """Mission table - high-level goals the user is working toward."""

    __tablename__ = "missions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )

    title: Mapped[str] = mapped_column(String(500))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)

    kind: Mapped[MissionKind] = mapped_column(
        Enum(MissionKind), default=MissionKind.OTHER
    )
    status: Mapped[MissionStatus] = mapped_column(
        Enum(MissionStatus), default=MissionStatus.ACTIVE
    )
    priority: Mapped[MissionPriority] = mapped_column(
        Enum(MissionPriority), default=MissionPriority.MEDIUM
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    planned_start_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    deadline_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    estimated_total_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Store tags as JSON array
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)

    # JSONB fields for complex nested data
    graph_links: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    constraints: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    preferences: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)

    archived: Mapped[bool] = mapped_column(Boolean, default=False)

    # Relationships
    user: Mapped["UserModel"] = relationship("UserModel", back_populates="missions")
    blocks: Mapped[list["BlockModel"]] = relationship(
        "BlockModel", back_populates="mission", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_missions_user_status", "user_id", "status"),
        Index("ix_missions_user_deadline", "user_id", "deadline_date"),
    )


class BlockModel(Base):
    """Block table - timeboxed focus sessions within a mission."""

    __tablename__ = "blocks"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    mission_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("missions.id", ondelete="CASCADE"), index=True
    )

    sequence_index: Mapped[int | None] = mapped_column(Integer, nullable=True)

    scheduled_start: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    scheduled_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    planned_duration_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)

    actual_start: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    actual_end: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    status: Mapped[BlockStatus] = mapped_column(
        Enum(BlockStatus), default=BlockStatus.PLANNED
    )

    title: Mapped[str | None] = mapped_column(String(500), nullable=True)
    plan_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    outcome_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    completion_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)

    location_hint: Mapped[str | None] = mapped_column(String(255), nullable=True)
    device_hint: Mapped[str | None] = mapped_column(String(255), nullable=True)

    # Relationships
    mission: Mapped["MissionModel"] = relationship(
        "MissionModel", back_populates="blocks"
    )
    episode: Mapped["EpisodeModel | None"] = relationship(
        "EpisodeModel", back_populates="block", uselist=False
    )

    __table_args__ = (
        Index("ix_blocks_user_status", "user_id", "status"),
        Index("ix_blocks_mission_sequence", "mission_id", "sequence_index"),
        Index("ix_blocks_scheduled_start", "scheduled_start"),
    )


class EpisodeModel(Base):
    """Episode table - recorded memory units about sessions, days, or periods."""

    __tablename__ = "episodes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True
    )

    kind: Mapped[EpisodeKind] = mapped_column(Enum(EpisodeKind))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now
    )

    mission_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("missions.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    block_id: Mapped[str | None] = mapped_column(
        String(36),
        ForeignKey("blocks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )

    title: Mapped[str | None] = mapped_column(String(500), nullable=True)
    summary: Mapped[str] = mapped_column(Text)
    reflection: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Emotion and rating fields (stored as strings for enum compatibility)
    mood_before: Mapped[str | None] = mapped_column(String(50), nullable=True)
    mood_after: Mapped[str | None] = mapped_column(String(50), nullable=True)
    focus_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    energy_score: Mapped[int | None] = mapped_column(Integer, nullable=True)

    time_focused_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    time_leaked_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # Complex data as JSON
    leaks: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    meta: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)

    # Relationships
    block: Mapped["BlockModel | None"] = relationship(
        "BlockModel", back_populates="episode"
    )

    __table_args__ = (
        Index("ix_episodes_user_kind", "user_id", "kind"),
        Index("ix_episodes_created_at", "created_at"),
    )


class UserProfileModel(Base):
    """User profile table - preferences and stats for the user."""

    __tablename__ = "user_profiles"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now
    )

    display_name: Mapped[str | None] = mapped_column(String(255), nullable=True)

    # Store preferences and stats as JSON
    preferences: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)
    stats: Mapped[dict[str, Any]] = mapped_column(JSON, default=dict)

    persona_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Relationships
    user: Mapped["UserModel"] = relationship("UserModel", back_populates="profile")

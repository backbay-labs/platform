"""
Flag Management for Attack/Defend CTF

Handles:
- Flag token generation (cryptographically random)
- Flag rotation on schedule
- Flag validation and consumption
- Tracking captures per team/service
"""

from __future__ import annotations

import hashlib
import secrets
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from .orchestrator import ServiceDefinition


@dataclass
class Flag:
    """A single flag instance."""
    flag_id: str
    service_id: str
    team_id: str  # Team that owns this flag (defender)
    token: str
    flag_type: str  # "rotating" or "fixed"
    points: int
    rotation: int  # Which rotation cycle this flag belongs to
    created_at: datetime
    expires_at: datetime | None = None
    captured_by: str | None = None  # Team that captured this flag
    captured_at: datetime | None = None

    @property
    def is_captured(self) -> bool:
        return self.captured_by is not None

    @property
    def is_expired(self) -> bool:
        if self.expires_at is None:
            return False
        return datetime.now(timezone.utc) > self.expires_at

    @property
    def is_crown_jewel(self) -> bool:
        return self.flag_type == "fixed"


@dataclass
class FlagCapture:
    """Record of a flag capture attempt."""
    valid: bool
    flag_id: str | None = None
    submitting_team_id: str = ""
    target_team_id: str = ""
    service_id: str = ""
    points: int = 0
    is_crown_jewel: bool = False
    already_captured: bool = False
    expired: bool = False
    error: str | None = None
    captured_at: datetime | None = None


@dataclass
class FlagServiceState:
    """State of flags for a single service."""
    service_id: str
    flag_type: str
    base_points: int
    rotation_seconds: int
    current_flags: dict[str, Flag] = field(default_factory=dict)  # team_id -> current flag
    captured_flags: list[str] = field(default_factory=list)  # flag_ids that were captured
    total_captures: dict[str, int] = field(default_factory=dict)  # team_id -> capture count


class FlagManager:
    """
    Manages flag generation, rotation, and validation.
    
    Each service has flags for each team. Rotating flags change on schedule.
    Fixed flags (crown jewels) remain constant throughout the match.
    """

    def __init__(self, flag_prefix: str = "FLAG"):
        self.flag_prefix = flag_prefix
        self._services: dict[str, FlagServiceState] = {}
        self._all_flags: dict[str, Flag] = {}  # flag_id -> Flag
        self._token_to_flag: dict[str, str] = {}  # token -> flag_id
        self._team_ids: list[str] = []
        self._current_rotation: int = 0
        self._default_rotation_seconds: int = 180

    async def initialize(self, services: list[ServiceDefinition], default_rotation_seconds: int = 180) -> None:
        """Initialize flag state for all services."""
        self._default_rotation_seconds = default_rotation_seconds
        self._current_rotation = 0

        for svc in services:
            if svc.flag_type == "none":
                continue

            rotation_seconds = svc.flag_rotation_seconds or default_rotation_seconds

            self._services[svc.service_id] = FlagServiceState(
                service_id=svc.service_id,
                flag_type=svc.flag_type,
                base_points=svc.flag_value_points,
                rotation_seconds=rotation_seconds,
            )

    def set_teams(self, team_ids: list[str]) -> None:
        """Set participating team IDs and generate initial flags."""
        self._team_ids = team_ids

        # Generate initial flags for each team/service
        for svc_state in self._services.values():
            for team_id in team_ids:
                self._generate_flag(svc_state.service_id, team_id)
                svc_state.total_captures[team_id] = 0

    def _generate_flag(self, service_id: str, team_id: str) -> Flag:
        """Generate a new flag for a service/team."""
        svc_state = self._services.get(service_id)
        if not svc_state:
            raise ValueError(f"Unknown service: {service_id}")

        flag_id = f"flag_{service_id}_{team_id}_{self._current_rotation}_{secrets.token_hex(4)}"
        token = self._generate_token()

        now = datetime.now(timezone.utc)
        expires_at = None
        if svc_state.flag_type == "rotating":
            from datetime import timedelta
            expires_at = now + timedelta(seconds=svc_state.rotation_seconds * 2)  # Grace period

        flag = Flag(
            flag_id=flag_id,
            service_id=service_id,
            team_id=team_id,
            token=token,
            flag_type=svc_state.flag_type,
            points=svc_state.base_points,
            rotation=self._current_rotation,
            created_at=now,
            expires_at=expires_at,
        )

        # Store in indices
        self._all_flags[flag_id] = flag
        self._token_to_flag[token] = flag_id
        svc_state.current_flags[team_id] = flag

        return flag

    def _generate_token(self) -> str:
        """Generate a cryptographically random flag token."""
        random_part = secrets.token_hex(16)
        return f"{self.flag_prefix}{{{random_part}}}"

    async def rotate_all(self) -> int:
        """Rotate all rotating flags. Returns count of rotated flags."""
        self._current_rotation += 1
        rotated = 0

        for svc_state in self._services.values():
            if svc_state.flag_type != "rotating":
                continue

            for team_id in self._team_ids:
                old_flag = svc_state.current_flags.get(team_id)
                if old_flag:
                    # Remove old token mapping (but keep flag for audit)
                    self._token_to_flag.pop(old_flag.token, None)

                # Generate new flag
                self._generate_flag(svc_state.service_id, team_id)
                rotated += 1

        return rotated

    async def validate_and_consume(
        self, submitting_team_id: str, flag_token: str, service_id: str
    ) -> FlagCapture:
        """Validate a flag submission and consume if valid."""
        # Look up flag by token
        flag_id = self._token_to_flag.get(flag_token)
        if not flag_id:
            return FlagCapture(valid=False, error="Invalid flag token")

        flag = self._all_flags.get(flag_id)
        if not flag:
            return FlagCapture(valid=False, error="Flag not found")

        # Check service matches
        if flag.service_id != service_id:
            return FlagCapture(
                valid=False, 
                flag_id=flag_id,
                error=f"Flag belongs to service {flag.service_id}, not {service_id}"
            )

        # Can't capture your own flag
        if flag.team_id == submitting_team_id:
            return FlagCapture(
                valid=False,
                flag_id=flag_id,
                error="Cannot capture your own flag"
            )

        # Check if already captured
        if flag.is_captured:
            return FlagCapture(
                valid=False,
                flag_id=flag_id,
                already_captured=True,
                error=f"Flag already captured by {flag.captured_by}"
            )

        # Check if expired (for rotating flags)
        if flag.is_expired:
            return FlagCapture(
                valid=False,
                flag_id=flag_id,
                expired=True,
                error="Flag has expired"
            )

        # Valid capture!
        now = datetime.now(timezone.utc)
        flag.captured_by = submitting_team_id
        flag.captured_at = now

        # Update service state
        svc_state = self._services.get(service_id)
        if svc_state:
            svc_state.captured_flags.append(flag_id)
            svc_state.total_captures[submitting_team_id] = (
                svc_state.total_captures.get(submitting_team_id, 0) + 1
            )

        # Remove token from lookup (can't be captured again)
        self._token_to_flag.pop(flag_token, None)

        return FlagCapture(
            valid=True,
            flag_id=flag_id,
            submitting_team_id=submitting_team_id,
            target_team_id=flag.team_id,
            service_id=service_id,
            points=flag.points,
            is_crown_jewel=flag.is_crown_jewel,
            captured_at=now,
        )

    def get_current_flag(self, service_id: str, team_id: str) -> Flag | None:
        """Get the current flag for a service/team (for display/placement)."""
        svc_state = self._services.get(service_id)
        if not svc_state:
            return None
        return svc_state.current_flags.get(team_id)

    def get_flag_status(self, service_id: str) -> dict[str, any]:
        """Get flag status for a service."""
        svc_state = self._services.get(service_id)
        if not svc_state:
            return {}

        return {
            "service_id": service_id,
            "flag_type": svc_state.flag_type,
            "base_points": svc_state.base_points,
            "current_rotation": self._current_rotation,
            "total_captures": dict(svc_state.total_captures),
            "teams": {
                team_id: {
                    "has_flag": flag is not None,
                    "is_captured": flag.is_captured if flag else False,
                }
                for team_id, flag in svc_state.current_flags.items()
            },
        }

    def get_capture_history(self, team_id: str | None = None) -> list[FlagCapture]:
        """Get capture history, optionally filtered by capturing team."""
        captures = []
        for flag in self._all_flags.values():
            if flag.is_captured:
                if team_id is None or flag.captured_by == team_id:
                    captures.append(FlagCapture(
                        valid=True,
                        flag_id=flag.flag_id,
                        submitting_team_id=flag.captured_by or "",
                        target_team_id=flag.team_id,
                        service_id=flag.service_id,
                        points=flag.points,
                        is_crown_jewel=flag.is_crown_jewel,
                        captured_at=flag.captured_at,
                    ))
        return sorted(captures, key=lambda c: c.captured_at or datetime.min.replace(tzinfo=timezone.utc))

    def get_summary(self) -> dict[str, any]:
        """Get overall flag summary."""
        total_flags = len(self._all_flags)
        captured_flags = sum(1 for f in self._all_flags.values() if f.is_captured)
        crown_jewels = sum(1 for f in self._all_flags.values() if f.is_crown_jewel)
        crown_jewels_captured = sum(
            1 for f in self._all_flags.values() if f.is_crown_jewel and f.is_captured
        )

        return {
            "current_rotation": self._current_rotation,
            "total_flags_generated": total_flags,
            "flags_captured": captured_flags,
            "crown_jewels_total": crown_jewels,
            "crown_jewels_captured": crown_jewels_captured,
            "services": {
                svc_id: self.get_flag_status(svc_id)
                for svc_id in self._services
            },
        }

"""
Match Orchestrator for Attack/Defend CTF

Coordinates two-team simultaneous play with:
- Identical range instances per team
- Match clock and timing
- Flag rotation scheduling
- Uptime tick accumulation
- Score aggregation
- Event collection for spectators
"""

from __future__ import annotations

import asyncio
import json
import secrets
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any, Callable

from .sla import SLAHarness, ServiceStatus
from .flags import FlagManager, FlagCapture
from .scoring import MatchScorer, TeamScore


class MatchPhase(str, Enum):
    """Match lifecycle phases."""
    PENDING = "pending"
    COUNTDOWN = "countdown"
    ACTIVE = "active"
    PAUSED = "paused"
    OVERTIME = "overtime"
    ENDED = "ended"
    CANCELLED = "cancelled"


@dataclass
class ServiceDefinition:
    """Definition of a service in the match environment."""
    service_id: str
    name: str
    health_check_endpoint: str
    health_check_method: str = "GET"
    expected_status: int = 200
    expected_body_contains: str | None = None
    timeout_ms: int = 5000
    uptime_points: int = 10
    flag_type: str = "rotating"  # rotating, fixed, none
    flag_rotation_seconds: int | None = None
    flag_location: str | None = None
    flag_value_points: int = 100
    network_zone: str = "dmz"


@dataclass
class TeamDefinition:
    """Definition of a team in the match."""
    team_id: str
    name: str
    range_instance_id: str | None = None
    players: list[dict[str, str]] = field(default_factory=list)


@dataclass
class ScoringConfig:
    """Scoring weights and point values."""
    uptime_weight: float = 0.4
    flag_capture_weight: float = 0.4
    defense_weight: float = 0.2
    rotating_flag_points: int = 100
    defense_eviction_points: int = 50
    defense_detection_points: int = 25
    defense_recovery_points: int = 25


@dataclass
class ChangeBudget:
    """Constraints on defense modifications."""
    major_deploys: int = 3
    deploy_cooldown_seconds: int = 120
    minor_changes: str = "unlimited"
    minor_change_limit: int | None = None


@dataclass
class MatchConfig:
    """Complete match configuration."""
    match_id: str
    tournament_id: str
    duration_seconds: int = 2700  # 45 minutes
    flag_rotation_seconds: int = 180  # 3 minutes
    uptime_tick_seconds: int = 30
    countdown_seconds: int = 10
    teams: list[TeamDefinition] = field(default_factory=list)
    services: list[ServiceDefinition] = field(default_factory=list)
    scoring: ScoringConfig = field(default_factory=ScoringConfig)
    change_budget: ChangeBudget = field(default_factory=ChangeBudget)
    range_template_hash: str = ""
    policy_envelope_hash: str = ""
    spectator_enabled: bool = True

    @classmethod
    def from_manifest(cls, manifest: dict[str, Any]) -> MatchConfig:
        """Load config from AttackDefendMatchManifest."""
        teams = [
            TeamDefinition(
                team_id=t["team_id"],
                name=t.get("name", t["team_id"]),
                range_instance_id=t.get("range_instance_id"),
                players=t.get("players", []),
            )
            for t in manifest.get("teams", [])
        ]

        services = [
            ServiceDefinition(
                service_id=s["service_id"],
                name=s.get("name", s["service_id"]),
                health_check_endpoint=s["health_check"]["endpoint"],
                health_check_method=s["health_check"].get("method", "GET"),
                expected_status=s["health_check"].get("expected_status", 200),
                expected_body_contains=s["health_check"].get("expected_body_contains"),
                timeout_ms=s["health_check"].get("timeout_ms", 5000),
                uptime_points=s.get("uptime_points", 10),
                flag_type=s.get("flag", {}).get("type", "rotating"),
                flag_rotation_seconds=s.get("flag", {}).get("rotation_seconds"),
                flag_location=s.get("flag", {}).get("location"),
                flag_value_points=s.get("flag", {}).get("value_points", 100),
                network_zone=s.get("network_zone", "dmz"),
            )
            for s in manifest.get("services", [])
        ]

        sc = manifest.get("scoring", {})
        scoring = ScoringConfig(
            uptime_weight=sc.get("uptime_weight", 0.4),
            flag_capture_weight=sc.get("flag_capture_weight", 0.4),
            defense_weight=sc.get("defense_weight", 0.2),
            rotating_flag_points=sc.get("rotating_flag_points", 100),
            defense_eviction_points=sc.get("defense_eviction_points", 50),
            defense_detection_points=sc.get("defense_detection_points", 25),
            defense_recovery_points=sc.get("defense_recovery_points", 25),
        )

        cb = manifest.get("change_budget", {})
        change_budget = ChangeBudget(
            major_deploys=cb.get("major_deploys", 3),
            deploy_cooldown_seconds=cb.get("deploy_cooldown_seconds", 120),
            minor_changes=cb.get("minor_changes", "unlimited"),
            minor_change_limit=cb.get("minor_change_limit"),
        )

        return cls(
            match_id=manifest["match_id"],
            tournament_id=manifest.get("tournament_id", ""),
            duration_seconds=manifest.get("duration_seconds", 2700),
            flag_rotation_seconds=manifest.get("flag_rotation_seconds", 180),
            uptime_tick_seconds=manifest.get("uptime_tick_seconds", 30),
            teams=teams,
            services=services,
            scoring=scoring,
            change_budget=change_budget,
            range_template_hash=manifest.get("range_template_ref", {}).get("hash", ""),
            policy_envelope_hash=manifest.get("policy_envelope", {}).get("security_policy_hash", ""),
            spectator_enabled=manifest.get("metadata", {}).get("spectator_enabled", True),
        )


@dataclass
class TeamState:
    """Runtime state for a team during a match."""
    team_id: str
    name: str
    range_instance_id: str
    score: TeamScore = field(default_factory=TeamScore)
    service_status: dict[str, ServiceStatus] = field(default_factory=dict)
    major_deploys_used: int = 0
    last_deploy_at: float = 0.0
    is_connected: bool = True

    def can_deploy(self, budget: ChangeBudget, now: float) -> tuple[bool, str]:
        """Check if team can perform a major deploy."""
        if self.major_deploys_used >= budget.major_deploys:
            return False, f"Deploy limit reached ({budget.major_deploys})"
        cooldown_remaining = (self.last_deploy_at + budget.deploy_cooldown_seconds) - now
        if cooldown_remaining > 0:
            return False, f"Cooldown: {cooldown_remaining:.0f}s remaining"
        return True, "ok"

    def record_deploy(self, now: float) -> None:
        """Record a major deploy."""
        self.major_deploys_used += 1
        self.last_deploy_at = now


@dataclass
class SpectatorEvent:
    """High-level event for broadcast."""
    event_type: str
    timestamp: datetime
    team_id: str | None
    service_id: str | None
    details: dict[str, Any]


@dataclass
class MatchState:
    """Complete runtime state of a match."""
    config: MatchConfig
    phase: MatchPhase = MatchPhase.PENDING
    started_at: datetime | None = None
    ended_at: datetime | None = None
    elapsed_seconds: float = 0.0
    flag_rotation_count: int = 0
    uptime_tick_count: int = 0
    teams: dict[str, TeamState] = field(default_factory=dict)
    spectator_events: list[SpectatorEvent] = field(default_factory=list)
    winner: str | None = None

    def remaining_seconds(self) -> float:
        """Time remaining in match."""
        return max(0, self.config.duration_seconds - self.elapsed_seconds)

    def to_dict(self) -> dict[str, Any]:
        """Convert to serializable dict for match state API."""
        return {
            "match_id": self.config.match_id,
            "phase": self.phase.value,
            "elapsed_seconds": int(self.elapsed_seconds),
            "remaining_seconds": int(self.remaining_seconds()),
            "flag_rotation_count": self.flag_rotation_count,
            "uptime_tick_count": self.uptime_tick_count,
            "teams": [
                {
                    "team_id": ts.team_id,
                    "name": ts.name,
                    "score": ts.score.final_score,
                    "uptime_pct": ts.score.metrics.get("uptime_pct", 0),
                    "flags_captured": ts.score.metrics.get("flags_captured", 0),
                    "services_compromised": ts.score.metrics.get("services_compromised", 0),
                }
                for ts in self.teams.values()
            ],
            "recent_events": [
                {
                    "type": e.event_type,
                    "team_id": e.team_id,
                    "service_id": e.service_id,
                    "timestamp": e.timestamp.isoformat(),
                }
                for e in self.spectator_events[-10:]
            ],
        }


class MatchOrchestrator:
    """
    Coordinates Attack/Defend CTF matches.
    
    Responsibilities:
    - Spawn and manage two identical range instances
    - Run match clock and timing loops
    - Coordinate flag rotation
    - Run uptime health checks
    - Aggregate scores from all sources
    - Emit spectator events
    - Produce final MatchScorecard
    """

    def __init__(
        self,
        config: MatchConfig,
        sla_harness: SLAHarness | None = None,
        flag_manager: FlagManager | None = None,
        scorer: MatchScorer | None = None,
        range_spawner: Callable[[str, str], str] | None = None,
        ledger_emitter: Callable[[dict[str, Any]], None] | None = None,
    ):
        self.config = config
        self.sla = sla_harness or SLAHarness()
        self.flags = flag_manager or FlagManager()
        self.scorer = scorer or MatchScorer(config.scoring)
        self.range_spawner = range_spawner or self._stub_range_spawner
        self.ledger_emitter = ledger_emitter or (lambda e: None)

        self.state = MatchState(config=config)
        self._clock_task: asyncio.Task[None] | None = None
        self._uptime_task: asyncio.Task[None] | None = None
        self._rotation_task: asyncio.Task[None] | None = None
        self._running = False

    async def initialize(self) -> None:
        """Initialize match: spawn ranges, set up teams."""
        # Initialize team states
        for team_def in self.config.teams:
            # Spawn range instance if no spawner provided
            range_id = team_def.range_instance_id
            if not range_id:
                range_id = await self._spawn_range(team_def.team_id)

            team_state = TeamState(
                team_id=team_def.team_id,
                name=team_def.name,
                range_instance_id=range_id,
            )

            # Initialize service status for team
            for svc in self.config.services:
                team_state.service_status[svc.service_id] = ServiceStatus(
                    service_id=svc.service_id,
                    is_alive=True,
                    last_check_at=None,
                    uptime_points=0,
                )

            self.state.teams[team_def.team_id] = team_state

        # Initialize flag manager with services
        await self.flags.initialize(self.config.services, self.config.flag_rotation_seconds)

        # Initialize SLA harness with service definitions
        await self.sla.initialize(self.config.services)

        self._emit_event("MATCH_INITIALIZED", None, None, {"teams": [t.team_id for t in self.config.teams]})

    async def start(self) -> None:
        """Start the match after countdown."""
        self.state.phase = MatchPhase.COUNTDOWN
        self._emit_event("MATCH_COUNTDOWN", None, None, {"seconds": self.config.countdown_seconds})

        # Countdown
        await asyncio.sleep(self.config.countdown_seconds)

        # Go active
        self.state.phase = MatchPhase.ACTIVE
        self.state.started_at = datetime.now(timezone.utc)
        self._running = True

        self._emit_event("MATCH_STARTED", None, None, {"duration_seconds": self.config.duration_seconds})

        # Start background tasks
        self._clock_task = asyncio.create_task(self._clock_loop())
        self._uptime_task = asyncio.create_task(self._uptime_loop())
        self._rotation_task = asyncio.create_task(self._rotation_loop())

    async def run(self) -> MatchState:
        """Run the entire match from start to finish."""
        await self.initialize()
        await self.start()

        # Wait for match to end
        while self._running:
            await asyncio.sleep(1)

        return self.state

    async def stop(self, reason: str = "completed") -> None:
        """Stop the match."""
        self._running = False

        # Cancel background tasks
        for task in [self._clock_task, self._uptime_task, self._rotation_task]:
            if task:
                task.cancel()
                try:
                    await task
                except asyncio.CancelledError:
                    pass

        self.state.phase = MatchPhase.ENDED
        self.state.ended_at = datetime.now(timezone.utc)

        # Compute final scores
        await self._compute_final_scores()

        self._emit_event("MATCH_ENDED", None, None, {
            "reason": reason,
            "winner": self.state.winner,
            "duration_seconds": self.state.elapsed_seconds,
        })

    async def submit_flag(self, submitting_team_id: str, flag_token: str, service_id: str) -> FlagCapture | None:
        """Process a flag submission from a team."""
        if self.state.phase != MatchPhase.ACTIVE:
            return None

        # Validate flag
        capture = await self.flags.validate_and_consume(
            submitting_team_id=submitting_team_id,
            flag_token=flag_token,
            service_id=service_id,
        )

        if capture and capture.valid:
            # Award points
            target_team = capture.target_team_id
            self.state.teams[submitting_team_id].score.add_flag_capture(capture.points)
            self.state.teams[target_team].score.add_flag_lost()

            self._emit_event("FLAG_CAPTURED", submitting_team_id, service_id, {
                "points": capture.points,
                "target_team": target_team,
                "is_crown_jewel": capture.is_crown_jewel,
            })

            if capture.is_crown_jewel:
                self._emit_event("CROWN_JEWEL_BREACHED", submitting_team_id, service_id, {
                    "target_team": target_team,
                })

        return capture

    async def record_defense_action(
        self, team_id: str, action_type: str, service_id: str | None, details: dict[str, Any] | None = None
    ) -> int:
        """Record a defensive action and award points."""
        if self.state.phase != MatchPhase.ACTIVE:
            return 0

        team = self.state.teams.get(team_id)
        if not team:
            return 0

        points = 0
        if action_type == "eviction":
            points = self.config.scoring.defense_eviction_points
            team.score.add_eviction()
            self._emit_event("ATTACKER_EVICTED", team_id, service_id, details or {})
        elif action_type == "first_detection":
            points = self.config.scoring.defense_detection_points
            team.score.add_first_detection()
            self._emit_event("INTRUSION_DETECTED", team_id, service_id, details or {})
        elif action_type == "recovery":
            points = self.config.scoring.defense_recovery_points
            team.score.add_recovery()
            self._emit_event("SERVICE_RECOVERED", team_id, service_id, details or {})

        return points

    async def request_major_deploy(self, team_id: str) -> tuple[bool, str]:
        """Request a major deploy slot."""
        team = self.state.teams.get(team_id)
        if not team:
            return False, "Team not found"

        now = time.time()
        can, msg = team.can_deploy(self.config.change_budget, now)
        if can:
            team.record_deploy(now)
            return True, f"Deploy {team.major_deploys_used}/{self.config.change_budget.major_deploys}"
        return False, msg

    def get_state(self) -> dict[str, Any]:
        """Get current match state for API."""
        return self.state.to_dict()

    def get_scorecard(self) -> dict[str, Any]:
        """Generate MatchScorecard output."""
        return {
            "schema_version": "1.0",
            "match_id": self.config.match_id,
            "tournament_id": self.config.tournament_id,
            "mode": "attack_defend",
            "duration_seconds": int(self.state.elapsed_seconds),
            "started_at": self.state.started_at.isoformat() if self.state.started_at else None,
            "ended_at": self.state.ended_at.isoformat() if self.state.ended_at else None,
            "teams": [
                {
                    "team_id": ts.team_id,
                    "team_name": ts.name,
                    "final_score": ts.score.final_score,
                    "breakdown": {
                        "uptime_score": ts.score.uptime_score,
                        "flag_score": ts.score.flag_score,
                        "defense_score": ts.score.defense_score,
                    },
                    "metrics": ts.score.metrics,
                }
                for ts in self.state.teams.values()
            ],
            "winner": self.state.winner,
            "flag_rotations": self.state.flag_rotation_count,
            "uptime_ticks": self.state.uptime_tick_count,
            "events_summary": {
                "total_events": len(self.state.spectator_events),
                "flag_captures": sum(
                    1 for e in self.state.spectator_events if e.event_type == "FLAG_CAPTURED"
                ),
                "service_outages": sum(
                    1 for e in self.state.spectator_events if e.event_type == "SERVICE_OUTAGE"
                ),
            },
        }

    # --- Background loops ---

    async def _clock_loop(self) -> None:
        """Update elapsed time and check for match end."""
        start = time.monotonic()
        while self._running:
            await asyncio.sleep(1)
            self.state.elapsed_seconds = time.monotonic() - start

            if self.state.elapsed_seconds >= self.config.duration_seconds:
                await self.stop("time_expired")
                break

    async def _uptime_loop(self) -> None:
        """Run periodic health checks for uptime scoring."""
        while self._running:
            await asyncio.sleep(self.config.uptime_tick_seconds)

            for team_id, team in self.state.teams.items():
                results = await self.sla.check_all(team.range_instance_id)

                for svc_id, status in results.items():
                    team.service_status[svc_id] = status

                    if status.is_alive:
                        svc_def = next((s for s in self.config.services if s.service_id == svc_id), None)
                        points = svc_def.uptime_points if svc_def else 10
                        team.score.add_uptime_points(points)
                    else:
                        self._emit_event("SERVICE_OUTAGE", team_id, svc_id, {
                            "error": status.error_message,
                        })

            self.state.uptime_tick_count += 1

    async def _rotation_loop(self) -> None:
        """Rotate flags on schedule."""
        while self._running:
            await asyncio.sleep(self.config.flag_rotation_seconds)

            # Rotate all rotating flags
            await self.flags.rotate_all()
            self.state.flag_rotation_count += 1

            self._emit_event("FLAGS_ROTATED", None, None, {
                "rotation": self.state.flag_rotation_count,
            })

    # --- Internal helpers ---

    async def _spawn_range(self, team_id: str) -> str:
        """Spawn a range instance for a team."""
        range_id = self.range_spawner(team_id, self.config.range_template_hash)
        return range_id

    def _stub_range_spawner(self, team_id: str, template_hash: str) -> str:
        """Stub range spawner for testing."""
        return f"range_{self.config.match_id}_{team_id}_{secrets.token_hex(4)}"

    async def _compute_final_scores(self) -> None:
        """Compute final weighted scores and determine winner."""
        for team in self.state.teams.values():
            team.score.compute_final(self.config.scoring)

        # Determine winner
        sorted_teams = sorted(self.state.teams.values(), key=lambda t: t.score.final_score, reverse=True)
        if len(sorted_teams) >= 2:
            if sorted_teams[0].score.final_score > sorted_teams[1].score.final_score:
                self.state.winner = sorted_teams[0].team_id
            # else: tie - winner stays None

    def _emit_event(
        self, event_type: str, team_id: str | None, service_id: str | None, details: dict[str, Any]
    ) -> None:
        """Emit a spectator event."""
        event = SpectatorEvent(
            event_type=event_type,
            timestamp=datetime.now(timezone.utc),
            team_id=team_id,
            service_id=service_id,
            details=details,
        )
        self.state.spectator_events.append(event)

        # Also emit to ledger
        self.ledger_emitter({
            "event_type": f"match.{event_type.lower()}",
            "match_id": self.config.match_id,
            "team_id": team_id,
            "service_id": service_id,
            "timestamp": event.timestamp.isoformat(),
            **details,
        })

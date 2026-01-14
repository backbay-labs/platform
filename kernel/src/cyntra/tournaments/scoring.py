"""
Match Scoring for Attack/Defend CTF

Combines three scoring dimensions:
1. Uptime Score - Points for keeping services alive
2. Flag Score - Points for capturing opponent flags
3. Defense Score - Points for IR actions (evictions, detections, recoveries)

Final score is a weighted combination of all three.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, TYPE_CHECKING

if TYPE_CHECKING:
    from .orchestrator import ScoringConfig


@dataclass
class ScoreBreakdown:
    """Breakdown of score components."""
    uptime_raw: float = 0.0
    uptime_weighted: float = 0.0
    flag_raw: float = 0.0
    flag_weighted: float = 0.0
    defense_raw: float = 0.0
    defense_weighted: float = 0.0

    def to_dict(self) -> dict[str, float]:
        return {
            "uptime_score": self.uptime_raw,
            "flag_score": self.flag_raw,
            "defense_score": self.defense_raw,
        }


@dataclass
class TeamScore:
    """Score tracking for a single team."""
    # Raw point totals
    uptime_score: float = 0.0
    flag_score: float = 0.0
    defense_score: float = 0.0

    # Final weighted score
    final_score: float = 0.0

    # Metrics for display
    metrics: dict[str, Any] = field(default_factory=dict)

    # Internal counters
    _uptime_points: int = 0
    _uptime_checks: int = 0
    _uptime_passed: int = 0
    _flags_captured: int = 0
    _flags_lost: int = 0
    _crown_jewels_captured: int = 0
    _crown_jewels_lost: int = 0
    _evictions: int = 0
    _first_detections: int = 0
    _recoveries: int = 0
    _services_compromised: int = 0
    _outage_seconds: int = 0

    def add_uptime_points(self, points: int) -> None:
        """Add uptime points from a successful health check."""
        self._uptime_points += points
        self._uptime_checks += 1
        self._uptime_passed += 1
        self.uptime_score = float(self._uptime_points)
        self._update_metrics()

    def add_uptime_failure(self) -> None:
        """Record a failed health check."""
        self._uptime_checks += 1
        self._update_metrics()

    def add_flag_capture(self, points: int, is_crown_jewel: bool = False) -> None:
        """Add points from capturing a flag."""
        self.flag_score += points
        self._flags_captured += 1
        if is_crown_jewel:
            self._crown_jewels_captured += 1
        self._update_metrics()

    def add_flag_lost(self, is_crown_jewel: bool = False) -> None:
        """Record a flag lost to opponent."""
        self._flags_lost += 1
        if is_crown_jewel:
            self._crown_jewels_lost += 1
        self._update_metrics()

    def add_eviction(self, points: int = 50) -> None:
        """Add points for evicting an attacker."""
        self.defense_score += points
        self._evictions += 1
        self._update_metrics()

    def add_first_detection(self, points: int = 25) -> None:
        """Add points for first detection of intrusion."""
        self.defense_score += points
        self._first_detections += 1
        self._update_metrics()

    def add_recovery(self, points: int = 25) -> None:
        """Add points for successful service recovery."""
        self.defense_score += points
        self._recoveries += 1
        self._update_metrics()

    def record_compromise(self, service_id: str) -> None:
        """Record that a service was compromised."""
        self._services_compromised += 1
        self._update_metrics()

    def add_outage_time(self, seconds: int) -> None:
        """Add seconds of service outage."""
        self._outage_seconds += seconds
        self._update_metrics()

    def compute_final(self, config: ScoringConfig) -> float:
        """Compute final weighted score."""
        # Normalize scores (optional - for now just use raw)
        # In a real system, you might normalize against max possible
        uptime_weighted = self.uptime_score * config.uptime_weight
        flag_weighted = self.flag_score * config.flag_capture_weight
        defense_weighted = self.defense_score * config.defense_weight

        self.final_score = uptime_weighted + flag_weighted + defense_weighted
        self._update_metrics()
        return self.final_score

    def _update_metrics(self) -> None:
        """Update metrics dict for API/display."""
        uptime_pct = 100.0
        if self._uptime_checks > 0:
            uptime_pct = (self._uptime_passed / self._uptime_checks) * 100

        self.metrics = {
            "uptime_pct": round(uptime_pct, 1),
            "flags_captured": self._flags_captured,
            "flags_lost": self._flags_lost,
            "crown_jewels_captured": self._crown_jewels_captured,
            "crown_jewels_lost": self._crown_jewels_lost,
            "evictions": self._evictions,
            "first_detections": self._first_detections,
            "recoveries": self._recoveries,
            "services_compromised": self._services_compromised,
            "outage_seconds": self._outage_seconds,
        }

    def to_dict(self) -> dict[str, Any]:
        """Convert to dict for serialization."""
        return {
            "final_score": self.final_score,
            "breakdown": {
                "uptime_score": self.uptime_score,
                "flag_score": self.flag_score,
                "defense_score": self.defense_score,
            },
            "metrics": self.metrics,
        }


class MatchScorer:
    """
    Aggregates and computes match scores for all teams.
    
    Handles:
    - Real-time score updates
    - Weighted final score computation
    - Tiebreaker logic
    """

    def __init__(self, config: ScoringConfig | None = None):
        from .orchestrator import ScoringConfig as SC
        self.config = config or SC()
        self._team_scores: dict[str, TeamScore] = {}

    def initialize_team(self, team_id: str) -> TeamScore:
        """Initialize scoring for a team."""
        score = TeamScore()
        self._team_scores[team_id] = score
        return score

    def get_score(self, team_id: str) -> TeamScore | None:
        """Get current score for a team."""
        return self._team_scores.get(team_id)

    def compute_all_finals(self) -> dict[str, float]:
        """Compute final scores for all teams."""
        results = {}
        for team_id, score in self._team_scores.items():
            results[team_id] = score.compute_final(self.config)
        return results

    def get_rankings(self) -> list[tuple[str, TeamScore]]:
        """Get teams ranked by final score."""
        return sorted(
            self._team_scores.items(),
            key=lambda x: x[1].final_score,
            reverse=True,
        )

    def determine_winner(self) -> str | None:
        """Determine winner. Returns None for tie."""
        rankings = self.get_rankings()
        if len(rankings) < 2:
            return rankings[0][0] if rankings else None

        first = rankings[0]
        second = rankings[1]

        if first[1].final_score > second[1].final_score:
            return first[0]

        # Tie - apply tiebreakers
        return self._apply_tiebreaker(first, second)

    def _apply_tiebreaker(
        self, team_a: tuple[str, TeamScore], team_b: tuple[str, TeamScore]
    ) -> str | None:
        """Apply tiebreaker rules."""
        # Tiebreaker 1: More flags captured
        if team_a[1]._flags_captured != team_b[1]._flags_captured:
            return team_a[0] if team_a[1]._flags_captured > team_b[1]._flags_captured else team_b[0]

        # Tiebreaker 2: Higher uptime percentage
        a_uptime = team_a[1].metrics.get("uptime_pct", 0)
        b_uptime = team_b[1].metrics.get("uptime_pct", 0)
        if a_uptime != b_uptime:
            return team_a[0] if a_uptime > b_uptime else team_b[0]

        # Tiebreaker 3: Fewer flags lost
        if team_a[1]._flags_lost != team_b[1]._flags_lost:
            return team_a[0] if team_a[1]._flags_lost < team_b[1]._flags_lost else team_b[0]

        # Still tied
        return None

    def get_live_standings(self) -> list[dict[str, Any]]:
        """Get live standings for display."""
        rankings = self.get_rankings()
        return [
            {
                "rank": i + 1,
                "team_id": team_id,
                "score": score.final_score,
                "uptime_pct": score.metrics.get("uptime_pct", 0),
                "flags_captured": score._flags_captured,
                "flags_lost": score._flags_lost,
            }
            for i, (team_id, score) in enumerate(rankings)
        ]

    def get_scorecard(self, match_id: str, tournament_id: str) -> dict[str, Any]:
        """Generate MatchScorecard output."""
        # Compute finals first
        self.compute_all_finals()
        winner = self.determine_winner()

        return {
            "schema_version": "1.0",
            "match_id": match_id,
            "tournament_id": tournament_id,
            "mode": "attack_defend",
            "teams": [
                {
                    "team_id": team_id,
                    **score.to_dict(),
                }
                for team_id, score in self._team_scores.items()
            ],
            "winner": winner,
        }

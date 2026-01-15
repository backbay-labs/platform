"""
CyntraBench Scoring System.

Computes scores and metrics from benchmark results.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Callable

import structlog

from cyntra.eval.bench.schema import (
    BenchmarkScore,
    Domain,
    Difficulty,
    ScenarioResult,
    ValidatorResult,
)

logger = structlog.get_logger()


# Difficulty weights for scoring
DIFFICULTY_WEIGHTS = {
    Difficulty.EASY: 1.0,
    Difficulty.MEDIUM: 1.5,
    Difficulty.HARD: 2.0,
    Difficulty.EXPERT: 3.0,
}


@dataclass
class ScoringConfig:
    """Configuration for the scoring system."""

    # Score weighting
    pass_weight: float = 0.6  # Weight for pass/fail
    score_weight: float = 0.4  # Weight for partial scores

    # Efficiency penalties/bonuses
    enable_efficiency_bonus: bool = True
    time_bonus_threshold_seconds: float = 300.0  # Bonus if under 5 min
    time_bonus_max: float = 0.1  # Max 10% bonus

    cost_penalty_threshold_usd: float = 1.0  # Penalty if over $1
    cost_penalty_max: float = 0.2  # Max 20% penalty

    # Domain weights (default equal)
    domain_weights: dict[str, float] = field(default_factory=lambda: {
        "code": 1.0,
        "fab": 1.0,
        "data": 1.0,
    })


@dataclass
class ScenarioMetadata:
    """Metadata about a scenario for scoring."""

    id: str
    domain: Domain
    difficulty: Difficulty
    tags: list[str] = field(default_factory=list)


class BenchmarkScorer:
    """
    Computes scores for benchmark runs.

    Supports:
    - Weighted scoring based on difficulty
    - Domain-specific aggregation
    - Efficiency bonuses/penalties
    - Comparative scoring across agents
    """

    def __init__(self, config: ScoringConfig | None = None):
        """
        Initialize scorer.

        Args:
            config: Scoring configuration.
        """
        self.config = config or ScoringConfig()

    def score_scenario(
        self,
        result: ScenarioResult,
        metadata: ScenarioMetadata,
    ) -> float:
        """
        Compute score for a single scenario result.

        Args:
            result: The scenario result.
            metadata: Scenario metadata for weighting.

        Returns:
            Weighted score (0-100).
        """
        # Base score from validators
        base_score = self._compute_base_score(result)

        # Apply difficulty weight
        difficulty_weight = DIFFICULTY_WEIGHTS.get(metadata.difficulty, 1.0)
        weighted_score = base_score * difficulty_weight

        # Apply efficiency adjustments
        if self.config.enable_efficiency_bonus:
            efficiency_factor = self._compute_efficiency_factor(result)
            weighted_score *= efficiency_factor

        # Normalize to 0-100
        normalized = min(100.0, max(0.0, weighted_score))

        logger.debug(
            "scenario_scored",
            scenario_id=result.scenario_id,
            base_score=base_score,
            weighted_score=weighted_score,
            normalized=normalized,
        )

        return normalized

    def _compute_base_score(self, result: ScenarioResult) -> float:
        """Compute base score from validators."""
        if not result.validator_results:
            # No validators - use pass/fail only
            return 100.0 if result.passed else 0.0

        # Weighted average of validator scores
        total_weight = sum(1.0 for _ in result.validator_results)
        if total_weight == 0:
            return 0.0

        weighted_sum = sum(vr.score * 100.0 for vr in result.validator_results)

        # Combine pass/fail with partial scores
        pass_component = (100.0 if result.passed else 0.0) * self.config.pass_weight
        score_component = (weighted_sum / total_weight) * self.config.score_weight

        return pass_component + score_component

    def _compute_efficiency_factor(self, result: ScenarioResult) -> float:
        """Compute efficiency bonus/penalty factor."""
        factor = 1.0

        # Time bonus
        if result.time_seconds < self.config.time_bonus_threshold_seconds:
            # Linear bonus up to max
            time_ratio = result.time_seconds / self.config.time_bonus_threshold_seconds
            bonus = self.config.time_bonus_max * (1.0 - time_ratio)
            factor += bonus

        # Cost penalty
        if result.cost_usd > self.config.cost_penalty_threshold_usd:
            # Linear penalty up to max
            excess = result.cost_usd - self.config.cost_penalty_threshold_usd
            penalty_ratio = min(1.0, excess / self.config.cost_penalty_threshold_usd)
            penalty = self.config.cost_penalty_max * penalty_ratio
            factor -= penalty

        return max(0.5, factor)  # Never reduce by more than 50%

    def aggregate_scores(
        self,
        results: list[tuple[ScenarioResult, ScenarioMetadata]],
        agent_id: str,
        toolchain_id: str,
        suite: str,
        run_id: str,
    ) -> BenchmarkScore:
        """
        Aggregate scenario results into a benchmark score.

        Args:
            results: List of (result, metadata) tuples.
            agent_id: Agent identifier.
            toolchain_id: Toolchain identifier.
            suite: Benchmark suite name.
            run_id: Run identifier.

        Returns:
            Aggregated BenchmarkScore.
        """
        if not results:
            return BenchmarkScore(
                agent_id=agent_id,
                toolchain_id=toolchain_id,
                suite=suite,
                run_id=run_id,
                overall_score=0.0,
                pass_rate=0.0,
            )

        # Score each scenario
        scenario_scores: list[tuple[float, ScenarioResult, ScenarioMetadata]] = []
        for result, metadata in results:
            score = self.score_scenario(result, metadata)
            scenario_scores.append((score, result, metadata))

        # Compute overall score (weighted average by difficulty)
        total_weight = sum(
            DIFFICULTY_WEIGHTS.get(m.difficulty, 1.0)
            for _, _, m in scenario_scores
        )
        weighted_sum = sum(
            score * DIFFICULTY_WEIGHTS.get(m.difficulty, 1.0)
            for score, _, m in scenario_scores
        )
        overall_score = weighted_sum / total_weight if total_weight > 0 else 0.0

        # Compute pass rate
        passed_count = sum(1 for _, r, _ in scenario_scores if r.passed)
        pass_rate = passed_count / len(scenario_scores)

        # Compute domain scores
        domain_scores = self._compute_domain_scores(scenario_scores)

        # Compute efficiency metrics
        all_results = [r for _, r, _ in scenario_scores]
        avg_time = sum(r.time_seconds for r in all_results) / len(all_results)
        avg_tokens = sum(r.tokens_used for r in all_results) / len(all_results)
        avg_cost = sum(r.cost_usd for r in all_results) / len(all_results)
        total_cost = sum(r.cost_usd for r in all_results)

        return BenchmarkScore(
            agent_id=agent_id,
            toolchain_id=toolchain_id,
            suite=suite,
            run_id=run_id,
            overall_score=overall_score,
            pass_rate=pass_rate,
            domain_scores=domain_scores,
            avg_time_seconds=avg_time,
            avg_tokens_used=avg_tokens,
            avg_cost_usd=avg_cost,
            total_cost_usd=total_cost,
            scenario_results=all_results,
            started_at=datetime.now().isoformat(),
            completed_at=datetime.now().isoformat(),
            duration_seconds=sum(r.time_seconds for r in all_results),
        )

    def _compute_domain_scores(
        self,
        scenario_scores: list[tuple[float, ScenarioResult, ScenarioMetadata]],
    ) -> dict[str, float]:
        """Compute per-domain scores."""
        domain_results: dict[str, list[float]] = {}

        for score, _, metadata in scenario_scores:
            domain = metadata.domain.value
            if domain not in domain_results:
                domain_results[domain] = []
            domain_results[domain].append(score)

        # Average per domain
        domain_scores = {}
        for domain, scores in domain_results.items():
            weight = self.config.domain_weights.get(domain, 1.0)
            domain_scores[domain] = (sum(scores) / len(scores)) * weight

        return domain_scores


def compute_percentile_rank(
    score: float,
    all_scores: list[float],
) -> float:
    """
    Compute percentile rank of a score.

    Args:
        score: Score to rank.
        all_scores: All scores to compare against.

    Returns:
        Percentile rank (0-100).
    """
    if not all_scores:
        return 50.0

    below_count = sum(1 for s in all_scores if s < score)
    equal_count = sum(1 for s in all_scores if s == score)

    # Average percentile for ties
    percentile = ((below_count + 0.5 * equal_count) / len(all_scores)) * 100
    return percentile


def compute_elo_rating(
    current_rating: float,
    opponent_rating: float,
    won: bool,
    k_factor: float = 32.0,
) -> float:
    """
    Compute new Elo rating after a match.

    Args:
        current_rating: Current Elo rating.
        opponent_rating: Opponent's Elo rating.
        won: Whether this agent won.
        k_factor: Elo K-factor (default 32).

    Returns:
        New Elo rating.
    """
    expected = 1.0 / (1.0 + 10 ** ((opponent_rating - current_rating) / 400))
    actual = 1.0 if won else 0.0

    return current_rating + k_factor * (actual - expected)


@dataclass
class AgentRating:
    """Elo rating for an agent."""

    agent_id: str
    rating: float = 1500.0  # Starting Elo
    games_played: int = 0
    wins: int = 0
    losses: int = 0


class EloRatingSystem:
    """
    Elo rating system for comparing agents.

    Agents compete head-to-head on scenarios, and ratings
    are updated based on relative performance.
    """

    def __init__(self, k_factor: float = 32.0):
        """
        Initialize rating system.

        Args:
            k_factor: Elo K-factor.
        """
        self.k_factor = k_factor
        self.ratings: dict[str, AgentRating] = {}

    def get_rating(self, agent_id: str) -> AgentRating:
        """Get or create rating for an agent."""
        if agent_id not in self.ratings:
            self.ratings[agent_id] = AgentRating(agent_id=agent_id)
        return self.ratings[agent_id]

    def record_match(
        self,
        agent1_id: str,
        agent2_id: str,
        agent1_score: float,
        agent2_score: float,
    ) -> None:
        """
        Record a match result and update ratings.

        Args:
            agent1_id: First agent.
            agent2_id: Second agent.
            agent1_score: First agent's score.
            agent2_score: Second agent's score.
        """
        rating1 = self.get_rating(agent1_id)
        rating2 = self.get_rating(agent2_id)

        # Determine winner
        if agent1_score > agent2_score:
            agent1_won = True
        elif agent2_score > agent1_score:
            agent1_won = False
        else:
            # Tie - no rating change
            return

        # Update ratings
        new_rating1 = compute_elo_rating(
            rating1.rating, rating2.rating, agent1_won, self.k_factor
        )
        new_rating2 = compute_elo_rating(
            rating2.rating, rating1.rating, not agent1_won, self.k_factor
        )

        rating1.rating = new_rating1
        rating1.games_played += 1
        if agent1_won:
            rating1.wins += 1
        else:
            rating1.losses += 1

        rating2.rating = new_rating2
        rating2.games_played += 1
        if not agent1_won:
            rating2.wins += 1
        else:
            rating2.losses += 1

    def get_leaderboard(self) -> list[AgentRating]:
        """Get sorted leaderboard by rating."""
        return sorted(
            self.ratings.values(),
            key=lambda r: r.rating,
            reverse=True,
        )


@dataclass
class ScoreBreakdown:
    """Detailed breakdown of a score."""

    overall: float
    by_domain: dict[str, float]
    by_difficulty: dict[str, float]
    by_tag: dict[str, float]
    efficiency_metrics: dict[str, float]


def compute_score_breakdown(
    results: list[tuple[ScenarioResult, ScenarioMetadata]],
    scorer: BenchmarkScorer | None = None,
) -> ScoreBreakdown:
    """
    Compute detailed score breakdown.

    Args:
        results: List of (result, metadata) tuples.
        scorer: Scorer to use (default: new BenchmarkScorer).

    Returns:
        Detailed score breakdown.
    """
    if scorer is None:
        scorer = BenchmarkScorer()

    if not results:
        return ScoreBreakdown(
            overall=0.0,
            by_domain={},
            by_difficulty={},
            by_tag={},
            efficiency_metrics={},
        )

    # Score each scenario
    scored: list[tuple[float, ScenarioResult, ScenarioMetadata]] = []
    for result, metadata in results:
        score = scorer.score_scenario(result, metadata)
        scored.append((score, result, metadata))

    # Overall
    overall = sum(s for s, _, _ in scored) / len(scored)

    # By domain
    by_domain: dict[str, list[float]] = {}
    for score, _, metadata in scored:
        domain = metadata.domain.value
        by_domain.setdefault(domain, []).append(score)
    domain_scores = {d: sum(s) / len(s) for d, s in by_domain.items()}

    # By difficulty
    by_difficulty: dict[str, list[float]] = {}
    for score, _, metadata in scored:
        diff = metadata.difficulty.value
        by_difficulty.setdefault(diff, []).append(score)
    difficulty_scores = {d: sum(s) / len(s) for d, s in by_difficulty.items()}

    # By tag
    by_tag: dict[str, list[float]] = {}
    for score, _, metadata in scored:
        for tag in metadata.tags:
            by_tag.setdefault(tag, []).append(score)
    tag_scores = {t: sum(s) / len(s) for t, s in by_tag.items()}

    # Efficiency metrics
    all_results = [r for _, r, _ in scored]
    efficiency = {
        "avg_time_seconds": sum(r.time_seconds for r in all_results) / len(all_results),
        "avg_tokens": sum(r.tokens_used for r in all_results) / len(all_results),
        "avg_cost_usd": sum(r.cost_usd for r in all_results) / len(all_results),
        "total_cost_usd": sum(r.cost_usd for r in all_results),
        "pass_rate": sum(1 for r in all_results if r.passed) / len(all_results),
    }

    return ScoreBreakdown(
        overall=overall,
        by_domain=domain_scores,
        by_difficulty=difficulty_scores,
        by_tag=tag_scores,
        efficiency_metrics=efficiency,
    )

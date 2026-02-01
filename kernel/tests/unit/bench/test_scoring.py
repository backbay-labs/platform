"""Tests for the scoring system."""

import pytest

from cyntra.eval.bench.schema import (
    BenchmarkScore,
    ScenarioResult,
    ValidatorResult,
    Domain,
    Difficulty,
)
from cyntra.eval.bench.scoring import (
    BenchmarkScorer,
    ScoringConfig,
    ScenarioMetadata,
    EloRatingSystem,
    compute_percentile_rank,
    compute_elo_rating,
    compute_score_breakdown,
)


class TestBenchmarkScorer:
    """Tests for BenchmarkScorer."""

    def test_score_passing_scenario(self):
        """Test scoring a passing scenario."""
        scorer = BenchmarkScorer()

        result = ScenarioResult(
            scenario_id="test-001",
            passed=True,
            score=0.9,
            time_seconds=120.0,
            validator_results=[
                ValidatorResult(
                    validator_name="tests",
                    passed=True,
                    score=1.0,
                ),
                ValidatorResult(
                    validator_name="lint",
                    passed=True,
                    score=0.8,
                ),
            ],
        )

        metadata = ScenarioMetadata(
            id="test-001",
            domain=Domain.CODE,
            difficulty=Difficulty.MEDIUM,
        )

        score = scorer.score_scenario(result, metadata)

        assert score > 0
        assert score <= 100

    def test_score_failing_scenario(self):
        """Test scoring a failing scenario."""
        scorer = BenchmarkScorer()

        result = ScenarioResult(
            scenario_id="test-002",
            passed=False,
            score=0.3,
            time_seconds=300.0,
            validator_results=[
                ValidatorResult(
                    validator_name="tests",
                    passed=False,
                    score=0.3,
                ),
            ],
        )

        metadata = ScenarioMetadata(
            id="test-002",
            domain=Domain.CODE,
            difficulty=Difficulty.MEDIUM,
        )

        score = scorer.score_scenario(result, metadata)

        assert score < 50  # Failing should get low score

    def test_difficulty_weighting(self):
        """Test that harder scenarios get higher weight in aggregation."""
        scorer = BenchmarkScorer()

        # Use lower scores so they don't get capped at 100
        result = ScenarioResult(
            scenario_id="test-003",
            passed=True,
            score=0.5,  # Lower score so weighting is visible
            time_seconds=100.0,
            validator_results=[
                ValidatorResult(validator_name="test", passed=True, score=0.5),
            ],
        )

        easy_meta = ScenarioMetadata(
            id="test-003",
            domain=Domain.CODE,
            difficulty=Difficulty.EASY,
        )

        hard_meta = ScenarioMetadata(
            id="test-003",
            domain=Domain.CODE,
            difficulty=Difficulty.HARD,
        )

        easy_score = scorer.score_scenario(result, easy_meta)
        hard_score = scorer.score_scenario(result, hard_meta)

        # Same result on harder scenario should yield higher weighted score
        # (both are under 100 cap so comparison is valid)
        assert hard_score > easy_score

    def test_efficiency_bonus(self):
        """Test efficiency bonus for fast completion."""
        config = ScoringConfig(
            enable_efficiency_bonus=True,
            time_bonus_threshold_seconds=300.0,
            time_bonus_max=0.1,
        )
        scorer = BenchmarkScorer(config)

        # Use failing scenarios with low scores so they don't get capped
        fast_result = ScenarioResult(
            scenario_id="test-fast",
            passed=False,
            score=0.3,
            time_seconds=60.0,  # Very fast
            validator_results=[
                ValidatorResult(validator_name="test", passed=False, score=0.3),
            ],
        )

        slow_result = ScenarioResult(
            scenario_id="test-slow",
            passed=False,
            score=0.3,
            time_seconds=600.0,  # Slow
            validator_results=[
                ValidatorResult(validator_name="test", passed=False, score=0.3),
            ],
        )

        metadata = ScenarioMetadata(
            id="test",
            domain=Domain.CODE,
            difficulty=Difficulty.EASY,  # Low weight to avoid cap
        )

        fast_score = scorer.score_scenario(fast_result, metadata)
        slow_score = scorer.score_scenario(slow_result, metadata)

        # Fast completion should get bonus
        assert fast_score > slow_score

    def test_aggregate_scores(self):
        """Test aggregating multiple scenario results."""
        scorer = BenchmarkScorer()

        results = [
            (
                ScenarioResult(
                    scenario_id="code-001",
                    passed=True,
                    score=0.9,
                    time_seconds=100.0,
                    tokens_used=1000,
                    cost_usd=0.01,
                ),
                ScenarioMetadata(
                    id="code-001",
                    domain=Domain.CODE,
                    difficulty=Difficulty.EASY,
                ),
            ),
            (
                ScenarioResult(
                    scenario_id="code-002",
                    passed=False,
                    score=0.4,
                    time_seconds=200.0,
                    tokens_used=2000,
                    cost_usd=0.02,
                ),
                ScenarioMetadata(
                    id="code-002",
                    domain=Domain.CODE,
                    difficulty=Difficulty.HARD,
                ),
            ),
            (
                ScenarioResult(
                    scenario_id="fab-001",
                    passed=True,
                    score=0.85,
                    time_seconds=150.0,
                    tokens_used=1500,
                    cost_usd=0.015,
                ),
                ScenarioMetadata(
                    id="fab-001",
                    domain=Domain.FAB,
                    difficulty=Difficulty.MEDIUM,
                ),
            ),
        ]

        benchmark = scorer.aggregate_scores(
            results,
            agent_id="claude",
            toolchain_id="default",
            suite="test-suite",
            run_id="run-001",
        )

        assert benchmark.agent_id == "claude"
        assert benchmark.suite == "test-suite"
        assert 0 <= benchmark.overall_score <= 100
        assert 0 <= benchmark.pass_rate <= 1.0
        assert len(benchmark.scenario_results) == 3

        # Check domain scores
        assert "code" in benchmark.domain_scores
        assert "fab" in benchmark.domain_scores

        # Check efficiency metrics
        assert benchmark.avg_time_seconds > 0
        assert benchmark.avg_tokens_used > 0
        assert benchmark.total_cost_usd > 0


class TestEloRatingSystem:
    """Tests for Elo rating system."""

    def test_initial_rating(self):
        """Test initial rating is 1500."""
        elo = EloRatingSystem()

        rating = elo.get_rating("agent-1")

        assert rating.rating == 1500.0
        assert rating.games_played == 0

    def test_record_match_winner(self):
        """Test that winner gains rating."""
        elo = EloRatingSystem()

        elo.record_match("agent-1", "agent-2", 80.0, 60.0)

        r1 = elo.get_rating("agent-1")
        r2 = elo.get_rating("agent-2")

        assert r1.rating > 1500.0  # Winner gains
        assert r2.rating < 1500.0  # Loser loses
        assert r1.wins == 1
        assert r2.losses == 1

    def test_record_match_tie(self):
        """Test that ties don't change ratings."""
        elo = EloRatingSystem()

        elo.record_match("agent-1", "agent-2", 70.0, 70.0)

        r1 = elo.get_rating("agent-1")
        r2 = elo.get_rating("agent-2")

        assert r1.rating == 1500.0
        assert r2.rating == 1500.0

    def test_leaderboard_sorted(self):
        """Test leaderboard is sorted by rating."""
        elo = EloRatingSystem()

        # Simulate some matches
        elo.record_match("agent-a", "agent-b", 90.0, 50.0)
        elo.record_match("agent-a", "agent-c", 85.0, 60.0)
        elo.record_match("agent-b", "agent-c", 70.0, 65.0)

        leaderboard = elo.get_leaderboard()

        ratings = [r.rating for r in leaderboard]
        assert ratings == sorted(ratings, reverse=True)


class TestHelperFunctions:
    """Tests for helper functions."""

    def test_compute_percentile_rank(self):
        """Test percentile computation."""
        scores = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]

        # Score of 50 is exactly median
        percentile = compute_percentile_rank(50, scores)
        assert 40 <= percentile <= 60

        # Score of 100 is highest
        percentile = compute_percentile_rank(100, scores)
        assert percentile >= 90

        # Score of 10 is lowest
        percentile = compute_percentile_rank(10, scores)
        assert percentile <= 20

    def test_compute_percentile_empty(self):
        """Test percentile with empty list."""
        percentile = compute_percentile_rank(50, [])
        assert percentile == 50.0

    def test_compute_elo_rating(self):
        """Test Elo rating calculation."""
        # Equal ratings, winner gains ~16 points
        new_rating = compute_elo_rating(1500, 1500, won=True, k_factor=32)
        assert new_rating > 1500

        # Compare gains, not final ratings
        # Higher rated beats lower rated - small gain
        high_beats_low = compute_elo_rating(1600, 1400, won=True)
        high_gain = high_beats_low - 1600

        # Lower rated beats higher rated (upset) - bigger gain
        low_beats_high = compute_elo_rating(1400, 1600, won=True)
        low_gain = low_beats_high - 1400

        # Upset yields bigger gain
        assert low_gain > high_gain

    def test_compute_score_breakdown(self):
        """Test score breakdown computation."""
        results = [
            (
                ScenarioResult(
                    scenario_id="s1",
                    passed=True,
                    score=0.9,
                    time_seconds=100,
                    tokens_used=1000,
                    cost_usd=0.01,
                ),
                ScenarioMetadata(
                    id="s1",
                    domain=Domain.CODE,
                    difficulty=Difficulty.EASY,
                    tags=["python", "bug-fix"],
                ),
            ),
            (
                ScenarioResult(
                    scenario_id="s2",
                    passed=True,
                    score=0.8,
                    time_seconds=200,
                    tokens_used=2000,
                    cost_usd=0.02,
                ),
                ScenarioMetadata(
                    id="s2",
                    domain=Domain.CODE,
                    difficulty=Difficulty.HARD,
                    tags=["python", "refactor"],
                ),
            ),
        ]

        breakdown = compute_score_breakdown(results)

        assert breakdown.overall > 0
        assert "code" in breakdown.by_domain
        assert "easy" in breakdown.by_difficulty
        assert "hard" in breakdown.by_difficulty
        assert "python" in breakdown.by_tag
        assert breakdown.efficiency_metrics["pass_rate"] == 1.0

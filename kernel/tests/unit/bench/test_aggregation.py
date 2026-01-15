"""Tests for the result aggregation module."""

import json
import tempfile
from pathlib import Path

import pytest

from cyntra.eval.bench.aggregation import (
    AggregatedResult,
    AggregationMethod,
    DifficultyBreakdown,
    DomainBreakdown,
    MultiRunAnalyzer,
    ResultAggregator,
    StatisticalSummary,
    aggregate_benchmark_scores,
    compute_statistical_summary,
)
from cyntra.eval.bench.schema import (
    BenchmarkScore,
    Difficulty,
    Domain,
    ScenarioResult,
)


class TestStatisticalSummary:
    """Tests for statistical summary computation."""

    def test_compute_basic_stats(self):
        """Test computing basic statistics."""
        values = [1.0, 2.0, 3.0, 4.0, 5.0]

        summary = compute_statistical_summary(values)

        assert summary is not None
        assert summary.count == 5
        assert summary.sum == 15.0
        assert summary.mean == 3.0
        assert summary.median == 3.0
        assert summary.min == 1.0
        assert summary.max == 5.0
        assert summary.range == 4.0

    def test_compute_std_dev(self):
        """Test standard deviation computation."""
        values = [10.0, 20.0, 30.0, 40.0, 50.0]

        summary = compute_statistical_summary(values)

        assert summary.std_dev is not None
        assert summary.variance is not None
        assert abs(summary.std_dev - 15.81) < 0.1

    def test_compute_confidence_interval(self):
        """Test confidence interval computation."""
        values = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0]

        summary = compute_statistical_summary(values)

        assert summary.ci_lower is not None
        assert summary.ci_upper is not None
        assert summary.ci_lower < summary.mean < summary.ci_upper

    def test_compute_quartiles(self):
        """Test quartile computation."""
        values = list(range(1, 21))  # 1 to 20

        summary = compute_statistical_summary(values)

        assert summary.q1 is not None
        assert summary.q3 is not None
        assert summary.iqr is not None
        assert summary.q1 < summary.median < summary.q3

    def test_compute_empty_values(self):
        """Test computing stats for empty list."""
        summary = compute_statistical_summary([])

        assert summary is None

    def test_compute_single_value(self):
        """Test computing stats for single value."""
        values = [5.0]

        summary = compute_statistical_summary(values)

        assert summary is not None
        assert summary.count == 1
        assert summary.mean == 5.0
        assert summary.std_dev is None  # Can't compute std for n=1

    def test_summary_to_dict(self):
        """Test converting summary to dictionary."""
        values = [1.0, 2.0, 3.0, 4.0, 5.0]
        summary = compute_statistical_summary(values)

        data = summary.to_dict()

        assert data["count"] == 5
        assert data["mean"] == 3.0
        assert "std_dev" in data
        assert "percentiles" in data


class TestResultAggregator:
    """Tests for ResultAggregator."""

    def test_create_aggregator(self):
        """Test creating an aggregator."""
        aggregator = ResultAggregator()

        assert len(aggregator.get_scenario_ids()) == 0

    def test_add_single_run(self):
        """Test adding a single run."""
        aggregator = ResultAggregator()

        results = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0),
            ScenarioResult(scenario_id="test-002", passed=False, score=0.3, time_seconds=15.0),
        ]

        aggregator.add_run("run-1", results)

        assert len(aggregator.get_scenario_ids()) == 2
        assert "test-001" in aggregator.get_scenario_ids()

    def test_add_multiple_runs(self):
        """Test adding multiple runs."""
        aggregator = ResultAggregator()

        for i in range(5):
            results = [
                ScenarioResult(
                    scenario_id="test-001",
                    passed=i % 2 == 0,
                    score=0.8 + 0.02 * i,
                    time_seconds=10.0 + i,
                ),
            ]
            aggregator.add_run(f"run-{i}", results)

        scenario_results = aggregator.get_results_for_scenario("test-001")
        assert len(scenario_results) == 5

    def test_aggregate_scenario(self):
        """Test aggregating results for a scenario."""
        aggregator = ResultAggregator()

        # Add 10 runs
        for i in range(10):
            results = [
                ScenarioResult(
                    scenario_id="test-001",
                    passed=True,
                    score=0.8 + 0.01 * i,
                    time_seconds=10.0 + i,
                    tokens_used=1000 + i * 100,
                ),
            ]
            aggregator.add_run(f"run-{i}", results)

        agg = aggregator.aggregate_scenario("test-001")

        assert agg is not None
        assert agg.scenario_id == "test-001"
        assert agg.num_runs == 10
        assert agg.pass_count == 10
        assert agg.pass_rate == 1.0
        assert agg.score_stats is not None
        assert agg.time_stats is not None

    def test_aggregate_scenario_with_failures(self):
        """Test aggregating scenario with mixed results."""
        aggregator = ResultAggregator()

        for i in range(10):
            passed = i < 7  # 7 pass, 3 fail
            results = [
                ScenarioResult(
                    scenario_id="test-001",
                    passed=passed,
                    score=0.9 if passed else 0.2,
                    time_seconds=10.0,
                ),
            ]
            aggregator.add_run(f"run-{i}", results)

        agg = aggregator.aggregate_scenario("test-001")

        assert agg.pass_count == 7
        assert agg.fail_count == 3
        assert agg.pass_rate == 0.7

    def test_aggregate_nonexistent_scenario(self):
        """Test aggregating nonexistent scenario."""
        aggregator = ResultAggregator()

        agg = aggregator.aggregate_scenario("nonexistent")

        assert agg is None

    def test_aggregate_all(self):
        """Test aggregating all scenarios."""
        aggregator = ResultAggregator()

        for i in range(5):
            results = [
                ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0),
                ScenarioResult(scenario_id="test-002", passed=True, score=0.85, time_seconds=12.0),
            ]
            aggregator.add_run(f"run-{i}", results)

        all_agg = aggregator.aggregate_all()

        assert len(all_agg) == 2
        assert "test-001" in all_agg
        assert "test-002" in all_agg

    def test_get_overall_stats(self):
        """Test getting overall statistics."""
        aggregator = ResultAggregator()

        for i in range(10):
            results = [
                ScenarioResult(
                    scenario_id=f"test-{i:03d}",
                    passed=i < 7,
                    score=0.8 if i < 7 else 0.2,
                    time_seconds=10.0 + i,
                    tokens_used=1000,
                    cost_usd=0.05,
                ),
            ]
            aggregator.add_run(f"run-{i}", results)

        stats = aggregator.get_overall_stats()

        assert stats["total_runs"] == 10
        assert stats["unique_scenarios"] == 10
        assert stats["pass_count"] == 7
        assert stats["pass_rate"] == 0.7

    def test_compare_scenarios(self):
        """Test comparing two scenarios."""
        aggregator = ResultAggregator()

        for i in range(10):
            results = [
                ScenarioResult(scenario_id="easy", passed=True, score=0.9, time_seconds=5.0),
                ScenarioResult(scenario_id="hard", passed=i < 3, score=0.5, time_seconds=20.0),
            ]
            aggregator.add_run(f"run-{i}", results)

        comparison = aggregator.compare_scenarios("easy", "hard")

        assert "scenario_a" in comparison
        assert "scenario_b" in comparison
        assert comparison["scenario_a"]["id"] == "easy"
        assert comparison["scenario_a"]["pass_rate"] > comparison["scenario_b"]["pass_rate"]
        assert "score_difference" in comparison
        assert "effect_size_cohens_d" in comparison

    def test_export_aggregation(self):
        """Test exporting aggregated results."""
        aggregator = ResultAggregator()

        results = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0),
        ]
        aggregator.add_run("run-1", results, metadata={"model": "gpt-4"})

        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "aggregation.json"
            aggregator.export(path)

            assert path.exists()

            with open(path) as f:
                data = json.load(f)

            assert "overall_stats" in data
            assert "aggregated_results" in data
            assert "run_metadata" in data


class TestAggregatedResult:
    """Tests for AggregatedResult."""

    def test_aggregated_result_to_dict(self):
        """Test converting aggregated result to dictionary."""
        summary = compute_statistical_summary([0.8, 0.85, 0.9])

        agg = AggregatedResult(
            scenario_id="test-001",
            num_runs=3,
            pass_count=3,
            fail_count=0,
            pass_rate=1.0,
            score_stats=summary,
        )

        data = agg.to_dict()

        assert data["scenario_id"] == "test-001"
        assert data["num_runs"] == 3
        assert data["pass_rate"] == 1.0
        assert data["score_stats"] is not None


class TestMultiRunAnalyzer:
    """Tests for MultiRunAnalyzer."""

    def test_identify_flaky_scenarios(self):
        """Test identifying flaky scenarios."""
        aggregator = ResultAggregator()

        # Consistently passing scenario
        for i in range(10):
            aggregator.add_run(f"run-{i}-a", [
                ScenarioResult(scenario_id="stable", passed=True, score=0.9, time_seconds=10.0),
            ])

        # Flaky scenario (50% pass rate)
        for i in range(10):
            aggregator.add_run(f"run-{i}-b", [
                ScenarioResult(scenario_id="flaky", passed=i % 2 == 0, score=0.5, time_seconds=10.0),
            ])

        analyzer = MultiRunAnalyzer(aggregator)
        flaky = analyzer.identify_flaky_scenarios(min_runs=5)

        assert len(flaky) >= 1
        flaky_ids = [f["scenario_id"] for f in flaky]
        assert "flaky" in flaky_ids

    def test_identify_high_variance_scenarios(self):
        """Test identifying high variance scenarios."""
        aggregator = ResultAggregator()

        # Low variance
        for i in range(10):
            aggregator.add_run(f"run-{i}-a", [
                ScenarioResult(scenario_id="consistent", passed=True, score=0.9, time_seconds=10.0),
            ])

        # High variance
        for i in range(10):
            score = 0.1 if i % 2 == 0 else 0.9  # Alternating scores
            aggregator.add_run(f"run-{i}-b", [
                ScenarioResult(scenario_id="variable", passed=True, score=score, time_seconds=10.0),
            ])

        analyzer = MultiRunAnalyzer(aggregator)
        high_var = analyzer.identify_high_variance_scenarios(min_runs=5, cv_threshold=0.3)

        variable_results = [h for h in high_var if h["scenario_id"] == "variable"]
        assert len(variable_results) >= 1

    def test_get_consistent_performers(self):
        """Test getting consistent performers."""
        aggregator = ResultAggregator()

        # Consistently passing
        for i in range(10):
            aggregator.add_run(f"run-{i}-a", [
                ScenarioResult(scenario_id="good", passed=True, score=0.95, time_seconds=10.0),
            ])

        # Consistently failing
        for i in range(10):
            aggregator.add_run(f"run-{i}-b", [
                ScenarioResult(scenario_id="bad", passed=False, score=0.1, time_seconds=10.0),
            ])

        analyzer = MultiRunAnalyzer(aggregator)
        consistent = analyzer.get_consistent_performers(min_runs=5, min_pass_rate=0.9)

        consistent_ids = [c["scenario_id"] for c in consistent]
        assert "good" in consistent_ids
        assert "bad" not in consistent_ids

    def test_compute_reliability_score(self):
        """Test computing reliability score."""
        aggregator = ResultAggregator()

        # Very reliable scenario
        for i in range(10):
            aggregator.add_run(f"run-{i}", [
                ScenarioResult(scenario_id="reliable", passed=True, score=0.9, time_seconds=10.0),
            ])

        analyzer = MultiRunAnalyzer(aggregator)
        reliability = analyzer.compute_reliability_score("reliable")

        assert reliability is not None
        assert 0 <= reliability <= 1
        assert reliability > 0.8  # Should be high

    def test_compute_reliability_insufficient_data(self):
        """Test reliability with insufficient data."""
        aggregator = ResultAggregator()

        aggregator.add_run("run-1", [
            ScenarioResult(scenario_id="sparse", passed=True, score=0.9, time_seconds=10.0),
        ])

        analyzer = MultiRunAnalyzer(aggregator)
        reliability = analyzer.compute_reliability_score("sparse")

        assert reliability is None  # Not enough data


class TestAggregateBenchmarkScores:
    """Tests for aggregate_benchmark_scores."""

    def test_aggregate_scores(self):
        """Test aggregating benchmark scores."""
        scores = [
            BenchmarkScore(
                agent_id="agent-1",
                toolchain_id="claude",
                suite="test",
                run_id="run-1",
                overall_score=0.85,
                pass_rate=0.8,
                scenario_results=[],
            ),
            BenchmarkScore(
                agent_id="agent-1",
                toolchain_id="claude",
                suite="test",
                run_id="run-2",
                overall_score=0.90,
                pass_rate=0.85,
                scenario_results=[],
            ),
        ]

        agg = aggregate_benchmark_scores(scores)

        assert agg["num_runs"] == 2
        assert agg["overall_score"]["mean"] == 0.875
        assert agg["pass_rate"]["mean"] == 0.825
        assert "agent-1" in agg["agents"]
        assert "claude" in agg["toolchains"]

    def test_aggregate_empty_scores(self):
        """Test aggregating empty list."""
        agg = aggregate_benchmark_scores([])

        assert agg == {}

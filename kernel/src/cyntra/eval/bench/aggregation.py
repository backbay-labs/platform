"""
Result Aggregation for CyntraBench.

Provides statistical analysis and aggregation of benchmark results:
- Multi-run aggregation
- Statistical significance testing
- Confidence intervals
- Domain/difficulty breakdowns
"""

from __future__ import annotations

import json
import math
import statistics
from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from pathlib import Path
from typing import Any, Iterator, Sequence

import structlog

from cyntra.eval.bench.schema import (
    BenchmarkScore,
    Difficulty,
    Domain,
    ScenarioResult,
)

logger = structlog.get_logger()


class AggregationMethod(Enum):
    """Methods for aggregating results."""

    MEAN = "mean"
    MEDIAN = "median"
    WEIGHTED_MEAN = "weighted_mean"
    TRIMMED_MEAN = "trimmed_mean"


@dataclass
class StatisticalSummary:
    """Statistical summary of a set of values."""

    count: int
    sum: float
    mean: float
    median: float
    std_dev: float | None
    variance: float | None
    min: float
    max: float
    range: float

    # Confidence interval (95%)
    ci_lower: float | None = None
    ci_upper: float | None = None

    # Quartiles
    q1: float | None = None
    q3: float | None = None
    iqr: float | None = None

    # Distribution
    skewness: float | None = None
    kurtosis: float | None = None

    # Percentiles
    percentiles: dict[int, float] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "count": self.count,
            "sum": self.sum,
            "mean": self.mean,
            "median": self.median,
            "std_dev": self.std_dev,
            "variance": self.variance,
            "min": self.min,
            "max": self.max,
            "range": self.range,
            "ci_lower": self.ci_lower,
            "ci_upper": self.ci_upper,
            "q1": self.q1,
            "q3": self.q3,
            "iqr": self.iqr,
            "skewness": self.skewness,
            "kurtosis": self.kurtosis,
            "percentiles": self.percentiles,
        }


def compute_statistical_summary(values: Sequence[float]) -> StatisticalSummary | None:
    """
    Compute comprehensive statistical summary.

    Args:
        values: Sequence of numeric values.

    Returns:
        Statistical summary or None if empty.
    """
    if not values:
        return None

    n = len(values)
    sorted_values = sorted(values)

    # Basic statistics
    mean = statistics.mean(values)
    median = statistics.median(values)
    min_val = min(values)
    max_val = max(values)

    # Standard deviation and variance
    std_dev = None
    variance = None
    if n >= 2:
        std_dev = statistics.stdev(values)
        variance = statistics.variance(values)

    # Confidence interval (95%)
    ci_lower = None
    ci_upper = None
    if n >= 2 and std_dev is not None:
        # Use t-distribution critical value approximation
        # For n >= 30, use 1.96; for smaller n, approximate
        if n >= 30:
            t_crit = 1.96
        else:
            # Rough approximation for small samples
            t_crit = 2.0 + (10 / n)

        margin = t_crit * (std_dev / math.sqrt(n))
        ci_lower = mean - margin
        ci_upper = mean + margin

    # Quartiles
    q1 = None
    q3 = None
    iqr = None
    if n >= 4:
        q1_idx = n // 4
        q3_idx = (3 * n) // 4
        q1 = sorted_values[q1_idx]
        q3 = sorted_values[q3_idx]
        iqr = q3 - q1

    # Skewness and kurtosis
    skewness = None
    kurtosis = None
    if n >= 3 and std_dev is not None and std_dev > 0:
        # Pearson's moment coefficient of skewness
        m3 = sum((x - mean) ** 3 for x in values) / n
        skewness = m3 / (std_dev ** 3)

    if n >= 4 and std_dev is not None and std_dev > 0:
        # Excess kurtosis
        m4 = sum((x - mean) ** 4 for x in values) / n
        kurtosis = (m4 / (std_dev ** 4)) - 3

    # Compute sum
    total = sum(values)

    # Compute percentiles
    percentiles = {}
    if n >= 4:
        for p in [50, 75, 90, 95, 99]:
            idx = int(n * p / 100)
            percentiles[p] = sorted_values[min(idx, n - 1)]

    return StatisticalSummary(
        count=n,
        sum=total,
        mean=mean,
        median=median,
        std_dev=std_dev,
        variance=variance,
        min=min_val,
        max=max_val,
        range=max_val - min_val,
        ci_lower=ci_lower,
        ci_upper=ci_upper,
        q1=q1,
        q3=q3,
        iqr=iqr,
        skewness=skewness,
        kurtosis=kurtosis,
        percentiles=percentiles,
    )


@dataclass
class AggregatedResult:
    """Aggregated result across multiple runs."""

    scenario_id: str
    num_runs: int

    # Pass/fail aggregation
    pass_count: int
    fail_count: int
    pass_rate: float

    # Score statistics
    score_stats: StatisticalSummary

    # Time statistics
    time_stats: StatisticalSummary | None = None

    # Token statistics
    token_stats: StatisticalSummary | None = None

    # Cost statistics
    cost_stats: StatisticalSummary | None = None

    # Individual runs (for debugging)
    run_ids: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "scenario_id": self.scenario_id,
            "num_runs": self.num_runs,
            "pass_count": self.pass_count,
            "fail_count": self.fail_count,
            "pass_rate": self.pass_rate,
            "score_stats": self.score_stats.to_dict() if self.score_stats else None,
            "time_stats": self.time_stats.to_dict() if self.time_stats else None,
            "token_stats": self.token_stats.to_dict() if self.token_stats else None,
            "cost_stats": self.cost_stats.to_dict() if self.cost_stats else None,
            "run_ids": self.run_ids,
        }


@dataclass
class DomainBreakdown:
    """Breakdown of results by domain."""

    domain: Domain
    total_scenarios: int
    passed: int
    failed: int
    pass_rate: float
    avg_score: float
    avg_duration: float

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "domain": self.domain.value,
            "total_scenarios": self.total_scenarios,
            "passed": self.passed,
            "failed": self.failed,
            "pass_rate": self.pass_rate,
            "avg_score": self.avg_score,
            "avg_duration": self.avg_duration,
        }


@dataclass
class DifficultyBreakdown:
    """Breakdown of results by difficulty."""

    difficulty: Difficulty
    total_scenarios: int
    passed: int
    failed: int
    pass_rate: float
    avg_score: float
    avg_duration: float

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "difficulty": self.difficulty.value,
            "total_scenarios": self.total_scenarios,
            "passed": self.passed,
            "failed": self.failed,
            "pass_rate": self.pass_rate,
            "avg_score": self.avg_score,
            "avg_duration": self.avg_duration,
        }


class ResultAggregator:
    """
    Aggregates benchmark results across multiple runs.

    Provides statistical analysis, significance testing,
    and various breakdowns of benchmark performance.
    """

    def __init__(self):
        """Initialize result aggregator."""
        self._results_by_scenario: dict[str, list[ScenarioResult]] = {}
        self._run_metadata: dict[str, dict[str, Any]] = {}

    def add_run(
        self,
        run_id: str,
        results: list[ScenarioResult],
        metadata: dict[str, Any] | None = None,
    ) -> None:
        """
        Add results from a single run.

        Args:
            run_id: Unique identifier for the run.
            results: List of scenario results.
            metadata: Optional metadata about the run.
        """
        for result in results:
            if result.scenario_id not in self._results_by_scenario:
                self._results_by_scenario[result.scenario_id] = []
            self._results_by_scenario[result.scenario_id].append(result)

        self._run_metadata[run_id] = metadata or {}

        logger.info(
            "run_added",
            run_id=run_id,
            num_results=len(results),
        )

    def get_scenario_ids(self) -> list[str]:
        """Get all scenario IDs with results."""
        return list(self._results_by_scenario.keys())

    def get_results_for_scenario(
        self,
        scenario_id: str,
    ) -> list[ScenarioResult]:
        """Get all results for a scenario."""
        return self._results_by_scenario.get(scenario_id, [])

    def aggregate_scenario(
        self,
        scenario_id: str,
    ) -> AggregatedResult | None:
        """
        Aggregate results for a single scenario.

        Args:
            scenario_id: Scenario to aggregate.

        Returns:
            Aggregated result or None if no data.
        """
        results = self._results_by_scenario.get(scenario_id)
        if not results:
            return None

        # Extract values
        scores = [r.score for r in results]
        times = [r.time_seconds for r in results if r.time_seconds > 0]
        tokens = [r.tokens_used for r in results if r.tokens_used > 0]
        costs = [r.cost_usd for r in results if r.cost_usd > 0]

        # Count passes
        pass_count = sum(1 for r in results if r.passed)
        fail_count = len(results) - pass_count

        return AggregatedResult(
            scenario_id=scenario_id,
            num_runs=len(results),
            pass_count=pass_count,
            fail_count=fail_count,
            pass_rate=pass_count / len(results),
            score_stats=compute_statistical_summary(scores),
            time_stats=compute_statistical_summary(times) if times else None,
            token_stats=compute_statistical_summary([float(t) for t in tokens]) if tokens else None,
            cost_stats=compute_statistical_summary(costs) if costs else None,
        )

    def aggregate_all(self) -> dict[str, AggregatedResult]:
        """Aggregate results for all scenarios."""
        return {
            scenario_id: self.aggregate_scenario(scenario_id)
            for scenario_id in self._results_by_scenario
            if self.aggregate_scenario(scenario_id) is not None
        }

    def get_overall_stats(self) -> dict[str, Any]:
        """Get overall statistics across all scenarios."""
        all_results = [
            r for results in self._results_by_scenario.values()
            for r in results
        ]

        if not all_results:
            return {}

        scores = [r.score for r in all_results]
        times = [r.time_seconds for r in all_results if r.time_seconds > 0]
        tokens = [r.tokens_used for r in all_results if r.tokens_used > 0]
        costs = [r.cost_usd for r in all_results if r.cost_usd > 0]

        pass_count = sum(1 for r in all_results if r.passed)
        total = len(all_results)

        return {
            "total_runs": total,
            "unique_scenarios": len(self._results_by_scenario),
            "pass_count": pass_count,
            "fail_count": total - pass_count,
            "pass_rate": pass_count / total if total > 0 else 0,
            "score_stats": compute_statistical_summary(scores).to_dict() if scores else None,
            "time_stats": compute_statistical_summary(times).to_dict() if times else None,
            "token_stats": compute_statistical_summary([float(t) for t in tokens]).to_dict() if tokens else None,
            "cost_stats": compute_statistical_summary(costs).to_dict() if costs else None,
        }

    def compare_scenarios(
        self,
        scenario_a: str,
        scenario_b: str,
    ) -> dict[str, Any]:
        """
        Compare results between two scenarios.

        Args:
            scenario_a: First scenario ID.
            scenario_b: Second scenario ID.

        Returns:
            Comparison results including statistical tests.
        """
        agg_a = self.aggregate_scenario(scenario_a)
        agg_b = self.aggregate_scenario(scenario_b)

        if not agg_a or not agg_b:
            return {"error": "Insufficient data for comparison"}

        # Compute effect size (Cohen's d)
        effect_size = None
        if (agg_a.score_stats.std_dev and agg_b.score_stats.std_dev and
            agg_a.score_stats.std_dev > 0 and agg_b.score_stats.std_dev > 0):
            pooled_std = math.sqrt(
                (agg_a.score_stats.variance + agg_b.score_stats.variance) / 2
            )
            if pooled_std > 0:
                effect_size = (agg_a.score_stats.mean - agg_b.score_stats.mean) / pooled_std

        return {
            "scenario_a": {
                "id": scenario_a,
                "mean_score": agg_a.score_stats.mean,
                "pass_rate": agg_a.pass_rate,
                "num_runs": agg_a.num_runs,
            },
            "scenario_b": {
                "id": scenario_b,
                "mean_score": agg_b.score_stats.mean,
                "pass_rate": agg_b.pass_rate,
                "num_runs": agg_b.num_runs,
            },
            "score_difference": agg_a.score_stats.mean - agg_b.score_stats.mean,
            "pass_rate_difference": agg_a.pass_rate - agg_b.pass_rate,
            "effect_size_cohens_d": effect_size,
        }

    def export(self, path: Path) -> None:
        """Export aggregated results to file."""
        data = {
            "exported_at": datetime.now().isoformat(),
            "overall_stats": self.get_overall_stats(),
            "aggregated_results": {
                k: v.to_dict() for k, v in self.aggregate_all().items()
            },
            "run_metadata": self._run_metadata,
        }

        with open(path, "w") as f:
            json.dump(data, f, indent=2)

        logger.info("aggregation_exported", path=str(path))


class MultiRunAnalyzer:
    """
    Analyzes results across multiple benchmark runs.

    Useful for understanding consistency and identifying
    flaky scenarios.
    """

    def __init__(self, aggregator: ResultAggregator):
        """
        Initialize multi-run analyzer.

        Args:
            aggregator: Result aggregator with data.
        """
        self.aggregator = aggregator

    def identify_flaky_scenarios(
        self,
        min_runs: int = 3,
        consistency_threshold: float = 0.9,
    ) -> list[dict[str, Any]]:
        """
        Identify scenarios with inconsistent results.

        Args:
            min_runs: Minimum runs required for analysis.
            consistency_threshold: Pass rate threshold for consistency.

        Returns:
            List of flaky scenarios with details.
        """
        flaky = []

        for scenario_id in self.aggregator.get_scenario_ids():
            agg = self.aggregator.aggregate_scenario(scenario_id)
            if not agg or agg.num_runs < min_runs:
                continue

            # Check for inconsistent pass/fail
            is_inconsistent = (
                0 < agg.pass_rate < consistency_threshold
            )

            if is_inconsistent:
                flaky.append({
                    "scenario_id": scenario_id,
                    "num_runs": agg.num_runs,
                    "pass_rate": agg.pass_rate,
                    "score_variance": agg.score_stats.variance,
                    "score_std_dev": agg.score_stats.std_dev,
                })

        # Sort by consistency (most flaky first)
        flaky.sort(key=lambda x: abs(x["pass_rate"] - 0.5))

        return flaky

    def identify_high_variance_scenarios(
        self,
        min_runs: int = 3,
        cv_threshold: float = 0.3,  # Coefficient of variation
    ) -> list[dict[str, Any]]:
        """
        Identify scenarios with high score variance.

        Args:
            min_runs: Minimum runs required.
            cv_threshold: Coefficient of variation threshold.

        Returns:
            List of high-variance scenarios.
        """
        high_variance = []

        for scenario_id in self.aggregator.get_scenario_ids():
            agg = self.aggregator.aggregate_scenario(scenario_id)
            if not agg or agg.num_runs < min_runs:
                continue

            if not agg.score_stats.std_dev or agg.score_stats.mean == 0:
                continue

            cv = agg.score_stats.std_dev / agg.score_stats.mean

            if cv > cv_threshold:
                high_variance.append({
                    "scenario_id": scenario_id,
                    "num_runs": agg.num_runs,
                    "mean_score": agg.score_stats.mean,
                    "std_dev": agg.score_stats.std_dev,
                    "coefficient_of_variation": cv,
                })

        high_variance.sort(key=lambda x: x["coefficient_of_variation"], reverse=True)

        return high_variance

    def get_consistent_performers(
        self,
        min_runs: int = 3,
        min_pass_rate: float = 0.9,
    ) -> list[dict[str, Any]]:
        """
        Identify scenarios that consistently pass.

        Args:
            min_runs: Minimum runs required.
            min_pass_rate: Minimum pass rate for consistency.

        Returns:
            List of consistently passing scenarios.
        """
        consistent = []

        for scenario_id in self.aggregator.get_scenario_ids():
            agg = self.aggregator.aggregate_scenario(scenario_id)
            if not agg or agg.num_runs < min_runs:
                continue

            if agg.pass_rate >= min_pass_rate:
                consistent.append({
                    "scenario_id": scenario_id,
                    "num_runs": agg.num_runs,
                    "pass_rate": agg.pass_rate,
                    "mean_score": agg.score_stats.mean,
                    "score_std_dev": agg.score_stats.std_dev,
                })

        consistent.sort(key=lambda x: x["pass_rate"], reverse=True)

        return consistent

    def compute_reliability_score(
        self,
        scenario_id: str,
    ) -> float | None:
        """
        Compute a reliability score for a scenario.

        Higher scores indicate more reliable/consistent results.

        Args:
            scenario_id: Scenario to analyze.

        Returns:
            Reliability score (0-1) or None if insufficient data.
        """
        agg = self.aggregator.aggregate_scenario(scenario_id)
        if not agg or agg.num_runs < 2:
            return None

        # Components:
        # 1. Pass rate consistency (how close to 0 or 1)
        # High consistency when pass_rate is close to 0 or 1 (not 0.5)
        pass_consistency = 2 * abs(agg.pass_rate - 0.5)

        # 2. Score consistency (inverse of CV)
        score_consistency = 1.0
        if agg.score_stats.std_dev and agg.score_stats.mean > 0:
            cv = agg.score_stats.std_dev / agg.score_stats.mean
            score_consistency = max(0, 1 - cv)

        # 3. Sample size factor
        sample_factor = min(1.0, agg.num_runs / 10)

        # Weighted combination
        reliability = (
            0.5 * pass_consistency +
            0.3 * score_consistency +
            0.2 * sample_factor
        )

        return reliability


def aggregate_benchmark_scores(
    scores: list[BenchmarkScore],
) -> dict[str, Any]:
    """
    Aggregate multiple BenchmarkScore objects.

    Args:
        scores: List of benchmark scores.

    Returns:
        Aggregated statistics.
    """
    if not scores:
        return {}

    overall_scores = [s.overall_score for s in scores]
    pass_rates = [s.pass_rate for s in scores]

    return {
        "num_runs": len(scores),
        "overall_score": {
            "mean": statistics.mean(overall_scores),
            "std_dev": statistics.stdev(overall_scores) if len(overall_scores) >= 2 else None,
            "min": min(overall_scores),
            "max": max(overall_scores),
        },
        "pass_rate": {
            "mean": statistics.mean(pass_rates),
            "std_dev": statistics.stdev(pass_rates) if len(pass_rates) >= 2 else None,
            "min": min(pass_rates),
            "max": max(pass_rates),
        },
        "agents": list(set(s.agent_id for s in scores)),
        "toolchains": list(set(s.toolchain_id for s in scores)),
    }

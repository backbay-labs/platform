"""
Performance Regression Detection for CyntraBench.

Provides tools for detecting and alerting on performance changes:
- Historical comparison
- Statistical significance testing
- Threshold-based alerts
- Trend analysis
"""

from __future__ import annotations

import json
import math
import statistics
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
from pathlib import Path
from typing import Any, Sequence

import structlog

from cyntra.eval.bench.aggregation import (
    ResultAggregator,
    StatisticalSummary,
    compute_statistical_summary,
)
from cyntra.eval.bench.schema import ScenarioResult

logger = structlog.get_logger()


class RegressionSeverity(Enum):
    """Severity levels for detected regressions."""

    NONE = "none"
    MINOR = "minor"  # <10% degradation
    MODERATE = "moderate"  # 10-25% degradation
    MAJOR = "major"  # 25-50% degradation
    CRITICAL = "critical"  # >50% degradation


class RegressionType(Enum):
    """Types of regression detected."""

    PASS_RATE = "pass_rate"
    SCORE = "score"
    LATENCY = "latency"
    COST = "cost"
    TOKEN_USAGE = "token_usage"


@dataclass
class RegressionAlert:
    """Alert for a detected regression."""

    scenario_id: str
    regression_type: RegressionType
    severity: RegressionSeverity

    # Baseline (before)
    baseline_value: float
    baseline_runs: int

    # Current (after)
    current_value: float
    current_runs: int

    # Change metrics
    absolute_change: float
    percent_change: float
    effect_size: float | None = None

    # Statistical significance
    is_significant: bool = False
    p_value: float | None = None

    # Metadata
    detected_at: datetime = field(default_factory=datetime.now)
    message: str = ""

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "scenario_id": self.scenario_id,
            "regression_type": self.regression_type.value,
            "severity": self.severity.value,
            "baseline_value": self.baseline_value,
            "baseline_runs": self.baseline_runs,
            "current_value": self.current_value,
            "current_runs": self.current_runs,
            "absolute_change": self.absolute_change,
            "percent_change": self.percent_change,
            "effect_size": self.effect_size,
            "is_significant": self.is_significant,
            "p_value": self.p_value,
            "detected_at": self.detected_at.isoformat(),
            "message": self.message,
        }


@dataclass
class RegressionConfig:
    """Configuration for regression detection."""

    # Threshold-based detection
    pass_rate_threshold: float = 0.1  # 10% drop triggers alert
    score_threshold: float = 0.15  # 15% drop
    latency_threshold: float = 0.25  # 25% increase
    cost_threshold: float = 0.20  # 20% increase

    # Statistical significance
    require_significance: bool = True
    significance_level: float = 0.05  # p < 0.05

    # Minimum samples
    min_baseline_runs: int = 3
    min_current_runs: int = 3

    # Effect size thresholds (Cohen's d)
    small_effect: float = 0.2
    medium_effect: float = 0.5
    large_effect: float = 0.8


def compute_cohens_d(
    mean1: float,
    std1: float,
    n1: int,
    mean2: float,
    std2: float,
    n2: int,
) -> float | None:
    """
    Compute Cohen's d effect size.

    Args:
        mean1, std1, n1: Statistics for group 1.
        mean2, std2, n2: Statistics for group 2.

    Returns:
        Cohen's d effect size or None if undefined.
    """
    if std1 is None or std2 is None:
        return None

    if std1 == 0 and std2 == 0:
        return 0 if mean1 == mean2 else float("inf")

    # Pooled standard deviation
    pooled_var = ((n1 - 1) * std1**2 + (n2 - 1) * std2**2) / (n1 + n2 - 2)
    pooled_std = math.sqrt(pooled_var) if pooled_var > 0 else 0

    if pooled_std == 0:
        return None

    return (mean1 - mean2) / pooled_std


def compute_welch_t_test(
    mean1: float,
    std1: float,
    n1: int,
    mean2: float,
    std2: float,
    n2: int,
) -> tuple[float, float] | None:
    """
    Compute Welch's t-test for unequal variances.

    Args:
        mean1, std1, n1: Statistics for group 1.
        mean2, std2, n2: Statistics for group 2.

    Returns:
        Tuple of (t-statistic, approximate p-value) or None.
    """
    if std1 is None or std2 is None or n1 < 2 or n2 < 2:
        return None

    if std1 == 0 and std2 == 0:
        return (0.0, 1.0) if mean1 == mean2 else (float("inf"), 0.0)

    # Standard error of difference
    se1 = std1**2 / n1
    se2 = std2**2 / n2
    se_diff = math.sqrt(se1 + se2)

    if se_diff == 0:
        return None

    t_stat = (mean1 - mean2) / se_diff

    # Welch-Satterthwaite degrees of freedom
    if se1 + se2 > 0:
        df = (se1 + se2)**2 / (
            (se1**2 / (n1 - 1)) + (se2**2 / (n2 - 1))
        )
    else:
        df = n1 + n2 - 2

    # Approximate p-value using normal distribution for large df
    # For more accurate p-values, would need scipy.stats
    if df > 30:
        # Use normal approximation
        p_value = 2 * (1 - _normal_cdf(abs(t_stat)))
    else:
        # Rough approximation for small samples
        p_value = 2 * (1 - _t_cdf_approx(abs(t_stat), df))

    return (t_stat, p_value)


def _normal_cdf(x: float) -> float:
    """Approximate standard normal CDF."""
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def _t_cdf_approx(t: float, df: float) -> float:
    """Very rough t-distribution CDF approximation."""
    # Use normal approximation with correction
    x = t * (1 - 1 / (4 * df))
    return _normal_cdf(x)


def determine_severity(percent_change: float, regression_type: RegressionType) -> RegressionSeverity:
    """
    Determine regression severity based on percent change.

    Args:
        percent_change: Percentage change (negative = degradation for pass_rate/score).
        regression_type: Type of regression.

    Returns:
        Severity level.
    """
    # For latency/cost, positive change is bad
    # For pass_rate/score, negative change is bad
    if regression_type in (RegressionType.LATENCY, RegressionType.COST, RegressionType.TOKEN_USAGE):
        change = percent_change
    else:
        change = -percent_change

    if change <= 0:
        return RegressionSeverity.NONE
    elif change < 10:
        return RegressionSeverity.MINOR
    elif change < 25:
        return RegressionSeverity.MODERATE
    elif change < 50:
        return RegressionSeverity.MAJOR
    else:
        return RegressionSeverity.CRITICAL


class RegressionDetector:
    """
    Detects performance regressions between benchmark runs.

    Compares baseline (historical) results against current results
    to identify significant degradations.
    """

    def __init__(self, config: RegressionConfig | None = None):
        """
        Initialize regression detector.

        Args:
            config: Detection configuration.
        """
        self.config = config or RegressionConfig()

    def detect_regressions(
        self,
        baseline_results: list[ScenarioResult],
        current_results: list[ScenarioResult],
    ) -> list[RegressionAlert]:
        """
        Detect regressions between baseline and current results.

        Args:
            baseline_results: Historical baseline results.
            current_results: Current results to compare.

        Returns:
            List of detected regression alerts.
        """
        alerts = []

        # Group results by scenario
        baseline_by_scenario = self._group_by_scenario(baseline_results)
        current_by_scenario = self._group_by_scenario(current_results)

        # Compare each scenario
        all_scenarios = set(baseline_by_scenario.keys()) | set(current_by_scenario.keys())

        for scenario_id in all_scenarios:
            baseline = baseline_by_scenario.get(scenario_id, [])
            current = current_by_scenario.get(scenario_id, [])

            if (len(baseline) < self.config.min_baseline_runs or
                len(current) < self.config.min_current_runs):
                continue

            # Check different regression types
            for regression_type in RegressionType:
                alert = self._check_regression(
                    scenario_id=scenario_id,
                    baseline=baseline,
                    current=current,
                    regression_type=regression_type,
                )
                if alert and alert.severity != RegressionSeverity.NONE:
                    alerts.append(alert)

        # Sort by severity
        severity_order = {
            RegressionSeverity.CRITICAL: 0,
            RegressionSeverity.MAJOR: 1,
            RegressionSeverity.MODERATE: 2,
            RegressionSeverity.MINOR: 3,
            RegressionSeverity.NONE: 4,
        }
        alerts.sort(key=lambda a: severity_order[a.severity])

        return alerts

    def _group_by_scenario(
        self,
        results: list[ScenarioResult],
    ) -> dict[str, list[ScenarioResult]]:
        """Group results by scenario ID."""
        grouped: dict[str, list[ScenarioResult]] = {}
        for r in results:
            if r.scenario_id not in grouped:
                grouped[r.scenario_id] = []
            grouped[r.scenario_id].append(r)
        return grouped

    def _check_regression(
        self,
        scenario_id: str,
        baseline: list[ScenarioResult],
        current: list[ScenarioResult],
        regression_type: RegressionType,
    ) -> RegressionAlert | None:
        """Check for a specific type of regression."""
        # Extract values based on type
        baseline_values = self._extract_values(baseline, regression_type)
        current_values = self._extract_values(current, regression_type)

        if not baseline_values or not current_values:
            return None

        # Compute statistics
        baseline_mean = statistics.mean(baseline_values)
        current_mean = statistics.mean(current_values)

        baseline_std = statistics.stdev(baseline_values) if len(baseline_values) >= 2 else 0
        current_std = statistics.stdev(current_values) if len(current_values) >= 2 else 0

        # Compute change
        if baseline_mean == 0:
            percent_change = float("inf") if current_mean != 0 else 0
        else:
            percent_change = ((current_mean - baseline_mean) / baseline_mean) * 100

        absolute_change = current_mean - baseline_mean

        # Check threshold
        threshold = self._get_threshold(regression_type)
        is_regression = self._is_regression(
            percent_change,
            regression_type,
            threshold,
        )

        if not is_regression:
            return None

        # Compute effect size
        effect_size = compute_cohens_d(
            baseline_mean, baseline_std, len(baseline_values),
            current_mean, current_std, len(current_values),
        )

        # Statistical significance
        is_significant = False
        p_value = None

        if self.config.require_significance:
            result = compute_welch_t_test(
                baseline_mean, baseline_std, len(baseline_values),
                current_mean, current_std, len(current_values),
            )
            if result:
                _, p_value = result
                is_significant = p_value < self.config.significance_level

            if not is_significant:
                return None

        # Determine severity
        severity = determine_severity(percent_change, regression_type)

        # Generate message
        direction = "decreased" if absolute_change < 0 else "increased"
        message = (
            f"{regression_type.value} {direction} by {abs(percent_change):.1f}% "
            f"(from {baseline_mean:.3f} to {current_mean:.3f})"
        )

        return RegressionAlert(
            scenario_id=scenario_id,
            regression_type=regression_type,
            severity=severity,
            baseline_value=baseline_mean,
            baseline_runs=len(baseline_values),
            current_value=current_mean,
            current_runs=len(current_values),
            absolute_change=absolute_change,
            percent_change=percent_change,
            effect_size=effect_size,
            is_significant=is_significant,
            p_value=p_value,
            message=message,
        )

    def _extract_values(
        self,
        results: list[ScenarioResult],
        regression_type: RegressionType,
    ) -> list[float]:
        """Extract values for a specific metric type."""
        if regression_type == RegressionType.PASS_RATE:
            return [1.0 if r.passed else 0.0 for r in results]
        elif regression_type == RegressionType.SCORE:
            return [r.score for r in results]
        elif regression_type == RegressionType.LATENCY:
            return [r.time_seconds for r in results if r.time_seconds > 0]
        elif regression_type == RegressionType.COST:
            return [r.cost_usd for r in results if r.cost_usd > 0]
        elif regression_type == RegressionType.TOKEN_USAGE:
            return [float(r.tokens_used) for r in results if r.tokens_used > 0]
        return []

    def _get_threshold(self, regression_type: RegressionType) -> float:
        """Get threshold for a regression type."""
        thresholds = {
            RegressionType.PASS_RATE: self.config.pass_rate_threshold,
            RegressionType.SCORE: self.config.score_threshold,
            RegressionType.LATENCY: self.config.latency_threshold,
            RegressionType.COST: self.config.cost_threshold,
            RegressionType.TOKEN_USAGE: self.config.cost_threshold,
        }
        return thresholds.get(regression_type, 0.1)

    def _is_regression(
        self,
        percent_change: float,
        regression_type: RegressionType,
        threshold: float,
    ) -> bool:
        """Check if change exceeds threshold."""
        # For latency/cost, positive change is regression
        # For pass_rate/score, negative change is regression
        if regression_type in (RegressionType.LATENCY, RegressionType.COST, RegressionType.TOKEN_USAGE):
            return percent_change > threshold * 100
        else:
            return percent_change < -threshold * 100


@dataclass
class HistoricalRun:
    """Record of a historical benchmark run."""

    run_id: str
    timestamp: datetime
    results: list[ScenarioResult]
    metadata: dict[str, Any] = field(default_factory=dict)


class RegressionTracker:
    """
    Tracks benchmark results over time for regression analysis.

    Maintains historical data and provides trend analysis.
    """

    def __init__(
        self,
        history_path: Path | None = None,
        max_history_runs: int = 100,
    ):
        """
        Initialize regression tracker.

        Args:
            history_path: Path to store history.
            max_history_runs: Maximum runs to keep in history.
        """
        self.history_path = history_path
        self.max_history_runs = max_history_runs
        self._history: list[HistoricalRun] = []

        if history_path and history_path.exists():
            self._load_history()

    def add_run(
        self,
        run_id: str,
        results: list[ScenarioResult],
        metadata: dict[str, Any] | None = None,
    ) -> None:
        """
        Add a run to history.

        Args:
            run_id: Unique run identifier.
            results: Results from the run.
            metadata: Optional metadata.
        """
        run = HistoricalRun(
            run_id=run_id,
            timestamp=datetime.now(),
            results=results,
            metadata=metadata or {},
        )

        self._history.append(run)

        # Trim history if needed
        if len(self._history) > self.max_history_runs:
            self._history = self._history[-self.max_history_runs:]

        # Save if path configured
        if self.history_path:
            self._save_history()

        logger.info(
            "run_added_to_history",
            run_id=run_id,
            total_runs=len(self._history),
        )

    def get_baseline(
        self,
        num_runs: int = 5,
        before_timestamp: datetime | None = None,
    ) -> list[ScenarioResult]:
        """
        Get baseline results from recent history.

        Args:
            num_runs: Number of runs to include.
            before_timestamp: Only include runs before this time.

        Returns:
            Combined results from baseline runs.
        """
        # Filter runs
        runs = self._history
        if before_timestamp:
            runs = [r for r in runs if r.timestamp < before_timestamp]

        # Get most recent N runs
        runs = runs[-num_runs:]

        # Combine results
        combined = []
        for run in runs:
            combined.extend(run.results)

        return combined

    def detect_regressions_against_history(
        self,
        current_results: list[ScenarioResult],
        baseline_runs: int = 5,
        config: RegressionConfig | None = None,
    ) -> list[RegressionAlert]:
        """
        Detect regressions against historical baseline.

        Args:
            current_results: Current results to check.
            baseline_runs: Number of historical runs for baseline.
            config: Detection configuration.

        Returns:
            List of regression alerts.
        """
        baseline = self.get_baseline(num_runs=baseline_runs)

        if not baseline:
            logger.warning("no_baseline_available")
            return []

        detector = RegressionDetector(config=config)
        return detector.detect_regressions(baseline, current_results)

    def get_trend(
        self,
        scenario_id: str,
        metric: str = "score",
        num_runs: int = 10,
    ) -> list[tuple[datetime, float]]:
        """
        Get trend data for a scenario.

        Args:
            scenario_id: Scenario to analyze.
            metric: Metric to track (score, pass_rate, etc.).
            num_runs: Number of recent runs.

        Returns:
            List of (timestamp, value) tuples.
        """
        trend = []

        for run in self._history[-num_runs:]:
            values = []
            for r in run.results:
                if r.scenario_id == scenario_id:
                    if metric == "score":
                        values.append(r.score)
                    elif metric == "pass_rate":
                        values.append(1.0 if r.passed else 0.0)
                    elif metric == "time":
                        values.append(r.time_seconds)

            if values:
                trend.append((run.timestamp, statistics.mean(values)))

        return trend

    def _load_history(self) -> None:
        """Load history from file."""
        if not self.history_path or not self.history_path.exists():
            return

        try:
            with open(self.history_path) as f:
                data = json.load(f)

            self._history = []
            for run_data in data.get("runs", []):
                results = [
                    ScenarioResult(
                        scenario_id=r["scenario_id"],
                        passed=r["passed"],
                        score=r["score"],
                        time_seconds=r.get("time_seconds", 0),
                        tokens_used=r.get("tokens_used", 0),
                        cost_usd=r.get("cost_usd", 0),
                        error=r.get("error"),
                    )
                    for r in run_data.get("results", [])
                ]

                self._history.append(HistoricalRun(
                    run_id=run_data["run_id"],
                    timestamp=datetime.fromisoformat(run_data["timestamp"]),
                    results=results,
                    metadata=run_data.get("metadata", {}),
                ))

            logger.info("history_loaded", num_runs=len(self._history))

        except Exception as e:
            logger.error("history_load_failed", error=str(e))

    def _save_history(self) -> None:
        """Save history to file."""
        if not self.history_path:
            return

        try:
            self.history_path.parent.mkdir(parents=True, exist_ok=True)

            data = {
                "saved_at": datetime.now().isoformat(),
                "runs": [
                    {
                        "run_id": run.run_id,
                        "timestamp": run.timestamp.isoformat(),
                        "metadata": run.metadata,
                        "results": [
                            {
                                "scenario_id": r.scenario_id,
                                "passed": r.passed,
                                "score": r.score,
                                "time_seconds": r.time_seconds,
                                "tokens_used": r.tokens_used,
                                "cost_usd": r.cost_usd,
                                "error": r.error,
                            }
                            for r in run.results
                        ],
                    }
                    for run in self._history
                ],
            }

            with open(self.history_path, "w") as f:
                json.dump(data, f, indent=2)

            logger.info("history_saved", path=str(self.history_path))

        except Exception as e:
            logger.error("history_save_failed", error=str(e))


def generate_regression_report(
    alerts: list[RegressionAlert],
    include_all: bool = False,
) -> str:
    """
    Generate a human-readable regression report.

    Args:
        alerts: List of regression alerts.
        include_all: Include minor regressions.

    Returns:
        Formatted report string.
    """
    if not alerts:
        return "No regressions detected."

    # Filter by severity if not including all
    if not include_all:
        alerts = [
            a for a in alerts
            if a.severity in (RegressionSeverity.CRITICAL, RegressionSeverity.MAJOR, RegressionSeverity.MODERATE)
        ]

    if not alerts:
        return "No significant regressions detected."

    lines = [
        "=" * 60,
        "REGRESSION REPORT",
        "=" * 60,
        "",
        f"Total Alerts: {len(alerts)}",
        f"Critical: {sum(1 for a in alerts if a.severity == RegressionSeverity.CRITICAL)}",
        f"Major: {sum(1 for a in alerts if a.severity == RegressionSeverity.MAJOR)}",
        f"Moderate: {sum(1 for a in alerts if a.severity == RegressionSeverity.MODERATE)}",
        "",
        "-" * 60,
    ]

    for alert in alerts:
        severity_icon = {
            RegressionSeverity.CRITICAL: "[!!!]",
            RegressionSeverity.MAJOR: "[!!]",
            RegressionSeverity.MODERATE: "[!]",
            RegressionSeverity.MINOR: "[-]",
            RegressionSeverity.NONE: "[ ]",
        }[alert.severity]

        lines.extend([
            "",
            f"{severity_icon} {alert.scenario_id}",
            f"    Type: {alert.regression_type.value}",
            f"    {alert.message}",
            f"    Baseline: {alert.baseline_value:.3f} ({alert.baseline_runs} runs)",
            f"    Current:  {alert.current_value:.3f} ({alert.current_runs} runs)",
            f"    Change:   {alert.percent_change:+.1f}%",
        ])

        if alert.effect_size is not None:
            lines.append(f"    Effect Size: {alert.effect_size:.2f} (Cohen's d)")

        if alert.p_value is not None:
            lines.append(f"    P-value: {alert.p_value:.4f}")

    lines.extend([
        "",
        "=" * 60,
    ])

    return "\n".join(lines)

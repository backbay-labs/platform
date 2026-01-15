"""Tests for the regression detection module."""

import json
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from cyntra.eval.bench.regression import (
    RegressionAlert,
    RegressionConfig,
    RegressionDetector,
    RegressionSeverity,
    RegressionTracker,
    RegressionType,
    compute_cohens_d,
    compute_welch_t_test,
    determine_severity,
    generate_regression_report,
)
from cyntra.eval.bench.schema import ScenarioResult


class TestRegressionSeverity:
    """Tests for severity determination."""

    def test_no_regression(self):
        """Test when there's no regression."""
        severity = determine_severity(5.0, RegressionType.PASS_RATE)  # Improvement
        assert severity == RegressionSeverity.NONE

    def test_minor_regression(self):
        """Test minor regression detection."""
        severity = determine_severity(-5.0, RegressionType.SCORE)  # 5% drop
        assert severity == RegressionSeverity.MINOR

    def test_moderate_regression(self):
        """Test moderate regression detection."""
        severity = determine_severity(-15.0, RegressionType.SCORE)  # 15% drop
        assert severity == RegressionSeverity.MODERATE

    def test_major_regression(self):
        """Test major regression detection."""
        severity = determine_severity(-35.0, RegressionType.PASS_RATE)  # 35% drop
        assert severity == RegressionSeverity.MAJOR

    def test_critical_regression(self):
        """Test critical regression detection."""
        severity = determine_severity(-60.0, RegressionType.SCORE)  # 60% drop
        assert severity == RegressionSeverity.CRITICAL

    def test_latency_regression(self):
        """Test latency regression (positive is bad)."""
        severity = determine_severity(30.0, RegressionType.LATENCY)  # 30% increase
        assert severity == RegressionSeverity.MAJOR

    def test_cost_regression(self):
        """Test cost regression (positive is bad)."""
        severity = determine_severity(20.0, RegressionType.COST)  # 20% increase
        assert severity == RegressionSeverity.MODERATE


class TestStatisticalFunctions:
    """Tests for statistical helper functions."""

    def test_cohens_d_large_effect(self):
        """Test Cohen's d for large effect."""
        d = compute_cohens_d(
            mean1=100, std1=15, n1=30,
            mean2=80, std2=15, n2=30,
        )

        assert d is not None
        assert abs(d) > 0.8  # Large effect

    def test_cohens_d_small_effect(self):
        """Test Cohen's d for small effect."""
        d = compute_cohens_d(
            mean1=100, std1=15, n1=30,
            mean2=97, std2=15, n2=30,
        )

        assert d is not None
        assert abs(d) < 0.5  # Small effect

    def test_cohens_d_zero_variance(self):
        """Test Cohen's d with zero variance."""
        d = compute_cohens_d(
            mean1=100, std1=0, n1=30,
            mean2=100, std2=0, n2=30,
        )

        assert d == 0  # Same values

    def test_welch_t_test(self):
        """Test Welch's t-test."""
        result = compute_welch_t_test(
            mean1=100, std1=15, n1=30,
            mean2=80, std2=15, n2=30,
        )

        assert result is not None
        t_stat, p_value = result
        assert abs(t_stat) > 2  # Significant difference
        assert p_value < 0.05  # Significant

    def test_welch_t_test_no_difference(self):
        """Test Welch's t-test with no difference."""
        result = compute_welch_t_test(
            mean1=100, std1=15, n1=30,
            mean2=100, std2=15, n2=30,
        )

        assert result is not None
        t_stat, p_value = result
        assert abs(t_stat) < 0.5  # No significant difference
        assert p_value > 0.5

    def test_welch_t_test_insufficient_data(self):
        """Test Welch's t-test with insufficient data."""
        result = compute_welch_t_test(
            mean1=100, std1=15, n1=1,
            mean2=80, std2=15, n2=1,
        )

        assert result is None


class TestRegressionConfig:
    """Tests for RegressionConfig."""

    def test_default_config(self):
        """Test default configuration."""
        config = RegressionConfig()

        assert config.pass_rate_threshold == 0.1
        assert config.score_threshold == 0.15
        assert config.require_significance is True
        assert config.significance_level == 0.05

    def test_custom_config(self):
        """Test custom configuration."""
        config = RegressionConfig(
            pass_rate_threshold=0.05,
            score_threshold=0.10,
            require_significance=False,
        )

        assert config.pass_rate_threshold == 0.05
        assert config.score_threshold == 0.10
        assert config.require_significance is False


class TestRegressionAlert:
    """Tests for RegressionAlert."""

    def test_create_alert(self):
        """Test creating an alert."""
        alert = RegressionAlert(
            scenario_id="test-001",
            regression_type=RegressionType.SCORE,
            severity=RegressionSeverity.MAJOR,
            baseline_value=0.9,
            baseline_runs=10,
            current_value=0.6,
            current_runs=5,
            absolute_change=-0.3,
            percent_change=-33.3,
            message="Score decreased by 33.3%",
        )

        assert alert.scenario_id == "test-001"
        assert alert.severity == RegressionSeverity.MAJOR
        assert alert.percent_change == -33.3

    def test_alert_to_dict(self):
        """Test converting alert to dictionary."""
        alert = RegressionAlert(
            scenario_id="test-001",
            regression_type=RegressionType.PASS_RATE,
            severity=RegressionSeverity.MODERATE,
            baseline_value=0.8,
            baseline_runs=10,
            current_value=0.6,
            current_runs=5,
            absolute_change=-0.2,
            percent_change=-25.0,
            is_significant=True,
            p_value=0.01,
            message="Pass rate decreased",
        )

        data = alert.to_dict()

        assert data["scenario_id"] == "test-001"
        assert data["regression_type"] == "pass_rate"
        assert data["severity"] == "moderate"
        assert data["is_significant"] is True


class TestRegressionDetector:
    """Tests for RegressionDetector."""

    def test_create_detector(self):
        """Test creating a detector."""
        detector = RegressionDetector()

        assert detector.config is not None

    def test_detect_score_regression(self):
        """Test detecting score regression."""
        detector = RegressionDetector(
            config=RegressionConfig(
                require_significance=False,
                min_baseline_runs=3,
                min_current_runs=3,
            )
        )

        baseline = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0)
            for _ in range(10)
        ]

        current = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.6, time_seconds=10.0)
            for _ in range(5)
        ]

        alerts = detector.detect_regressions(baseline, current)

        score_alerts = [a for a in alerts if a.regression_type == RegressionType.SCORE]
        assert len(score_alerts) >= 1
        assert score_alerts[0].severity in (
            RegressionSeverity.MAJOR,
            RegressionSeverity.CRITICAL,
        )

    def test_detect_pass_rate_regression(self):
        """Test detecting pass rate regression."""
        detector = RegressionDetector(
            config=RegressionConfig(require_significance=False)
        )

        baseline = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0)
            for _ in range(10)
        ]

        # 50% failure rate now
        current = [
            ScenarioResult(scenario_id="test-001", passed=i % 2 == 0, score=0.5, time_seconds=10.0)
            for i in range(10)
        ]

        alerts = detector.detect_regressions(baseline, current)

        pass_rate_alerts = [a for a in alerts if a.regression_type == RegressionType.PASS_RATE]
        assert len(pass_rate_alerts) >= 1

    def test_detect_latency_regression(self):
        """Test detecting latency regression."""
        detector = RegressionDetector(
            config=RegressionConfig(require_significance=False)
        )

        baseline = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0)
            for _ in range(10)
        ]

        # 50% slower
        current = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=15.0)
            for _ in range(10)
        ]

        alerts = detector.detect_regressions(baseline, current)

        latency_alerts = [a for a in alerts if a.regression_type == RegressionType.LATENCY]
        assert len(latency_alerts) >= 1

    def test_no_regression_detected(self):
        """Test when no regression is detected."""
        detector = RegressionDetector(
            config=RegressionConfig(require_significance=False)
        )

        baseline = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0)
            for _ in range(10)
        ]

        # Same performance
        current = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0)
            for _ in range(10)
        ]

        alerts = detector.detect_regressions(baseline, current)

        # No significant alerts
        significant_alerts = [
            a for a in alerts
            if a.severity in (RegressionSeverity.MODERATE, RegressionSeverity.MAJOR, RegressionSeverity.CRITICAL)
        ]
        assert len(significant_alerts) == 0

    def test_improvement_not_flagged(self):
        """Test that improvements are not flagged as regressions."""
        detector = RegressionDetector(
            config=RegressionConfig(require_significance=False)
        )

        baseline = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.6, time_seconds=15.0)
            for _ in range(10)
        ]

        # Better performance
        current = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0)
            for _ in range(10)
        ]

        alerts = detector.detect_regressions(baseline, current)

        # Score and pass rate should not be flagged (improvements)
        score_alerts = [
            a for a in alerts
            if a.regression_type == RegressionType.SCORE and a.severity != RegressionSeverity.NONE
        ]
        assert len(score_alerts) == 0

    def test_insufficient_baseline_data(self):
        """Test with insufficient baseline data."""
        detector = RegressionDetector(
            config=RegressionConfig(min_baseline_runs=5)
        )

        baseline = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0)
            for _ in range(2)  # Only 2 runs
        ]

        current = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.5, time_seconds=10.0)
            for _ in range(10)
        ]

        alerts = detector.detect_regressions(baseline, current)

        # Should not detect due to insufficient data
        assert len(alerts) == 0


class TestRegressionTracker:
    """Tests for RegressionTracker."""

    def test_create_tracker(self):
        """Test creating a tracker."""
        tracker = RegressionTracker()

        assert tracker._history == []

    def test_add_run(self):
        """Test adding a run to history."""
        tracker = RegressionTracker()

        results = [
            ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0),
        ]
        tracker.add_run("run-1", results)

        assert len(tracker._history) == 1

    def test_get_baseline(self):
        """Test getting baseline from history."""
        tracker = RegressionTracker()

        for i in range(10):
            results = [
                ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0),
            ]
            tracker.add_run(f"run-{i}", results)

        baseline = tracker.get_baseline(num_runs=5)

        assert len(baseline) == 5

    def test_detect_against_history(self):
        """Test detecting regressions against history."""
        tracker = RegressionTracker()

        # Add good historical results
        for i in range(10):
            results = [
                ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0),
            ]
            tracker.add_run(f"run-{i}", results)

        # Current results are worse
        current = [
            ScenarioResult(scenario_id="test-001", passed=False, score=0.3, time_seconds=20.0)
            for _ in range(5)
        ]

        alerts = tracker.detect_regressions_against_history(
            current,
            config=RegressionConfig(require_significance=False),
        )

        assert len(alerts) > 0

    def test_get_trend(self):
        """Test getting trend data."""
        tracker = RegressionTracker()

        # Add runs with increasing scores
        for i in range(5):
            results = [
                ScenarioResult(
                    scenario_id="test-001",
                    passed=True,
                    score=0.7 + i * 0.05,
                    time_seconds=10.0,
                ),
            ]
            tracker.add_run(f"run-{i}", results)

        trend = tracker.get_trend("test-001", metric="score", num_runs=5)

        assert len(trend) == 5
        # Scores should be increasing
        scores = [t[1] for t in trend]
        assert scores[-1] > scores[0]

    def test_save_and_load_history(self):
        """Test saving and loading history."""
        with tempfile.TemporaryDirectory() as tmpdir:
            history_path = Path(tmpdir) / "history.json"

            # Create tracker and add data
            tracker = RegressionTracker(history_path=history_path)
            tracker.add_run("run-1", [
                ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0),
            ])

            # Create new tracker and load
            tracker2 = RegressionTracker(history_path=history_path)

            assert len(tracker2._history) == 1
            assert tracker2._history[0].run_id == "run-1"

    def test_max_history_trimming(self):
        """Test that history is trimmed to max size."""
        tracker = RegressionTracker(max_history_runs=5)

        for i in range(10):
            results = [
                ScenarioResult(scenario_id="test-001", passed=True, score=0.9, time_seconds=10.0),
            ]
            tracker.add_run(f"run-{i}", results)

        assert len(tracker._history) == 5
        assert tracker._history[0].run_id == "run-5"


class TestGenerateRegressionReport:
    """Tests for generate_regression_report."""

    def test_empty_alerts(self):
        """Test report with no alerts."""
        report = generate_regression_report([])

        assert "No regressions detected" in report

    def test_report_with_alerts(self):
        """Test report with alerts."""
        alerts = [
            RegressionAlert(
                scenario_id="test-001",
                regression_type=RegressionType.SCORE,
                severity=RegressionSeverity.MAJOR,
                baseline_value=0.9,
                baseline_runs=10,
                current_value=0.6,
                current_runs=5,
                absolute_change=-0.3,
                percent_change=-33.3,
                is_significant=True,
                p_value=0.01,
                message="Score decreased by 33.3%",
            ),
            RegressionAlert(
                scenario_id="test-002",
                regression_type=RegressionType.LATENCY,
                severity=RegressionSeverity.MODERATE,
                baseline_value=10.0,
                baseline_runs=10,
                current_value=15.0,
                current_runs=5,
                absolute_change=5.0,
                percent_change=50.0,
                message="Latency increased by 50%",
            ),
        ]

        report = generate_regression_report(alerts)

        assert "REGRESSION REPORT" in report
        assert "test-001" in report
        assert "test-002" in report
        assert "Major:" in report or "[!!]" in report
        assert "Moderate:" in report or "[!]" in report

    def test_report_filters_minor(self):
        """Test that report filters minor regressions by default."""
        alerts = [
            RegressionAlert(
                scenario_id="test-001",
                regression_type=RegressionType.SCORE,
                severity=RegressionSeverity.MINOR,
                baseline_value=0.9,
                baseline_runs=10,
                current_value=0.85,
                current_runs=5,
                absolute_change=-0.05,
                percent_change=-5.5,
                message="Score decreased by 5.5%",
            ),
        ]

        report = generate_regression_report(alerts, include_all=False)

        assert "No significant regressions detected" in report

    def test_report_includes_all(self):
        """Test including all alerts."""
        alerts = [
            RegressionAlert(
                scenario_id="test-001",
                regression_type=RegressionType.SCORE,
                severity=RegressionSeverity.MINOR,
                baseline_value=0.9,
                baseline_runs=10,
                current_value=0.85,
                current_runs=5,
                absolute_change=-0.05,
                percent_change=-5.5,
                message="Score decreased by 5.5%",
            ),
        ]

        report = generate_regression_report(alerts, include_all=True)

        assert "test-001" in report

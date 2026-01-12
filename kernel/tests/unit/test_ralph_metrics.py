"""Tests for Ralph metrics collection."""

from __future__ import annotations

from pathlib import Path

from cyntra.kernel.ralph import RalphConfig, RalphIntegration
from cyntra.kernel.ralph_metrics import (
    CircuitBreakerMetrics,
    EnsembleExitMetrics,
    IntegrationHealthMetrics,
    RalphMetrics,
    RalphMetricsCollector,
    RateLimiterMetrics,
    ResponseAnalyzerMetrics,
)


class TestMetricsDataclasses:
    """Tests for metrics dataclasses."""

    def test_circuit_breaker_metrics_to_dict(self) -> None:
        """CircuitBreakerMetrics serializes correctly."""
        metrics = CircuitBreakerMetrics(
            state="open",
            total_trips=5,
            trips_by_reason={"no_progress": 3, "consecutive_failures": 2},
        )

        d = metrics.to_dict()
        assert d["state"] == "open"
        assert d["total_trips"] == 5
        assert d["trips_by_reason"]["no_progress"] == 3

    def test_response_analyzer_metrics_to_dict(self) -> None:
        """ResponseAnalyzerMetrics serializes correctly."""
        metrics = ResponseAnalyzerMetrics(
            total_analyses=100,
            avg_confidence=0.756,
            learned_patterns_count=15,
        )

        d = metrics.to_dict()
        assert d["total_analyses"] == 100
        assert d["avg_confidence"] == 0.756
        assert d["learned_patterns_count"] == 15

    def test_ensemble_exit_metrics_accuracy(self) -> None:
        """EnsembleExitMetrics computes accuracy correctly."""
        metrics = EnsembleExitMetrics(
            total_evaluations=100,
            exit_recommendations=20,
            true_positives=18,
            false_positives=2,
            true_negatives=75,
            false_negatives=5,
        )

        d = metrics.to_dict()
        # Accuracy = (18 + 75) / 100 = 0.93
        assert d["accuracy"] == 0.93
        # Precision = 18 / (18 + 2) = 0.9
        assert d["precision"] == 0.9
        # Exit rate = 20 / 100 = 0.2
        assert d["exit_rate"] == 0.2

    def test_rate_limiter_metrics_to_dict(self) -> None:
        """RateLimiterMetrics serializes correctly."""
        metrics = RateLimiterMetrics(
            total_calls=50,
            total_tokens=100000,
            waits_triggered=5,
            total_wait_seconds=25.5,
        )

        d = metrics.to_dict()
        assert d["total_calls"] == 50
        assert d["total_tokens"] == 100000
        assert d["avg_wait_seconds"] == 5.1  # 25.5 / 5

    def test_integration_health_metrics_to_dict(self) -> None:
        """IntegrationHealthMetrics includes error rates."""
        metrics = IntegrationHealthMetrics(
            memory_bridge_available=True,
            transition_db_available=True,
            memory_queries=100,
            memory_query_errors=5,
        )

        d = metrics.to_dict()
        assert d["memory_bridge_available"] is True
        assert d["memory_query_error_rate"] == 0.05

    def test_ralph_metrics_aggregate(self) -> None:
        """RalphMetrics aggregates all sub-metrics."""
        metrics = RalphMetrics()
        metrics.circuit_breaker.state = "closed"
        metrics.rate_limiter.total_calls = 10
        metrics.collected_at = "2025-01-15T10:00:00Z"

        d = metrics.to_dict()
        assert "circuit_breaker" in d
        assert "response_analyzer" in d
        assert "ensemble_exit" in d
        assert "rate_limiter" in d
        assert "session" in d
        assert "integration_health" in d
        assert d["collected_at"] == "2025-01-15T10:00:00Z"


class TestRalphMetricsCollector:
    """Tests for RalphMetricsCollector."""

    def test_collector_without_ralph(self) -> None:
        """Collector works without Ralph instance."""
        collector = RalphMetricsCollector()

        metrics = collector.collect()

        assert metrics.collected_at != ""
        assert metrics.circuit_breaker.state == "closed"

    def test_collector_with_ralph(self, tmp_path: Path) -> None:
        """Collector extracts metrics from Ralph instance."""
        config = RalphConfig(enabled=True)
        ralph = RalphIntegration(config=config, repo_root=tmp_path)

        collector = RalphMetricsCollector(ralph)
        metrics = collector.collect()

        assert metrics.circuit_breaker.state == "closed"
        assert metrics.collected_at != ""

    def test_export_to_file(self, tmp_path: Path) -> None:
        """Collector exports metrics to JSON file."""
        collector = RalphMetricsCollector()

        output_path = tmp_path / "metrics.json"
        collector.export_to_file(output_path)

        assert output_path.exists()
        import json

        data = json.loads(output_path.read_text())
        assert "circuit_breaker" in data
        assert "collected_at" in data

    def test_to_prometheus(self) -> None:
        """Collector generates Prometheus-format output."""
        collector = RalphMetricsCollector()

        prom = collector.to_prometheus()

        assert "ralph_circuit_breaker_state" in prom
        assert "ralph_rate_limiter_calls_total" in prom
        assert "ralph_integration_available" in prom
        assert "# HELP" in prom
        assert "# TYPE" in prom

    def test_get_summary(self, tmp_path: Path) -> None:
        """Collector generates dashboard summary."""
        config = RalphConfig(enabled=True)
        ralph = RalphIntegration(config=config, repo_root=tmp_path)

        collector = RalphMetricsCollector(ralph)
        summary = collector.get_summary()

        assert "status" in summary
        assert "circuit_breaker_state" in summary
        assert "integrations" in summary
        assert summary["circuit_breaker_state"] == "closed"

    def test_set_ralph(self, tmp_path: Path) -> None:
        """Can set Ralph instance after creation."""
        collector = RalphMetricsCollector()

        # Initially no ralph
        metrics1 = collector.collect()
        assert metrics1.integration_health.memory_bridge_available is False

        # Set ralph
        config = RalphConfig(enabled=True)
        ralph = RalphIntegration(config=config, repo_root=tmp_path)
        collector.set_ralph(ralph)

        metrics2 = collector.collect()
        assert metrics2.circuit_breaker.state == "closed"

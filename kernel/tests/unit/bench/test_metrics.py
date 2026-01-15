"""Tests for the metrics collection module."""

import json
import tempfile
from datetime import datetime, timedelta
from pathlib import Path

import pytest

from cyntra.eval.bench.metrics import (
    BenchmarkMetrics,
    MetricPoint,
    MetricSummary,
    MetricType,
    MetricsCollector,
    MetricsExporter,
    compute_benchmark_metrics,
)


class TestMetricPoint:
    """Tests for MetricPoint."""

    def test_create_metric_point(self):
        """Test creating a metric point."""
        point = MetricPoint(
            metric_type=MetricType.DURATION,
            value=10.5,
        )

        assert point.metric_type == MetricType.DURATION
        assert point.value == 10.5
        assert isinstance(point.timestamp, datetime)

    def test_metric_point_with_labels(self):
        """Test metric point with labels."""
        point = MetricPoint(
            metric_type=MetricType.SCORE,
            value=0.85,
            labels={"scenario_id": "test-001", "domain": "code"},
        )

        assert point.labels["scenario_id"] == "test-001"
        assert point.labels["domain"] == "code"

    def test_metric_point_to_dict(self):
        """Test converting metric point to dictionary."""
        point = MetricPoint(
            metric_type=MetricType.TOKENS_TOTAL,
            value=1500,
            labels={"scenario_id": "test-001"},
        )

        data = point.to_dict()

        assert data["type"] == "tokens_total"
        assert data["value"] == 1500
        assert "timestamp" in data
        assert data["labels"]["scenario_id"] == "test-001"

    def test_metric_point_from_dict(self):
        """Test creating metric point from dictionary."""
        data = {
            "type": "score",
            "value": 0.9,
            "timestamp": "2024-01-15T10:30:00",
            "labels": {"test": "value"},
        }

        point = MetricPoint.from_dict(data)

        assert point.metric_type == MetricType.SCORE
        assert point.value == 0.9
        assert point.labels["test"] == "value"


class TestMetricsCollector:
    """Tests for MetricsCollector."""

    def test_create_collector(self):
        """Test creating a metrics collector."""
        collector = MetricsCollector()

        assert collector.run_id is not None
        assert collector.start_time is not None

    def test_create_collector_with_run_id(self):
        """Test creating collector with specific run ID."""
        collector = MetricsCollector(run_id="test-run-123")

        assert collector.run_id == "test-run-123"

    def test_record_metric(self):
        """Test recording a metric."""
        collector = MetricsCollector()

        collector.record(MetricType.DURATION, 5.5)
        collector.record(MetricType.SCORE, 0.85)

        points = list(collector.get_points())
        assert len(points) == 2

    def test_record_metric_with_labels(self):
        """Test recording metric with labels."""
        collector = MetricsCollector()

        collector.record(
            MetricType.DURATION,
            10.0,
            labels={"scenario_id": "test-001"},
        )

        points = list(collector.get_points(label_filter={"scenario_id": "test-001"}))
        assert len(points) == 1
        assert points[0].value == 10.0

    def test_increment_counter(self):
        """Test incrementing counters."""
        collector = MetricsCollector()

        collector.increment("scenarios_completed")
        collector.increment("scenarios_completed")
        collector.increment("scenarios_passed")

        assert collector.get_counter("scenarios_completed") == 2
        assert collector.get_counter("scenarios_passed") == 1
        assert collector.get_counter("nonexistent") == 0

    def test_set_gauge(self):
        """Test setting gauges."""
        collector = MetricsCollector()

        collector.set_gauge("active_scenarios", 5)
        collector.set_gauge("active_scenarios", 3)

        assert collector.get_gauge("active_scenarios") == 3
        assert collector.get_gauge("nonexistent") is None

    def test_record_scenario_start(self):
        """Test recording scenario start."""
        collector = MetricsCollector()

        collector.record_scenario_start(
            scenario_id="test-001",
            domain="code",
            difficulty="easy",
        )

        assert collector.get_counter("scenarios_started") == 1

    def test_record_scenario_end(self):
        """Test recording scenario completion."""
        collector = MetricsCollector()

        collector.record_scenario_end(
            scenario_id="test-001",
            passed=True,
            score=0.9,
            duration_seconds=15.5,
            tokens_used=1000,
            cost_usd=0.05,
        )

        assert collector.get_counter("scenarios_completed") == 1
        assert collector.get_counter("scenarios_passed") == 1
        assert collector.get_counter("scenarios_failed") == 0

        # Check recorded points
        duration_points = list(collector.get_points(MetricType.DURATION))
        assert len(duration_points) == 1
        assert duration_points[0].value == 15.5

    def test_record_tool_call(self):
        """Test recording tool calls."""
        collector = MetricsCollector()

        collector.record_tool_call("read_file", "test-001", duration_ms=50)
        collector.record_tool_call("write_file", "test-001", duration_ms=100)

        assert collector.get_counter("tool_calls_total") == 2
        assert collector.get_counter("tool_calls_read_file") == 1
        assert collector.get_counter("tool_calls_write_file") == 1

    def test_record_agent_turn(self):
        """Test recording agent turns."""
        collector = MetricsCollector()

        collector.record_agent_turn(
            scenario_id="test-001",
            turn_number=1,
            tokens_input=500,
            tokens_output=200,
        )

        assert collector.get_counter("agent_turns_total") == 1

        input_points = list(collector.get_points(MetricType.TOKENS_INPUT))
        assert len(input_points) == 1
        assert input_points[0].value == 500

    def test_filter_points_by_type(self):
        """Test filtering points by metric type."""
        collector = MetricsCollector()

        collector.record(MetricType.DURATION, 5.0)
        collector.record(MetricType.SCORE, 0.8)
        collector.record(MetricType.DURATION, 10.0)

        duration_points = list(collector.get_points(MetricType.DURATION))
        assert len(duration_points) == 2

        score_points = list(collector.get_points(MetricType.SCORE))
        assert len(score_points) == 1

    def test_compute_summary(self):
        """Test computing metric summary."""
        collector = MetricsCollector()

        # Record multiple duration values
        for value in [5.0, 10.0, 15.0, 20.0, 25.0]:
            collector.record(MetricType.DURATION, value)

        summary = collector.compute_summary(MetricType.DURATION)

        assert summary is not None
        assert summary.count == 5
        assert summary.sum == 75.0
        assert summary.mean == 15.0
        assert summary.min == 5.0
        assert summary.max == 25.0
        assert summary.std_dev is not None

    def test_compute_summary_with_percentiles(self):
        """Test computing summary with percentiles."""
        collector = MetricsCollector()

        # Record 100 values
        for i in range(100):
            collector.record(MetricType.DURATION, float(i))

        summary = collector.compute_summary(MetricType.DURATION)

        assert 50 in summary.percentiles
        assert 90 in summary.percentiles
        assert 99 in summary.percentiles

    def test_compute_summary_empty(self):
        """Test computing summary with no data."""
        collector = MetricsCollector()

        summary = collector.compute_summary(MetricType.DURATION)

        assert summary is None

    def test_get_all_summaries(self):
        """Test getting all metric summaries."""
        collector = MetricsCollector()

        collector.record(MetricType.DURATION, 10.0)
        collector.record(MetricType.DURATION, 20.0)
        collector.record(MetricType.SCORE, 0.9)

        summaries = collector.get_all_summaries()

        assert "duration" in summaries
        assert "score" in summaries
        assert summaries["duration"].count == 2
        assert summaries["score"].count == 1

    def test_finish_collector(self):
        """Test finishing collection."""
        collector = MetricsCollector()

        assert collector.end_time is None

        collector.finish()

        assert collector.end_time is not None

    def test_to_dict(self):
        """Test exporting collector state."""
        collector = MetricsCollector(run_id="test-run")

        collector.record(MetricType.DURATION, 10.0)
        collector.increment("test_counter")
        collector.set_gauge("test_gauge", 5.0)
        collector.finish()

        data = collector.to_dict()

        assert data["run_id"] == "test-run"
        assert data["start_time"] is not None
        assert data["end_time"] is not None
        assert data["counters"]["test_counter"] == 1
        assert data["gauges"]["test_gauge"] == 5.0
        assert len(data["points"]) == 1

    def test_save_and_load(self):
        """Test saving and loading metrics."""
        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "metrics.json"

            # Create and save
            collector = MetricsCollector(run_id="test-run")
            collector.record(MetricType.DURATION, 10.0)
            collector.record(MetricType.SCORE, 0.9)
            collector.increment("counter")
            collector.finish()
            collector.save(path)

            # Load
            loaded = MetricsCollector.load(path)

            assert loaded.run_id == "test-run"
            assert loaded.get_counter("counter") == 1
            assert len(list(loaded.get_points())) == 2


class TestComputeBenchmarkMetrics:
    """Tests for compute_benchmark_metrics."""

    def test_compute_metrics(self):
        """Test computing benchmark metrics."""
        collector = MetricsCollector(run_id="test-run")

        # Record scenario results
        for i in range(5):
            passed = i % 2 == 0  # 3 pass, 2 fail
            collector.record_scenario_end(
                scenario_id=f"test-{i:03d}",
                passed=passed,
                score=0.9 if passed else 0.3,
                duration_seconds=10.0 + i,
                tokens_used=1000 + i * 100,
                cost_usd=0.05 + i * 0.01,
            )

        collector.finish()

        metrics = compute_benchmark_metrics(collector)

        assert metrics.run_id == "test-run"
        assert metrics.total_scenarios == 5
        assert metrics.passed_scenarios == 3
        assert metrics.failed_scenarios == 2
        assert metrics.pass_rate == 0.6

    def test_compute_metrics_to_dict(self):
        """Test metrics to dictionary conversion."""
        collector = MetricsCollector()
        collector.record_scenario_end(
            scenario_id="test-001",
            passed=True,
            score=0.9,
            duration_seconds=10.0,
            tokens_used=1000,
            cost_usd=0.05,
        )
        collector.finish()

        metrics = compute_benchmark_metrics(collector)
        data = metrics.to_dict()

        assert "scenarios" in data
        assert "scores" in data
        assert "tokens" in data
        assert "cost" in data
        assert "duration" in data


class TestMetricsExporter:
    """Tests for MetricsExporter."""

    def test_export_to_json(self):
        """Test exporting to JSON."""
        collector = MetricsCollector()
        collector.record(MetricType.DURATION, 10.0)
        collector.increment("test_counter")

        json_str = MetricsExporter.to_json(collector)

        # Should be valid JSON
        data = json.loads(json_str)
        assert "run_id" in data
        assert "points" in data

    def test_export_to_csv(self):
        """Test exporting to CSV."""
        collector = MetricsCollector()
        collector.record(MetricType.DURATION, 10.0, labels={"scenario": "test"})
        collector.record(MetricType.SCORE, 0.9, labels={"scenario": "test"})

        csv_str = MetricsExporter.to_csv(collector)

        lines = csv_str.strip().split("\n")
        assert len(lines) == 3  # Header + 2 data rows
        assert "timestamp,metric_type,value,labels" in lines[0]

    def test_export_to_prometheus(self):
        """Test exporting to Prometheus format."""
        collector = MetricsCollector()
        collector.increment("scenarios_completed")
        collector.set_gauge("active_tasks", 5)

        # Add enough data for summaries
        for i in range(10):
            collector.record(MetricType.DURATION, float(i))

        prom_str = MetricsExporter.to_prometheus(collector)

        assert "cyntra_bench_scenarios_completed" in prom_str
        assert "cyntra_bench_active_tasks" in prom_str
        assert "counter" in prom_str
        assert "gauge" in prom_str

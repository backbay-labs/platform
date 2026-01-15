"""
Metrics Collection for CyntraBench.

Provides telemetry and metrics collection for benchmark runs:
- Execution metrics (time, tokens, cost)
- Quality metrics (pass rate, scores)
- Efficiency metrics (tokens per task, cost per success)
- Resource metrics (memory, CPU)
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
from pathlib import Path
from typing import Any, Iterator

import structlog

logger = structlog.get_logger()


class MetricType(Enum):
    """Types of metrics collected."""

    # Execution metrics
    DURATION = "duration"
    TOKENS_INPUT = "tokens_input"
    TOKENS_OUTPUT = "tokens_output"
    TOKENS_TOTAL = "tokens_total"
    COST_USD = "cost_usd"

    # Quality metrics
    PASSED = "passed"
    SCORE = "score"
    VALIDATOR_SCORE = "validator_score"

    # Efficiency metrics
    TOKENS_PER_TASK = "tokens_per_task"
    COST_PER_SUCCESS = "cost_per_success"
    TIME_PER_TASK = "time_per_task"

    # Event metrics
    TOOL_CALLS = "tool_calls"
    FILE_OPERATIONS = "file_operations"
    EVENTS_FIRED = "events_fired"
    AGENT_TURNS = "agent_turns"

    # Resource metrics (if available)
    MEMORY_PEAK_MB = "memory_peak_mb"
    CPU_TIME_SECONDS = "cpu_time_seconds"


@dataclass
class MetricPoint:
    """A single metric data point."""

    metric_type: MetricType
    value: float
    timestamp: datetime = field(default_factory=datetime.now)
    labels: dict[str, str] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "type": self.metric_type.value,
            "value": self.value,
            "timestamp": self.timestamp.isoformat(),
            "labels": self.labels,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "MetricPoint":
        """Create from dictionary."""
        return cls(
            metric_type=MetricType(data["type"]),
            value=data["value"],
            timestamp=datetime.fromisoformat(data["timestamp"]),
            labels=data.get("labels", {}),
        )


@dataclass
class MetricSummary:
    """Summary statistics for a metric."""

    metric_type: MetricType
    count: int
    sum: float
    min: float
    max: float
    mean: float
    std_dev: float | None = None
    percentiles: dict[int, float] = field(default_factory=dict)

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "type": self.metric_type.value,
            "count": self.count,
            "sum": self.sum,
            "min": self.min,
            "max": self.max,
            "mean": self.mean,
            "std_dev": self.std_dev,
            "percentiles": self.percentiles,
        }


class MetricsCollector:
    """
    Collects and aggregates metrics during benchmark execution.

    Provides a unified interface for recording various types of
    metrics and computing summary statistics.
    """

    def __init__(self, run_id: str | None = None):
        """
        Initialize metrics collector.

        Args:
            run_id: Optional run identifier.
        """
        self.run_id = run_id or f"run_{int(time.time())}"
        self.start_time = datetime.now()
        self.end_time: datetime | None = None

        self._points: list[MetricPoint] = []
        self._counters: dict[str, float] = {}
        self._gauges: dict[str, float] = {}

    def record(
        self,
        metric_type: MetricType,
        value: float,
        labels: dict[str, str] | None = None,
    ) -> None:
        """
        Record a metric value.

        Args:
            metric_type: Type of metric.
            value: Metric value.
            labels: Optional labels for the metric.
        """
        point = MetricPoint(
            metric_type=metric_type,
            value=value,
            labels=labels or {},
        )
        self._points.append(point)

        logger.debug(
            "metric_recorded",
            metric=metric_type.value,
            value=value,
            labels=labels,
        )

    def increment(self, counter_name: str, value: float = 1.0) -> None:
        """Increment a counter."""
        self._counters[counter_name] = self._counters.get(counter_name, 0) + value

    def set_gauge(self, gauge_name: str, value: float) -> None:
        """Set a gauge value."""
        self._gauges[gauge_name] = value

    def get_counter(self, counter_name: str) -> float:
        """Get counter value."""
        return self._counters.get(counter_name, 0)

    def get_gauge(self, gauge_name: str) -> float | None:
        """Get gauge value."""
        return self._gauges.get(gauge_name)

    def record_scenario_start(
        self,
        scenario_id: str,
        domain: str | None = None,
        difficulty: str | None = None,
    ) -> None:
        """Record scenario start."""
        labels = {"scenario_id": scenario_id}
        if domain:
            labels["domain"] = domain
        if difficulty:
            labels["difficulty"] = difficulty

        self.increment("scenarios_started")
        logger.info("scenario_started", **labels)

    def record_scenario_end(
        self,
        scenario_id: str,
        passed: bool,
        score: float,
        duration_seconds: float,
        tokens_used: int = 0,
        cost_usd: float = 0.0,
    ) -> None:
        """Record scenario completion."""
        labels = {"scenario_id": scenario_id}

        self.record(MetricType.DURATION, duration_seconds, labels)
        self.record(MetricType.SCORE, score, labels)
        self.record(MetricType.PASSED, 1.0 if passed else 0.0, labels)
        self.record(MetricType.TOKENS_TOTAL, float(tokens_used), labels)
        self.record(MetricType.COST_USD, cost_usd, labels)

        self.increment("scenarios_completed")
        if passed:
            self.increment("scenarios_passed")
        else:
            self.increment("scenarios_failed")

        logger.info(
            "scenario_completed",
            scenario_id=scenario_id,
            passed=passed,
            score=score,
            duration=duration_seconds,
        )

    def record_tool_call(
        self,
        tool_name: str,
        scenario_id: str | None = None,
        duration_ms: float | None = None,
    ) -> None:
        """Record a tool call."""
        self.increment("tool_calls_total")
        self.increment(f"tool_calls_{tool_name}")

        if duration_ms is not None:
            labels = {"tool": tool_name}
            if scenario_id:
                labels["scenario_id"] = scenario_id
            self.record(MetricType.DURATION, duration_ms / 1000.0, labels)

    def record_agent_turn(
        self,
        scenario_id: str,
        turn_number: int,
        tokens_input: int = 0,
        tokens_output: int = 0,
    ) -> None:
        """Record an agent turn."""
        labels = {"scenario_id": scenario_id, "turn": str(turn_number)}

        self.record(MetricType.TOKENS_INPUT, float(tokens_input), labels)
        self.record(MetricType.TOKENS_OUTPUT, float(tokens_output), labels)
        self.record(MetricType.AGENT_TURNS, 1.0, labels)

        self.increment("agent_turns_total")

    def record_event_fired(
        self,
        event_id: str,
        event_type: str,
        scenario_id: str | None = None,
    ) -> None:
        """Record an event firing."""
        self.increment("events_fired_total")
        self.increment(f"events_fired_{event_type}")

        labels = {"event_id": event_id, "event_type": event_type}
        if scenario_id:
            labels["scenario_id"] = scenario_id
        self.record(MetricType.EVENTS_FIRED, 1.0, labels)

    def record_validator_result(
        self,
        validator_name: str,
        passed: bool,
        score: float,
        scenario_id: str | None = None,
    ) -> None:
        """Record validator result."""
        labels = {"validator": validator_name}
        if scenario_id:
            labels["scenario_id"] = scenario_id

        self.record(MetricType.VALIDATOR_SCORE, score, labels)

        self.increment("validators_run_total")
        if passed:
            self.increment("validators_passed")

    def finish(self) -> None:
        """Mark collection as finished."""
        self.end_time = datetime.now()

    def get_points(
        self,
        metric_type: MetricType | None = None,
        label_filter: dict[str, str] | None = None,
    ) -> Iterator[MetricPoint]:
        """
        Get metric points with optional filtering.

        Args:
            metric_type: Filter by metric type.
            label_filter: Filter by labels.

        Yields:
            Matching metric points.
        """
        for point in self._points:
            if metric_type and point.metric_type != metric_type:
                continue

            if label_filter:
                match = all(
                    point.labels.get(k) == v
                    for k, v in label_filter.items()
                )
                if not match:
                    continue

            yield point

    def compute_summary(
        self,
        metric_type: MetricType,
        label_filter: dict[str, str] | None = None,
    ) -> MetricSummary | None:
        """
        Compute summary statistics for a metric.

        Args:
            metric_type: Metric to summarize.
            label_filter: Optional label filter.

        Returns:
            Summary statistics or None if no data.
        """
        values = [
            p.value for p in self.get_points(metric_type, label_filter)
        ]

        if not values:
            return None

        import statistics

        count = len(values)
        total = sum(values)
        min_val = min(values)
        max_val = max(values)
        mean = total / count

        # Compute std dev if enough data
        std_dev = None
        if count >= 2:
            std_dev = statistics.stdev(values)

        # Compute percentiles
        percentiles = {}
        if count >= 4:
            sorted_values = sorted(values)
            for p in [50, 75, 90, 95, 99]:
                idx = int(count * p / 100)
                percentiles[p] = sorted_values[min(idx, count - 1)]

        return MetricSummary(
            metric_type=metric_type,
            count=count,
            sum=total,
            min=min_val,
            max=max_val,
            mean=mean,
            std_dev=std_dev,
            percentiles=percentiles,
        )

    def get_all_summaries(self) -> dict[str, MetricSummary]:
        """Get summaries for all recorded metric types."""
        summaries = {}

        # Get unique metric types
        metric_types = set(p.metric_type for p in self._points)

        for mt in metric_types:
            summary = self.compute_summary(mt)
            if summary:
                summaries[mt.value] = summary

        return summaries

    def to_dict(self) -> dict[str, Any]:
        """Export collector state as dictionary."""
        return {
            "run_id": self.run_id,
            "start_time": self.start_time.isoformat(),
            "end_time": self.end_time.isoformat() if self.end_time else None,
            "counters": self._counters.copy(),
            "gauges": self._gauges.copy(),
            "points": [p.to_dict() for p in self._points],
            "summaries": {k: v.to_dict() for k, v in self.get_all_summaries().items()},
        }

    def save(self, path: Path) -> None:
        """Save metrics to file."""
        with open(path, "w") as f:
            json.dump(self.to_dict(), f, indent=2)

        logger.info("metrics_saved", path=str(path))

    @classmethod
    def load(cls, path: Path) -> "MetricsCollector":
        """Load metrics from file."""
        with open(path) as f:
            data = json.load(f)

        collector = cls(run_id=data.get("run_id"))
        collector.start_time = datetime.fromisoformat(data["start_time"])

        if data.get("end_time"):
            collector.end_time = datetime.fromisoformat(data["end_time"])

        collector._counters = data.get("counters", {})
        collector._gauges = data.get("gauges", {})
        collector._points = [
            MetricPoint.from_dict(p) for p in data.get("points", [])
        ]

        return collector


@dataclass
class BenchmarkMetrics:
    """Aggregated metrics for a benchmark run."""

    run_id: str
    start_time: datetime
    end_time: datetime
    duration_seconds: float

    # Scenario counts
    total_scenarios: int
    passed_scenarios: int
    failed_scenarios: int
    pass_rate: float

    # Aggregate scores
    avg_score: float
    min_score: float
    max_score: float

    # Token metrics
    total_tokens: int
    avg_tokens_per_scenario: float

    # Cost metrics
    total_cost_usd: float
    avg_cost_per_scenario: float
    cost_per_success: float | None

    # Time metrics
    avg_duration_seconds: float
    min_duration_seconds: float
    max_duration_seconds: float

    # Efficiency
    tokens_per_passing_scenario: float | None

    def to_dict(self) -> dict[str, Any]:
        """Convert to dictionary."""
        return {
            "run_id": self.run_id,
            "start_time": self.start_time.isoformat(),
            "end_time": self.end_time.isoformat(),
            "duration_seconds": self.duration_seconds,
            "scenarios": {
                "total": self.total_scenarios,
                "passed": self.passed_scenarios,
                "failed": self.failed_scenarios,
                "pass_rate": self.pass_rate,
            },
            "scores": {
                "avg": self.avg_score,
                "min": self.min_score,
                "max": self.max_score,
            },
            "tokens": {
                "total": self.total_tokens,
                "avg_per_scenario": self.avg_tokens_per_scenario,
                "per_passing": self.tokens_per_passing_scenario,
            },
            "cost": {
                "total_usd": self.total_cost_usd,
                "avg_per_scenario": self.avg_cost_per_scenario,
                "per_success": self.cost_per_success,
            },
            "duration": {
                "avg_seconds": self.avg_duration_seconds,
                "min_seconds": self.min_duration_seconds,
                "max_seconds": self.max_duration_seconds,
            },
        }


def compute_benchmark_metrics(
    collector: MetricsCollector,
) -> BenchmarkMetrics:
    """
    Compute aggregate benchmark metrics from collector.

    Args:
        collector: Metrics collector with recorded data.

    Returns:
        Aggregated benchmark metrics.
    """
    # Get summaries
    duration_summary = collector.compute_summary(MetricType.DURATION)
    score_summary = collector.compute_summary(MetricType.SCORE)
    tokens_summary = collector.compute_summary(MetricType.TOKENS_TOTAL)
    cost_summary = collector.compute_summary(MetricType.COST_USD)
    passed_summary = collector.compute_summary(MetricType.PASSED)

    # Compute derived metrics
    total_scenarios = int(collector.get_counter("scenarios_completed"))
    passed_scenarios = int(collector.get_counter("scenarios_passed"))
    failed_scenarios = int(collector.get_counter("scenarios_failed"))

    pass_rate = passed_scenarios / total_scenarios if total_scenarios > 0 else 0

    total_tokens = int(tokens_summary.sum) if tokens_summary else 0
    total_cost = cost_summary.sum if cost_summary else 0

    avg_tokens = total_tokens / total_scenarios if total_scenarios > 0 else 0
    avg_cost = total_cost / total_scenarios if total_scenarios > 0 else 0

    cost_per_success = total_cost / passed_scenarios if passed_scenarios > 0 else None
    tokens_per_passing = total_tokens / passed_scenarios if passed_scenarios > 0 else None

    end_time = collector.end_time or datetime.now()
    duration = (end_time - collector.start_time).total_seconds()

    return BenchmarkMetrics(
        run_id=collector.run_id,
        start_time=collector.start_time,
        end_time=end_time,
        duration_seconds=duration,
        total_scenarios=total_scenarios,
        passed_scenarios=passed_scenarios,
        failed_scenarios=failed_scenarios,
        pass_rate=pass_rate,
        avg_score=score_summary.mean if score_summary else 0,
        min_score=score_summary.min if score_summary else 0,
        max_score=score_summary.max if score_summary else 0,
        total_tokens=total_tokens,
        avg_tokens_per_scenario=avg_tokens,
        total_cost_usd=total_cost,
        avg_cost_per_scenario=avg_cost,
        cost_per_success=cost_per_success,
        avg_duration_seconds=duration_summary.mean if duration_summary else 0,
        min_duration_seconds=duration_summary.min if duration_summary else 0,
        max_duration_seconds=duration_summary.max if duration_summary else 0,
        tokens_per_passing_scenario=tokens_per_passing,
    )


class MetricsExporter:
    """Exports metrics to various formats."""

    @staticmethod
    def to_prometheus(collector: MetricsCollector) -> str:
        """Export metrics in Prometheus format."""
        lines = []

        # Add counters
        for name, value in collector._counters.items():
            metric_name = f"cyntra_bench_{name}"
            lines.append(f"# TYPE {metric_name} counter")
            lines.append(f"{metric_name} {value}")

        # Add gauges
        for name, value in collector._gauges.items():
            metric_name = f"cyntra_bench_{name}"
            lines.append(f"# TYPE {metric_name} gauge")
            lines.append(f"{metric_name} {value}")

        # Add summaries
        for name, summary in collector.get_all_summaries().items():
            metric_name = f"cyntra_bench_{name}"
            lines.append(f"# TYPE {metric_name} summary")
            lines.append(f'{metric_name}{{quantile="0.5"}} {summary.percentiles.get(50, 0)}')
            lines.append(f'{metric_name}{{quantile="0.9"}} {summary.percentiles.get(90, 0)}')
            lines.append(f'{metric_name}{{quantile="0.99"}} {summary.percentiles.get(99, 0)}')
            lines.append(f"{metric_name}_sum {summary.sum}")
            lines.append(f"{metric_name}_count {summary.count}")

        return "\n".join(lines)

    @staticmethod
    def to_json(collector: MetricsCollector) -> str:
        """Export metrics as JSON."""
        return json.dumps(collector.to_dict(), indent=2)

    @staticmethod
    def to_csv(collector: MetricsCollector) -> str:
        """Export metric points as CSV."""
        lines = ["timestamp,metric_type,value,labels"]

        for point in collector._points:
            labels_str = ";".join(f"{k}={v}" for k, v in point.labels.items())
            lines.append(
                f"{point.timestamp.isoformat()},{point.metric_type.value},{point.value},{labels_str}"
            )

        return "\n".join(lines)

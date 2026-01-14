"""
CyntraBench - End-to-end benchmark harness for Cyntra.

Provides:
- Scenario definitions with dynamic events
- Multi-signal validation
- Benchmark scoring and reporting

Benches are small task suites that run through `cyntra run` and emit:
- workcell archives (manifest/proof/telemetry/rollout)
- a summarized bench report JSON
"""

from cyntra.bench.runner import (
    prepare_bench_config,
    write_bench_beads,
    write_bench_report,
)
from cyntra.bench.schema import (
    BenchmarkScore,
    Difficulty,
    Domain,
    EventAction,
    EventActionType,
    EventTrigger,
    EventTriggerType,
    MetricConfig,
    Scenario,
    ScenarioEvent,
    ScenarioResult,
    SetupConfig,
    TaskConfig,
    UniverseConfig,
    ValidationConfig,
    ValidatorConfig,
    ValidatorResult,
    ValidatorType,
    format_iso_duration,
    parse_iso_duration,
)
from cyntra.bench.loader import (
    load_scenario,
    load_scenarios_from_dir,
    discover_scenario_suites,
    scenario_to_dict,
)
from cyntra.bench.validators import (
    Validator,
    ValidatorContext,
    run_validators,
    CommandValidator,
    FileExistsValidator,
    FileContainsValidator,
    PythonValidator,
)
from cyntra.bench.scoring import (
    BenchmarkScorer,
    ScoringConfig,
    ScenarioMetadata,
    ScoreBreakdown,
    EloRatingSystem,
    AgentRating,
    compute_score_breakdown,
    compute_percentile_rank,
    compute_elo_rating,
)
from cyntra.bench.reports import (
    ReportGenerator,
    ReportFormatter,
    Leaderboard,
    LeaderboardEntry,
    ComparisonReport,
    AgentComparison,
    save_report,
)
from cyntra.bench.trajectory import (
    Trajectory,
    TrajectoryEvent,
    TrajectoryEventType,
    TrajectoryRecorder,
    TrajectoryAnalyzer,
    save_trajectory,
    load_trajectory,
)
from cyntra.bench.events import (
    EventEngine,
    EventContext,
    EventInstance,
    EventState,
)
from cyntra.bench.executor import (
    ScenarioExecutor,
    BatchExecutor,
    ExecutorConfig,
    ExecutionState,
)
from cyntra.bench.agent_harness import (
    BaseAgent,
    LiteLLMAgent,
    MockAgent,
    RecordedAgent,
    AgentConfig,
    ToolExecutor,
    create_agent,
    create_benchmark_tools,
)
from cyntra.bench.kernel_runner import (
    KernelBenchConfig,
    KernelBenchResult,
    KernelBenchRunner,
    AdapterBenchConfig,
    AdapterBenchRunner,
    convert_kernel_results_to_scenario_results,
)
from cyntra.bench.metrics import (
    MetricType,
    MetricPoint,
    MetricSummary,
    MetricsCollector,
    BenchmarkMetrics,
    MetricsExporter,
    compute_benchmark_metrics,
)
from cyntra.bench.aggregation import (
    AggregationMethod,
    StatisticalSummary,
    AggregatedResult,
    DomainBreakdown,
    DifficultyBreakdown,
    ResultAggregator,
    MultiRunAnalyzer,
    compute_statistical_summary,
    aggregate_benchmark_scores,
)
from cyntra.bench.regression import (
    RegressionSeverity,
    RegressionType,
    RegressionAlert,
    RegressionConfig,
    RegressionDetector,
    RegressionTracker,
    generate_regression_report,
)

__all__ = [
    # Runner
    "prepare_bench_config",
    "write_bench_beads",
    "write_bench_report",
    # Schema
    "BenchmarkScore",
    "Difficulty",
    "Domain",
    "EventAction",
    "EventActionType",
    "EventTrigger",
    "EventTriggerType",
    "MetricConfig",
    "Scenario",
    "ScenarioEvent",
    "ScenarioResult",
    "SetupConfig",
    "TaskConfig",
    "UniverseConfig",
    "ValidationConfig",
    "ValidatorConfig",
    "ValidatorResult",
    "ValidatorType",
    "format_iso_duration",
    "parse_iso_duration",
    # Loader
    "load_scenario",
    "load_scenarios_from_dir",
    "discover_scenario_suites",
    "scenario_to_dict",
    # Validators
    "Validator",
    "ValidatorContext",
    "run_validators",
    "CommandValidator",
    "FileExistsValidator",
    "FileContainsValidator",
    "PythonValidator",
    # Scoring
    "BenchmarkScorer",
    "ScoringConfig",
    "ScenarioMetadata",
    "ScoreBreakdown",
    "EloRatingSystem",
    "AgentRating",
    "compute_score_breakdown",
    "compute_percentile_rank",
    "compute_elo_rating",
    # Reports
    "ReportGenerator",
    "ReportFormatter",
    "Leaderboard",
    "LeaderboardEntry",
    "ComparisonReport",
    "AgentComparison",
    "save_report",
    # Trajectory
    "Trajectory",
    "TrajectoryEvent",
    "TrajectoryEventType",
    "TrajectoryRecorder",
    "TrajectoryAnalyzer",
    "save_trajectory",
    "load_trajectory",
    # Events
    "EventEngine",
    "EventContext",
    "EventInstance",
    "EventState",
    # Executor
    "ScenarioExecutor",
    "BatchExecutor",
    "ExecutorConfig",
    "ExecutionState",
    # Agent Harness
    "BaseAgent",
    "LiteLLMAgent",
    "MockAgent",
    "RecordedAgent",
    "AgentConfig",
    "ToolExecutor",
    "create_agent",
    "create_benchmark_tools",
    # Kernel Runner
    "KernelBenchConfig",
    "KernelBenchResult",
    "KernelBenchRunner",
    "AdapterBenchConfig",
    "AdapterBenchRunner",
    "convert_kernel_results_to_scenario_results",
    # Metrics
    "MetricType",
    "MetricPoint",
    "MetricSummary",
    "MetricsCollector",
    "BenchmarkMetrics",
    "MetricsExporter",
    "compute_benchmark_metrics",
    # Aggregation
    "AggregationMethod",
    "StatisticalSummary",
    "AggregatedResult",
    "DomainBreakdown",
    "DifficultyBreakdown",
    "ResultAggregator",
    "MultiRunAnalyzer",
    "compute_statistical_summary",
    "aggregate_benchmark_scores",
    # Regression
    "RegressionSeverity",
    "RegressionType",
    "RegressionAlert",
    "RegressionConfig",
    "RegressionDetector",
    "RegressionTracker",
    "generate_regression_report",
]

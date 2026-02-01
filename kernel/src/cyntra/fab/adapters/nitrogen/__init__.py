"""NitroGen adapter package.

Provides NitroGen inference server client and benchmarking utilities.
"""

from .client import (
    ConnectionMetrics,
    ConnectionState,
    GamepadAction,
    NitroGenClient,
    NitroGenConnectionError,
    NitroGenError,
    NitroGenServerError,
    NitroGenTimeoutError,
    PlaytestMetrics,
    RetryConfig,
    run_playtest,
)
from .benchmark import (
    BenchmarkResult,
    run_all_benchmarks,
    run_dataset_benchmark,
    run_fab_benchmark,
    run_smoke_test,
)

__all__ = [
    # Client
    "ConnectionMetrics",
    "ConnectionState",
    "GamepadAction",
    "NitroGenClient",
    "NitroGenConnectionError",
    "NitroGenError",
    "NitroGenServerError",
    "NitroGenTimeoutError",
    "PlaytestMetrics",
    "RetryConfig",
    "run_playtest",
    # Benchmark
    "BenchmarkResult",
    "run_all_benchmarks",
    "run_dataset_benchmark",
    "run_fab_benchmark",
    "run_smoke_test",
]

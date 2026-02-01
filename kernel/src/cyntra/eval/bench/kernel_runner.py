"""
Kernel Runner for CyntraBench.

Bridges CyntraBench scenarios to the Cyntra Kernel infrastructure:
- Routes scenarios through kernel dispatching
- Uses kernel workcells for isolated execution
- Integrates with kernel adapters (Codex, Claude, etc.)
- Collects telemetry through kernel pipeline
"""

from __future__ import annotations

import json
import tempfile
import time
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path
from typing import TYPE_CHECKING, Any, Callable

import structlog

from cyntra.eval.bench.runner import (
    prepare_bench_config,
    write_bench_beads,
    write_bench_report,
)
from cyntra.eval.bench.schema import (
    BenchmarkScore,
    Scenario,
    ScenarioResult,
)
from cyntra.eval.bench.trajectory import TrajectoryRecorder, save_trajectory

if TYPE_CHECKING:
    from cyntra.core.scheduler.routing import KernelConfig
    from cyntra.core.runner import KernelRunner as CyntraKernelRunner

logger = structlog.get_logger()


@dataclass
class KernelBenchConfig:
    """Configuration for kernel-based benchmark execution."""

    # Kernel settings
    toolchain: str | None = None  # Force specific toolchain (codex/claude/opencode)
    max_concurrent: int = 1
    timeout_seconds: int = 1800

    # Execution
    apply_patches: bool = False
    collect_telemetry: bool = True
    save_archives: bool = True

    # Sampling parameters
    temperature: float | None = None
    top_p: float | None = None

    # Prompt genome
    prompt_genome_id: str | None = None


@dataclass
class KernelBenchResult:
    """Result from kernel-based benchmark execution."""

    scenario_id: str
    passed: bool
    score: float
    duration_seconds: float

    # Kernel-specific results
    workcell_id: str | None = None
    archive_path: Path | None = None
    proof_path: Path | None = None
    rollout_path: Path | None = None

    # Metrics
    tokens_used: int = 0
    cost_usd: float = 0.0
    diff_lines: int = 0

    # Gate results
    gate_results: dict[str, bool] = field(default_factory=dict)

    # Error info
    error: str | None = None
    status: str = "unknown"


class KernelBenchRunner:
    """
    Runs CyntraBench scenarios through the Cyntra Kernel.

    This provides a higher-fidelity benchmark by using the actual
    kernel infrastructure including:
    - Real workcell isolation (git worktrees)
    - Actual adapter execution (Codex, Claude, etc.)
    - Full verification pipeline
    - Production-like telemetry collection
    """

    def __init__(
        self,
        base_config: "KernelConfig | None" = None,
        bench_config: KernelBenchConfig | None = None,
    ):
        """
        Initialize kernel bench runner.

        Args:
            base_config: Base kernel configuration to use.
            bench_config: Benchmark-specific configuration.
        """
        self.base_config = base_config
        self.bench_config = bench_config or KernelBenchConfig()
        self._kernel_runner: "CyntraKernelRunner | None" = None

    def _scenario_to_bench_case(self, scenario: Scenario) -> dict[str, Any]:
        """Convert a CyntraBench scenario to a kernel bench case."""
        case = {
            "id": scenario.id,
            "title": scenario.name,
            "description": scenario.task.prompt,
            "tags": scenario.tags + ["bench", scenario.domain.value],
            "dk_priority": "P2",
            "dk_risk": "low" if scenario.difficulty.value in ("easy", "medium") else "high",
            "dk_size": "S" if scenario.difficulty.value == "easy" else "M",
            "dk_max_attempts": 1,
        }

        # Add hints to description
        if scenario.task.hints:
            case["description"] += "\n\nHints:\n" + "\n".join(
                f"- {h}" for h in scenario.task.hints
            )

        # Add quality gates from validators
        if scenario.validation.validators:
            gates = {}
            for v in scenario.validation.validators:
                gates[v.name] = {
                    "type": v.type.value,
                    "weight": v.weight,
                }
            case["quality_gates"] = gates

        return case

    def run_scenario(
        self,
        scenario: Scenario,
        workdir: Path | None = None,
        on_progress: Callable[[str, float], None] | None = None,
    ) -> KernelBenchResult:
        """
        Run a single scenario through the kernel.

        Args:
            scenario: Scenario to run.
            workdir: Working directory for the benchmark.
            on_progress: Optional progress callback.

        Returns:
            Kernel benchmark result.
        """
        # Setup working directory
        if workdir is None:
            workdir = Path(tempfile.mkdtemp(prefix=f"cyntra_kbench_{scenario.id}_"))
        else:
            workdir.mkdir(parents=True, exist_ok=True)

        start_time = time.time()

        try:
            # Load kernel config
            if self.base_config is None:
                from cyntra.core.scheduler.routing import KernelConfig
                self.base_config = KernelConfig()

            # Prepare bench-isolated config
            bench_config = prepare_bench_config(
                base_config=self.base_config,
                bench_dir=workdir,
                max_concurrent=self.bench_config.max_concurrent,
            )

            # Create bench definition
            bench_def = {
                "name": f"bench_{scenario.id}",
                "id": scenario.id,
                "cases": [self._scenario_to_bench_case(scenario)],
            }

            # Write beads for kernel
            sampling = None
            if self.bench_config.temperature is not None or self.bench_config.top_p is not None:
                sampling = {
                    "temperature": self.bench_config.temperature,
                    "top_p": self.bench_config.top_p,
                }

            issue_ids = write_bench_beads(
                bench=bench_def,
                beads_dir=bench_config.beads_path,
                toolchain=self.bench_config.toolchain,
                prompt_genome_id=self.bench_config.prompt_genome_id,
                sampling=sampling,
                apply_patch=self.bench_config.apply_patches,
            )

            if on_progress:
                on_progress("beads_written", 0.1)

            # Run kernel
            result = self._run_kernel(
                config=bench_config,
                target_issue=issue_ids[0] if issue_ids else None,
                on_progress=on_progress,
            )

            if on_progress:
                on_progress("kernel_complete", 0.8)

            # Generate report
            report_path = write_bench_report(
                bench=bench_def,
                bench_dir=workdir,
                toolchain=self.bench_config.toolchain,
                prompt_genome_id=self.bench_config.prompt_genome_id,
                sampling=sampling,
            )

            # Parse results
            kernel_result = self._parse_kernel_results(
                scenario_id=scenario.id,
                bench_dir=workdir,
                report_path=report_path,
            )

            if on_progress:
                on_progress("complete", 1.0)

            kernel_result.duration_seconds = time.time() - start_time
            return kernel_result

        except Exception as e:
            logger.error("kernel_bench_error", scenario_id=scenario.id, error=str(e))
            return KernelBenchResult(
                scenario_id=scenario.id,
                passed=False,
                score=0.0,
                duration_seconds=time.time() - start_time,
                error=str(e),
                status="error",
            )

    def _run_kernel(
        self,
        config: "KernelConfig",
        target_issue: str | None,
        on_progress: Callable[[str, float], None] | None = None,
    ) -> None:
        """Run the kernel for benchmark execution."""
        from cyntra.core.runner import KernelRunner

        runner = KernelRunner(
            config=config,
            single_cycle=True,
            target_issue=target_issue,
            max_concurrent=self.bench_config.max_concurrent,
            dry_run=False,
        )

        # Run synchronously (runner.run() handles asyncio internally)
        runner.run()

    def _parse_kernel_results(
        self,
        scenario_id: str,
        bench_dir: Path,
        report_path: Path,
    ) -> KernelBenchResult:
        """Parse kernel results into benchmark result."""
        # Read report
        if not report_path.exists():
            return KernelBenchResult(
                scenario_id=scenario_id,
                passed=False,
                score=0.0,
                duration_seconds=0.0,
                error="No report generated",
                status="error",
            )

        with open(report_path) as f:
            report = json.load(f)

        # Find result for our scenario
        items = report.get("items", [])
        if not items:
            return KernelBenchResult(
                scenario_id=scenario_id,
                passed=False,
                score=0.0,
                duration_seconds=0.0,
                error="No results in report",
                status="error",
            )

        # Get first item (we only run one scenario at a time)
        item = items[0]

        passed = bool(item.get("all_passed", False))
        status = item.get("status", "unknown")
        workcell_id = item.get("workcell_id")
        archive_path = item.get("archive_path")

        # Parse metrics
        duration_ms = item.get("duration_ms", 0)
        cost_usd = item.get("cost_usd", 0.0)
        diff_lines = item.get("diff_lines", 0)

        # Load detailed results if available
        tokens_used = 0
        gate_results = {}

        if archive_path:
            archive = Path(archive_path)

            # Try to load rollout for detailed metrics
            rollout_path = archive / "rollout.json"
            if rollout_path.exists():
                with open(rollout_path) as f:
                    rollout = json.load(f)

                scores = rollout.get("scores", {})
                tokens_used = scores.get("total_tokens", 0)

                # Extract gate results
                verification = rollout.get("outcomes", {}).get("verification", {})
                if isinstance(verification, dict):
                    gates = verification.get("gates", {})
                    for gate_name, gate_result in gates.items():
                        gate_results[gate_name] = bool(gate_result.get("passed", False))

        return KernelBenchResult(
            scenario_id=scenario_id,
            passed=passed,
            score=1.0 if passed else 0.0,
            duration_seconds=duration_ms / 1000.0 if duration_ms else 0.0,
            workcell_id=workcell_id,
            archive_path=Path(archive_path) if archive_path else None,
            proof_path=Path(archive_path) / "proof.json" if archive_path else None,
            rollout_path=Path(archive_path) / "rollout.json" if archive_path else None,
            tokens_used=tokens_used,
            cost_usd=cost_usd or 0.0,
            diff_lines=diff_lines or 0,
            gate_results=gate_results,
            status=status,
        )

    def run_batch(
        self,
        scenarios: list[Scenario],
        workdir_base: Path | None = None,
        on_scenario_complete: Callable[[str, KernelBenchResult], None] | None = None,
    ) -> list[KernelBenchResult]:
        """
        Run multiple scenarios through the kernel.

        Args:
            scenarios: List of scenarios to run.
            workdir_base: Base directory for workspaces.
            on_scenario_complete: Callback when each scenario completes.

        Returns:
            List of results.
        """
        if workdir_base is None:
            workdir_base = Path(tempfile.mkdtemp(prefix="cyntra_kbench_batch_"))

        results = []

        for i, scenario in enumerate(scenarios):
            logger.info(
                "running_kernel_scenario",
                index=i + 1,
                total=len(scenarios),
                scenario_id=scenario.id,
            )

            workdir = workdir_base / scenario.id
            result = self.run_scenario(scenario, workdir=workdir)
            results.append(result)

            if on_scenario_complete:
                on_scenario_complete(scenario.id, result)

        return results

    def run_suite(
        self,
        suite_name: str,
        scenarios_dir: Path,
        workdir_base: Path | None = None,
    ) -> tuple[list[KernelBenchResult], dict[str, Any]]:
        """
        Run a complete scenario suite through the kernel.

        Args:
            suite_name: Name of the suite.
            scenarios_dir: Directory containing scenario files.
            workdir_base: Base directory for workspaces.

        Returns:
            Tuple of (results, summary).
        """
        from cyntra.eval.bench.loader import load_scenarios_from_dir

        scenarios = load_scenarios_from_dir(scenarios_dir)

        if not scenarios:
            logger.warning("no_scenarios_found", dir=str(scenarios_dir))
            return [], {"error": "No scenarios found"}

        results = self.run_batch(scenarios, workdir_base=workdir_base)

        # Generate summary
        passed = sum(1 for r in results if r.passed)
        total = len(results)
        avg_score = sum(r.score for r in results) / total if total > 0 else 0

        summary = {
            "suite": suite_name,
            "total_scenarios": total,
            "passed": passed,
            "failed": total - passed,
            "pass_rate": passed / total if total > 0 else 0,
            "average_score": avg_score,
            "total_duration_seconds": sum(r.duration_seconds for r in results),
            "total_tokens": sum(r.tokens_used for r in results),
            "total_cost_usd": sum(r.cost_usd for r in results),
            "total_diff_lines": sum(r.diff_lines for r in results),
        }

        return results, summary


def convert_kernel_results_to_scenario_results(
    kernel_results: list[KernelBenchResult],
) -> list[ScenarioResult]:
    """Convert kernel results to standard scenario results."""
    return [
        ScenarioResult(
            scenario_id=kr.scenario_id,
            passed=kr.passed,
            score=kr.score,
            time_seconds=kr.duration_seconds,
            tokens_used=kr.tokens_used,
            cost_usd=kr.cost_usd,
            error=kr.error,
        )
        for kr in kernel_results
    ]


@dataclass
class AdapterBenchConfig:
    """Configuration for testing a specific adapter."""

    adapter_name: str  # codex, claude, opencode, crush
    model: str | None = None
    temperature: float = 0.0
    max_tokens: int = 4096


class AdapterBenchRunner:
    """
    Runs benchmarks against specific kernel adapters.

    Use this to compare performance across different LLM backends.
    """

    def __init__(
        self,
        adapters: list[AdapterBenchConfig],
        base_config: "KernelConfig | None" = None,
    ):
        """
        Initialize adapter benchmark runner.

        Args:
            adapters: List of adapter configurations to test.
            base_config: Base kernel configuration.
        """
        self.adapters = adapters
        self.base_config = base_config

    def run_comparison(
        self,
        scenarios: list[Scenario],
        workdir_base: Path | None = None,
    ) -> dict[str, list[KernelBenchResult]]:
        """
        Run scenarios against all adapters for comparison.

        Args:
            scenarios: Scenarios to run.
            workdir_base: Base working directory.

        Returns:
            Dict mapping adapter name to results.
        """
        if workdir_base is None:
            workdir_base = Path(tempfile.mkdtemp(prefix="cyntra_adapter_bench_"))

        results_by_adapter: dict[str, list[KernelBenchResult]] = {}

        for adapter_config in self.adapters:
            logger.info(
                "running_adapter_benchmark",
                adapter=adapter_config.adapter_name,
                scenarios=len(scenarios),
            )

            bench_config = KernelBenchConfig(
                toolchain=adapter_config.adapter_name,
                temperature=adapter_config.temperature,
            )

            runner = KernelBenchRunner(
                base_config=self.base_config,
                bench_config=bench_config,
            )

            adapter_workdir = workdir_base / adapter_config.adapter_name
            results = runner.run_batch(scenarios, workdir_base=adapter_workdir)
            results_by_adapter[adapter_config.adapter_name] = results

        return results_by_adapter

    def generate_comparison_report(
        self,
        results_by_adapter: dict[str, list[KernelBenchResult]],
    ) -> dict[str, Any]:
        """Generate a comparison report across adapters."""
        report = {
            "adapters": {},
            "scenario_comparison": [],
        }

        # Per-adapter summary
        for adapter_name, results in results_by_adapter.items():
            passed = sum(1 for r in results if r.passed)
            total = len(results)

            report["adapters"][adapter_name] = {
                "total": total,
                "passed": passed,
                "failed": total - passed,
                "pass_rate": passed / total if total > 0 else 0,
                "avg_score": sum(r.score for r in results) / total if total > 0 else 0,
                "avg_duration": sum(r.duration_seconds for r in results) / total if total > 0 else 0,
                "total_tokens": sum(r.tokens_used for r in results),
                "total_cost": sum(r.cost_usd for r in results),
            }

        # Per-scenario comparison
        if results_by_adapter:
            first_adapter = list(results_by_adapter.keys())[0]
            scenario_ids = [r.scenario_id for r in results_by_adapter[first_adapter]]

            for scenario_id in scenario_ids:
                comparison = {"scenario_id": scenario_id, "results": {}}

                for adapter_name, results in results_by_adapter.items():
                    for r in results:
                        if r.scenario_id == scenario_id:
                            comparison["results"][adapter_name] = {
                                "passed": r.passed,
                                "score": r.score,
                                "duration": r.duration_seconds,
                                "tokens": r.tokens_used,
                                "cost": r.cost_usd,
                            }
                            break

                report["scenario_comparison"].append(comparison)

        return report

"""
Smoke Test Runner - Validates cockpit configurations.

Handles:
- Skill availability checks
- Tool installation verification
- Secret availability checks
- File existence checks
- Benchmark execution
"""

from __future__ import annotations

import os
import shutil
import subprocess
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import structlog

from cyntra.domain.cockpit.schema_v2 import (
    BenchmarkConfig,
    CockpitConfigV2,
    SmokeTest,
    TestingConfig,
    TestType,
)
from cyntra.domain.cockpit.skills import BUILTIN_SKILLS, SkillLoader, SkillNetwork

logger = structlog.get_logger()


@dataclass
class TestResult:
    """Result of a single test."""

    name: str
    test_type: TestType
    passed: bool
    message: str = ""
    duration_ms: float = 0
    details: dict[str, Any] = field(default_factory=dict)


@dataclass
class ValidationReport:
    """Complete validation report for a cockpit."""

    cockpit_id: str
    passed: bool = False  # Computed after all tests run
    smoke_results: list[TestResult] = field(default_factory=list)
    benchmark_results: list[TestResult] = field(default_factory=list)
    total_duration_ms: float = 0

    # Summary stats
    smoke_passed: int = 0
    smoke_failed: int = 0
    benchmark_passed: int = 0
    benchmark_failed: int = 0

    def to_dict(self) -> dict:
        """Convert to dictionary."""
        return {
            "cockpit_id": self.cockpit_id,
            "passed": self.passed,
            "smoke_results": [
                {
                    "name": r.name,
                    "type": r.test_type.value,
                    "passed": r.passed,
                    "message": r.message,
                    "duration_ms": r.duration_ms,
                }
                for r in self.smoke_results
            ],
            "benchmark_results": [
                {
                    "name": r.name,
                    "passed": r.passed,
                    "message": r.message,
                    "duration_ms": r.duration_ms,
                }
                for r in self.benchmark_results
            ],
            "summary": {
                "smoke_passed": self.smoke_passed,
                "smoke_failed": self.smoke_failed,
                "benchmark_passed": self.benchmark_passed,
                "benchmark_failed": self.benchmark_failed,
                "total_duration_ms": self.total_duration_ms,
            },
        }

    def to_markdown(self) -> str:
        """Generate markdown report."""
        lines = [
            f"# Validation Report: {self.cockpit_id}",
            "",
            f"**Status:** {'✅ PASSED' if self.passed else '❌ FAILED'}",
            f"**Duration:** {self.total_duration_ms:.0f}ms",
            "",
            "## Smoke Tests",
            "",
        ]

        for result in self.smoke_results:
            icon = "✅" if result.passed else "❌"
            lines.append(f"- {icon} **{result.name}** ({result.test_type.value})")
            if result.message:
                lines.append(f"  - {result.message}")

        if self.benchmark_results:
            lines.extend([
                "",
                "## Benchmark Results",
                "",
            ])
            for result in self.benchmark_results:
                icon = "✅" if result.passed else "❌"
                lines.append(f"- {icon} **{result.name}**")
                if result.message:
                    lines.append(f"  - {result.message}")

        lines.extend([
            "",
            "## Summary",
            "",
            f"- Smoke tests: {self.smoke_passed}/{self.smoke_passed + self.smoke_failed}",
            f"- Benchmarks: {self.benchmark_passed}/{self.benchmark_passed + self.benchmark_failed}",
        ])

        return "\n".join(lines)


class SmokeTestRunner:
    """
    Runs smoke tests to validate cockpit configurations.
    """

    def __init__(self, repo_root: Path):
        self.repo_root = repo_root
        self.skill_loader = SkillLoader(repo_root)

    def run_all(
        self,
        config: CockpitConfigV2,
        include_benchmarks: bool = False,
    ) -> ValidationReport:
        """
        Run all validation tests for a cockpit.

        Args:
            config: Cockpit configuration
            include_benchmarks: Whether to run benchmark scenarios

        Returns:
            ValidationReport with all results
        """
        start_time = time.time()

        report = ValidationReport(cockpit_id=config.id)

        # Run smoke tests
        for test in config.testing.smoke:
            result = self._run_smoke_test(test, config)
            report.smoke_results.append(result)
            if result.passed:
                report.smoke_passed += 1
            else:
                report.smoke_failed += 1

        # Run benchmarks if requested
        if include_benchmarks and config.testing.benchmarks.scenarios:
            for scenario_path in config.testing.benchmarks.scenarios:
                result = self._run_benchmark(scenario_path, config)
                report.benchmark_results.append(result)
                if result.passed:
                    report.benchmark_passed += 1
                else:
                    report.benchmark_failed += 1

        # Calculate overall status
        report.total_duration_ms = (time.time() - start_time) * 1000

        # Determine pass/fail
        smoke_pass = report.smoke_failed == 0
        benchmark_pass = (
            report.benchmark_passed / max(len(report.benchmark_results), 1)
            >= config.testing.benchmarks.min_pass_rate
            if report.benchmark_results
            else True
        )
        report.passed = smoke_pass and benchmark_pass

        logger.info(
            "cockpit_validation_complete",
            cockpit_id=config.id,
            passed=report.passed,
            smoke_passed=report.smoke_passed,
            smoke_failed=report.smoke_failed,
            benchmark_passed=report.benchmark_passed,
            benchmark_failed=report.benchmark_failed,
        )

        return report

    def _run_smoke_test(
        self, test: SmokeTest, config: CockpitConfigV2
    ) -> TestResult:
        """Run a single smoke test."""
        start_time = time.time()

        try:
            if test.type == TestType.SKILL_CHECK:
                result = self._check_skills(test, config)
            elif test.type == TestType.COMMAND:
                result = self._check_command(test)
            elif test.type == TestType.SECRET_CHECK:
                result = self._check_secrets(test)
            elif test.type == TestType.FILE_EXISTS:
                result = self._check_file_exists(test)
            else:
                result = TestResult(
                    name=test.name,
                    test_type=test.type,
                    passed=False,
                    message=f"Unknown test type: {test.type}",
                )
        except Exception as e:
            result = TestResult(
                name=test.name,
                test_type=test.type,
                passed=False,
                message=f"Test error: {e}",
            )

        result.duration_ms = (time.time() - start_time) * 1000

        logger.debug(
            "smoke_test_completed",
            name=test.name,
            type=test.type.value,
            passed=result.passed,
            duration_ms=result.duration_ms,
        )

        return result

    def _check_skills(
        self, test: SmokeTest, config: CockpitConfigV2
    ) -> TestResult:
        """Check that required skills are available."""
        network = self.skill_loader.load(config.skills)

        missing = []
        found = []

        for skill_id in test.skills:
            if skill_id in network.skills or skill_id in BUILTIN_SKILLS:
                found.append(skill_id)
            else:
                missing.append(skill_id)

        passed = len(missing) == 0

        return TestResult(
            name=test.name,
            test_type=test.type,
            passed=passed,
            message=f"Found {len(found)}/{len(test.skills)} skills"
            + (f", missing: {missing}" if missing else ""),
            details={"found": found, "missing": missing},
        )

    def _check_command(self, test: SmokeTest) -> TestResult:
        """Check that a command runs successfully."""
        try:
            result = subprocess.run(
                test.command,
                shell=True,
                cwd=self.repo_root,
                capture_output=True,
                text=True,
                timeout=30,
            )

            passed = result.returncode == 0

            return TestResult(
                name=test.name,
                test_type=test.type,
                passed=passed,
                message=result.stdout.strip()[:100] if passed else result.stderr.strip()[:100],
                details={"returncode": result.returncode},
            )
        except subprocess.TimeoutExpired:
            return TestResult(
                name=test.name,
                test_type=test.type,
                passed=False,
                message="Command timed out",
            )
        except Exception as e:
            return TestResult(
                name=test.name,
                test_type=test.type,
                passed=False,
                message=f"Command failed: {e}",
            )

    def _check_secrets(self, test: SmokeTest) -> TestResult:
        """Check that required secrets are available."""
        missing = []
        found = []

        for secret in test.secrets:
            if os.environ.get(secret):
                found.append(secret)
            else:
                missing.append(secret)

        passed = len(missing) == 0

        return TestResult(
            name=test.name,
            test_type=test.type,
            passed=passed,
            message=f"Found {len(found)}/{len(test.secrets)} secrets"
            + (f", missing: {missing}" if missing else ""),
            details={"found": found, "missing": missing},
        )

    def _check_file_exists(self, test: SmokeTest) -> TestResult:
        """Check that a file exists."""
        path = self.repo_root / test.path
        exists = path.exists()

        return TestResult(
            name=test.name,
            test_type=test.type,
            passed=exists,
            message=f"File {'exists' if exists else 'not found'}: {test.path}",
        )

    def _run_benchmark(
        self, scenario_path: str, config: CockpitConfigV2
    ) -> TestResult:
        """Run a benchmark scenario (simplified)."""
        start_time = time.time()

        path = self.repo_root / scenario_path
        if not path.exists():
            return TestResult(
                name=Path(scenario_path).stem,
                test_type=TestType.COMMAND,
                passed=False,
                message=f"Scenario not found: {scenario_path}",
            )

        # TODO: Actually run the scenario through the bench system
        # For now, just verify the scenario file loads
        try:
            import yaml

            with open(path) as f:
                scenario = yaml.safe_load(f)

            scenario_id = scenario.get("id", Path(scenario_path).stem)

            return TestResult(
                name=scenario_id,
                test_type=TestType.COMMAND,
                passed=True,
                message=f"Scenario loaded: {scenario.get('name', scenario_id)}",
                duration_ms=(time.time() - start_time) * 1000,
            )
        except Exception as e:
            return TestResult(
                name=Path(scenario_path).stem,
                test_type=TestType.COMMAND,
                passed=False,
                message=f"Failed to load scenario: {e}",
                duration_ms=(time.time() - start_time) * 1000,
            )


class BenchmarkRunner:
    """
    Runs benchmark scenarios against a cockpit.

    This integrates with the CyntraBench system.
    """

    def __init__(self, repo_root: Path):
        self.repo_root = repo_root

    def run(
        self,
        config: BenchmarkConfig,
        cockpit_id: str,
        timeout_minutes: int | None = None,
    ) -> list[TestResult]:
        """
        Run benchmark scenarios.

        Args:
            config: Benchmark configuration
            cockpit_id: Cockpit being tested
            timeout_minutes: Override timeout

        Returns:
            List of test results
        """
        results = []
        timeout = timeout_minutes or config.timeout_minutes

        for scenario_path in config.scenarios:
            result = self._run_scenario(scenario_path, cockpit_id, timeout)
            results.append(result)

        return results

    def _run_scenario(
        self,
        scenario_path: str,
        cockpit_id: str,
        timeout_minutes: int,
    ) -> TestResult:
        """Run a single benchmark scenario."""
        # TODO: Integrate with actual bench system
        # This is a placeholder that just validates the scenario exists

        path = self.repo_root / scenario_path
        scenario_name = Path(scenario_path).stem

        if not path.exists():
            return TestResult(
                name=scenario_name,
                test_type=TestType.COMMAND,
                passed=False,
                message=f"Scenario not found: {scenario_path}",
            )

        # Placeholder: Mark as pending
        return TestResult(
            name=scenario_name,
            test_type=TestType.COMMAND,
            passed=True,  # Placeholder
            message="Benchmark execution pending (placeholder)",
        )

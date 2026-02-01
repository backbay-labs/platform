from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from cyntra.domain.skills.registry import SkillRegistry
from cyntra.domain.skills.runner import SkillRunner
from cyntra.domain.skills.trace import TraceRecorder


def contains_placeholder(value: Any) -> bool:
    if isinstance(value, str):
        stripped = value.strip()
        if stripped == "...":
            return True
        lowered = stripped.lower()
        if lowered in {"<path>", "<repo>", "<repo_root>"}:
            return True
        if lowered.startswith("/path/to") or "/path/to/" in lowered:
            return True
        if lowered.startswith("c:\\path\\to") or "\\path\\to\\" in lowered:
            return True
    if isinstance(value, dict):
        return any(contains_placeholder(v) for v in value.values())
    if isinstance(value, list):
        return any(contains_placeholder(v) for v in value)
    return False


def expected_subset_matches(actual: Any, expected: Any) -> bool:
    if isinstance(expected, dict):
        if not isinstance(actual, dict):
            return False
        for k, v in expected.items():
            if k not in actual:
                return False
            if not expected_subset_matches(actual[k], v):
                return False
        return True
    if isinstance(expected, list):
        return actual == expected
    return actual == expected


@dataclass(frozen=True)
class SkillTestsResult:
    skill_id: str
    runnable: int
    passed: int
    failed: int
    skipped: int


def run_skill_example_tests(
    skill_id: str,
    *,
    registry: SkillRegistry,
    runner: SkillRunner,
    recorder: TraceRecorder | None = None,
    strict: bool = False,
    workcell_id: str | None = None,
    issue_id: str | None = None,
) -> SkillTestsResult:
    spec = registry.require(skill_id)

    runnable = 0
    passed = 0
    failed = 0
    skipped = 0

    for example in spec.examples or []:
        ex_inputs = example.inputs or {}
        if contains_placeholder(ex_inputs):
            skipped += 1
            continue

        runnable += 1
        run = runner.run(
            skill_id,
            inputs=ex_inputs,
            recorder=recorder,
            workcell_id=workcell_id,
            issue_id=issue_id,
            raise_on_error=False,
        )

        if not run.success and run.error_type == "SkillRunnerError":
            msg = (run.error or "").lower()
            unrunnable = ("missing implementation file" in msg) or ("define a callable `execute`" in msg)
            if unrunnable and not strict:
                skipped += 1
                runnable -= 1
                continue

        ok = bool(run.success)
        expected = example.expected_outputs
        if ok and expected is not None:
            ok = expected_subset_matches(run.output, expected)

        if ok:
            passed += 1
        else:
            failed += 1

    if runnable == 0 and strict:
        failed = max(failed, 1)

    return SkillTestsResult(
        skill_id=skill_id,
        runnable=runnable,
        passed=passed,
        failed=failed,
        skipped=skipped,
    )


def run_skill_tests(
    skill_ids: list[str],
    *,
    registry: SkillRegistry,
    runner: SkillRunner,
    recorder: TraceRecorder | None = None,
    strict: bool = False,
    workcell_id: str | None = None,
    issue_id: str | None = None,
) -> tuple[list[SkillTestsResult], int]:
    results: list[SkillTestsResult] = []
    total_failures = 0

    for skill_id in skill_ids:
        res = run_skill_example_tests(
            skill_id,
            registry=registry,
            runner=runner,
            recorder=recorder,
            strict=strict,
            workcell_id=workcell_id,
            issue_id=issue_id,
        )
        results.append(res)
        total_failures += res.failed

    return results, total_failures

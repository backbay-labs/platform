"""Parity test to keep Python and Rust schedulers aligned on a shared fixture."""

import json
from pathlib import Path

from cyntra.core.scheduler.routing import KernelConfig, SpeculationConfig
from cyntra.core.scheduler import Scheduler, SchedulingSignals
from cyntra.core.state.models import BeadsGraph, Issue


def _load_fixture() -> dict:
    fixture_path = Path(__file__).resolve().parents[1] / "fixtures" / "scheduler_parity.json"
    return json.loads(fixture_path.read_text())


def test_scheduler_parity_fixture() -> None:
    fixture = _load_fixture()
    config_data = fixture["config"]

    config = KernelConfig(
        max_concurrent_workcells=int(config_data["max_concurrent_workcells"]),
        max_concurrent_tokens=int(config_data["max_concurrent_tokens"]),
        speculation=SpeculationConfig(enabled=bool(config_data["speculation_enabled"])),
    )

    issues = [Issue.from_dict(issue) for issue in fixture["issues"]]
    graph = BeadsGraph(issues=issues, deps=[])

    plan = Scheduler(config).schedule(graph, SchedulingSignals.empty())

    expected_ready = set(fixture["expected"]["ready_ids"])
    expected_scheduled = set(fixture["expected"]["scheduled_ids"])
    expected_speculate = set(fixture["expected"]["speculate_ids"])

    assert set(plan.ready_issue_ids) == expected_ready
    assert {i.issue_id for i in plan.scheduled} == expected_scheduled
    assert {i.issue_id for i in plan.scheduled if i.run_mode == "speculate"} == expected_speculate

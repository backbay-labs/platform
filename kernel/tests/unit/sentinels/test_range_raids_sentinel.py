"""Tests for RangeRaidsSentinel."""

from __future__ import annotations

import json
import sys

import pytest

from cyntra.core.providers.registry import discover_providers
from cyntra.core.sentinel.base import SentinelConfig, SentinelSchedule
from cyntra.core.sentinel.range_raids import RangeRaidConfig, RangeRaidsSentinel


@pytest.mark.asyncio
async def test_range_raids_sentinel_runs(tmp_path):
    discover_providers()

    template_path = tmp_path / "range_template.json"
    template_path.write_text(
        json.dumps(
            {
                "schema_version": "1.0",
                "template_id": "range.test",
                "name": "Test Range",
                "version": "1.0.0",
                "environment": {
                    "kind": "corp_net",
                    "runtime": {
                        "backend": "process",
                        "command": [sys.executable, "-c", "print('ok')"],
                    },
                },
                "scenario": {
                    "red_team_mode": "scripted",
                    "attack_events": [
                        {
                            "event_id": "evt_123456",
                            "event_type": "phish",
                            "timestamp": "2026-01-01T00:00:00Z",
                        }
                    ],
                },
                "ground_truth": {"path": "ground_truth.json"},
            },
            indent=2,
        )
    )

    drill_path = tmp_path / "drill_spec.json"
    drill_path.write_text(
        json.dumps(
            {
                "schema_version": "1.0",
                "drill_id": "drill.test",
                "name": "Test Drill",
                "version": "1.0.0",
                "range_template_ref": {},
                "objective": {},
                "scoring": {},
                "outputs": [],
            },
            indent=2,
        )
    )

    raid_config = RangeRaidConfig(
        targets=[
            {
                "name": "Test Range",
                "range_template_path": str(template_path),
                "drill_spec_path": str(drill_path),
                "runtime": {
                    "backend": "process",
                    "command": [sys.executable, "-c", "print('ok')"],
                },
            }
        ],
        runs_dir="runs",
        max_runs_per_cycle=1,
        provider_config={"runtime_backend": "process"},
    )

    sentinel = RangeRaidsSentinel(
        config=SentinelConfig(),
        schedule=SentinelSchedule(interval_seconds=1, run_on_startup=True),
        repo_root=tmp_path,
        raid_config=raid_config,
    )

    await sentinel.execute()

    runs_dir = tmp_path / "runs"
    run_dirs = [p for p in runs_dir.iterdir() if p.is_dir()]
    assert run_dirs
    assert (run_dirs[0] / "receipt.json").exists()

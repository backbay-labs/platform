"""Tests for AttackRangeProvider."""

from __future__ import annotations

import sys

import pytest

from cyntra.core.manifests.schema import create_drill_manifest
from cyntra.core.providers.base import ExecutionContext
from cyntra.core.providers.range import AttackRangeProvider


@pytest.mark.asyncio
async def test_attack_range_provider_writes_artifacts(tmp_path):
    template = {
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
    }

    drill_spec = {
        "schema_version": "1.0",
        "drill_id": "drill.test",
        "name": "Test Drill",
        "version": "1.0.0",
        "range_template_ref": {},
        "objective": {},
        "scoring": {},
        "outputs": [],
    }

    manifest = create_drill_manifest(
        issue_id="raid.test",
        title="Test Raid",
        description="Unit test",
        toolchain="attack_range",
    )
    manifest.provider_hint = "attack_range"

    ctx = ExecutionContext(
        run_id="run_test_range",
        manifest=manifest,
        working_dir=tmp_path,
        metadata={
            "range_template": template,
            "drill_spec": drill_spec,
            "run_dir": str(tmp_path),
            "deterministic": True,
        },
    )

    provider = AttackRangeProvider(config={"runtime_backend": "process"})
    result = await provider.execute(ctx)

    assert result.status == "success"
    for name in (
        "ground_truth.json",
        "detections.json",
        "drill_score.json",
        "scorecard.json",
        "proof.json",
        "range_template.json",
        "drill_spec.json",
        "context.json",
        "manifest.json",
    ):
        assert (tmp_path / name).exists()

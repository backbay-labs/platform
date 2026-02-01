"""Tests for WorkbenchProvider."""

from __future__ import annotations

import sys

import pytest

from cyntra.core.manifests.schema import create_workbench_manifest
from cyntra.core.providers.base import ExecutionContext
from cyntra.core.providers.workbench import WorkbenchProvider


@pytest.mark.asyncio
async def test_workbench_provider_headless_scores(tmp_path):
    challenge_spec = {
        "challenge_id": "ch_test",
        "flags": [{"value": "FLAG{test}"}],
        "metadata": {"timebox_seconds": 600},
    }
    submission = {
        "flags": ["FLAG{test}"],
        "solve_time_seconds": 120,
    }

    manifest = create_workbench_manifest(
        issue_id="workbench.test",
        title="Workbench Test",
        description="Unit test",
    )

    ctx = ExecutionContext(
        run_id="run_workbench_test",
        manifest=manifest,
        working_dir=tmp_path,
        metadata={
            "challenge_spec": challenge_spec,
            "submission": submission,
            "workbench_mode": "headless",
            "runtime": {
                "backend": "process",
                "command": [sys.executable, "-c", "print('ok')"],
            },
            "run_dir": str(tmp_path),
            "deterministic": True,
        },
    )

    provider = WorkbenchProvider(config={"runtime_backend": "process"})
    result = await provider.execute(ctx)

    assert result.status == "success"
    assert (tmp_path / "challenge_spec.json").exists()
    assert (tmp_path / "submission.json").exists()
    assert (tmp_path / "workbench_score.json").exists()
    assert (tmp_path / "proof.json").exists()

"""
Smoke test for KernelGen skills pipeline.

Runs catalog sync -> distill -> benchmark -> policy update using local fixtures.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from cyntra.domain.skills.registry import SkillRegistry
from cyntra.domain.skills.runner import SkillRunner


def test_kernelgen_skill_pipeline_smoke(tmp_path: Path) -> None:
    registry = SkillRegistry(categories=("sleeptime",))
    runner = SkillRunner(registry=registry)

    # Create a local README fixture for catalog sync
    readme_path = tmp_path / "README.md"
    readme_path.write_text(
        "## Section A\n"
        "- [Paper A](https://example.com/a) - First paper\n"
        "- [Tool B](https://example.com/b) - Useful tool\n"
        "\n"
        "## Section B\n"
        "- [Dataset C](https://example.com/c)\n",
        encoding="utf-8",
    )

    output_dir = tmp_path / "kernelgen"
    sync_run = runner.run(
        "sleeptime:kernelgen-catalog-sync",
        inputs={
            "source_url": "https://example.com/kernelgen",
            "readme_url": readme_path.as_uri(),
            "output_dir": str(output_dir),
            "force_refresh": True,
            "max_entries": 10,
            "timeout_seconds": 5,
        },
        raise_on_error=False,
    )
    assert sync_run.success
    sync_out = sync_run.output
    assert isinstance(sync_out, dict)
    assert sync_out.get("updated") is True
    catalog_path = Path(sync_out["catalog_path"])
    markdown_path = Path(sync_out["markdown_path"])
    state_path = Path(sync_out["state_path"])
    assert catalog_path.exists()
    assert markdown_path.exists()
    assert state_path.exists()

    distill_run = runner.run(
        "sleeptime:kernelgen-catalog-distill",
        inputs={
            "catalog_path": str(catalog_path),
            "max_entries": 5,
            "max_sections": 2,
        },
        raise_on_error=False,
    )
    assert distill_run.success
    distill_out = distill_run.output
    assert isinstance(distill_out, dict)
    entries = distill_out.get("entries", [])
    assert entries, "Expected distilled entries"

    # Create a minimal archives fixture for benchmark
    archives_dir = tmp_path / "archives" / "run-1"
    archives_dir.mkdir(parents=True, exist_ok=True)
    proof_path = archives_dir / "proof.json"
    proof_payload = {
        "status": "success",
        "verification": {
            "gates": {
                "gate-a": {"passed": True, "blocking": True},
                "gate-b": {"passed": False, "blocking": False},
            }
        },
        "metadata": {
            "started_at": datetime.now(timezone.utc).isoformat(),
            "duration_ms": 1234,
            "cost_usd": 0.42,
            "tokens_used": 1024,
        },
    }
    proof_path.write_text(json.dumps(proof_payload), encoding="utf-8")

    baseline_path = tmp_path / "state" / "kernelgen_metrics.json"
    bench_run = runner.run(
        "sleeptime:kernelgen-benchmark",
        inputs={
            "archives_dir": str(tmp_path / "archives"),
            "baseline_path": str(baseline_path),
            "max_runs": 5,
            "since_days": 1,
        },
        raise_on_error=False,
    )
    assert bench_run.success
    bench_out = bench_run.output
    assert isinstance(bench_out, dict)
    metrics = bench_out.get("metrics", {})
    assert metrics.get("sample_count") == 1
    assert baseline_path.exists()

    routing_overrides_path = tmp_path / "state" / "routing_overrides.json"
    priority_weights_path = tmp_path / "learned_context" / "priority_weights.json"
    policy_run = runner.run(
        "sleeptime:kernelgen-policy-update",
        inputs={
            "metrics": metrics,
            "routing_overrides_path": str(routing_overrides_path),
            "priority_weights_path": str(priority_weights_path),
            "quality_floor": 0.8,
        },
        raise_on_error=False,
    )
    assert policy_run.success
    policy_out = policy_run.output
    assert isinstance(policy_out, dict)
    assert routing_overrides_path.exists()
    assert priority_weights_path.exists()

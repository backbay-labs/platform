"""Tests for trust pipeline helpers."""

import json
from pathlib import Path

from cyntra.trust.primitives.pipeline import finalize_run_artifacts


def test_finalize_run_artifacts_creates_receipt(tmp_path: Path) -> None:
    run_dir = tmp_path / "run-123"
    run_dir.mkdir()

    (run_dir / "context.json").write_text(
        json.dumps(
            {
                "universe_id": "u1",
                "universe_name": "U1",
                "world_id": "w1",
                "world_name": "W1",
                "toolchain": "codex",
                "git_sha": "a" * 40,
            }
        ),
        encoding="utf-8",
    )
    (run_dir / "manifest.json").write_text("{}", encoding="utf-8")
    (run_dir / "proof.json").write_text(
        json.dumps({"verdict": {"passed": True}}), encoding="utf-8"
    )
    (run_dir / "telemetry.jsonl").write_text(
        json.dumps({"type": "started", "timestamp": "2024-01-01T00:00:00Z", "run_id": "run-123"})
        + "\n",
        encoding="utf-8",
    )

    receipt = finalize_run_artifacts(run_dir)

    assert receipt.version == "2.0.0"
    assert receipt.receipt_id == "run-123"
    assert (run_dir / "receipt.json").exists()
    assert (run_dir / "bundle_manifest.json").exists()
    assert (run_dir / "ledger_root.json").exists()


def test_finalize_run_artifacts_adds_lease_events(tmp_path: Path) -> None:
    run_dir = tmp_path / "run-lease"
    run_dir.mkdir()

    (run_dir / "context.json").write_text(
        json.dumps(
            {
                "universe_id": "u1",
                "world_id": "w1",
                "toolchain": "codex",
                "git_sha": "b" * 40,
            }
        ),
        encoding="utf-8",
    )
    (run_dir / "manifest.json").write_text(
        json.dumps({"metadata": {"lease_hash": "0x" + "ab" * 32}}),
        encoding="utf-8",
    )
    (run_dir / "telemetry.jsonl").write_text(
        json.dumps({"type": "started", "timestamp": "2024-01-01T00:00:00Z", "run_id": "run-lease"})
        + "\n",
        encoding="utf-8",
    )

    receipt = finalize_run_artifacts(run_dir)

    ledger_path = run_dir / "ledger.jsonl"
    assert ledger_path.exists()
    events = [json.loads(line) for line in ledger_path.read_text(encoding="utf-8").splitlines()]
    event_types = {event.get("type") for event in events}
    assert "lease_created" in event_types
    assert "lease_anchored" in event_types
    assert receipt.provenance is not None
    assert receipt.provenance.lease_hash == "0x" + "ab" * 32

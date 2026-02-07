"""Tests for persisting run artifacts into CYNTRA_RUN_DIR."""

from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from cyntra.core.adapters.base import PatchProof
from cyntra.core.scheduler.routing import GatesConfig, KernelConfig, PostExecutionHooksConfig
from cyntra.core.verifier import Verifier


def test_verifier_persists_run_artifacts(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-1"
    workcell_path.mkdir(parents=True, exist_ok=True)

    run_dir = tmp_path / ".cyntra" / "runs" / "wc-1"

    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "run_id": "wc-1",
                "job_type": "code",
                "toolchain": "codex",
                "toolchain_config": {"prompt_genome_id": "genome-1"},
                "issue": {
                    "id": "1",
                    "title": "Test",
                    "tags": ["dk_size:M", "dk_risk:medium", "domain:code"],
                },
            }
        ),
        encoding="utf-8",
    )

    (workcell_path / "telemetry.jsonl").write_text(
        "\n".join(
            [
                json.dumps({"type": "file_read", "timestamp": "t0", "success": True}),
                json.dumps({"type": "bash_command", "timestamp": "t1", "success": True}),
                json.dumps({"type": "file_write", "timestamp": "t2", "success": True}),
            ]
        )
        + "\n",
        encoding="utf-8",
    )

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-1",
        issue_id="1",
        status="success",
        patch={"base_commit": "base", "head_commit": "head"},
        verification={
            "all_passed": False,
            "blocking_failures": ["lint"],
            "gates": {
                "test": {"passed": True},
                "lint": {"passed": False, "failure_summary": "ruff failed"},
            },
        },
        metadata={
            "run_id": "wc-1",
            "run_dir": str(run_dir),
            "toolchain": "codex",
            "started_at": "2026-02-07T00:00:00Z",
            "completed_at": "2026-02-07T00:00:01Z",
            "duration_ms": 1000,
        },
    )

    with patch(
        "cyntra.core.verifier.verifier.subprocess.run",
        return_value=SimpleNamespace(returncode=0, stdout="+++ b/foo.py\n"),
    ):
        verifier._persist_run_artifacts(proof, workcell_path)

    manifest = json.loads((run_dir / "manifest.json").read_text(encoding="utf-8"))
    assert manifest["run_id"] == "wc-1"
    assert manifest["issue_id"] == "1"
    assert manifest["toolchain"] == "codex"
    assert manifest["genome_id"] == "genome-1"
    assert manifest["outcome"] == "failure"  # success status but gates failed
    assert "dk_size:M" in manifest["tags"]

    gates = json.loads((run_dir / "gates.json").read_text(encoding="utf-8"))
    assert gates == {"lint": False, "test": True}

    assert (run_dir / "changes.patch").read_text(encoding="utf-8").strip() == "+++ b/foo.py"

    tools = (run_dir / "tools.jsonl").read_text(encoding="utf-8").splitlines()
    assert any(json.loads(line)["tool"] == "Read" for line in tools)
    assert any(json.loads(line)["tool"] == "Bash" for line in tools)
    assert any(json.loads(line)["tool"] == "Write" for line in tools)

    error_text = (run_dir / "error.txt").read_text(encoding="utf-8")
    assert "Gate failures:" in error_text
    assert "lint: ruff failed" in error_text


def test_verifier_tools_log_falls_back_to_commands_executed(tmp_path: Path) -> None:
    config = KernelConfig(
        repo_root=tmp_path,
        post_execution_hooks=PostExecutionHooksConfig(enabled=False),
        gates=GatesConfig(
            test_command='python -c "import sys; sys.exit(0)"',
            typecheck_command='python -c "import sys; sys.exit(0)"',
            lint_command='python -c "import sys; sys.exit(0)"',
        ),
    )
    verifier = Verifier(config)

    workcell_path = tmp_path / "wc-2"
    workcell_path.mkdir(parents=True, exist_ok=True)

    run_dir = tmp_path / ".cyntra" / "runs" / "wc-2"

    (workcell_path / "manifest.json").write_text(
        json.dumps(
            {
                "run_id": "wc-2",
                "job_type": "code",
                "toolchain": "codex",
                "issue": {"id": "2", "title": "Test 2", "tags": []},
            }
        ),
        encoding="utf-8",
    )

    # Telemetry exists but contains no tool-level events (so tools.jsonl would be empty without fallback).
    (workcell_path / "telemetry.jsonl").write_text(
        "\n".join(
            [
                json.dumps({"type": "started", "timestamp": "t0", "success": True}),
                json.dumps({"type": "prompt_sent", "timestamp": "t1", "success": True}),
                json.dumps({"type": "completed", "timestamp": "t2", "success": True}),
            ]
        )
        + "\n",
        encoding="utf-8",
    )

    proof = PatchProof(
        schema_version="1.0.0",
        workcell_id="wc-2",
        issue_id="2",
        status="partial",
        patch={"base_commit": "base", "head_commit": "head"},
        verification={
            "all_passed": False,
            "blocking_failures": ["test"],
            "gates": {
                "test": {"passed": False, "failure_summary": "pytest failed"},
            },
        },
        metadata={
            "run_id": "wc-2",
            "run_dir": str(run_dir),
            "toolchain": "codex",
            "started_at": "t0",
            "completed_at": "t2",
            "duration_ms": 1000,
        },
        commands_executed=[
            {
                "command": "codex",
                "exit_code": 1,
                "duration_ms": 1000,
            }
        ],
    )

    with patch(
        "cyntra.core.verifier.verifier.subprocess.run",
        return_value=SimpleNamespace(returncode=0, stdout="+++ b/foo.py\n"),
    ):
        verifier._persist_run_artifacts(proof, workcell_path)

    tools = (run_dir / "tools.jsonl").read_text(encoding="utf-8").splitlines()
    assert any(json.loads(line)["tool"] == "codex" for line in tools)

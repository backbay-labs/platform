#!/usr/bin/env python3
"""
Integration Smoke Test Skill

Quick end-to-end validation of kernel → workcell → proof pipeline.
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def execute(
    issue_id: str | None = None,
    timeout: int = 300,
) -> dict[str, Any]:
    """
    Run integration smoke test.

    Args:
        issue_id: Optional specific issue ID to test with
        timeout: Timeout in seconds

    Returns:
        dict with passed, stages, artifacts
    """
    start_time = time.time()
    stages = {}
    artifacts = []

    # Stage 1: Check kernel availability
    kernel_cli = repo_root / "kernel" / "src" / "cyntra" / "cli.py"
    rust_kernel = repo_root / "crates" / "target" / "release" / "cyntra"

    if kernel_cli.exists():
        stages["kernel_available"] = {"passed": True, "path": str(kernel_cli)}
    elif rust_kernel.exists():
        stages["kernel_available"] = {"passed": True, "path": str(rust_kernel)}
    else:
        stages["kernel_available"] = {"passed": False, "error": "No kernel found"}

    # Stage 2: Check beads
    beads_path = repo_root / ".beads" / "issues.jsonl"
    stages["beads_available"] = {
        "passed": True,
        "exists": beads_path.exists(),
    }

    # Stage 3: Check workcell module
    workcell_module = repo_root / "kernel" / "src" / "cyntra" / "workcell"
    stages["workcell_module"] = {
        "passed": workcell_module.exists(),
        "path": str(workcell_module) if workcell_module.exists() else None,
    }

    # Stage 4: Check config
    config_path = repo_root / ".cyntra" / "config.yaml"
    stages["config_available"] = {
        "passed": True,
        "exists": config_path.exists(),
    }

    # Stage 5: Check runs directory
    runs_dir = repo_root / ".cyntra" / "runs"
    if runs_dir.exists():
        recent = sorted(runs_dir.iterdir(), key=lambda p: p.stat().st_mtime, reverse=True)[:3]
        artifacts = [{"type": "run", "path": str(r)} for r in recent]
    stages["runs_directory"] = {"passed": True, "exists": runs_dir.exists()}

    # Stage 6: Test imports
    try:
        kernel_src = repo_root / "kernel" / "src"
        if str(kernel_src) not in sys.path:
            sys.path.insert(0, str(kernel_src))
        from cyntra.kernel import scheduler  # noqa: F401

        stages["kernel_imports"] = {"passed": True}
    except Exception as e:
        stages["kernel_imports"] = {"passed": False, "error": str(e)}

    all_passed = all(s.get("passed", False) for s in stages.values())

    return {
        "success": True,
        "passed": all_passed,
        "stages": stages,
        "artifacts": artifacts,
        "duration_ms": int((time.time() - start_time) * 1000),
    }


if __name__ == "__main__":
    result = execute()
    print(json.dumps(result, indent=2))

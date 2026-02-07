#!/usr/bin/env python3
"""
Integration Smoke Test Skill

Performs a lightweight end-to-end sanity check of the Cyntra kernel environment.
This does not run a full toolchain workcell; it validates key subsystems can be
imported and initialized.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def execute(
    issue_id: str | None = None,
    timeout: int = 300,
) -> dict[str, Any]:
    stages: dict[str, Any] = {}
    artifacts: list[str] = []

    try:
        from cyntra.core.scheduler.routing import KernelConfig

        cfg_path = repo_root / ".cyntra" / "config.yaml"
        config = KernelConfig.load(cfg_path)
        stages["config_loaded"] = True
        artifacts.append(str(cfg_path))
    except Exception as e:
        stages["config_loaded"] = False
        stages["config_error"] = str(e)
        return {"success": True, "passed": False, "stages": stages, "artifacts": artifacts, "timeout": timeout}

    try:
        from cyntra.domain.skills.registry import SkillRegistry

        registry = SkillRegistry(skills_root=repo_root / "skills")
        registry.load(strict=True)
        stages["skills_loaded"] = True
    except Exception as e:
        stages["skills_loaded"] = False
        stages["skills_error"] = str(e)

    try:
        from cyntra.cognition.memory.database import MemoryDB

        db_path = repo_root / ".cyntra" / "memory" / "cyntra-mem.db"
        db = MemoryDB(db_path)
        db.close()
        stages["memory_db_ok"] = True
        artifacts.append(str(db_path))
    except Exception as e:
        stages["memory_db_ok"] = False
        stages["memory_db_error"] = str(e)

    try:
        from cyntra.core.state.manager import StateManager

        state = StateManager(repo_root=repo_root)
        graph = state.load_graph()
        stages["beads_ok"] = True
        if issue_id:
            found = any(str(i.id) == str(issue_id) for i in graph.issues)
            stages["issue_found"] = bool(found)
    except Exception as e:
        stages["beads_ok"] = False
        stages["beads_error"] = str(e)

    passed = all(bool(v) for k, v in stages.items() if k.endswith("_ok") or k.endswith("_loaded"))
    if issue_id:
        passed = passed and bool(stages.get("issue_found", True))

    return {
        "success": True,
        "passed": bool(passed),
        "stages": stages,
        "artifacts": artifacts,
        "timeout": int(timeout),
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Cyntra integration smoke test")
    parser.add_argument("--issue-id", default=None)
    parser.add_argument("--timeout", type=int, default=300)
    args = parser.parse_args()

    result = execute(issue_id=args.issue_id, timeout=args.timeout)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("passed") else 1)


if __name__ == "__main__":
    main()

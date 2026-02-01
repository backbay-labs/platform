#!/usr/bin/env python3
"""
PSN Skill Canary Skill

Run skill example tests and persist traces to MemoryDB.
"""

from __future__ import annotations

import importlib.util
import json
import sqlite3
import sys
import time
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]

DEFAULT_BACKBONE = [
    "development:analyze-diff",
    "development:explain-failure",
    "sleeptime:history-ingester",
    "sleeptime:pattern-distiller",
    "sleeptime:trap-detector",
    "sleeptime:memory-block-writer",
    "sleeptime:psn-backlog-builder",
]


def _load_execute_callable(skill_id: str) -> Any:
    """Load a skill implementation module and return its execute() callable.

    Canonical skill execution in Cyntra is via the YAML registry + SkillRunner.
    This canary uses the same loader logic to avoid drifting paths.
    """
    from cyntra.domain.skills.registry import SkillRegistry
    from cyntra.domain.skills.runner import SkillRunner

    registry = SkillRegistry()
    registry.load(strict=True)
    spec = registry.get(skill_id)
    if spec is None:
        return None

    runner = SkillRunner(registry=registry)
    # We re-use the runner's module loader by resolving impl path and importing it.
    yaml_path = registry.yaml_path_for(skill_id)
    if yaml_path is None:
        return None
    impl_path = (yaml_path.parent / spec.implementation.path).resolve()
    if not impl_path.exists() and impl_path.suffix == ".py" and "-" in impl_path.name:
        alt = impl_path.with_name(impl_path.name.replace("-", "_"))
        if alt.exists():
            impl_path = alt
    if not impl_path.exists():
        return None

    try:
        module_name = f"psn_canary_{skill_id.replace(':','_').replace('-','_')}"
        spec_mod = importlib.util.spec_from_file_location(module_name, impl_path)
        if spec_mod is None or spec_mod.loader is None:
            return None
        module = importlib.util.module_from_spec(spec_mod)
        sys.modules[module.__name__] = module
        spec_mod.loader.exec_module(module)
        execute = getattr(module, "execute", None)
        if execute is None or not callable(execute):
            return None
        return execute
    except Exception:
        return None


def _run_skill_smoke(skill_id: str) -> dict:
    """Run a minimal smoke test for a skill.

    For now we avoid running potentially expensive/side-effecting skills.
    We only verify that the execute() callable can be imported.
    """
    start = time.time()
    execute = _load_execute_callable(skill_id)
    if execute is None:
        return {
            "skill_id": skill_id,
            "success": False,
            "error": "Implementation not found or execute() missing",
            "duration_ms": int((time.time() - start) * 1000),
        }
    return {
        "skill_id": skill_id,
        "success": True,
        "error": None,
        "duration_ms": int((time.time() - start) * 1000),
    }


def _persist_trace(db_path: Path, trace: dict, session_id: str):
    """Persist invocation trace to MemoryDB."""
    db_path.parent.mkdir(parents=True, exist_ok=True)

    conn = sqlite3.connect(str(db_path))
    cursor = conn.cursor()

    # Create table if not exists
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS invocation_traces (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT,
            skill_id TEXT,
            success INTEGER,
            error TEXT,
            duration_ms INTEGER,
            timestamp TEXT
        )
    """)

    cursor.execute(
        """
        INSERT INTO invocation_traces (session_id, skill_id, success, error, duration_ms, timestamp)
        VALUES (?, ?, ?, ?, ?, ?)
        """,
        (
            session_id,
            trace["skill_id"],
            1 if trace["success"] else 0,
            trace.get("error"),
            trace.get("duration_ms", 0),
            datetime.now(UTC).isoformat(),
        ),
    )

    conn.commit()
    conn.close()


def execute(
    min_interval_hours: int = 24,
    backbone_skill_ids: list[str] | None = None,
    include_non_backbone: bool = False,
    max_non_backbone_skills: int = 0,
    exclude_skill_ids: list[str] | None = None,
    memory_db_path: str = ".cyntra/memory/cyntra-mem.db",
) -> dict[str, Any]:
    """
    Run skill canary tests.

    Args:
        min_interval_hours: Min hours between runs (0 = always)
        backbone_skill_ids: Skill IDs for backbone testing
        include_non_backbone: Also test non-backbone skills
        max_non_backbone_skills: Cap on non-backbone tests
        exclude_skill_ids: Skills to never test
        memory_db_path: Path to MemoryDB

    Returns:
        dict with success, backbone_results, failures_total, traces_ingested
    """
    backbone = backbone_skill_ids or DEFAULT_BACKBONE
    exclude = set(exclude_skill_ids or ["development:visual-qa"])

    db_path = Path(memory_db_path)
    if not db_path.is_absolute():
        db_path = repo_root / db_path

    session_id = f"canary_{datetime.now().strftime('%Y%m%d_%H%M%S')}"
    run_id = session_id

    backbone_results = []
    non_backbone_results = []
    traces_ingested = 0
    failures_total = 0

    # Test backbone skills
    for skill_id in backbone:
        if skill_id in exclude:
            continue

        result = _run_skill_smoke(skill_id)
        backbone_results.append(result)

        if not result["success"]:
            failures_total += 1

        _persist_trace(db_path, result, session_id)
        traces_ingested += 1

    return {
        "success": True,
        "skipped": False,
        "run_id": run_id,
        "session_id": session_id,
        "backbone_results": backbone_results,
        "non_backbone_results": non_backbone_results,
        "failures_total": failures_total,
        "traces_ingested": traces_ingested,
        "synthetic_failures": 0,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--min-interval-hours", type=int, default=0)
    parser.add_argument("--include-non-backbone", action="store_true")
    args = parser.parse_args()
    result = execute(
        min_interval_hours=args.min_interval_hours,
        include_non_backbone=args.include_non_backbone,
    )
    print(json.dumps(result, indent=2))

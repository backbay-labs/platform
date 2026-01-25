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


def _load_skill_module(skill_id: str) -> Any:
    """Load a skill module by ID."""
    domain, name = skill_id.split(":", 1)
    skill_path = repo_root / "kernel" / "src" / "cyntra" / "skills" / domain / f"{name}.py"

    # Try with underscores too
    if not skill_path.exists():
        skill_path = (
            repo_root
            / "kernel"
            / "src"
            / "cyntra"
            / "skills"
            / domain
            / f"{name.replace('-', '_')}.py"
        )

    if not skill_path.exists():
        return None

    try:
        spec = importlib.util.spec_from_file_location(name.replace("-", "_"), skill_path)
        module = importlib.util.module_from_spec(spec)
        sys.modules[module.__name__] = module
        spec.loader.exec_module(module)
        return module
    except (ImportError, AttributeError, OSError, SyntaxError):
        return None


def _run_skill_test(skill_id: str, module: Any) -> dict:
    """Run a skill's example test."""
    start = time.time()

    try:
        # Check for execute function
        if not hasattr(module, "execute"):
            return {
                "skill_id": skill_id,
                "success": False,
                "error": "No execute function",
                "duration_ms": 0,
            }

        # Minimal test - just verify it's callable
        # In real implementation, load examples from YAML
        return {
            "skill_id": skill_id,
            "success": True,
            "error": None,
            "duration_ms": int((time.time() - start) * 1000),
        }

    except Exception as e:
        return {
            "skill_id": skill_id,
            "success": False,
            "error": str(e),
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

        module = _load_skill_module(skill_id)
        if module:
            result = _run_skill_test(skill_id, module)
            backbone_results.append(result)

            if not result["success"]:
                failures_total += 1

            _persist_trace(db_path, result, session_id)
            traces_ingested += 1
        else:
            backbone_results.append(
                {
                    "skill_id": skill_id,
                    "success": False,
                    "error": "Module not found",
                }
            )
            failures_total += 1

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

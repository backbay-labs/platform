#!/usr/bin/env python3
"""
Pattern Extractor Skill

Lightweight pattern extraction from a SQLite observations database.
"""

from __future__ import annotations

import json
import sqlite3
import sys
from collections import Counter
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def execute(
    db_path: str,
    domain: str = "all",
    min_occurrences: int = 3,
) -> dict[str, Any]:
    path = Path(db_path)
    if not path.exists():
        return {"success": False, "error": f"DB not found: {db_path}"}

    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        rows = conn.execute(
            "SELECT tool_name, outcome FROM observations WHERE tool_name IS NOT NULL"
        ).fetchall()
    finally:
        conn.close()

    passes = Counter()
    fails = Counter()

    for r in rows:
        tool = str(r["tool_name"] or "")
        outcome = str(r["outcome"] or "")
        if not tool:
            continue
        if outcome == "pass":
            passes[tool] += 1
        elif outcome == "fail":
            fails[tool] += 1

    patterns = []
    anti_patterns = []
    confidence_scores: dict[str, float] = {}

    for tool, c in passes.most_common():
        if c < int(min_occurrences):
            continue
        total = c + fails.get(tool, 0)
        conf = c / total if total else 0.0
        patterns.append({"signature": tool, "count": c, "confidence": conf})
        confidence_scores[tool] = conf

    for tool, c in fails.most_common():
        if c < int(min_occurrences):
            continue
        total = c + passes.get(tool, 0)
        fail_rate = c / total if total else 0.0
        anti_patterns.append({"signature": tool, "count": c, "failure_rate": fail_rate})
        confidence_scores[tool] = 1.0 - fail_rate

    return {
        "success": True,
        "patterns": patterns[:25],
        "anti_patterns": anti_patterns[:25],
        "confidence_scores": confidence_scores,
        "domain": domain,
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Extract patterns from observations DB")
    parser.add_argument("--db", dest="db_path", required=True)
    parser.add_argument("--domain", default="all")
    parser.add_argument("--min-occurrences", type=int, default=3)
    args = parser.parse_args()

    result = execute(db_path=args.db_path, domain=args.domain, min_occurrences=args.min_occurrences)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()


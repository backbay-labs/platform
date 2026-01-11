#!/usr/bin/env python3
"""
Transition Probability Estimator Skill

Compute a sparse transition probability matrix P(s2 | s1) from a transitions DB
using Laplace smoothing.
"""

from __future__ import annotations

import json
import sqlite3
import sys
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def execute(
    db_path: str,
    domain: str | None = None,
    smoothing_alpha: float = 1.0,
) -> dict[str, Any]:
    path = Path(db_path)
    if not path.exists():
        return {"success": False, "error": f"DB not found: {db_path}"}

    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    try:
        query = "SELECT s1_hash, s2_hash, COUNT(*) AS c FROM transitions"
        params: list[Any] = []
        if domain:
            query += " WHERE domain = ?"
            params.append(domain)
        query += " GROUP BY s1_hash, s2_hash"
        rows = conn.execute(query, params).fetchall()
    finally:
        conn.close()

    alpha = float(smoothing_alpha)

    outgoing: dict[str, dict[str, int]] = {}
    states: set[str] = set()
    edge_count = 0

    for r in rows:
        s1 = str(r["s1_hash"])
        s2 = str(r["s2_hash"])
        c = int(r["c"] or 0)
        if not s1 or not s2:
            continue
        outgoing.setdefault(s1, {})
        outgoing[s1][s2] = outgoing[s1].get(s2, 0) + c
        states.add(s1)
        states.add(s2)
        edge_count += 1

    matrix: dict[str, dict[str, float]] = {}
    for s1, dests in outgoing.items():
        total = sum(dests.values())
        k = max(1, len(dests))
        denom = total + alpha * k
        matrix[s1] = {s2: (c + alpha) / denom for s2, c in dests.items()}

    return {
        "success": True,
        "transition_matrix": matrix,
        "edge_count": edge_count,
        "state_count": len(states),
        "domain": domain,
        "smoothing_alpha": alpha,
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Estimate transition probabilities")
    parser.add_argument("db_path")
    parser.add_argument("--domain", default=None)
    parser.add_argument("--alpha", type=float, default=1.0)
    args = parser.parse_args()
    result = execute(db_path=args.db_path, domain=args.domain, smoothing_alpha=args.alpha)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()


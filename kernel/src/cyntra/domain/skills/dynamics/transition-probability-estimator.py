#!/usr/bin/env python3
"""
Transition Probability Estimator Skill

Compute P(g|f) from DB counts with Laplace smoothing.
Estimates transition probabilities for dynamics model.
"""

from __future__ import annotations

import json
import sqlite3
from collections import defaultdict
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def execute(
    db_path: str,
    domain: str | None = None,
    smoothing_alpha: float = 1.0,
) -> dict[str, Any]:
    """
    Compute transition probabilities from dynamics DB.

    Args:
        db_path: Path to dynamics SQLite database
        domain: Optional domain filter
        smoothing_alpha: Laplace smoothing parameter

    Returns:
        dict with transition_matrix, edge_count, state_count
    """
    path = Path(db_path)
    if not path.is_absolute():
        path = repo_root / path

    if not path.exists():
        return {"success": False, "error": f"Database not found: {db_path}"}

    try:
        conn = sqlite3.connect(str(path))
        cursor = conn.cursor()

        # Query transitions table
        if domain:
            cursor.execute(
                """
                SELECT from_state, to_state, COUNT(*) as count
                FROM transitions
                WHERE domain = ?
                GROUP BY from_state, to_state
                """,
                (domain,),
            )
        else:
            cursor.execute(
                """
                SELECT from_state, to_state, COUNT(*) as count
                FROM transitions
                GROUP BY from_state, to_state
                """
            )

        rows = cursor.fetchall()
        conn.close()

        if not rows:
            return {
                "success": True,
                "transition_matrix": {},
                "edge_count": 0,
                "state_count": 0,
            }

        # Build count matrix
        counts = defaultdict(lambda: defaultdict(int))
        states = set()

        for from_state, to_state, count in rows:
            counts[from_state][to_state] = count
            states.add(from_state)
            states.add(to_state)

        # Compute probabilities with Laplace smoothing
        num_states = len(states)
        transition_matrix = {}

        for from_state in counts:
            total = sum(counts[from_state].values()) + smoothing_alpha * num_states
            transition_matrix[from_state] = {}

            for to_state in states:
                count = counts[from_state].get(to_state, 0)
                prob = (count + smoothing_alpha) / total
                if prob > smoothing_alpha / total:  # Only store non-trivial probs
                    transition_matrix[from_state][to_state] = round(prob, 6)

        return {
            "success": True,
            "transition_matrix": transition_matrix,
            "edge_count": len(rows),
            "state_count": num_states,
            "smoothing_alpha": smoothing_alpha,
        }

    except sqlite3.Error as e:
        return {"success": False, "error": f"Database error: {e}"}
    except Exception as e:
        return {"success": False, "error": str(e)}


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("db_path")
    parser.add_argument("--domain")
    parser.add_argument("--smoothing-alpha", type=float, default=1.0)
    args = parser.parse_args()
    result = execute(args.db_path, args.domain, args.smoothing_alpha)
    print(json.dumps(result, indent=2))

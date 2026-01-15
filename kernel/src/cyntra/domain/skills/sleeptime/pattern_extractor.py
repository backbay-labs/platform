#!/usr/bin/env python3
"""
Pattern Extractor Skill

Lightweight pattern extraction from observations database.
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def execute(
    db_path: str,
    domain: str = "all",
    min_occurrences: int = 3,
) -> dict[str, Any]:
    """
    Extract patterns from observations database.

    Args:
        db_path: Path to observations database
        domain: Domain filter (code, fab_asset, fab_world, all)
        min_occurrences: Minimum occurrences to qualify as pattern

    Returns:
        dict with patterns, anti_patterns, confidence_scores
    """
    path = Path(db_path)
    if not path.is_absolute():
        path = repo_root / path

    if not path.exists():
        return {"success": False, "error": f"Database not found: {db_path}"}

    try:
        conn = sqlite3.connect(str(path))
        cursor = conn.cursor()

        # Query observations
        if domain == "all":
            cursor.execute(
                """
                SELECT tool_chain, outcome, domain, COUNT(*) as count
                FROM observations
                GROUP BY tool_chain, outcome, domain
                HAVING count >= ?
                """,
                (min_occurrences,),
            )
        else:
            cursor.execute(
                """
                SELECT tool_chain, outcome, domain, COUNT(*) as count
                FROM observations
                WHERE domain = ?
                GROUP BY tool_chain, outcome, domain
                HAVING count >= ?
                """,
                (domain, min_occurrences),
            )

        rows = cursor.fetchall()
        conn.close()

        patterns = []
        anti_patterns = []
        confidence_scores = {}

        for tool_chain, outcome, dom, count in rows:
            pattern_id = f"pattern_{len(patterns) + len(anti_patterns):03d}"

            # Calculate confidence based on count
            confidence = min(0.95, 0.5 + (count - min_occurrences) * 0.05)

            pattern_data = {
                "id": pattern_id,
                "tool_chain": tool_chain,
                "domain": dom,
                "occurrences": count,
                "confidence": round(confidence, 2),
            }

            if outcome == "success":
                patterns.append(pattern_data)
            else:
                anti_patterns.append(pattern_data)

            confidence_scores[pattern_id] = round(confidence, 2)

        return {
            "success": True,
            "patterns": patterns,
            "anti_patterns": anti_patterns,
            "confidence_scores": confidence_scores,
        }

    except sqlite3.Error as e:
        return {"success": False, "error": f"Database error: {e}"}
    except Exception as e:
        return {"success": False, "error": str(e)}


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--db-path", required=True)
    parser.add_argument("--domain", default="all")
    parser.add_argument("--min-occurrences", type=int, default=3)
    args = parser.parse_args()
    result = execute(args.db_path, args.domain, args.min_occurrences)
    print(json.dumps(result, indent=2))

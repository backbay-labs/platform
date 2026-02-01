#!/usr/bin/env python3
"""
Priority Rebalancer Skill

Heuristic recommender that proposes routing/priority adjustments based on
pattern statistics.
"""

from __future__ import annotations

import json
import sys
from typing import Any

from pathlib import Path

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def execute(
    patterns: dict[str, Any],
    current_config: dict[str, Any] | None = None,
    adjustment_strength: float = 0.3,
    min_evidence: int = 5,
) -> dict[str, Any]:
    current_config = dict(current_config or {})
    adjustment_strength = float(adjustment_strength)
    min_evidence = int(min_evidence)

    pat_list = patterns.get("patterns") if isinstance(patterns.get("patterns"), list) else []
    anti_list = patterns.get("anti_patterns") if isinstance(patterns.get("anti_patterns"), list) else []

    exploitation_candidates: list[dict[str, Any]] = []
    exploration_suggestions: list[dict[str, Any]] = []
    recommended_adjustments: list[dict[str, Any]] = []

    for p in pat_list:
        if not isinstance(p, dict):
            continue
        freq = int(p.get("frequency") or 0)
        conf = float(p.get("confidence") or 0.0)
        if freq >= min_evidence and conf >= 0.8:
            exploitation_candidates.append(
                {
                    "pattern_id": p.get("pattern_id"),
                    "signature": p.get("signature"),
                    "frequency": freq,
                    "confidence": conf,
                }
            )

    for p in anti_list:
        if not isinstance(p, dict):
            continue
        freq = int(p.get("frequency") or 0)
        fail_rate = float(p.get("failure_rate") or 0.0)
        if freq >= min_evidence and fail_rate >= 0.7:
            exploration_suggestions.append(
                {
                    "signature": p.get("signature"),
                    "frequency": freq,
                    "failure_rate": fail_rate,
                    "suggestion": "Increase exploration (temperature/parallelism) for this regime",
                }
            )

    if exploration_suggestions and adjustment_strength >= 0.2:
        recommended_adjustments.append(
            {
                "target": "speculation.default_parallelism",
                "current_value": current_config.get("speculation", {}).get("default_parallelism"),
                "recommended_value": None,
                "evidence": [s.get("signature") for s in exploration_suggestions[:3]],
                "confidence": 0.5,
                "rationale": "Anti-patterns suggest system is getting stuck; try more parallel exploration",
            }
        )

    return {
        "success": True,
        "recommended_adjustments": recommended_adjustments,
        "exploration_suggestions": exploration_suggestions[:10],
        "exploitation_candidates": exploitation_candidates[:10],
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Recommend priority/routing adjustments")
    parser.add_argument("--patterns", required=True, help="JSON object from pattern-distiller")
    args = parser.parse_args()
    try:
        patterns = json.loads(args.patterns)
    except Exception:
        patterns = {}
    result = execute(patterns=patterns)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()


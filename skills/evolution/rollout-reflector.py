#!/usr/bin/env python3
"""
Rollout Reflector Skill

Lightweight reflector that clusters failures from rollout.json artifacts and
emits candidate prompt/config patch suggestions.
"""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def _load_json(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    return data if isinstance(data, dict) else None


def execute(
    rollout_paths: list[str],
    genome_id: str,
    reflection_depth: str = "medium",
) -> dict[str, Any]:
    paths = [Path(p) for p in rollout_paths if isinstance(p, str) and p.strip()]
    rollouts: list[dict[str, Any]] = []
    for p in paths:
        data = _load_json(p)
        if data is None:
            continue
        data["_path"] = str(p)
        rollouts.append(data)

    failure_signatures: list[str] = []
    for r in rollouts:
        ver = r.get("verification") if isinstance(r.get("verification"), dict) else {}
        blocking = ver.get("blocking_failures")
        if isinstance(blocking, list) and blocking:
            failure_signatures.extend(str(b) for b in blocking)
            continue
        outcome = r.get("outcome") or r.get("status") or ""
        if isinstance(outcome, str) and outcome and outcome != "success":
            failure_signatures.append(outcome)

    counter = Counter(failure_signatures)
    failure_patterns = [{"signature": k, "count": v} for k, v in counter.most_common(10)]

    patches: list[dict[str, Any]] = []
    for sig, count in counter.most_common(5):
        suggestion = "Add a verify step before finishing"
        if "lint" in sig:
            suggestion = "Add ruff/format step before final patch"
        elif "typecheck" in sig or "mypy" in sig:
            suggestion = "Add type-checking fix pass before running tests"
        elif "test" in sig or "pytest" in sig:
            suggestion = "Run targeted tests earlier and fix failures incrementally"

        patches.append(
            {
                "target": f"genome:{genome_id}",
                "change": {"hint": suggestion},
                "evidence": {"failure_signature": sig, "count": count},
                "confidence": 0.2 if reflection_depth == "quick" else 0.35,
                "rationale": f"Observed {count} rollouts with '{sig}'",
            }
        )

    recommendations = {
        "next": [
            "Prioritize fixing the most frequent failure signature",
            "Add/strengthen skill examples to prevent regressions",
        ],
        "reflection_depth": reflection_depth,
    }

    return {
        "success": True,
        "patches": patches,
        "failure_patterns": failure_patterns,
        "recommendations": recommendations,
        "rollouts_loaded": len(rollouts),
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Reflect on failed rollouts")
    parser.add_argument("--genome-id", required=True)
    parser.add_argument("--depth", default="medium")
    parser.add_argument("rollout_paths", nargs="+")
    args = parser.parse_args()

    result = execute(
        rollout_paths=args.rollout_paths,
        genome_id=args.genome_id,
        reflection_depth=args.depth,
    )
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()


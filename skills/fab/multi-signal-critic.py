#!/usr/bin/env python3
"""
Multi-Signal Critic Skill

Aggregate multiple critic reports into a single overall score and pass/fail.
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


def _load_json(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    return data if isinstance(data, dict) else None


def _extract_score(report: dict[str, Any]) -> float | None:
    scores = report.get("scores") if isinstance(report.get("scores"), dict) else None
    if isinstance(scores, dict) and "overall" in scores:
        try:
            return float(scores.get("overall"))
        except Exception:
            return None
    for key in ("overall_score", "score"):
        if key in report:
            try:
                return float(report.get(key))
            except Exception:
                return None
    return None


def execute(
    critic_reports: list[str],
    weights: dict[str, Any] | None = None,
    thresholds: dict[str, Any] | None = None,
) -> dict[str, Any]:
    weights = dict(weights or {})
    thresholds = dict(thresholds or {})

    breakdown: dict[str, Any] = {}
    weighted_sum = 0.0
    weight_total = 0.0
    failures: list[str] = []

    for p in critic_reports:
        path = Path(p)
        name = path.stem
        report = _load_json(path) or {}
        score = _extract_score(report)
        if score is None:
            score = 0.0
            failures.append(f"{name}:missing_score")

        try:
            w = float(weights.get(name, 1.0))
        except Exception:
            w = 1.0

        weighted_sum += w * float(score)
        weight_total += w

        thresh = thresholds.get(name)
        passed = True
        if thresh is not None:
            try:
                passed = float(score) >= float(thresh)
            except Exception:
                passed = True
        if not passed:
            failures.append(f"{name}:below_threshold")

        breakdown[name] = {"score": float(score), "weight": w, "threshold": thresh, "passed": passed}

    overall_score = (weighted_sum / weight_total) if weight_total > 0 else 0.0
    overall_threshold = thresholds.get("overall")
    overall_passed = True
    if overall_threshold is not None:
        try:
            overall_passed = overall_score >= float(overall_threshold)
        except Exception:
            overall_passed = True

    passed = overall_passed and not any(not b.get("passed") for b in breakdown.values())

    recommendations: list[str] = []
    if not passed:
        for name, b in breakdown.items():
            if not b.get("passed"):
                recommendations.append(f"Improve critic '{name}' score ({b.get('score')})")
        if not overall_passed:
            recommendations.append(f"Overall score below threshold ({overall_score:.3f})")

    return {
        "success": True,
        "overall_score": overall_score,
        "passed": passed,
        "breakdown": breakdown,
        "recommendations": recommendations,
    }


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Aggregate critic reports")
    parser.add_argument("critic_reports", nargs="+")
    args = parser.parse_args()

    result = execute(critic_reports=args.critic_reports)
    print(json.dumps(result, indent=2))
    sys.exit(0 if result.get("passed") else 1)


if __name__ == "__main__":
    main()


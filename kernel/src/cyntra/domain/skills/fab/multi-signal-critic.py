#!/usr/bin/env python3
"""
Multi-Signal Critic Skill

Aggregate multiple critic scores into weighted overall score.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]

DEFAULT_WEIGHTS = {
    "realism_critic": 0.3,
    "geometry_critic": 0.25,
    "texture_critic": 0.2,
    "category_critic": 0.15,
    "godot_integration": 0.1,
}

DEFAULT_THRESHOLDS = {
    "realism_critic": 0.6,
    "geometry_critic": 0.7,
    "texture_critic": 0.6,
    "category_critic": 0.5,
    "godot_integration": 0.8,
}


def _load_critic_report(path: Path) -> dict[str, Any] | None:
    """Load a critic report JSON."""
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text())
    except Exception:
        return None


def _generate_recommendations(breakdown: dict, thresholds: dict) -> list[str]:
    """Generate improvement recommendations."""
    recs = []

    for critic, data in breakdown.items():
        if data["score"] < thresholds.get(critic, 0.5):
            if critic == "realism_critic":
                recs.append("Improve material PBR values and lighting setup")
            elif critic == "geometry_critic":
                recs.append("Clean mesh topology and check for non-manifold edges")
            elif critic == "texture_critic":
                recs.append("Increase texture resolution and check UV mapping")
            elif critic == "category_critic":
                recs.append("Ensure asset matches expected category characteristics")
            elif critic == "godot_integration":
                recs.append("Add required markers (SPAWN_PLAYER, COLLIDER_) to scene")

    return recs


def execute(
    critic_reports: list[str],
    weights: dict[str, float] | None = None,
    thresholds: dict[str, float] | None = None,
) -> dict[str, Any]:
    """
    Aggregate critic scores.

    Args:
        critic_reports: Paths to individual critic report JSONs
        weights: Per-critic weights for aggregation
        thresholds: Pass/fail thresholds per critic

    Returns:
        dict with overall_score, passed, breakdown, recommendations
    """
    if not critic_reports:
        return {"success": False, "error": "No critic reports provided"}

    weights = weights or DEFAULT_WEIGHTS
    thresholds = thresholds or DEFAULT_THRESHOLDS

    breakdown = {}
    weighted_sum = 0.0
    total_weight = 0.0

    for report_path in critic_reports:
        path = Path(report_path)
        if not path.is_absolute():
            path = repo_root / path

        report = _load_critic_report(path)
        if not report:
            continue

        critic_name = report.get("critic", path.stem)
        score = report.get("score", 0.0)
        weight = weights.get(critic_name, 0.1)

        breakdown[critic_name] = {
            "score": score,
            "weight": weight,
            "weighted_score": score * weight,
            "threshold": thresholds.get(critic_name, 0.5),
            "passed": score >= thresholds.get(critic_name, 0.5),
        }

        weighted_sum += score * weight
        total_weight += weight

    if total_weight == 0:
        return {"success": False, "error": "No valid critic reports loaded"}

    overall_score = weighted_sum / total_weight
    all_passed = all(d["passed"] for d in breakdown.values())

    recommendations = _generate_recommendations(breakdown, thresholds)

    return {
        "success": True,
        "overall_score": round(overall_score, 3),
        "passed": all_passed,
        "breakdown": breakdown,
        "recommendations": recommendations,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--critic-reports", nargs="+", required=True)
    parser.add_argument("--weights-json", default=None)
    args = parser.parse_args()

    weights = None
    if args.weights_json:
        weights = json.loads(args.weights_json)

    result = execute(args.critic_reports, weights)
    print(json.dumps(result, indent=2))

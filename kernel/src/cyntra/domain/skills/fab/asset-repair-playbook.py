#!/usr/bin/env python3
"""
Asset Repair Playbook Skill

Given gate failures, generate targeted fix instructions.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]

# Repair strategies for common failures
REPAIR_STRATEGIES = {
    "geometry_critic": {
        "non_manifold": "Run Blender mesh cleanup: Mesh > Clean Up > Make Manifold",
        "high_poly": "Apply decimation modifier with ratio 0.5",
        "missing_uvs": "Generate UV map: UV > Smart UV Project",
    },
    "texture_critic": {
        "missing_textures": "Bake textures or apply default material",
        "low_resolution": "Upscale textures to minimum 1024x1024",
        "incorrect_format": "Convert textures to PNG or JPG",
    },
    "realism_critic": {
        "low_score": "Improve lighting and material PBR values",
        "artifacts": "Check normals orientation and smooth shading",
    },
    "godot_integration": {
        "missing_colliders": "Add collision shapes with COLLIDER_ prefix",
        "missing_spawn": "Add spawn point with SPAWN_PLAYER marker",
        "budget_exceeded": "Reduce polygon count or texture sizes",
    },
}


def _generate_steps(failures: list[dict]) -> list[dict[str, Any]]:
    """Generate repair steps from failures."""
    steps = []

    for failure in failures:
        critic = failure.get("critic", "unknown")
        issue = failure.get("issue", "")
        severity = failure.get("severity", 0.5)

        strategy_map = REPAIR_STRATEGIES.get(critic, {})
        instruction = None

        for key, fix in strategy_map.items():
            if key in issue.lower():
                instruction = fix
                break

        if not instruction:
            instruction = f"Review {critic} output and address: {issue}"

        steps.append(
            {
                "step": len(steps) + 1,
                "critic": critic,
                "issue": issue,
                "instruction": instruction,
                "severity": severity,
                "estimated_time_minutes": int(10 + severity * 20),
            }
        )

    # Sort by severity
    steps.sort(key=lambda s: s["severity"], reverse=True)

    # Renumber
    for i, step in enumerate(steps):
        step["step"] = i + 1

    return steps


def execute(
    verdict_path: str,
    asset_path: str,
    max_iterations: int = 3,
) -> dict[str, Any]:
    """
    Generate repair playbook from gate verdict.

    Args:
        verdict_path: Path to gate verdict JSON
        asset_path: Path to failing asset
        max_iterations: Maximum repair iterations

    Returns:
        dict with playbook, priority_failures, estimated_iterations
    """
    verdict = Path(verdict_path)

    if not verdict.exists():
        return {"success": False, "error": f"Verdict not found: {verdict_path}"}

    try:
        verdict_data = json.loads(verdict.read_text())
    except Exception as e:
        return {"success": False, "error": f"Invalid verdict JSON: {e}"}

    # Extract failures
    failures = []
    critic_reports = verdict_data.get("critic_reports", {})

    for critic, report in critic_reports.items():
        if not report.get("passed", True):
            for issue in report.get("issues", []):
                failures.append(
                    {
                        "critic": critic,
                        "issue": issue.get("message", str(issue)),
                        "severity": issue.get("severity", 0.5),
                    }
                )

    if not failures:
        return {
            "success": True,
            "playbook": [],
            "priority_failures": [],
            "estimated_iterations": 0,
            "message": "No failures found in verdict",
        }

    # Generate playbook
    playbook = _generate_steps(failures)

    # Estimate iterations
    total_severity = sum(f["severity"] for f in failures)
    estimated_iterations = min(max_iterations, max(1, int(total_severity / 2)))

    return {
        "success": True,
        "playbook": playbook,
        "priority_failures": [
            {"critic": f["critic"], "issue": f["issue"], "severity": f["severity"]}
            for f in sorted(failures, key=lambda x: x["severity"], reverse=True)[:5]
        ],
        "estimated_iterations": estimated_iterations,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--verdict-path", required=True)
    parser.add_argument("--asset-path", required=True)
    parser.add_argument("--max-iterations", type=int, default=3)
    args = parser.parse_args()
    result = execute(args.verdict_path, args.asset_path, args.max_iterations)
    print(json.dumps(result, indent=2))

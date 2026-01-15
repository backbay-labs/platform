#!/usr/bin/env python3
"""
Rollout Reflector Skill

Analyze failed trajectories, propose prompt patches with rationale.
Reflection-based prompt improvement from failures.
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _analyze_rollout(rollout_path: Path) -> dict[str, Any]:
    """Analyze a single rollout for failure patterns."""
    try:
        rollout = json.loads(rollout_path.read_text())

        analysis = {
            "path": str(rollout_path),
            "success": rollout.get("success", False),
            "error": rollout.get("error"),
            "tool_calls": [],
            "failure_point": None,
        }

        # Extract tool call sequence
        trajectory = rollout.get("trajectory", [])
        for step in trajectory:
            if "tool" in step:
                analysis["tool_calls"].append(step["tool"])
            if step.get("error"):
                analysis["failure_point"] = {
                    "step": len(analysis["tool_calls"]),
                    "tool": step.get("tool"),
                    "error": step["error"],
                }

        return analysis

    except Exception as e:
        return {"path": str(rollout_path), "error": str(e)}


def _identify_patterns(analyses: list[dict]) -> list[dict[str, Any]]:
    """Identify common failure patterns across rollouts."""
    patterns = []

    # Count error types
    error_types = Counter()
    failure_tools = Counter()

    for a in analyses:
        if a.get("error"):
            error_types[a["error"][:50]] += 1
        if a.get("failure_point"):
            failure_tools[a["failure_point"].get("tool", "unknown")] += 1

    # Convert to patterns
    for error, count in error_types.most_common(5):
        patterns.append(
            {
                "type": "error_pattern",
                "description": error,
                "frequency": count,
            }
        )

    for tool, count in failure_tools.most_common(3):
        patterns.append(
            {
                "type": "tool_failure",
                "tool": tool,
                "frequency": count,
            }
        )

    return patterns


def _generate_patches(
    patterns: list[dict],
    genome_id: str,
    depth: str,
) -> list[dict[str, Any]]:
    """Generate prompt patches based on failure patterns."""
    patches = []

    for pattern in patterns:
        if pattern["type"] == "error_pattern":
            patches.append(
                {
                    "target": "system_prompt",
                    "operation": "append",
                    "content": f"Avoid: {pattern['description']}",
                    "rationale": f"Pattern occurred {pattern['frequency']} times",
                    "confidence": min(0.9, 0.3 + pattern["frequency"] * 0.1),
                }
            )
        elif pattern["type"] == "tool_failure":
            patches.append(
                {
                    "target": "tool_guidance",
                    "operation": "add_warning",
                    "tool": pattern["tool"],
                    "content": f"Exercise caution with {pattern['tool']} - high failure rate",
                    "rationale": f"Tool failed {pattern['frequency']} times",
                    "confidence": min(0.8, 0.2 + pattern["frequency"] * 0.1),
                }
            )

    # Sort by confidence
    patches.sort(key=lambda p: p["confidence"], reverse=True)

    # Limit based on depth
    max_patches = {"quick": 2, "medium": 5, "deep": 10}.get(depth, 5)
    return patches[:max_patches]


def execute(
    rollout_paths: list[str],
    genome_id: str,
    reflection_depth: str = "medium",
) -> dict[str, Any]:
    """
    Analyze failed rollouts and propose prompt patches.

    Args:
        rollout_paths: Paths to failed rollout.json files
        genome_id: Genome that produced these rollouts
        reflection_depth: Depth of analysis (quick, medium, deep)

    Returns:
        dict with patches, failure_patterns, recommendations
    """
    if not rollout_paths:
        return {
            "success": False,
            "error": "No rollout paths provided",
        }

    # Analyze each rollout
    analyses = []
    for rp in rollout_paths:
        path = Path(rp)
        if not path.is_absolute():
            path = repo_root / path
        if path.exists():
            analyses.append(_analyze_rollout(path))
        else:
            analyses.append({"path": rp, "error": "File not found"})

    # Identify patterns
    failure_patterns = _identify_patterns(analyses)

    # Generate patches
    patches = _generate_patches(failure_patterns, genome_id, reflection_depth)

    # Generate recommendations
    recommendations = {
        "genome_id": genome_id,
        "analyzed_rollouts": len(analyses),
        "failed_rollouts": sum(1 for a in analyses if not a.get("success", True)),
        "suggested_actions": [],
    }

    if len(failure_patterns) > 3:
        recommendations["suggested_actions"].append(
            "Consider major prompt restructuring - multiple failure modes detected"
        )

    if any(p["type"] == "tool_failure" for p in failure_patterns):
        recommendations["suggested_actions"].append(
            "Add explicit tool usage guidelines to system prompt"
        )

    return {
        "success": True,
        "patches": patches,
        "failure_patterns": failure_patterns,
        "recommendations": recommendations,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--rollout-paths", nargs="+", required=True)
    parser.add_argument("--genome-id", required=True)
    parser.add_argument("--depth", default="medium", choices=["quick", "medium", "deep"])
    args = parser.parse_args()
    result = execute(args.rollout_paths, args.genome_id, args.depth)
    print(json.dumps(result, indent=2))

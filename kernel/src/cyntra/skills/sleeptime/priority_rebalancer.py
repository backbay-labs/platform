#!/usr/bin/env python3
"""
Priority Rebalancer Skill

Adjust exploration priorities based on accumulated evidence.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[5]


def _compute_adjustments(
    patterns: dict,
    current_config: dict,
    strength: float,
    min_evidence: int,
) -> list[dict]:
    """Compute recommended adjustments from patterns."""
    adjustments = []

    pattern_list = patterns.get("patterns", [])
    anti_patterns = patterns.get("anti_patterns", [])

    # Analyze toolchain success rates
    toolchain_success = {}
    for p in pattern_list:
        chain = p.get("tool_chain", "")
        if chain:
            toolchain_success[chain] = toolchain_success.get(chain, 0) + p.get("occurrences", 0)

    # Recommend based on patterns
    if len(pattern_list) >= min_evidence:
        # Find most successful patterns
        best_patterns = sorted(pattern_list, key=lambda x: x.get("occurrences", 0), reverse=True)

        for p in best_patterns[:3]:
            if p.get("occurrences", 0) >= min_evidence:
                adjustments.append(
                    {
                        "target": "routing.preferred_chain",
                        "current_value": current_config.get("preferred_chain", "unknown"),
                        "recommended_value": p.get("tool_chain"),
                        "evidence": [p.get("id")],
                        "confidence": p.get("confidence", 0.5),
                        "rationale": f"Pattern shows {p.get('occurrences')} successful occurrences",
                    }
                )

    # Recommendations from anti-patterns
    for ap in anti_patterns[:3]:
        if ap.get("occurrences", 0) >= min_evidence:
            adjustments.append(
                {
                    "target": "routing.avoid_chain",
                    "current_value": None,
                    "recommended_value": ap.get("tool_chain"),
                    "evidence": [ap.get("id")],
                    "confidence": ap.get("confidence", 0.5),
                    "rationale": f"Anti-pattern shows {ap.get('occurrences')} failures",
                }
            )

    return adjustments


def execute(
    patterns: dict[str, Any],
    current_config: dict[str, Any] | None = None,
    adjustment_strength: float = 0.3,
    min_evidence: int = 5,
) -> dict[str, Any]:
    """
    Generate priority adjustment recommendations.

    Args:
        patterns: Output from pattern-distiller/extractor
        current_config: Current routing/priority config
        adjustment_strength: How aggressively to adjust (0-1)
        min_evidence: Minimum pattern occurrences before adjusting

    Returns:
        dict with recommended_adjustments, exploration_suggestions, exploitation_candidates
    """
    current_config = current_config or {}

    adjustments = _compute_adjustments(patterns, current_config, adjustment_strength, min_evidence)

    # Identify areas needing more exploration
    exploration_suggestions = []
    pattern_list = patterns.get("patterns", [])

    domains_seen = {p.get("domain") for p in pattern_list if p.get("domain")}
    all_domains = {"code", "fab_asset", "fab_world"}
    missing_domains = all_domains - domains_seen

    for domain in missing_domains:
        exploration_suggestions.append(
            {
                "domain": domain,
                "reason": "No patterns observed - needs exploration",
                "suggested_action": f"Run more {domain} tasks to gather data",
            }
        )

    # Find exploitation candidates
    exploitation_candidates = []
    high_confidence = [p for p in pattern_list if p.get("confidence", 0) >= 0.8]

    for p in sorted(high_confidence, key=lambda x: x.get("occurrences", 0), reverse=True)[:5]:
        exploitation_candidates.append(
            {
                "pattern_id": p.get("id"),
                "tool_chain": p.get("tool_chain"),
                "confidence": p.get("confidence"),
                "occurrences": p.get("occurrences"),
            }
        )

    return {
        "success": True,
        "recommended_adjustments": adjustments,
        "exploration_suggestions": exploration_suggestions,
        "exploitation_candidates": exploitation_candidates,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--patterns-json", required=True)
    parser.add_argument("--config-json", default="{}")
    parser.add_argument("--adjustment-strength", type=float, default=0.3)
    parser.add_argument("--min-evidence", type=int, default=5)
    args = parser.parse_args()
    patterns = json.loads(args.patterns_json)
    config = json.loads(args.config_json)
    result = execute(patterns, config, args.adjustment_strength, args.min_evidence)
    print(json.dumps(result, indent=2))

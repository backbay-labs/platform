#!/usr/bin/env python3
"""
Dynamics Reporter Skill

Generate comprehensive dynamics analysis including:
- Potential function V(state) estimates
- Action metrics and trap detection
- Detailed balance verification
- Exploration parameter recommendations
"""

from __future__ import annotations

import json
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

repo_root = Path(__file__).resolve().parents[2]
kernel_src = repo_root / "kernel" / "src"
if kernel_src.exists():
    sys.path.insert(0, str(kernel_src))


def execute(
    dynamics_db_path: str,
    window_days: int = 30,
    smoothing_alpha: float = 1.0,
    output_path: str | None = None,
) -> dict[str, Any]:
    """
    Generate dynamics report with potential, action, and balance analysis.
    """
    try:
        from cyntra.dynamics.action import compute_action_summary
        from cyntra.dynamics.balance import (
            compute_equilibrium_score,
            identify_non_equilibrium_drives,
            verify_detailed_balance,
        )
        from cyntra.dynamics.potential import estimate_potential
        from cyntra.dynamics.transition_db import TransitionDB

        db_path = Path(dynamics_db_path)
        if not db_path.exists():
            return {"success": False, "error": f"Database not found: {dynamics_db_path}"}

        db = TransitionDB(db_path)
        try:
            states = db.load_states()
            counts = db.transition_counts()

            state_ids = set(states.keys())
            for c in counts:
                state_ids.add(c.get("from_state"))
                state_ids.add(c.get("to_state"))
            state_ids.discard(None)

            potentials, stderr, fit_info = estimate_potential(
                counts=counts,
                state_ids=state_ids,
                alpha=float(smoothing_alpha),
            )

            action_summary = compute_action_summary(
                counts=counts,
                potentials=potentials,
                state_meta=states,
                action_low=0.1,
                delta_v_low=0.05,
                min_outgoing=3,
            )

            balance_result = verify_detailed_balance(
                counts=counts,
                potentials=potentials,
                beta=1.0,
                alpha=float(smoothing_alpha),
                chi2_threshold=3.0,
            )
            equilibrium_score = compute_equilibrium_score(balance_result)
            non_eq_drives = identify_non_equilibrium_drives(balance_result.violations)

            traps_detected = action_summary.get("traps", [])
            recommendations = _generate_recommendations(
                action_summary=action_summary,
                balance_result=balance_result,
                traps=traps_detected,
            )

            report = {
                "schema_version": "cyntra.dynamics_report.v1",
                "generated_at": datetime.now(UTC).isoformat(),
                "window_days": int(window_days),
                "statistics": {
                    "total_states": len(state_ids),
                    "total_transitions": sum(int(c.get("count", 0) or 0) for c in counts),
                    "reversible_edges": balance_result.summary.get("reversible_edges", 0),
                },
                "potentials": {
                    "by_state": potentials,
                    "stderr": stderr,
                    "fit_info": fit_info,
                },
                "action": {
                    "global_action_rate": action_summary.get("global_action_rate", 0.0),
                    "by_domain": action_summary.get("by_domain", {}),
                },
                "balance": {
                    "chi2": balance_result.chi2,
                    "ndf": balance_result.ndf,
                    "chi2_per_ndf": balance_result.chi2_per_ndf,
                    "passed": balance_result.passed,
                    "equilibrium_score": equilibrium_score,
                    "top_violations": [v.to_dict() for v in balance_result.violations[:5]],
                    "non_equilibrium_drives": non_eq_drives[:5],
                },
                "traps_detected": traps_detected,
                "controller_recommendations": recommendations,
            }

            report_path = None
            if output_path:
                report_path = Path(output_path)
                report_path.parent.mkdir(parents=True, exist_ok=True)
                report_path.write_text(json.dumps(report, indent=2))

            return {
                "success": True,
                "report_path": str(report_path) if report_path else None,
                "traps_detected": traps_detected,
                "controller_recommendations": recommendations,
                "window_days": int(window_days),
            }
        finally:
            db.close()
    except Exception as e:
        return {"success": False, "error": f"Failed to generate dynamics report: {e}"}


def _generate_recommendations(
    action_summary: dict[str, Any],
    balance_result: Any,
    traps: list[dict[str, Any]],
) -> dict[str, Any]:
    recommendations: dict[str, Any] = {"global": {}, "by_domain": {}}

    global_action = float(action_summary.get("global_action_rate", 0.0) or 0.0)
    if global_action < 0.1:
        recommendations["global"]["temperature"] = "increase"
        recommendations["global"]["reason"] = "Low action rate indicates insufficient exploration"
    elif global_action > 0.5:
        recommendations["global"]["temperature"] = "decrease"
        recommendations["global"]["reason"] = "High action rate may indicate too much randomness"
    else:
        recommendations["global"]["temperature"] = "maintain"
        recommendations["global"]["reason"] = "Action rate in healthy range"

    if getattr(balance_result, "passed", True) is False:
        recommendations["global"]["balance_warning"] = True
        recommendations["global"]["balance_advice"] = (
            f"χ²/ndf={getattr(balance_result, 'chi2_per_ndf', 0):.2f} exceeds threshold"
        )

    if traps:
        recommendations["global"]["traps_detected"] = len(traps)

    by_domain = action_summary.get("by_domain", {}) if isinstance(action_summary.get("by_domain", {}), dict) else {}
    for domain, rate in by_domain.items():
        try:
            rate_f = float(rate)
        except Exception:
            rate_f = 0.0
        if rate_f < 0.1:
            recommendations["by_domain"][domain] = {
                "temperature": "increase",
                "parallelism": "increase",
                "reason": f"Low action rate ({rate_f:.3f})",
            }
        elif rate_f > 0.5:
            recommendations["by_domain"][domain] = {
                "temperature": "decrease",
                "reason": f"High action rate ({rate_f:.3f})",
            }
        else:
            recommendations["by_domain"][domain] = {
                "temperature": "maintain",
                "reason": f"Healthy action rate ({rate_f:.3f})",
            }

    return recommendations


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser(description="Generate dynamics report")
    parser.add_argument("db_path", help="Path to dynamics SQLite database")
    parser.add_argument("--window-days", type=int, default=30)
    parser.add_argument("--smoothing-alpha", type=float, default=1.0)
    parser.add_argument("--output", default=None)
    parser.add_argument("--json", action="store_true")
    args = parser.parse_args()

    result = execute(
        dynamics_db_path=args.db_path,
        window_days=args.window_days,
        smoothing_alpha=args.smoothing_alpha,
        output_path=args.output,
    )
    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print("success" if result.get("success") else "failed")
    sys.exit(0 if result.get("success") else 1)


if __name__ == "__main__":
    main()


#!/usr/bin/env python3
"""
KernelGen Policy Update

Generates routing/priority overrides based on quality/speed/cost metrics.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _clamp(value: float, lo: float = -1.0, hi: float = 1.0) -> float:
    return max(lo, min(hi, value))


def execute(
    metrics: dict[str, Any],
    routing_overrides_path: str = ".cyntra/state/routing_overrides.json",
    priority_weights_path: str = ".cyntra/learned_context/priority_weights.json",
    quality_floor: float = 0.8,
    speed_target_ms: int = 900_000,
    cost_target_usd: float = 1.0,
    bias_scale: float = 12.0,
    priority_tag: str = "kernelgen",
) -> dict[str, Any]:
    quality_score = metrics.get("quality_score")
    avg_duration_ms = metrics.get("avg_duration_ms")
    avg_cost_usd = metrics.get("avg_cost_usd")

    toolchain_bias = {
        "claude": 0.0,
        "codex": 0.0,
        "crush": 0.0,
        "opencode": 0.0,
        "youtu-agent": 0.0,
    }

    reasons: list[str] = []

    if isinstance(quality_score, (int, float)) and quality_score < quality_floor:
        toolchain_bias["claude"] += 0.35
        toolchain_bias["codex"] += 0.15
        toolchain_bias["opencode"] -= 0.2
        toolchain_bias["crush"] -= 0.1
        reasons.append("quality_floor_guard")

    if isinstance(avg_duration_ms, (int, float)) and avg_duration_ms > speed_target_ms:
        toolchain_bias["crush"] += 0.2
        toolchain_bias["opencode"] += 0.2
        toolchain_bias["claude"] -= 0.1
        reasons.append("speed_target_exceeded")

    if isinstance(avg_cost_usd, (int, float)) and avg_cost_usd > cost_target_usd:
        toolchain_bias["opencode"] += 0.2
        toolchain_bias["crush"] += 0.1
        toolchain_bias["claude"] -= 0.1
        toolchain_bias["codex"] -= 0.1
        reasons.append("cost_target_exceeded")

    for key, value in toolchain_bias.items():
        toolchain_bias[key] = _clamp(value)

    overrides = {
        "updated_at": _now_iso(),
        "source": "kernelgen-policy-update",
        "quality_score": quality_score,
        "avg_duration_ms": avg_duration_ms,
        "avg_cost_usd": avg_cost_usd,
        "quality_floor": quality_floor,
        "bias_scale": bias_scale,
        "toolchain_bias": toolchain_bias,
        "tag_bias": {
            priority_tag: toolchain_bias,
        },
        "reasons": reasons,
    }

    overrides_path = Path(routing_overrides_path)
    overrides_path.parent.mkdir(parents=True, exist_ok=True)
    overrides_path.write_text(json.dumps(overrides, indent=2), encoding="utf-8")

    # Update priority weights (merge with existing)
    priority_path = Path(priority_weights_path)
    priority_path.parent.mkdir(parents=True, exist_ok=True)
    priority_weights: dict[str, Any] = {}
    if priority_path.exists():
        try:
            priority_weights = json.loads(priority_path.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            priority_weights = {}

    if isinstance(quality_score, (int, float)):
        if quality_score >= quality_floor:
            priority_weights[priority_tag] = -1.0
        else:
            priority_weights[priority_tag] = 1.0

    priority_path.write_text(json.dumps(priority_weights, indent=2), encoding="utf-8")

    return {
        "success": True,
        "routing_overrides_path": str(overrides_path),
        "priority_weights_path": str(priority_path),
        "toolchain_bias": toolchain_bias,
        "reasons": reasons,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Update KernelGen policy outputs")
    parser.add_argument("--metrics-json", required=True, help="Metrics JSON blob")
    parser.add_argument("--routing-overrides-path", default=".cyntra/state/routing_overrides.json")
    parser.add_argument("--priority-weights-path", default=".cyntra/learned_context/priority_weights.json")
    parser.add_argument("--quality-floor", type=float, default=0.8)
    parser.add_argument("--speed-target-ms", type=int, default=900_000)
    parser.add_argument("--cost-target-usd", type=float, default=1.0)
    parser.add_argument("--bias-scale", type=float, default=12.0)
    parser.add_argument("--priority-tag", default="kernelgen")
    args = parser.parse_args()

    metrics = json.loads(args.metrics_json)
    result = execute(
        metrics=metrics,
        routing_overrides_path=args.routing_overrides_path,
        priority_weights_path=args.priority_weights_path,
        quality_floor=args.quality_floor,
        speed_target_ms=args.speed_target_ms,
        cost_target_usd=args.cost_target_usd,
        bias_scale=args.bias_scale,
        priority_tag=args.priority_tag,
    )
    print(json.dumps(result, indent=2))

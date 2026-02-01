#!/usr/bin/env python3
"""
KernelGen Benchmark

Aggregates proof.json metrics to track quality, speed, and cost.
Writes metrics to a baseline file and flags regressions.
"""
from __future__ import annotations

import json
import statistics
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_json(path: Path) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8"))


def _collect_proofs(archives_dir: Path, since_days: int | None) -> list[dict[str, Any]]:
    proofs: list[dict[str, Any]] = []
    cutoff = None
    if since_days is not None:
        cutoff = datetime.now(timezone.utc) - timedelta(days=since_days)

    for proof_path in archives_dir.rglob("proof.json"):
        try:
            proof = _load_json(proof_path)
        except (json.JSONDecodeError, OSError):
            continue

        meta = proof.get("metadata", {})
        started_at = meta.get("started_at")
        if cutoff and started_at:
            try:
                started = datetime.fromisoformat(started_at.replace("Z", "+00:00"))
                if started < cutoff:
                    continue
            except ValueError:
                pass

        proofs.append(proof)

    return proofs


def _gate_pass_rate(gates: dict[str, Any]) -> float | None:
    if not gates:
        return None

    blocking = [g for g in gates.values() if isinstance(g, dict) and g.get("blocking", True)]
    target = blocking if blocking else list(gates.values())
    total = len(target)
    if total == 0:
        return None

    passed = sum(1 for g in target if isinstance(g, dict) and g.get("passed") is True)
    return passed / total


def _mean(values: list[float]) -> float | None:
    if not values:
        return None
    return statistics.mean(values)


def execute(
    archives_dir: str = ".cyntra/archives",
    baseline_path: str = ".cyntra/state/kernelgen_metrics.json",
    max_runs: int = 50,
    since_days: int | None = 30,
    quality_drop_threshold: float = 0.05,
    speed_regression_ratio: float = 0.2,
    cost_regression_ratio: float = 0.2,
) -> dict[str, Any]:
    archive_root = Path(archives_dir)
    if not archive_root.exists():
        return {"success": False, "error": f"Archives dir not found: {archives_dir}"}

    proofs = _collect_proofs(archive_root, since_days)
    if max_runs and len(proofs) > max_runs:
        proofs = proofs[:max_runs]

    pass_rates: list[float] = []
    durations: list[float] = []
    costs: list[float] = []
    tokens: list[float] = []
    successes = 0

    for proof in proofs:
        status = proof.get("status")
        if status == "success":
            successes += 1
        gates = proof.get("verification", {}).get("gates", {})
        rate = _gate_pass_rate(gates)
        if rate is not None:
            pass_rates.append(rate)

        meta = proof.get("metadata", {})
        duration_ms = meta.get("duration_ms")
        if isinstance(duration_ms, (int, float)):
            durations.append(float(duration_ms))
        cost_usd = meta.get("cost_usd")
        if isinstance(cost_usd, (int, float)):
            costs.append(float(cost_usd))
        tokens_used = meta.get("tokens_used")
        if isinstance(tokens_used, (int, float)):
            tokens.append(float(tokens_used))

    quality_score = _mean(pass_rates)
    avg_duration_ms = _mean(durations)
    avg_cost_usd = _mean(costs)
    avg_tokens = _mean(tokens)
    success_rate = successes / len(proofs) if proofs else None

    metrics = {
        "generated_at": _now_iso(),
        "sample_count": len(proofs),
        "quality_score": quality_score,
        "success_rate": success_rate,
        "avg_duration_ms": avg_duration_ms,
        "avg_cost_usd": avg_cost_usd,
        "avg_tokens": avg_tokens,
    }

    baseline_file = Path(baseline_path)
    baseline_file.parent.mkdir(parents=True, exist_ok=True)
    previous: dict[str, Any] | None = None
    if baseline_file.exists():
        try:
            baseline_data = _load_json(baseline_file)
            previous = baseline_data.get("current_metrics") or baseline_data.get("metrics")
        except (json.JSONDecodeError, OSError):
            previous = None

    regression = False
    regression_reasons: list[str] = []

    if previous:
        prev_quality = previous.get("quality_score")
        if quality_score is not None and isinstance(prev_quality, (int, float)):
            if quality_score < prev_quality - quality_drop_threshold:
                regression = True
                regression_reasons.append("quality_drop")

        prev_duration = previous.get("avg_duration_ms")
        if avg_duration_ms is not None and isinstance(prev_duration, (int, float)):
            if avg_duration_ms > prev_duration * (1 + speed_regression_ratio):
                regression = True
                regression_reasons.append("speed_regression")

        prev_cost = previous.get("avg_cost_usd")
        if avg_cost_usd is not None and isinstance(prev_cost, (int, float)):
            if avg_cost_usd > prev_cost * (1 + cost_regression_ratio):
                regression = True
                regression_reasons.append("cost_regression")

    baseline_payload = {
        "updated_at": _now_iso(),
        "previous_metrics": previous,
        "current_metrics": metrics,
    }
    baseline_file.write_text(json.dumps(baseline_payload, indent=2), encoding="utf-8")

    return {
        "success": True,
        "metrics": metrics,
        "regression": regression,
        "regression_reasons": regression_reasons,
        "baseline_path": str(baseline_file),
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser(description="Benchmark KernelGen metrics")
    parser.add_argument("--archives-dir", default=".cyntra/archives")
    parser.add_argument("--baseline-path", default=".cyntra/state/kernelgen_metrics.json")
    parser.add_argument("--max-runs", type=int, default=50)
    parser.add_argument("--since-days", type=int, default=30)
    parser.add_argument("--quality-drop-threshold", type=float, default=0.05)
    parser.add_argument("--speed-regression-ratio", type=float, default=0.2)
    parser.add_argument("--cost-regression-ratio", type=float, default=0.2)
    args = parser.parse_args()

    result = execute(
        archives_dir=args.archives_dir,
        baseline_path=args.baseline_path,
        max_runs=args.max_runs,
        since_days=args.since_days,
        quality_drop_threshold=args.quality_drop_threshold,
        speed_regression_ratio=args.speed_regression_ratio,
        cost_regression_ratio=args.cost_regression_ratio,
    )
    print(json.dumps(result, indent=2))

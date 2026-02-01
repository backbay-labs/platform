#!/usr/bin/env python3
"""Prototype Agent Practice for Youtu-Agent configs based on run logs."""

from __future__ import annotations

import argparse
import json
from datetime import datetime
from pathlib import Path
from typing import Any


def _load_proofs(runs_dir: Path) -> list[tuple[dict[str, Any], Path]]:
    proofs: list[tuple[dict[str, Any], Path]] = []
    for proof_path in runs_dir.rglob("proof.json"):
        try:
            data = json.loads(proof_path.read_text())
        except Exception:
            continue
        proofs.append((data, proof_path))
    return proofs


def _config_key(metadata: dict[str, Any]) -> str:
    if not isinstance(metadata, dict):
        return "unknown"
    for key in ("agent_config_name", "agent_config_path", "agent_root"):
        value = metadata.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()
    model = metadata.get("model")
    if isinstance(model, str) and model.strip():
        return f"model:{model.strip()}"
    return "unknown"


def _load_json(path: Path) -> dict[str, Any] | None:
    try:
        data = json.loads(path.read_text())
    except Exception:
        return None
    return data if isinstance(data, dict) else None


def _extract_run_dir(metadata: dict[str, Any]) -> Path | None:
    run_dir = metadata.get("run_dir")
    if isinstance(run_dir, str) and run_dir.strip():
        return Path(run_dir)
    return None


def _policy_snapshot_present(metadata: dict[str, Any], run_dir: Path | None) -> bool:
    policy = metadata.get("security_policy")
    if isinstance(policy, dict) and policy:
        return True
    if run_dir:
        policy_path = run_dir / "security_policy.json"
        if policy_path.exists():
            data = _load_json(policy_path)
            return isinstance(data, dict) and bool(data)
    return False


def _ledger_root_source(metadata: dict[str, Any], run_dir: Path | None) -> str | None:
    source = metadata.get("ledger_root_source")
    if isinstance(source, str) and source.strip():
        return source.strip()
    if run_dir:
        ledger_path = run_dir / "ledger_root.json"
        if ledger_path.exists():
            data = _load_json(ledger_path)
            if isinstance(data, dict):
                value = data.get("source")
                if isinstance(value, str) and value.strip():
                    return value.strip()
    return None


def _violation_count(metadata: dict[str, Any]) -> int:
    for key in ("aegis_violation_count", "ledger_root_violation_count"):
        value = metadata.get(key)
        if isinstance(value, (int, float)):
            return int(value)
    return 0


def _extract_toolchain_config(metadata: dict[str, Any]) -> dict[str, Any]:
    config: dict[str, Any] = {}
    if isinstance(metadata.get("agent_config_name"), str):
        config["config_name"] = metadata.get("agent_config_name")
    if isinstance(metadata.get("agent_config_path"), str):
        config["config_path"] = metadata.get("agent_config_path")
    if isinstance(metadata.get("agent_root"), str):
        config["agent_root"] = metadata.get("agent_root")
    if isinstance(metadata.get("model"), str):
        config["model"] = metadata.get("model")
    if metadata.get("mcp_servers") is not None:
        config["mcp_servers"] = metadata.get("mcp_servers")
    return config


def main() -> int:
    parser = argparse.ArgumentParser(description="Youtu-Agent practice prototype")
    parser.add_argument("--runs-dir", default=".cyntra/runs", help="Runs directory")
    parser.add_argument("--toolchain", default="youtu-agent", help="Toolchain name")
    parser.add_argument("--min-pass-rate", type=float, default=0.6)
    parser.add_argument("--min-samples", type=int, default=3)
    parser.add_argument("--min-policy-rate", type=float, default=0.8)
    parser.add_argument("--min-ledger-rate", type=float, default=0.8)
    parser.add_argument("--max-violation-rate", type=float, default=0.05)
    parser.add_argument(
        "--output",
        default=".cyntra/agent_practice/youtu_agent_practice.json",
        help="Output JSON path",
    )
    parser.add_argument(
        "--routing-output",
        default=".cyntra/agent_practice/youtu_agent_routing.json",
        help="Routing output JSON path",
    )
    args = parser.parse_args()

    runs_dir = Path(args.runs_dir)
    proofs = _load_proofs(runs_dir)

    stats: dict[str, dict[str, Any]] = {}
    for proof, proof_path in proofs:
        metadata = proof.get("metadata") if isinstance(proof, dict) else {}
        if not isinstance(metadata, dict):
            continue
        if metadata.get("toolchain") != args.toolchain:
            continue

        key = _config_key(metadata)
        verification = proof.get("verification") if isinstance(proof, dict) else {}
        passed = bool(isinstance(verification, dict) and verification.get("all_passed"))
        run_dir = _extract_run_dir(metadata)
        policy_snapshot = _policy_snapshot_present(metadata, run_dir)
        ledger_source = _ledger_root_source(metadata, run_dir)
        violations = _violation_count(metadata)

        entry = stats.setdefault(
            key,
            {
                "config_key": key,
                "runs": 0,
                "passed": 0,
                "policy_snapshots": 0,
                "ledger_roots": 0,
                "violations": 0,
                "toolchain_config": {},
                "samples": [],
            },
        )
        entry["runs"] += 1
        entry["passed"] += 1 if passed else 0
        entry["policy_snapshots"] += 1 if policy_snapshot else 0
        entry["ledger_roots"] += 1 if ledger_source else 0
        entry["violations"] += violations
        entry["toolchain_config"] = _extract_toolchain_config(metadata)
        entry["samples"].append(
            {
                "path": str(proof_path),
                "passed": passed,
                "policy_snapshot": policy_snapshot,
                "ledger_root_source": ledger_source,
                "violation_count": violations,
            }
        )

    summaries = []
    promoted = []
    routing_candidates = []
    for key, entry in stats.items():
        runs = entry["runs"]
        passed = entry["passed"]
        pass_rate = passed / runs if runs else 0.0
        policy_rate = entry["policy_snapshots"] / runs if runs else 0.0
        ledger_rate = entry["ledger_roots"] / runs if runs else 0.0
        violation_rate = entry["violations"] / runs if runs else 0.0
        proof_completeness = (policy_rate + ledger_rate) / 2 if runs else 0.0
        promote = (
            runs >= args.min_samples
            and pass_rate >= args.min_pass_rate
            and policy_rate >= args.min_policy_rate
            and ledger_rate >= args.min_ledger_rate
            and violation_rate <= args.max_violation_rate
        )
        summary = {
            "config_key": key,
            "runs": runs,
            "passed": passed,
            "pass_rate": pass_rate,
            "policy_rate": policy_rate,
            "ledger_rate": ledger_rate,
            "violation_rate": violation_rate,
            "proof_completeness": proof_completeness,
            "promote": promote,
        }
        summaries.append(summary)
        if promote:
            promoted.append(summary)
            routing_candidates.append(
                {
                    "config_key": key,
                    "toolchain_config": entry.get("toolchain_config", {}),
                    "score": (pass_rate + policy_rate + ledger_rate) / 3 - violation_rate,
                }
            )

    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(
            {
                "toolchain": args.toolchain,
                "min_pass_rate": args.min_pass_rate,
                "min_samples": args.min_samples,
                "min_policy_rate": args.min_policy_rate,
                "min_ledger_rate": args.min_ledger_rate,
                "max_violation_rate": args.max_violation_rate,
                "summaries": summaries,
                "promoted": promoted,
            },
            indent=2,
        )
    )

    print(f"Wrote practice summary to {output_path}")

    routing_payload = {
        "schema_version": "cyntra.agent_practice.routing.v1",
        "toolchain": args.toolchain,
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "criteria": {
            "min_pass_rate": args.min_pass_rate,
            "min_samples": args.min_samples,
            "min_policy_rate": args.min_policy_rate,
            "min_ledger_rate": args.min_ledger_rate,
            "max_violation_rate": args.max_violation_rate,
        },
        "promoted": routing_candidates,
        "recommended": None,
    }
    if routing_candidates:
        routing_candidates.sort(key=lambda item: item.get("score", 0.0), reverse=True)
        routing_payload["recommended"] = routing_candidates[0]

    routing_path = Path(args.routing_output)
    routing_path.parent.mkdir(parents=True, exist_ok=True)
    routing_path.write_text(json.dumps(routing_payload, indent=2))
    print(f"Wrote routing output to {routing_path}")

    if promoted:
        print("Promoted configs:")
        for item in promoted:
            print(f"- {item['config_key']} ({item['pass_rate']:.2f}, {item['runs']} runs)")
    else:
        print("No configs promoted yet.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

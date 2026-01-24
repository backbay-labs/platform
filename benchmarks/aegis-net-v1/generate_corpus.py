#!/usr/bin/env python3
"""Generate the Aegis Net v1 benchmark corpus.

This script generates a set of valid proof bundles for testing the
verification pipeline. All bundles use fixed timestamps for reproducibility.

Usage:
    python benchmarks/aegis-net-v1/generate_corpus.py
"""

from __future__ import annotations

import hashlib
import json
import sys
from pathlib import Path

# Add kernel/src to path for imports
sys.path.insert(0, str(Path(__file__).parent.parent.parent / "kernel" / "src"))

from cyntra.trust.primitives.canonical_json import canonicalize

# Fixed timestamps for reproducibility
FIXED_TIMESTAMP = "2026-01-24T00:00:00Z"
FIXED_GIT_SHA = "a" * 40


def sha256_bytes(data: bytes) -> str:
    """Return 0x-prefixed SHA256 hex digest."""
    return "0x" + hashlib.sha256(data).hexdigest()


def sha256_json(obj: dict) -> str:
    """Return 0x-prefixed SHA256 of CCJ v1 canonical JSON."""
    canonical = canonicalize(obj)
    return sha256_bytes(canonical.encode("utf-8"))


def write_json(path: Path, obj: dict) -> None:
    """Write JSON with 2-space indent."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w") as f:
        json.dump(obj, f, indent=2)


def create_manifest(bundle_dir: Path, files: dict[str, dict]) -> dict:
    """Create manifest.json with file hashes."""
    file_entries = []
    for rel_path, content in files.items():
        file_path = bundle_dir / rel_path
        if file_path.exists():
            data = file_path.read_bytes()
            file_entries.append({
                "path": rel_path,
                "sha256": sha256_bytes(data),
                "size_bytes": len(data),
            })

    return {
        "schema_version": "1.0.0",
        "run_id": bundle_dir.name,
        "created_at": FIXED_TIMESTAMP,
        "toolchain": "benchmark",
        "git_sha": FIXED_GIT_SHA,
        "files": sorted(file_entries, key=lambda x: x["path"]),
    }


def generate_receipt(bundle_dir: Path, manifest_hash: str, proof_hash: str | None,
                     verdict: dict, extra: dict | None = None) -> dict:
    """Generate a receipt.json for a bundle."""
    receipt = {
        "version": "2.0.0",
        "receipt_id": bundle_dir.name,
        "universe": {
            "id": "aegis-benchmark",
            "name": "Aegis Net Benchmark"
        },
        "world": {
            "id": "v1-corpus",
            "name": "V1 Benchmark Corpus",
            "version": "1.0.0"
        },
        "run": {
            "id": bundle_dir.name,
            "timestamp": FIXED_TIMESTAMP,
            "git_sha": FIXED_GIT_SHA,
            "toolchain": "benchmark"
        },
        "artifacts": {
            "manifest_hash": manifest_hash,
        },
        "verdict": verdict,
    }

    if proof_hash:
        receipt["artifacts"]["proof_hash"] = proof_hash

    if extra:
        for key, value in extra.items():
            if key in ("artifacts", "provenance", "play"):
                if key not in receipt:
                    receipt[key] = {}
                receipt[key].update(value)
            else:
                receipt[key] = value

    return receipt


def create_bundle(
    bundles_dir: Path,
    name: str,
    verdict: dict,
    proof_extra: dict | None = None,
    receipt_extra: dict | None = None,
    include_ledger: bool = False,
    include_bundle_manifest: bool = False,
    include_provenance: bool = False,
    include_play: bool = False,
) -> Path:
    """Create a complete test bundle."""
    bundle_dir = bundles_dir / name
    bundle_dir.mkdir(parents=True, exist_ok=True)

    # Create context.json (with fixed timestamps for reproducibility)
    context = {
        "universe_id": "aegis-benchmark",
        "universe_name": "Aegis Net Benchmark",
        "world_id": "v1-corpus",
        "world_name": "V1 Benchmark Corpus",
        "world_version": "1.0.0",
        "toolchain": "benchmark",
        "git_sha": FIXED_GIT_SHA,
        "run_timestamp": FIXED_TIMESTAMP,
        "bundle_created_at": FIXED_TIMESTAMP,
    }

    if include_provenance:
        context["kernel_version"] = "0.1.0-benchmark"
        context["provider"] = "local"

    if include_play:
        context["play"] = {
            "title_id": "benchmark-game",
            "session_id": f"session-{name}",
            "mode": "full",  # Valid modes: cfo, builder, full
            "engine": "benchmark-engine",
            "engine_version": "1.0.0",
        }

    write_json(bundle_dir / "context.json", context)

    # Create proof.json
    proof = {
        "schema_version": "1.0.0",
        "run_id": name,
        "created_at": FIXED_TIMESTAMP,
        "verdict": verdict,
        "gates": [
            {
                "gate_id": verdict.get("gate_id", "benchmark-gate"),
                "passed": verdict.get("passed", False),
                "scores": verdict.get("scores", {}),
            }
        ],
    }

    if proof_extra:
        proof.update(proof_extra)

    write_json(bundle_dir / "proof.json", proof)

    # Create manifest.json (need to hash context and proof first)
    manifest_files = {
        "context.json": {},
        "proof.json": {},
    }
    manifest = create_manifest(bundle_dir, manifest_files)
    write_json(bundle_dir / "manifest.json", manifest)

    # Get hashes for receipt
    manifest_hash = sha256_bytes((bundle_dir / "manifest.json").read_bytes())
    proof_hash = sha256_bytes((bundle_dir / "proof.json").read_bytes())

    # Optional: ledger.jsonl + ledger_root.json
    if include_ledger:
        from cyntra.trust.ledger.events import LedgerEvent, EventType
        from cyntra.trust.primitives.merkle import EventMerkleTree

        # Use proper LedgerEvent format with fixed event_ids for reproducibility
        # Include all fields that LedgerEvent expects to prevent default UUID generation
        gate_type = "gate_passed" if verdict.get("passed", False) else "gate_failed"
        base_event = {
            "timestamp": FIXED_TIMESTAMP,
            "run_id": name,
            "step_id": None,
            "provider": None,
            "source": None,
            "trace_id": None,
            "span_id": None,
            "parent_span_id": None,
        }
        ledger_events_raw = [
            {**base_event, "event_id": f"{name}-event-001", "type": "run_started",
             "data": {"manifest_id": f"manifest-{name}", "toolchain": "benchmark", "issue_id": f"issue-{name}"}},
            {**base_event, "event_id": f"{name}-event-002", "type": gate_type,
             "data": {"gate_id": verdict.get("gate_id", "benchmark-gate")}},
            {**base_event, "event_id": f"{name}-event-003", "type": "run_completed",
             "data": {"exit_code": 0 if verdict.get("passed", False) else 1}},
        ]

        # Parse events to compute root
        ledger_events_parsed = [LedgerEvent.from_dict(e) for e in ledger_events_raw]
        tree = EventMerkleTree(ledger_events_parsed)
        ledger_root = tree.root

        # Write events as full LedgerEvent dicts (includes all fields)
        ledger_path = bundle_dir / "ledger.jsonl"
        with open(ledger_path, "w") as f:
            for event in ledger_events_parsed:
                f.write(json.dumps(event.to_dict(), sort_keys=True) + "\n")

        write_json(bundle_dir / "ledger_root.json", {"ledger_root": ledger_root})

        if receipt_extra is None:
            receipt_extra = {}
        if "artifacts" not in receipt_extra:
            receipt_extra["artifacts"] = {}
        receipt_extra["artifacts"]["ledger_root"] = ledger_root

    # Optional: bundle_manifest.json + bundle_pointer.json
    if include_bundle_manifest:
        bundle_manifest_entries = []
        for file_path in sorted(bundle_dir.rglob("*")):
            if file_path.is_file() and file_path.name not in ("bundle_manifest.json", "bundle_pointer.json", "receipt.json"):
                rel_path = file_path.relative_to(bundle_dir).as_posix()
                data = file_path.read_bytes()
                bundle_manifest_entries.append({
                    "path": rel_path,
                    "sha256": sha256_bytes(data),
                    "size_bytes": len(data),
                })

        bundle_manifest = {
            "version": "1.0.0",
            "run_id": name,
            "created_at": FIXED_TIMESTAMP,
            "entries": sorted(bundle_manifest_entries, key=lambda x: x["path"]),
        }
        write_json(bundle_dir / "bundle_manifest.json", bundle_manifest)

        bundle_hash = sha256_json(bundle_manifest)
        bundle_size = sum(e["size_bytes"] for e in bundle_manifest_entries)

        write_json(bundle_dir / "bundle_pointer.json", {
            "bundle_uri": f"file://{bundle_dir}",
            "bundle_hash": bundle_hash,
            "bundle_size_bytes": bundle_size,
        })

        if receipt_extra is None:
            receipt_extra = {}
        if "artifacts" not in receipt_extra:
            receipt_extra["artifacts"] = {}
        receipt_extra["artifacts"]["bundle_hash"] = bundle_hash
        receipt_extra["artifacts"]["bundle_size_bytes"] = bundle_size
        receipt_extra["artifacts"]["bundle_uri"] = f"file://{bundle_dir}"

    # Optional: provenance
    if include_provenance:
        if receipt_extra is None:
            receipt_extra = {}
        receipt_extra["provenance"] = {
            "kernel_version": "0.1.0-benchmark",
            "provider": "local",
            "violations": [],
        }

    # Optional: play session
    if include_play:
        if receipt_extra is None:
            receipt_extra = {}
        receipt_extra["play"] = context["play"]

    # Generate receipt
    receipt = generate_receipt(
        bundle_dir,
        manifest_hash=manifest_hash,
        proof_hash=proof_hash,
        verdict=verdict,
        extra=receipt_extra,
    )
    write_json(bundle_dir / "receipt.json", receipt)

    return bundle_dir


def main() -> int:
    """Generate all benchmark bundles."""
    script_dir = Path(__file__).parent
    bundles_dir = script_dir / "bundles"

    # Clean existing bundles
    if bundles_dir.exists():
        import shutil
        shutil.rmtree(bundles_dir)
    bundles_dir.mkdir(parents=True)

    print("Generating Aegis Net v1 benchmark corpus...")

    # 1. Minimal passing gate
    create_bundle(
        bundles_dir,
        "minimal-gate-pass",
        verdict={"passed": True, "gate_id": "minimal-gate", "scores": {"overall": 1.0}},
    )
    print("  Created: minimal-gate-pass")

    # 2. Minimal failing gate
    create_bundle(
        bundles_dir,
        "minimal-gate-fail",
        verdict={"passed": False, "gate_id": "minimal-gate", "scores": {"overall": 0.3}, "threshold": 0.5},
    )
    print("  Created: minimal-gate-fail")

    # 3. Code review pass
    create_bundle(
        bundles_dir,
        "code-review-pass",
        verdict={
            "passed": True,
            "gate_id": "code-review-v1",
            "scores": {"style": 0.95, "correctness": 0.98, "overall": 0.96},
            "risk_classification": "low",
        },
        proof_extra={
            "review_type": "automated",
            "files_reviewed": 5,
        },
    )
    print("  Created: code-review-pass")

    # 4. Code review fail
    create_bundle(
        bundles_dir,
        "code-review-fail",
        verdict={
            "passed": False,
            "gate_id": "code-review-v1",
            "scores": {"style": 0.6, "correctness": 0.4, "overall": 0.5},
            "threshold": 0.7,
            "risk_classification": "medium",
        },
        proof_extra={
            "review_type": "automated",
            "files_reviewed": 3,
            "issues_found": 12,
        },
    )
    print("  Created: code-review-fail")

    # 5. Fab asset pass
    create_bundle(
        bundles_dir,
        "fab-asset-pass",
        verdict={
            "passed": True,
            "gate_id": "fab-realism-v1",
            "scores": {"geometry": 0.92, "texture": 0.88, "overall": 0.90},
            "risk_classification": "low",
        },
        receipt_extra={
            "artifacts": {
                "primary_asset_hash": "0x" + "b" * 64,
            }
        },
    )
    print("  Created: fab-asset-pass")

    # 6. Fab asset fail
    create_bundle(
        bundles_dir,
        "fab-asset-fail",
        verdict={
            "passed": False,
            "gate_id": "fab-realism-v1",
            "scores": {"geometry": 0.45, "texture": 0.30, "overall": 0.38},
            "threshold": 0.7,
            "risk_classification": "high",
        },
        receipt_extra={
            "artifacts": {
                "primary_asset_hash": "0x" + "c" * 64,
            }
        },
    )
    print("  Created: fab-asset-fail")

    # 7. Bundle with ledger
    create_bundle(
        bundles_dir,
        "with-ledger",
        verdict={"passed": True, "gate_id": "ledger-test", "scores": {"overall": 1.0}},
        include_ledger=True,
    )
    print("  Created: with-ledger")

    # 8. Bundle with bundle manifest
    create_bundle(
        bundles_dir,
        "with-bundle-manifest",
        verdict={"passed": True, "gate_id": "export-test", "scores": {"overall": 1.0}},
        include_bundle_manifest=True,
    )
    print("  Created: with-bundle-manifest")

    # 9. Bundle with provenance
    create_bundle(
        bundles_dir,
        "with-provenance",
        verdict={"passed": True, "gate_id": "provenance-test", "scores": {"overall": 1.0}},
        include_provenance=True,
    )
    print("  Created: with-provenance")

    # 10. Play session bundle
    create_bundle(
        bundles_dir,
        "play-session",
        verdict={
            "passed": True,
            "gate_id": "play-validation",
            "scores": {"gameplay": 0.85, "overall": 0.85},
        },
        include_play=True,
    )
    print("  Created: play-session")

    # 11. Full-featured bundle (all optional fields)
    create_bundle(
        bundles_dir,
        "full-featured",
        verdict={
            "passed": True,
            "gate_id": "comprehensive-gate",
            "scores": {"quality": 0.95, "compliance": 0.98, "overall": 0.96},
            "risk_classification": "low",
        },
        include_ledger=True,
        include_bundle_manifest=True,
        include_provenance=True,
    )
    print("  Created: full-featured")

    # 12. Edge case: empty scores
    create_bundle(
        bundles_dir,
        "empty-scores",
        verdict={"passed": True, "gate_id": "empty-scores-gate", "scores": {}},
    )
    print("  Created: empty-scores")

    print(f"\nGenerated {len(list(bundles_dir.iterdir()))} bundles in {bundles_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

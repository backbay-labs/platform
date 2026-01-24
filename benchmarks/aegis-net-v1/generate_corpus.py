#!/usr/bin/env python3
"""Generate benchmark corpus for Aegis Net verification testing.

Creates synthetic proof bundles for various job families:
- code-review: Kernel runs with pytest/mypy/ruff gates
- fab-asset: GLB asset generation with critic scores
- play-session: Godot telemetry bundles
- edge-cases: Corrupted/malformed bundles for negative testing
"""

from __future__ import annotations

import hashlib
import json
import os
import random
import string
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# Reproducible corpus generation
RANDOM_SEED = 42
random.seed(RANDOM_SEED)


def _sha256_hex(data: bytes | str) -> str:
    """Compute SHA256 hash, returning 0x-prefixed hex."""
    if isinstance(data, str):
        data = data.encode("utf-8")
    return "0x" + hashlib.sha256(data).hexdigest()


def _canonical_json(obj: Any) -> str:
    """Canonical JSON with sorted keys and no whitespace."""
    return json.dumps(obj, sort_keys=True, separators=(",", ":"))


def _random_sha() -> str:
    """Generate random SHA256-like hash."""
    return "0x" + "".join(random.choices("0123456789abcdef", k=64))


def _random_git_sha() -> str:
    """Generate random git commit SHA."""
    return "".join(random.choices("0123456789abcdef", k=40))


def _random_id(prefix: str) -> str:
    """Generate random ID with prefix."""
    suffix = "".join(random.choices(string.ascii_lowercase + string.digits, k=8))
    return f"{prefix}-{suffix}"


@dataclass
class BundleConfig:
    """Configuration for generating a proof bundle."""

    run_id: str
    job_family: str
    toolchain: str
    passed: bool
    gate_id: str
    gate_scores: dict[str, float] | None = None
    extra_files: list[str] | None = None
    timestamp: str | None = None
    corrupted: bool = False
    missing_files: list[str] | None = None


def generate_bundle(output_dir: Path, config: BundleConfig) -> Path:
    """Generate a single proof bundle."""
    bundle_dir = output_dir / config.run_id
    bundle_dir.mkdir(parents=True, exist_ok=True)

    timestamp = config.timestamp or datetime.now(timezone.utc).isoformat()
    git_sha = _random_git_sha()

    # manifest.json
    manifest_data = {
        "toolchain": config.toolchain,
        "files": config.extra_files or ["output.log"],
        "job_family": config.job_family,
    }
    manifest_content = json.dumps(manifest_data, indent=2)
    (bundle_dir / "manifest.json").write_text(manifest_content, encoding="utf-8")
    manifest_hash = _sha256_hex(manifest_content)

    # proof.json
    proof_data: dict[str, Any] = {
        "verdict": {
            "passed": config.passed,
            "gate_id": config.gate_id,
        },
        "gates": [],
    }
    if config.gate_scores:
        for gate_name, score in config.gate_scores.items():
            proof_data["gates"].append({
                "gate_id": gate_name,
                "passed": score >= 0.5,
                "score": score,
            })
    proof_content = json.dumps(proof_data, indent=2)
    (bundle_dir / "proof.json").write_text(proof_content, encoding="utf-8")
    proof_hash = _sha256_hex(proof_content)

    # bundle_manifest.json
    bundle_manifest = {
        "version": "1.0.0",
        "run_id": config.run_id,
        "created_at": timestamp,
        "entries": [
            {"path": "manifest.json", "sha256": manifest_hash, "size_bytes": len(manifest_content)},
            {"path": "proof.json", "sha256": proof_hash, "size_bytes": len(proof_content)},
        ],
    }
    bundle_manifest_content = json.dumps(bundle_manifest, indent=2)
    (bundle_dir / "bundle_manifest.json").write_text(bundle_manifest_content, encoding="utf-8")
    bundle_hash = _sha256_hex(_canonical_json(bundle_manifest))

    # context.json
    context_data = {
        "universe_id": f"universe-{config.job_family}",
        "universe_name": f"{config.job_family.title()} Universe",
        "world_id": f"world-{config.job_family}",
        "world_name": f"{config.job_family.title()} World",
        "toolchain": config.toolchain,
        "git_sha": git_sha,
    }
    (bundle_dir / "context.json").write_text(
        json.dumps(context_data, indent=2), encoding="utf-8"
    )

    # receipt.json
    receipt_data = {
        "version": "2.0.0",
        "receipt_id": config.run_id,
        "universe": {"id": context_data["universe_id"], "name": context_data["universe_name"]},
        "world": {"id": context_data["world_id"], "name": context_data["world_name"]},
        "run": {
            "id": config.run_id,
            "timestamp": timestamp,
            "git_sha": git_sha,
            "toolchain": config.toolchain,
        },
        "artifacts": {
            "manifest_hash": manifest_hash if not config.corrupted else _random_sha(),
            "proof_hash": proof_hash,
            "bundle_hash": bundle_hash,
        },
        "verdict": proof_data["verdict"],
    }
    (bundle_dir / "receipt.json").write_text(
        json.dumps(receipt_data, indent=2), encoding="utf-8"
    )

    # Handle missing files for edge cases
    if config.missing_files:
        for missing_file in config.missing_files:
            missing_path = bundle_dir / missing_file
            if missing_path.exists():
                missing_path.unlink()

    return bundle_dir


def generate_code_review_bundles(output_dir: Path, count: int = 15) -> list[Path]:
    """Generate code-review job family bundles."""
    bundles: list[Path] = []
    family_dir = output_dir / "code-review"
    family_dir.mkdir(parents=True, exist_ok=True)

    toolchains = ["claude", "codex", "opencode"]
    gates = ["pytest", "mypy", "ruff", "max-diff-size"]

    for i in range(count):
        passed = random.random() > 0.2  # 80% pass rate
        config = BundleConfig(
            run_id=_random_id("code-review"),
            job_family="code-review",
            toolchain=random.choice(toolchains),
            passed=passed,
            gate_id=random.choice(gates),
            extra_files=["patch.diff", "telemetry.jsonl", "proof.json"],
            gate_scores={
                "pytest": random.uniform(0.6, 1.0) if passed else random.uniform(0.0, 0.5),
                "mypy": random.uniform(0.8, 1.0) if passed else random.uniform(0.3, 0.7),
                "ruff": random.uniform(0.9, 1.0) if passed else random.uniform(0.5, 0.9),
            },
        )
        bundle_path = generate_bundle(family_dir, config)
        bundles.append(bundle_path)

    return bundles


def generate_fab_asset_bundles(output_dir: Path, count: int = 15) -> list[Path]:
    """Generate fab-asset job family bundles."""
    bundles: list[Path] = []
    family_dir = output_dir / "fab-asset"
    family_dir.mkdir(parents=True, exist_ok=True)

    asset_types = ["vehicle", "prop", "character", "environment"]
    critics = ["realism", "geometry", "category"]

    for i in range(count):
        passed = random.random() > 0.3  # 70% pass rate (fab is stricter)
        asset_type = random.choice(asset_types)
        config = BundleConfig(
            run_id=_random_id(f"fab-{asset_type}"),
            job_family="fab-asset",
            toolchain="fab",
            passed=passed,
            gate_id="fab-gate",
            extra_files=[f"{asset_type}.glb", "renders/front.png", "renders/side.png"],
            gate_scores={
                "realism": random.uniform(0.7, 0.95) if passed else random.uniform(0.2, 0.6),
                "geometry": random.uniform(0.8, 1.0) if passed else random.uniform(0.3, 0.7),
                "category": random.uniform(0.85, 1.0) if passed else random.uniform(0.4, 0.8),
            },
        )
        bundle_path = generate_bundle(family_dir, config)
        bundles.append(bundle_path)

    return bundles


def generate_play_session_bundles(output_dir: Path, count: int = 10) -> list[Path]:
    """Generate play-session job family bundles."""
    bundles: list[Path] = []
    family_dir = output_dir / "play-session"
    family_dir.mkdir(parents=True, exist_ok=True)

    session_types = ["exploration", "combat", "puzzle", "dialogue"]

    for i in range(count):
        passed = random.random() > 0.1  # 90% pass rate (sessions rarely fail)
        session_type = random.choice(session_types)
        config = BundleConfig(
            run_id=_random_id(f"session-{session_type}"),
            job_family="play-session",
            toolchain="godot",
            passed=passed,
            gate_id="session-gate",
            extra_files=["telemetry.jsonl", "screenshots/", "replay.bin"],
            gate_scores={
                "completion": random.uniform(0.8, 1.0) if passed else random.uniform(0.0, 0.3),
                "performance": random.uniform(0.7, 1.0),
                "no_crashes": 1.0 if passed else 0.0,
            },
        )
        bundle_path = generate_bundle(family_dir, config)
        bundles.append(bundle_path)

    return bundles


def generate_edge_case_bundles(output_dir: Path) -> list[Path]:
    """Generate edge case bundles for negative testing."""
    bundles: list[Path] = []
    family_dir = output_dir / "edge-cases"
    family_dir.mkdir(parents=True, exist_ok=True)

    # Corrupted hash bundle
    config = BundleConfig(
        run_id="edge-corrupted-hash",
        job_family="edge-case",
        toolchain="test",
        passed=True,
        gate_id="test-gate",
        corrupted=True,
    )
    bundles.append(generate_bundle(family_dir, config))

    # Missing manifest bundle
    config = BundleConfig(
        run_id="edge-missing-manifest",
        job_family="edge-case",
        toolchain="test",
        passed=True,
        gate_id="test-gate",
        missing_files=["manifest.json"],
    )
    bundles.append(generate_bundle(family_dir, config))

    # Missing proof bundle
    config = BundleConfig(
        run_id="edge-missing-proof",
        job_family="edge-case",
        toolchain="test",
        passed=True,
        gate_id="test-gate",
        missing_files=["proof.json"],
    )
    bundles.append(generate_bundle(family_dir, config))

    # Unicode path bundle
    config = BundleConfig(
        run_id="edge-unicode-\u4e2d\u6587-test",
        job_family="edge-case",
        toolchain="test",
        passed=True,
        gate_id="test-gate",
        extra_files=["\u6587\u4ef6.txt", "data_\u00e9\u00e8.json"],
    )
    bundles.append(generate_bundle(family_dir, config))

    # Large file simulation (just metadata, not actual large content)
    config = BundleConfig(
        run_id="edge-large-bundle",
        job_family="edge-case",
        toolchain="test",
        passed=True,
        gate_id="test-gate",
        extra_files=["large_model.onnx", "weights.bin", "embeddings.npy"],
    )
    bundles.append(generate_bundle(family_dir, config))

    # Empty verdict bundle
    config = BundleConfig(
        run_id="edge-empty-scores",
        job_family="edge-case",
        toolchain="test",
        passed=False,
        gate_id="test-gate",
        gate_scores={},
    )
    bundles.append(generate_bundle(family_dir, config))

    return bundles


def main() -> None:
    """Generate the complete benchmark corpus."""
    script_dir = Path(__file__).parent
    bundles_dir = script_dir / "bundles"

    # Clean existing bundles
    if bundles_dir.exists():
        import shutil
        shutil.rmtree(bundles_dir)
    bundles_dir.mkdir(parents=True)

    print("Generating Aegis Net v1 benchmark corpus...")

    # Generate each job family
    code_review = generate_code_review_bundles(bundles_dir, count=15)
    print(f"  - code-review: {len(code_review)} bundles")

    fab_asset = generate_fab_asset_bundles(bundles_dir, count=15)
    print(f"  - fab-asset: {len(fab_asset)} bundles")

    play_session = generate_play_session_bundles(bundles_dir, count=10)
    print(f"  - play-session: {len(play_session)} bundles")

    edge_cases = generate_edge_case_bundles(bundles_dir)
    print(f"  - edge-cases: {len(edge_cases)} bundles")

    total = len(code_review) + len(fab_asset) + len(play_session) + len(edge_cases)
    print(f"\nTotal: {total} bundles generated in {bundles_dir}")

    # Generate corpus manifest
    corpus_manifest = {
        "version": "1.0.0",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "seed": RANDOM_SEED,
        "job_families": {
            "code-review": {"count": len(code_review), "path": "bundles/code-review"},
            "fab-asset": {"count": len(fab_asset), "path": "bundles/fab-asset"},
            "play-session": {"count": len(play_session), "path": "bundles/play-session"},
            "edge-cases": {"count": len(edge_cases), "path": "bundles/edge-cases"},
        },
        "total_bundles": total,
    }
    manifest_path = script_dir / "corpus_manifest.json"
    manifest_path.write_text(json.dumps(corpus_manifest, indent=2), encoding="utf-8")
    print(f"Corpus manifest: {manifest_path}")


if __name__ == "__main__":
    main()

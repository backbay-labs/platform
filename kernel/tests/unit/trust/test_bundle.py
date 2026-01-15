"""Tests for proof bundle manifest."""

from pathlib import Path

from cyntra.trust.primitives.bundle import build_bundle_manifest


def test_bundle_manifest_hash_is_deterministic(tmp_path: Path) -> None:
    run_dir = tmp_path / "run-1"
    run_dir.mkdir()
    (run_dir / "manifest.json").write_text("{\"a\": 1}", encoding="utf-8")
    (run_dir / "proof.json").write_text("{\"passed\": true}", encoding="utf-8")

    manifest = build_bundle_manifest(run_dir)
    hash1 = manifest.hash()
    hash2 = manifest.hash()

    assert hash1 == hash2
    assert manifest.entries

"""Tests for bundle verification utilities."""

import hashlib
import json
from pathlib import Path

import pytest

from cyntra.trust.primitives.verifier import (
    VerificationIssue,
    VerificationResult,
    VerificationSeverity,
    verify_bundle,
)
from cyntra.trust.primitives.canonical_json import canonicalize as canonicalize_json


def _hash_file_content(content: str) -> str:
    """Compute SHA256 hash of content, returning 0x-prefixed hex."""
    return "0x" + hashlib.sha256(content.encode("utf-8")).hexdigest()


def _hash_json_canonical(data: dict) -> str:
    """Compute SHA256 hash of canonical JSON representation."""
    canonical = canonicalize_json(data)
    return "0x" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()


@pytest.fixture
def valid_run_dir(tmp_path: Path) -> Path:
    """Create a valid run directory with all required files."""
    run_dir = tmp_path / "run-test-001"
    run_dir.mkdir()

    # Create manifest.json
    manifest_data = {"toolchain": "fab", "files": ["asset.glb"]}
    manifest_content = json.dumps(manifest_data, indent=2)
    (run_dir / "manifest.json").write_text(manifest_content, encoding="utf-8")
    manifest_hash = _hash_file_content(manifest_content)

    # Create proof.json
    proof_data = {"verdict": {"passed": True, "gate_id": "test-gate"}}
    proof_content = json.dumps(proof_data, indent=2)
    (run_dir / "proof.json").write_text(proof_content, encoding="utf-8")
    proof_hash = _hash_file_content(proof_content)

    # Create bundle_manifest.json
    bundle_manifest = {
        "version": "1.0.0",
        "run_id": "run-test-001",
        "created_at": "2024-01-01T00:00:00Z",
        "entries": [
            {"path": "manifest.json", "sha256": manifest_hash, "size_bytes": len(manifest_content)}
        ],
    }
    (run_dir / "bundle_manifest.json").write_text(
        json.dumps(bundle_manifest, indent=2), encoding="utf-8"
    )
    bundle_hash = _hash_json_canonical(bundle_manifest)

    # Create context.json
    context_data = {
        "universe_id": "test-universe",
        "universe_name": "Test Universe",
        "world_id": "test-world",
        "world_name": "Test World",
        "toolchain": "fab",
        "git_sha": "a" * 40,
    }
    (run_dir / "context.json").write_text(json.dumps(context_data, indent=2), encoding="utf-8")

    # Create receipt.json
    receipt_data = {
        "version": "2.0.0",
        "receipt_id": "run-test-001",
        "universe": {"id": "test-universe", "name": "Test Universe"},
        "world": {"id": "test-world", "name": "Test World"},
        "run": {
            "id": "run-test-001",
            "timestamp": "2024-01-01T00:00:00Z",
            "git_sha": "a" * 40,
            "toolchain": "fab",
        },
        "artifacts": {
            "manifest_hash": manifest_hash,
            "proof_hash": proof_hash,
            "bundle_hash": bundle_hash,
        },
        "verdict": {"passed": True, "gate_id": "test-gate"},
    }
    (run_dir / "receipt.json").write_text(json.dumps(receipt_data, indent=2), encoding="utf-8")

    return run_dir


def test_verify_valid_bundle(valid_run_dir: Path) -> None:
    """Verify that a valid bundle passes verification."""
    result = verify_bundle(valid_run_dir)

    assert result.valid is True
    assert result.run_dir == str(valid_run_dir)
    # Should have computed hashes
    assert "manifest_hash" in result.computed_hashes
    assert "proof_hash" in result.computed_hashes
    assert "bundle_hash" in result.computed_hashes
    # No errors
    errors = [i for i in result.issues if i.severity == VerificationSeverity.ERROR]
    assert len(errors) == 0


def test_verify_missing_receipt(tmp_path: Path) -> None:
    """Verify that missing receipt.json is reported as error."""
    run_dir = tmp_path / "run-missing-receipt"
    run_dir.mkdir()

    result = verify_bundle(run_dir)

    assert result.valid is False
    errors = [i for i in result.issues if i.severity == VerificationSeverity.ERROR]
    assert len(errors) >= 1
    assert any("receipt.json" in i.message for i in errors)


def test_verify_invalid_receipt_json(tmp_path: Path) -> None:
    """Verify that invalid JSON in receipt.json is reported."""
    run_dir = tmp_path / "run-invalid-json"
    run_dir.mkdir()
    (run_dir / "receipt.json").write_text("{ invalid json }", encoding="utf-8")

    result = verify_bundle(run_dir)

    assert result.valid is False
    errors = [i for i in result.issues if i.severity == VerificationSeverity.ERROR]
    assert any("Invalid JSON" in i.message for i in errors)


def test_verify_manifest_hash_mismatch(valid_run_dir: Path) -> None:
    """Verify that manifest hash mismatch is detected."""
    # Modify manifest.json after receipt was created
    (valid_run_dir / "manifest.json").write_text(
        '{"toolchain": "modified", "files": ["other.glb"]}', encoding="utf-8"
    )

    result = verify_bundle(valid_run_dir)

    assert result.valid is False
    errors = [i for i in result.issues if i.severity == VerificationSeverity.ERROR]
    assert any("manifest_hash mismatch" in i.message for i in errors)


def test_verify_proof_hash_mismatch(valid_run_dir: Path) -> None:
    """Verify that proof hash mismatch is detected."""
    # Modify proof.json after receipt was created
    (valid_run_dir / "proof.json").write_text(
        '{"verdict": {"passed": false}}', encoding="utf-8"
    )

    result = verify_bundle(valid_run_dir)

    assert result.valid is False
    errors = [i for i in result.issues if i.severity == VerificationSeverity.ERROR]
    assert any("proof_hash mismatch" in i.message for i in errors)


def test_verify_bundle_hash_mismatch(valid_run_dir: Path) -> None:
    """Verify that bundle hash mismatch is detected."""
    # Modify bundle_manifest.json after receipt was created
    (valid_run_dir / "bundle_manifest.json").write_text(
        '{"version": "2.0.0", "run_id": "modified", "entries": []}', encoding="utf-8"
    )

    result = verify_bundle(valid_run_dir)

    assert result.valid is False
    errors = [i for i in result.issues if i.severity == VerificationSeverity.ERROR]
    assert any("bundle_hash mismatch" in i.message for i in errors)


def test_verify_detects_absolute_paths(tmp_path: Path) -> None:
    """Verify that absolute paths in artifacts are detected."""
    run_dir = tmp_path / "run-abs-paths"
    run_dir.mkdir()

    # Create manifest with absolute path
    manifest_data = {"toolchain": "fab", "output_path": "/Users/test/artifacts/asset.glb"}
    manifest_content = json.dumps(manifest_data, indent=2)
    (run_dir / "manifest.json").write_text(manifest_content, encoding="utf-8")
    manifest_hash = _hash_file_content(manifest_content)

    # Create minimal receipt
    receipt_data = {
        "version": "2.0.0",
        "receipt_id": "run-abs-paths",
        "universe": {"id": "test", "name": "Test"},
        "world": {"id": "test", "name": "Test"},
        "run": {
            "id": "run-abs-paths",
            "timestamp": "2024-01-01T00:00:00Z",
            "git_sha": "a" * 40,
            "toolchain": "fab",
        },
        "artifacts": {"manifest_hash": manifest_hash},
        "verdict": {"passed": True},
    }
    (run_dir / "receipt.json").write_text(json.dumps(receipt_data, indent=2), encoding="utf-8")

    result = verify_bundle(run_dir)

    # Should have warnings about absolute paths
    warnings = [i for i in result.issues if i.severity == VerificationSeverity.WARNING]
    assert any("absolute path" in i.message.lower() for i in warnings)


def test_verify_strict_mode_fails_on_warnings(tmp_path: Path) -> None:
    """Verify that strict mode treats warnings as errors."""
    run_dir = tmp_path / "run-strict"
    run_dir.mkdir()

    # Create manifest with absolute path (will trigger warning)
    manifest_data = {"toolchain": "fab", "output_path": "/home/user/test/output.glb"}
    manifest_content = json.dumps(manifest_data, indent=2)
    (run_dir / "manifest.json").write_text(manifest_content, encoding="utf-8")
    manifest_hash = _hash_file_content(manifest_content)

    receipt_data = {
        "version": "2.0.0",
        "receipt_id": "run-strict",
        "universe": {"id": "test", "name": "Test"},
        "world": {"id": "test", "name": "Test"},
        "run": {
            "id": "run-strict",
            "timestamp": "2024-01-01T00:00:00Z",
            "git_sha": "a" * 40,
            "toolchain": "fab",
        },
        "artifacts": {"manifest_hash": manifest_hash},
        "verdict": {"passed": True},
    }
    (run_dir / "receipt.json").write_text(json.dumps(receipt_data, indent=2), encoding="utf-8")

    # Without strict mode, should pass (only warnings)
    result_normal = verify_bundle(run_dir, strict=False)
    errors_normal = [i for i in result_normal.issues if i.severity == VerificationSeverity.ERROR]
    assert len(errors_normal) == 0

    # With strict mode, should fail due to warnings
    result_strict = verify_bundle(run_dir, strict=True)
    assert result_strict.valid is False


def test_verify_schema_validation_missing_required_field(tmp_path: Path) -> None:
    """Verify that missing required fields are detected."""
    run_dir = tmp_path / "run-missing-fields"
    run_dir.mkdir()

    # Receipt missing required 'run' field
    receipt_data = {
        "version": "2.0.0",
        "universe": {"id": "test", "name": "Test"},
        "world": {"id": "test", "name": "Test"},
        # "run" is missing - required field
        "artifacts": {"manifest_hash": "0x" + "a" * 64},
        "verdict": {"passed": True},
    }
    (run_dir / "receipt.json").write_text(json.dumps(receipt_data, indent=2), encoding="utf-8")

    result = verify_bundle(run_dir)

    assert result.valid is False
    errors = [i for i in result.issues if i.severity == VerificationSeverity.ERROR]
    assert any("run" in i.message and "required" in i.message.lower() for i in errors)


def test_verify_schema_validation_invalid_hash_pattern(tmp_path: Path) -> None:
    """Verify that invalid hash patterns are detected."""
    run_dir = tmp_path / "run-bad-hash"
    run_dir.mkdir()

    # Receipt with invalid manifest_hash pattern (missing 0x prefix)
    receipt_data = {
        "version": "2.0.0",
        "receipt_id": "run-bad-hash",
        "universe": {"id": "test", "name": "Test"},
        "world": {"id": "test", "name": "Test"},
        "run": {
            "id": "run-bad-hash",
            "timestamp": "2024-01-01T00:00:00Z",
            "git_sha": "a" * 40,
            "toolchain": "fab",
        },
        "artifacts": {"manifest_hash": "invalid_hash_no_0x_prefix"},
        "verdict": {"passed": True},
    }
    (run_dir / "receipt.json").write_text(json.dumps(receipt_data, indent=2), encoding="utf-8")

    result = verify_bundle(run_dir)

    assert result.valid is False
    errors = [i for i in result.issues if i.severity == VerificationSeverity.ERROR]
    assert any("pattern" in i.message.lower() for i in errors)


def test_verify_nonexistent_directory(tmp_path: Path) -> None:
    """Verify that nonexistent directory is reported as error."""
    run_dir = tmp_path / "nonexistent-dir"

    result = verify_bundle(run_dir)

    assert result.valid is False
    errors = [i for i in result.issues if i.severity == VerificationSeverity.ERROR]
    assert any("does not exist" in i.message for i in errors)


def test_verification_result_to_dict(valid_run_dir: Path) -> None:
    """Verify that VerificationResult.to_dict() produces valid output."""
    result = verify_bundle(valid_run_dir)
    result_dict = result.to_dict()

    assert "valid" in result_dict
    assert "run_dir" in result_dict
    assert "issues" in result_dict
    assert "computed_hashes" in result_dict
    assert "error_count" in result_dict
    assert "warning_count" in result_dict
    assert isinstance(result_dict["issues"], list)


def test_verification_issue_to_dict() -> None:
    """Verify that VerificationIssue.to_dict() produces valid output."""
    issue = VerificationIssue(
        severity=VerificationSeverity.ERROR,
        category="hash_mismatch",
        message="manifest_hash mismatch",
        file_path="/path/to/manifest.json",
        field="manifest_hash",
        expected="0x" + "a" * 64,
        actual="0x" + "b" * 64,
    )
    issue_dict = issue.to_dict()

    assert issue_dict["severity"] == "error"
    assert issue_dict["category"] == "hash_mismatch"
    assert issue_dict["message"] == "manifest_hash mismatch"
    assert issue_dict["file_path"] == "/path/to/manifest.json"
    assert issue_dict["field"] == "manifest_hash"
    assert "expected" in issue_dict
    assert "actual" in issue_dict

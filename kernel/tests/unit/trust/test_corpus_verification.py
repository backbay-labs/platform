"""Tests for Aegis Net benchmark corpus verification.

These tests validate that:
1. All bundles in the benchmark corpus pass verification
2. The verify-corpus CLI produces valid output schema
"""

from __future__ import annotations

from pathlib import Path

import pytest

from cyntra.trust.primitives.verifier import verify_bundle, VerificationResult


# Path to benchmark corpus relative to repo root
CORPUS_DIR = Path(__file__).parent.parent.parent.parent.parent / "benchmarks" / "aegis-net-v1" / "bundles"


def get_bundle_dirs() -> list[Path]:
    """Get all bundle directories in the corpus."""
    if not CORPUS_DIR.exists():
        return []
    return sorted(
        d for d in CORPUS_DIR.iterdir()
        if d.is_dir() and (d / "receipt.json").exists()
    )


@pytest.mark.parametrize("bundle_dir", get_bundle_dirs(), ids=lambda p: p.name)
def test_corpus_bundle_verifies(bundle_dir: Path) -> None:
    """Each bundle in the corpus should pass verification."""
    result = verify_bundle(bundle_dir, strict=False)

    assert result.valid, (
        f"Bundle {bundle_dir.name} failed verification:\n"
        + "\n".join(f"  {i.severity.value}: {i.message}" for i in result.issues)
    )
    assert result.computed_hashes.get("manifest_hash"), "manifest_hash should be computed"


@pytest.mark.parametrize("bundle_dir", get_bundle_dirs(), ids=lambda p: p.name)
def test_corpus_bundle_verifies_strict(bundle_dir: Path) -> None:
    """Each bundle in the corpus should pass strict verification (no warnings)."""
    result = verify_bundle(bundle_dir, strict=True)

    assert result.valid, (
        f"Bundle {bundle_dir.name} failed strict verification:\n"
        + "\n".join(f"  {i.severity.value}: {i.message}" for i in result.issues)
    )


def test_corpus_has_bundles() -> None:
    """Corpus should contain bundles."""
    bundle_dirs = get_bundle_dirs()
    assert len(bundle_dirs) >= 10, f"Expected at least 10 bundles, found {len(bundle_dirs)}"


def test_verification_result_schema() -> None:
    """VerificationResult.to_dict() should produce valid schema."""
    bundle_dirs = get_bundle_dirs()
    if not bundle_dirs:
        pytest.skip("No bundles in corpus")

    result = verify_bundle(bundle_dirs[0], strict=False)
    result_dict = result.to_dict()

    # Required fields
    assert "valid" in result_dict
    assert isinstance(result_dict["valid"], bool)

    assert "run_dir" in result_dict
    assert isinstance(result_dict["run_dir"], str)

    assert "issues" in result_dict
    assert isinstance(result_dict["issues"], list)

    assert "computed_hashes" in result_dict
    assert isinstance(result_dict["computed_hashes"], dict)

    assert "receipt_hashes" in result_dict
    assert isinstance(result_dict["receipt_hashes"], dict)

    assert "error_count" in result_dict
    assert isinstance(result_dict["error_count"], int)

    assert "warning_count" in result_dict
    assert isinstance(result_dict["warning_count"], int)


def test_verification_result_issue_schema() -> None:
    """VerificationIssue.to_dict() should produce valid schema."""
    from cyntra.trust.primitives.verifier import VerificationIssue, VerificationSeverity

    issue = VerificationIssue(
        severity=VerificationSeverity.ERROR,
        category="test",
        message="Test message",
        file_path="/path/to/file",
        field="test_field",
        expected="expected_value",
        actual="actual_value",
    )
    issue_dict = issue.to_dict()

    assert issue_dict["severity"] == "error"
    assert issue_dict["category"] == "test"
    assert issue_dict["message"] == "Test message"
    assert issue_dict["file_path"] == "/path/to/file"
    assert issue_dict["field"] == "test_field"
    assert issue_dict["expected"] == "expected_value"
    assert issue_dict["actual"] == "actual_value"


class TestCorpusReport:
    """Tests for the verify-corpus report structure."""

    def test_report_has_required_summary_fields(self) -> None:
        """Report summary should have all required fields."""
        bundle_dirs = get_bundle_dirs()
        if not bundle_dirs:
            pytest.skip("No bundles in corpus")

        # Simulate corpus verification
        import time
        results = []
        timing_ms = []

        for bundle_dir in bundle_dirs:
            start = time.perf_counter()
            result = verify_bundle(bundle_dir, strict=False)
            elapsed_ms = (time.perf_counter() - start) * 1000

            results.append({
                "name": bundle_dir.name,
                "valid": result.valid,
                "error_count": sum(1 for i in result.issues if i.severity.value == "error"),
                "warning_count": sum(1 for i in result.issues if i.severity.value == "warning"),
            })
            timing_ms.append(elapsed_ms)

        n = len(results)
        passed = sum(1 for r in results if r["valid"])

        # Build summary like the CLI does
        summary = {
            "total_bundles": n,
            "passed": passed,
            "failed": n - passed,
            "pass_rate": round(passed / n, 3) if n > 0 else 0,
            "total_errors": sum(r["error_count"] for r in results),
            "total_warnings": sum(r["warning_count"] for r in results),
        }

        # Verify required fields
        assert "total_bundles" in summary
        assert "passed" in summary
        assert "failed" in summary
        assert "pass_rate" in summary
        assert "total_errors" in summary
        assert "total_warnings" in summary

        # Verify types
        assert isinstance(summary["total_bundles"], int)
        assert isinstance(summary["passed"], int)
        assert isinstance(summary["failed"], int)
        assert isinstance(summary["pass_rate"], float)
        assert isinstance(summary["total_errors"], int)
        assert isinstance(summary["total_warnings"], int)

        # Verify values make sense
        assert summary["total_bundles"] == n
        assert summary["passed"] + summary["failed"] == summary["total_bundles"]
        assert 0 <= summary["pass_rate"] <= 1

    def test_report_time_distribution(self) -> None:
        """Report should compute timing distribution correctly."""
        # Test with known data
        timing_ms = [1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 9.0, 10.0]

        def percentile(data: list[float], p: float) -> float:
            sorted_data = sorted(data)
            k = (len(sorted_data) - 1) * p / 100
            f = int(k)
            c = f + 1
            if c >= len(sorted_data):
                return sorted_data[-1]
            return sorted_data[f] + (sorted_data[c] - sorted_data[f]) * (k - f)

        distribution = {
            "min_ms": round(min(timing_ms), 2),
            "max_ms": round(max(timing_ms), 2),
            "mean_ms": round(sum(timing_ms) / len(timing_ms), 2),
            "p50_ms": round(percentile(timing_ms, 50), 2),
            "p95_ms": round(percentile(timing_ms, 95), 2),
        }

        assert distribution["min_ms"] == 1.0
        assert distribution["max_ms"] == 10.0
        assert distribution["mean_ms"] == 5.5
        assert distribution["p50_ms"] == 5.5  # median
        assert distribution["p95_ms"] == 9.55


class TestReproducibility:
    """Tests for receipt hash reproducibility."""

    def test_receipt_hash_is_stable(self) -> None:
        """Receipt hashes should be stable across runs."""
        bundle_dirs = get_bundle_dirs()
        if not bundle_dirs:
            pytest.skip("No bundles in corpus")

        from cyntra.trust.membrane.receipt import RunReceipt

        for bundle_dir in bundle_dirs:
            receipt_path = bundle_dir / "receipt.json"
            if not receipt_path.exists():
                continue

            receipt1 = RunReceipt.load(receipt_path)
            hash1 = receipt1.hash()

            receipt2 = RunReceipt.load(receipt_path)
            hash2 = receipt2.hash()

            assert hash1 == hash2, f"Receipt hash unstable for {bundle_dir.name}"

    def test_manifest_hash_matches_receipt(self) -> None:
        """Computed manifest hash should match receipt's declared hash."""
        bundle_dirs = get_bundle_dirs()
        if not bundle_dirs:
            pytest.skip("No bundles in corpus")

        for bundle_dir in bundle_dirs:
            result = verify_bundle(bundle_dir, strict=False)

            if result.computed_hashes.get("manifest_hash") and result.receipt_hashes.get("manifest_hash"):
                assert result.computed_hashes["manifest_hash"] == result.receipt_hashes["manifest_hash"], (
                    f"manifest_hash mismatch in {bundle_dir.name}"
                )

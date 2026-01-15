"""Tests for attestation pipeline."""

import pytest
import json
import tempfile
from pathlib import Path
from datetime import datetime, timezone

from cyntra.trust.attestation.pipeline import (
    AttestationPipeline,
    AttestationConfig,
    AttestationResult,
)
from cyntra.trust.attestation.schemas import AttestationBundle, RekorRef


class TestAttestationConfig:
    """Tests for AttestationConfig."""

    def test_defaults(self):
        """Test default configuration."""
        config = AttestationConfig()

        assert config.rekor_enabled is True
        assert config.eas_enabled is False
        assert config.solana_enabled is False
        assert config.rekor_url == "https://rekor.sigstore.dev"

    def test_custom_config(self):
        """Test custom configuration."""
        config = AttestationConfig(
            rekor_enabled=False,
            eas_enabled=True,
            eas_chain_id=84532,  # Base Sepolia
        )

        assert config.rekor_enabled is False
        assert config.eas_enabled is True
        assert config.eas_chain_id == 84532


class TestAttestationResult:
    """Tests for AttestationResult."""

    def test_failed_result(self):
        """Test creating a failed result."""
        result = AttestationResult(
            success=False,
            errors=["Chain unavailable"],
            chains_attempted=["rekor"],
        )

        assert result.success is False
        assert len(result.errors) == 1
        assert result.bundle is None

    def test_successful_result(self):
        """Test creating a successful result."""
        bundle = AttestationBundle(receipt_hash="abc123")

        result = AttestationResult(
            success=True,
            bundle=bundle,
            chains_attempted=["rekor"],
            chains_succeeded=["rekor"],
        )

        assert result.success is True
        assert result.bundle is not None


class TestAttestationPipeline:
    """Tests for AttestationPipeline."""

    def test_create_pipeline(self):
        """Test creating a pipeline."""
        pipeline = AttestationPipeline()

        assert pipeline.config.rekor_enabled is True

    def test_create_with_config(self):
        """Test creating pipeline with custom config."""
        config = AttestationConfig(rekor_enabled=False)
        pipeline = AttestationPipeline(config)

        assert pipeline.config.rekor_enabled is False

    def test_load_signing_key_generates_ephemeral(self):
        """Test that missing key generates ephemeral key."""
        pipeline = AttestationPipeline()
        pipeline.load_signing_key()

        assert pipeline._signing_key is not None

    def test_save_and_load_bundle(self):
        """Test saving and loading bundles."""
        pipeline = AttestationPipeline()

        bundle = AttestationBundle(
            receipt_hash="abc123def456",
            created_at=datetime(2024, 1, 15, 10, 0, 0, tzinfo=timezone.utc),
        )
        bundle.add(RekorRef(
            uuid="test-uuid",
            log_index=100,
            integrated_time=datetime(2024, 1, 15, 10, 0, 0, tzinfo=timezone.utc),
            body_hash="hash",
        ))

        with tempfile.TemporaryDirectory() as tmpdir:
            path = Path(tmpdir) / "bundle.json"

            pipeline.save_bundle(bundle, path)
            loaded = pipeline.load_bundle(path)

            assert loaded.receipt_hash == bundle.receipt_hash
            assert loaded.count == 1
            assert loaded.has_chain("rekor")


class TestAttestationIntegration:
    """Integration tests for attestation (marked for selective running)."""

    @pytest.mark.skip(reason="Requires network access to Rekor")
    @pytest.mark.asyncio
    async def test_attest_to_rekor(self):
        """Test actual attestation to Rekor."""
        import hashlib

        pipeline = AttestationPipeline(AttestationConfig(
            rekor_enabled=True,
            eas_enabled=False,
        ))

        # Create a test receipt hash
        test_data = json.dumps({"test": "data", "timestamp": datetime.now().isoformat()})
        receipt_hash = hashlib.sha256(test_data.encode()).hexdigest()

        result = await pipeline.attest(receipt_hash)

        assert result.success is True
        assert result.bundle is not None
        assert result.bundle.has_chain("rekor")

    @pytest.mark.skip(reason="Requires network access to Rekor")
    @pytest.mark.asyncio
    async def test_verify_rekor_attestation(self):
        """Test verification of Rekor attestation."""
        import hashlib

        pipeline = AttestationPipeline()

        # First attest
        test_data = json.dumps({"test": "verify"})
        receipt_hash = hashlib.sha256(test_data.encode()).hexdigest()

        attest_result = await pipeline.attest(receipt_hash)
        assert attest_result.success

        # Then verify
        verify_result = await pipeline.verify(attest_result.bundle, receipt_hash)

        assert verify_result.get("rekor") is True


class TestNoNetworkAttestation:
    """Tests that don't require network access."""

    @pytest.mark.asyncio
    async def test_no_chains_enabled(self):
        """Test attestation with no chains enabled."""
        config = AttestationConfig(
            rekor_enabled=False,
            eas_enabled=False,
            solana_enabled=False,
        )
        pipeline = AttestationPipeline(config)

        result = await pipeline.attest("abc123")

        assert result.success is False
        assert "No attestation chains enabled" in result.errors

    @pytest.mark.asyncio
    async def test_eas_not_implemented(self):
        """Test that EAS returns placeholder."""
        config = AttestationConfig(
            rekor_enabled=False,
            eas_enabled=True,
        )
        pipeline = AttestationPipeline(config)
        pipeline.load_signing_key()

        # Should not raise, but EAS attestation returns None
        result = await pipeline._attest_eas("abc123", {"data": "test"})
        assert result is None

    @pytest.mark.asyncio
    async def test_solana_not_implemented(self):
        """Test that Solana returns placeholder."""
        config = AttestationConfig(
            rekor_enabled=False,
            solana_enabled=True,
        )
        pipeline = AttestationPipeline(config)
        pipeline.load_signing_key()

        # Should not raise, but Solana attestation returns None
        result = await pipeline._attest_solana("abc123")
        assert result is None

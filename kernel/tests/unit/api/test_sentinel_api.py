"""Tests for the Sentinel Gateway API endpoint."""

from __future__ import annotations

import json
from typing import Any
from unittest.mock import MagicMock, patch

import pytest
from nacl.encoding import HexEncoder
from nacl.signing import SigningKey

from cyntra.infra.api.routes.sentinel import (
    MessageContext,
    RunCapsule,
    SentinelKeypair,
    SentinelName,
    SentinelRequest,
    SentinelResponse,
    SENTINEL_TOOLCHAIN_MAP,
    sign_capsule,
    verify_request_signature,
)
from cyntra.trust.primitives.canonical_json import canonicalize


class TestSentinelKeypair:
    """Tests for SentinelKeypair crypto operations."""

    def test_generate_creates_valid_keypair(self) -> None:
        """Generate creates a working keypair."""
        keypair = SentinelKeypair.generate()
        assert keypair.public_key_hex
        assert len(keypair.public_key_hex) == 64  # 32 bytes hex-encoded

    def test_from_seed_hex_reconstructs_same_keypair(self) -> None:
        """Loading from seed produces the same public key."""
        keypair = SentinelKeypair.generate()
        seed_hex = keypair._signing_key.encode(encoder=HexEncoder).decode()

        reconstructed = SentinelKeypair.from_seed_hex(seed_hex)
        assert reconstructed.public_key_hex == keypair.public_key_hex

    def test_from_seed_hex_handles_0x_prefix(self) -> None:
        """Seed hex can have 0x prefix."""
        keypair = SentinelKeypair.generate()
        seed_hex = "0x" + keypair._signing_key.encode(encoder=HexEncoder).decode()

        reconstructed = SentinelKeypair.from_seed_hex(seed_hex)
        assert reconstructed.public_key_hex == keypair.public_key_hex

    def test_sign_produces_valid_signature(self) -> None:
        """Sign produces hex-encoded signature."""
        keypair = SentinelKeypair.generate()
        signature = keypair.sign(b"test message")

        assert signature
        assert len(signature) == 128  # 64 bytes hex-encoded
        # Verify it's valid hex
        bytes.fromhex(signature)

    def test_load_or_generate_creates_new_key(self, tmp_path) -> None:
        """load_or_generate creates key file if not exists."""
        key_path = tmp_path / "test.key"
        assert not key_path.exists()

        keypair = SentinelKeypair.load_or_generate(key_path)

        assert key_path.exists()
        assert keypair.public_key_hex

    def test_load_or_generate_loads_existing_key(self, tmp_path) -> None:
        """load_or_generate loads existing key file."""
        key_path = tmp_path / "test.key"

        # Create initial keypair
        keypair1 = SentinelKeypair.load_or_generate(key_path)

        # Load should return same keypair
        keypair2 = SentinelKeypair.load_or_generate(key_path)

        assert keypair1.public_key_hex == keypair2.public_key_hex


class TestSentinelRequest:
    """Tests for SentinelRequest model and signing."""

    def _create_signed_request(
        self,
        sentinel: SentinelName = SentinelName.OPUS,
        prompt: str = "Test prompt",
        context: list[MessageContext] | None = None,
        sender_keypair: SentinelKeypair | None = None,
    ) -> tuple[SentinelRequest, SentinelKeypair]:
        """Helper to create a properly signed request."""
        if sender_keypair is None:
            sender_keypair = SentinelKeypair.generate()

        # Build signing data
        signing_data: dict[str, Any] = {
            "sentinel": sentinel.value,
            "prompt": prompt,
            "sender_pubkey": sender_keypair.public_key_hex,
        }
        if context:
            signing_data["context"] = [msg.model_dump() for msg in context]

        # Sign
        canonical = canonicalize(signing_data).encode("utf-8")
        signature = sender_keypair.sign(canonical)

        request = SentinelRequest(
            sentinel=sentinel,
            prompt=prompt,
            context=context,
            sender_pubkey=sender_keypair.public_key_hex,
            signature=signature,
        )

        return request, sender_keypair

    def test_to_signing_dict_excludes_signature(self) -> None:
        """to_signing_dict excludes the signature field."""
        request, _ = self._create_signed_request()
        signing_dict = request.to_signing_dict()

        assert "signature" not in signing_dict
        assert "sentinel" in signing_dict
        assert "prompt" in signing_dict

    def test_canonical_bytes_is_deterministic(self) -> None:
        """canonical_bytes produces consistent output."""
        request, _ = self._create_signed_request(prompt="Hello world")

        bytes1 = request.canonical_bytes()
        bytes2 = request.canonical_bytes()

        assert bytes1 == bytes2

    def test_verify_request_signature_valid(self) -> None:
        """Valid signature passes verification."""
        request, _ = self._create_signed_request()

        # Should not raise
        result = verify_request_signature(request)
        assert result is True

    def test_verify_request_signature_invalid(self) -> None:
        """Invalid signature raises HTTPException."""
        request, _ = self._create_signed_request()

        # Tamper with the signature
        bad_sig = "a" * 128  # Invalid signature
        request = SentinelRequest(
            sentinel=request.sentinel,
            prompt=request.prompt,
            context=request.context,
            sender_pubkey=request.sender_pubkey,
            signature=bad_sig,
        )

        with pytest.raises(Exception) as exc_info:
            verify_request_signature(request)
        assert exc_info.value.status_code == 401

    def test_verify_request_signature_wrong_key(self) -> None:
        """Signature from wrong key fails verification."""
        # Sign with one key
        request, _ = self._create_signed_request()

        # But claim it's from a different key
        other_keypair = SentinelKeypair.generate()
        request = SentinelRequest(
            sentinel=request.sentinel,
            prompt=request.prompt,
            context=request.context,
            sender_pubkey=other_keypair.public_key_hex,  # Different sender
            signature=request.signature,  # Original signature
        )

        with pytest.raises(Exception) as exc_info:
            verify_request_signature(request)
        assert exc_info.value.status_code == 401

    def test_request_with_context(self) -> None:
        """Request with message context signs correctly."""
        context = [
            MessageContext(role="user", content="Previous message"),
            MessageContext(role="assistant", content="Previous response"),
        ]
        request, _ = self._create_signed_request(context=context)

        # Should verify successfully
        assert verify_request_signature(request) is True


class TestRunCapsule:
    """Tests for RunCapsule signing."""

    def test_sign_capsule_produces_valid_signature(self) -> None:
        """sign_capsule produces verifiable signature."""
        capsule = RunCapsule(
            capsule_id="test-123",
            capsule_uri="/api/sentinel/capsule/test-123",
            run_id="test-123",
            sentinel="opus",
            toolchain="claude",
            status="pending",
            created_at="2025-01-01T00:00:00Z",
        )

        keypair = SentinelKeypair.generate()
        signature = sign_capsule(capsule, keypair)

        assert signature
        assert len(signature) == 128  # 64 bytes hex-encoded

    def test_capsule_signature_is_deterministic(self) -> None:
        """Same capsule produces same signature."""
        capsule = RunCapsule(
            capsule_id="test-123",
            capsule_uri="/api/sentinel/capsule/test-123",
            run_id="test-123",
            sentinel="opus",
            toolchain="claude",
            status="pending",
            created_at="2025-01-01T00:00:00Z",
        )

        keypair = SentinelKeypair.generate()
        sig1 = sign_capsule(capsule, keypair)
        sig2 = sign_capsule(capsule, keypair)

        assert sig1 == sig2


class TestSentinelToolchainMapping:
    """Tests for sentinel to toolchain mapping."""

    def test_opus_maps_to_claude(self) -> None:
        """Opus sentinel routes to claude toolchain."""
        assert SENTINEL_TOOLCHAIN_MAP[SentinelName.OPUS] == "claude"

    def test_baia_maps_to_codex(self) -> None:
        """Baia sentinel routes to codex toolchain."""
        assert SENTINEL_TOOLCHAIN_MAP[SentinelName.BAIA] == "codex"

    def test_alpha_maps_to_opencode(self) -> None:
        """Alpha sentinel routes to opencode toolchain."""
        assert SENTINEL_TOOLCHAIN_MAP[SentinelName.ALPHA] == "opencode"

    def test_all_sentinels_have_mapping(self) -> None:
        """Every sentinel has a toolchain mapping."""
        for sentinel in SentinelName:
            assert sentinel in SENTINEL_TOOLCHAIN_MAP


class TestSentinelResponse:
    """Tests for SentinelResponse model."""

    def test_response_includes_all_fields(self) -> None:
        """SentinelResponse contains required fields."""
        capsule = RunCapsule(
            capsule_id="test-123",
            capsule_uri="/api/sentinel/capsule/test-123",
            run_id="test-123",
            sentinel="opus",
            toolchain="claude",
            status="pending",
            created_at="2025-01-01T00:00:00Z",
        )

        response = SentinelResponse(
            capsule=capsule,
            sentinel_pubkey="a" * 64,
            signature="b" * 128,
        )

        assert response.capsule == capsule
        assert response.sentinel_pubkey == "a" * 64
        assert response.signature == "b" * 128

    def test_response_serializes_to_json(self) -> None:
        """SentinelResponse can be serialized to JSON."""
        capsule = RunCapsule(
            capsule_id="test-123",
            capsule_uri="/api/sentinel/capsule/test-123",
            run_id="test-123",
            sentinel="opus",
            toolchain="claude",
            status="success",
            created_at="2025-01-01T00:00:00Z",
            response="Test response",
            proof_hash="abc123",
        )

        response = SentinelResponse(
            capsule=capsule,
            sentinel_pubkey="a" * 64,
            signature="b" * 128,
        )

        json_str = response.model_dump_json()
        parsed = json.loads(json_str)

        assert parsed["capsule"]["capsule_id"] == "test-123"
        assert parsed["capsule"]["response"] == "Test response"
        assert parsed["sentinel_pubkey"] == "a" * 64


class TestMessageContext:
    """Tests for MessageContext model."""

    def test_message_context_required_fields(self) -> None:
        """MessageContext requires role and content."""
        msg = MessageContext(role="user", content="Hello")
        assert msg.role == "user"
        assert msg.content == "Hello"
        assert msg.timestamp is None

    def test_message_context_with_timestamp(self) -> None:
        """MessageContext can include timestamp."""
        msg = MessageContext(
            role="assistant",
            content="Response",
            timestamp="2025-01-01T00:00:00Z",
        )
        assert msg.timestamp == "2025-01-01T00:00:00Z"

    def test_message_context_serializes(self) -> None:
        """MessageContext serializes correctly."""
        msg = MessageContext(role="user", content="Test")
        data = msg.model_dump()

        assert data["role"] == "user"
        assert data["content"] == "Test"

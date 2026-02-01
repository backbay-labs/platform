"""Tests for encryption envelope helpers."""

from cyntra.trust.primitives.envelope import (
    create_envelope,
    generate_data_key,
    generate_x25519_keypair,
    unwrap_envelope_key,
)


def test_generate_data_key_length() -> None:
    key = generate_data_key(24)
    assert isinstance(key, bytes)
    assert len(key) == 24


def test_envelope_wrap_roundtrip() -> None:
    bundle_hash = "0x" + "11" * 32
    data_key = b"\x02" * 32
    private_key, public_key = generate_x25519_keypair()
    recipients = {"wallet:solana:abc": public_key}
    nonce = b"\x00" * 24

    envelope = create_envelope(
        bundle_hash,
        data_key,
        recipients,
        nonce=nonce,
        metadata={"report_id": "incident-123"},
    )

    unwrapped = unwrap_envelope_key(
        envelope,
        recipient="wallet:solana:abc",
        recipient_private_key=private_key,
    )

    assert unwrapped == data_key
    assert envelope.bundle_hash == bundle_hash

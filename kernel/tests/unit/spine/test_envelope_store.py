"""Tests for Spine envelope hashing/signing and storage."""

from __future__ import annotations

from cyntra.trust.spine.crypto import (
    Ed25519Keypair,
    compute_envelope_hash,
    issuer_from_public_key_hex,
    sign_envelope,
    verify_envelope_signature,
)
from cyntra.trust.spine.schemas import SignedEnvelope
from cyntra.trust.spine.store.envelopes import EnvelopeStore


def _make_signed_envelope(*, keypair: Ed25519Keypair, seq: int, prev: str | None, fact: dict) -> dict:
    issuer = issuer_from_public_key_hex(keypair.public_key_hex)
    env = SignedEnvelope.new_unsigned(issuer=issuer, seq=seq, prev_envelope_hash=prev, fact=fact)
    d = env.to_dict()
    d["envelope_hash"] = compute_envelope_hash(d)
    d["signature"] = sign_envelope(d, keypair)
    return d


def test_envelope_signature_roundtrip() -> None:
    keypair = Ed25519Keypair.generate()
    env = _make_signed_envelope(
        keypair=keypair,
        seq=0,
        prev=None,
        fact={"schema": "aegis.spine.fact.heartbeat.v1", "fact_id": "hb1"},
    )

    assert compute_envelope_hash(env) == env["envelope_hash"]
    assert verify_envelope_signature(env) is True


def test_envelope_store_dedupe_and_fork(tmp_path) -> None:
    store = EnvelopeStore(tmp_path / "envelopes.db")
    keypair = Ed25519Keypair.generate()

    env0 = _make_signed_envelope(
        keypair=keypair,
        seq=0,
        prev=None,
        fact={"schema": "aegis.spine.fact.heartbeat.v1", "fact_id": "hb1"},
    )

    res1 = store.insert(env0)
    assert res1.inserted is True
    assert res1.duplicate is False

    res2 = store.insert(env0)
    assert res2.inserted is False
    assert res2.duplicate is True

    # Same (issuer, seq) but different envelope_hash -> fork_detected
    env0b = _make_signed_envelope(
        keypair=keypair,
        seq=0,
        prev=None,
        fact={"schema": "aegis.spine.fact.heartbeat.v1", "fact_id": "hb2"},
    )
    res3 = store.insert(env0b)
    assert res3.inserted is True
    assert res3.fork_detected is True


def test_envelope_store_contiguous_chain(tmp_path) -> None:
    store = EnvelopeStore(tmp_path / "envelopes.db")
    keypair = Ed25519Keypair.generate()

    env0 = _make_signed_envelope(
        keypair=keypair,
        seq=0,
        prev=None,
        fact={"schema": "aegis.spine.fact.heartbeat.v1", "fact_id": "hb1"},
    )
    r0 = store.insert(env0)
    assert r0.extended_contiguous_chain is True
    assert r0.out_of_order is False

    env1 = _make_signed_envelope(
        keypair=keypair,
        seq=1,
        prev=env0["envelope_hash"],
        fact={"schema": "aegis.spine.fact.heartbeat.v1", "fact_id": "hb2"},
    )
    r1 = store.insert(env1)
    assert r1.extended_contiguous_chain is True
    assert r1.out_of_order is False

    head = store.get_contiguous_head(issuer=env0["issuer"])
    assert head == (1, env1["envelope_hash"])


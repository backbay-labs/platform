"""Security/control-plane behaviors for Spine transports."""

from __future__ import annotations

import asyncio
import json
from datetime import UTC, datetime, timedelta

from cyntra.trust.spine.capabilities import sign_capability_token
from cyntra.trust.spine.crypto import (
    Ed25519Keypair,
    compute_envelope_hash,
    issuer_from_public_key_hex,
    sign_envelope,
)
from cyntra.trust.spine.reticulum.node import ReticulumAdapter, ReticulumAdapterConfig
from cyntra.trust.spine.schemas import SignedEnvelope, SyncResponse


def _now_iso_z() -> str:
    return datetime.now(UTC).replace(microsecond=0).isoformat().replace("+00:00", "Z")


async def test_capability_token_required_accepts_valid_token(tmp_path) -> None:
    a = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "a", host_mode="inproc"))
    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b",
            host_mode="inproc",
            require_capability_token_for_fact_schemas=["aegis.spine.fact.heartbeat.v1"],
        )
    )

    await a.start()
    await b.start()

    a.config.peers = [b.address]
    b.config.peers = [a.address]

    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_no_token",
            "node_id": a.issuer,
            "status": "healthy",
            "sent_at": "demo",
        }
    )

    await asyncio.sleep(0.05)
    assert b.store.get(env.envelope_hash) is None

    now = datetime.now(UTC).replace(microsecond=0)
    token = {
        "token_id": "tok_hb",
        "issuer": a.issuer,
        "subject": a.issuer,
        "scopes": ["facts:publish:heartbeat"],
        "constraints": None,
        "not_before": now.isoformat().replace("+00:00", "Z"),
        "expires_at": (now + timedelta(hours=1)).isoformat().replace("+00:00", "Z"),
        "revocation_id": None,
    }
    token = sign_capability_token(token, a.keypair)

    env2 = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_with_token",
            "node_id": a.issuer,
            "status": "healthy",
            "sent_at": "demo",
        },
        capability_token=token,
    )

    await asyncio.sleep(0.05)
    assert b.store.get(env2.envelope_hash) is not None

    await a.stop()
    await b.stop()


async def test_policy_delta_requires_policy_publish_scope(tmp_path) -> None:
    a = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "a", host_mode="inproc"))
    b = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "b", host_mode="inproc"))

    await a.start()
    await b.start()

    a.config.peers = [b.address]
    b.config.peers = [a.address]

    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.policy_delta.v1",
            "fact_id": "pd_no_token",
            "node_id": a.issuer,
            "issued_at": _now_iso_z(),
        }
    )
    await asyncio.sleep(0.05)
    assert b.store.get(env.envelope_hash) is None

    now = datetime.now(UTC).replace(microsecond=0)
    token_bad = sign_capability_token(
        {
            "token_id": "tok_policy_bad",
            "issuer": a.issuer,
            "subject": a.issuer,
            "scopes": ["facts:publish:policy_delta"],
            "constraints": None,
            "not_before": now.isoformat().replace("+00:00", "Z"),
            "expires_at": (now + timedelta(hours=1)).isoformat().replace("+00:00", "Z"),
            "revocation_id": None,
        },
        a.keypair,
    )

    env2 = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.policy_delta.v1",
            "fact_id": "pd_bad_scope",
            "node_id": a.issuer,
            "issued_at": _now_iso_z(),
        },
        capability_token=token_bad,
    )
    await asyncio.sleep(0.05)
    assert b.store.get(env2.envelope_hash) is None

    token_good = sign_capability_token(
        {
            "token_id": "tok_policy_good",
            "issuer": a.issuer,
            "subject": a.issuer,
            "scopes": ["policy:publish"],
            "constraints": None,
            "not_before": now.isoformat().replace("+00:00", "Z"),
            "expires_at": (now + timedelta(hours=1)).isoformat().replace("+00:00", "Z"),
            "revocation_id": None,
        },
        a.keypair,
    )

    env3 = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.policy_delta.v1",
            "fact_id": "pd_good_scope",
            "node_id": a.issuer,
            "issued_at": _now_iso_z(),
        },
        capability_token=token_good,
    )
    await asyncio.sleep(0.05)
    assert b.store.get(env3.envelope_hash) is not None

    await a.stop()
    await b.stop()


async def test_revocation_requires_revocation_publish_scope(tmp_path) -> None:
    a = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "a", host_mode="inproc"))
    b = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "b", host_mode="inproc"))

    await a.start()
    await b.start()

    a.config.peers = [b.address]
    b.config.peers = [a.address]

    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.revocation.v1",
            "fact_id": "rev_no_token",
            "node_id": a.issuer,
            "targets": [{"type": "node_id", "value": "aegis:ed25519:deadbeef"}],
            "issued_at": _now_iso_z(),
        }
    )
    await asyncio.sleep(0.05)
    assert b.store.get(env.envelope_hash) is None

    now = datetime.now(UTC).replace(microsecond=0)
    token_bad = sign_capability_token(
        {
            "token_id": "tok_rev_bad",
            "issuer": a.issuer,
            "subject": a.issuer,
            "scopes": ["facts:publish:revocation"],
            "constraints": None,
            "not_before": now.isoformat().replace("+00:00", "Z"),
            "expires_at": (now + timedelta(hours=1)).isoformat().replace("+00:00", "Z"),
            "revocation_id": None,
        },
        a.keypair,
    )

    env2 = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.revocation.v1",
            "fact_id": "rev_bad_scope",
            "node_id": a.issuer,
            "targets": [{"type": "node_id", "value": "aegis:ed25519:deadbeef"}],
            "issued_at": _now_iso_z(),
        },
        capability_token=token_bad,
    )
    await asyncio.sleep(0.05)
    assert b.store.get(env2.envelope_hash) is None

    token_good = sign_capability_token(
        {
            "token_id": "tok_rev_good",
            "issuer": a.issuer,
            "subject": a.issuer,
            "scopes": ["revocation:publish"],
            "constraints": None,
            "not_before": now.isoformat().replace("+00:00", "Z"),
            "expires_at": (now + timedelta(hours=1)).isoformat().replace("+00:00", "Z"),
            "revocation_id": None,
        },
        a.keypair,
    )

    env3 = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.revocation.v1",
            "fact_id": "rev_good_scope",
            "node_id": a.issuer,
            "targets": [{"type": "node_id", "value": "aegis:ed25519:deadbeef"}],
            "issued_at": _now_iso_z(),
        },
        capability_token=token_good,
    )
    await asyncio.sleep(0.05)
    assert b.store.get(env3.envelope_hash) is not None

    await a.stop()
    await b.stop()


async def test_inproc_fragmentation_delivers_large_envelope(tmp_path) -> None:
    a = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "a",
            host_mode="inproc",
            host_max_payload_bytes=80,
        )
    )
    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b",
            host_mode="inproc",
            host_max_payload_bytes=80,
        )
    )

    await a.start()
    await b.start()

    a.config.peers = [b.address]
    b.config.peers = [a.address]

    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_large",
            "node_id": a.issuer,
            "status": "healthy",
            "sent_at": "demo",
            "payload": "x" * 2000,
        }
    )

    await asyncio.sleep(0.1)
    assert b.store.get(env.envelope_hash) is not None

    await a.stop()
    await b.stop()


async def test_revocation_bypasses_rate_limit(tmp_path) -> None:
    a = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "a", host_mode="inproc"))
    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b",
            host_mode="inproc",
            inbound_bytes_per_sec=1,
            inbound_bytes_burst=0,
            inbound_messages_per_sec=1.0,
            inbound_messages_burst=0.0,
        )
    )

    await a.start()
    await b.start()

    a.config.peers = [b.address]
    b.config.peers = [a.address]

    hb = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_rate_limited",
            "node_id": a.issuer,
            "status": "healthy",
            "sent_at": "demo",
        }
    )
    await asyncio.sleep(0.05)
    assert b.store.get(hb.envelope_hash) is None

    now = datetime.now(UTC).replace(microsecond=0)
    token = sign_capability_token(
        {
            "token_id": "tok_rev_allow",
            "issuer": a.issuer,
            "subject": a.issuer,
            "scopes": ["revocation:publish"],
            "constraints": None,
            "not_before": now.isoformat().replace("+00:00", "Z"),
            "expires_at": (now + timedelta(hours=1)).isoformat().replace("+00:00", "Z"),
            "revocation_id": None,
        },
        a.keypair,
    )

    rev = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.revocation.v1",
            "fact_id": "rev_bypass",
            "node_id": a.issuer,
            "targets": [{"type": "node_id", "value": "aegis:ed25519:deadbeef"}],
            "issued_at": _now_iso_z(),
        },
        capability_token=token,
    )

    await asyncio.sleep(0.05)
    assert b.store.get(rev.envelope_hash) is not None

    await a.stop()
    await b.stop()


async def test_unknown_issuer_quota_limits_storage_when_enabled(tmp_path) -> None:
    trusted = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "trusted",
            host_mode="inproc",
            peers=[],
        )
    )
    await trusted.start()
    try:
        b = ReticulumAdapter(
            ReticulumAdapterConfig(
                data_dir=tmp_path / "b",
                host_mode="inproc",
                peers=[],
                trusted_issuers=[trusted.issuer],
                accept_unknown_issuers=True,
                unknown_issuer_max_envelopes_per_issuer=1,
                unknown_issuer_max_total_envelopes=10,
                enable_auto_sync=False,
            )
        )
        await b.start()
        try:
            attacker_key = Ed25519Keypair.generate()
            attacker_issuer = issuer_from_public_key_hex(attacker_key.public_key_hex)

            def make_env(seq: int, prev: str | None, fact_id: str) -> dict:
                env = SignedEnvelope.new_unsigned(
                    issuer=attacker_issuer,
                    seq=seq,
                    prev_envelope_hash=prev,
                    fact={
                        "schema": "aegis.spine.fact.heartbeat.v1",
                        "fact_id": fact_id,
                        "node_id": attacker_issuer,
                        "status": "healthy",
                        "sent_at": _now_iso_z(),
                    },
                )
                d = env.to_dict()
                d["envelope_hash"] = compute_envelope_hash(d)
                d["signature"] = sign_envelope(d, attacker_key)
                return d

            env0 = make_env(0, None, "hb0")
            env1 = make_env(1, env0["envelope_hash"], "hb1")

            await b._on_message(json.dumps(env0, separators=(",", ":"), sort_keys=True).encode("utf-8"), sender="peer")
            await b._on_message(json.dumps(env1, separators=(",", ":"), sort_keys=True).encode("utf-8"), sender="peer")

            assert b.store.count_by_issuer(attacker_issuer) == 1
            assert b.store.get(env0["envelope_hash"]) is not None
            assert b.store.get(env1["envelope_hash"]) is None
        finally:
            await b.stop()
    finally:
        await trusted.stop()


async def test_prev_hash_mismatch_emits_incident(tmp_path) -> None:
    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b",
            host_mode="inproc",
            peers=[],
            enable_auto_sync=False,
        )
    )
    await b.start()

    attacker_key = Ed25519Keypair.generate()
    attacker_issuer = issuer_from_public_key_hex(attacker_key.public_key_hex)

    def make_env(seq: int, prev: str | None, fact_id: str) -> dict:
        env = SignedEnvelope.new_unsigned(
            issuer=attacker_issuer,
            seq=seq,
            prev_envelope_hash=prev,
            fact={
                "schema": "aegis.spine.fact.heartbeat.v1",
                "fact_id": fact_id,
                "node_id": attacker_issuer,
                "status": "healthy",
                "sent_at": _now_iso_z(),
            },
        )
        d = env.to_dict()
        d["envelope_hash"] = compute_envelope_hash(d)
        d["signature"] = sign_envelope(d, attacker_key)
        return d

    env0 = make_env(0, None, "hb_ok")
    env1 = make_env(1, "0x" + "11" * 32, "hb_bad_prev")

    await b._on_message(json.dumps(env0, separators=(",", ":"), sort_keys=True).encode("utf-8"), sender="peer")
    await b._on_message(json.dumps(env1, separators=(",", ":"), sort_keys=True).encode("utf-8"), sender="peer")

    assert b.store.count_by_fact_schema("aegis.spine.fact.incident.v1") >= 1

    await b.stop()


async def test_sync_responses_try_to_fit_within_max_payload(tmp_path) -> None:
    # Prepare a store with two envelopes so we can choose a max_payload_bytes that fits
    # one sync_response but not a two-envelope response.
    prep = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "a",
            host_mode="inproc",
            peers=[],
            announce_period_secs=0,
            host_max_payload_bytes=10_000,
        )
    )
    await prep.start()

    env0 = await prep.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_0",
            "node_id": prep.issuer,
            "status": "healthy",
            "sent_at": "0",
        }
    )
    env1 = await prep.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_1",
            "node_id": prep.issuer,
            "status": "healthy",
            "sent_at": "1",
        }
    )

    probe_env0 = SyncResponse(
        schema="aegis.spine.sync_response.v1",
        issuer=prep.issuer,
        from_seq=0,
        envelopes=[env0.to_dict()],
        done=False,
    ).to_dict()
    probe_env1 = SyncResponse(
        schema="aegis.spine.sync_response.v1",
        issuer=prep.issuer,
        from_seq=1,
        envelopes=[env1.to_dict()],
        done=True,
    ).to_dict()
    probe_two = SyncResponse(
        schema="aegis.spine.sync_response.v1",
        issuer=prep.issuer,
        from_seq=0,
        envelopes=[env0.to_dict(), env1.to_dict()],
        done=False,
    ).to_dict()
    size_one = max(len(prep._encode(probe_env0)), len(prep._encode(probe_env1)))
    size_two = len(prep._encode(probe_two))

    assert size_two > size_one

    await prep.stop()

    max_payload = size_one + 8
    assert max_payload < size_two

    a = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "a",
            host_mode="inproc",
            peers=[],
            announce_period_secs=0,
            host_max_payload_bytes=max_payload,
        )
    )
    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b",
            host_mode="inproc",
            peers=[],
            announce_period_secs=0,
            host_max_payload_bytes=max_payload,
        )
    )

    from cyntra.trust.spine.reticulum import host as rhost

    delivered: list[bytes] = []
    orig_deliver = rhost._INPROC_BUS.deliver

    async def _wrapped_deliver(sender: str, to: str, payload: bytes) -> None:
        delivered.append(payload)
        await orig_deliver(sender=sender, to=to, payload=payload)

    rhost._INPROC_BUS.deliver = _wrapped_deliver  # type: ignore[attr-defined]
    try:
        await a.start()
        await b.start()

        a.config.peers = [b.address]
        b.config.peers = [a.address]

        await a.announce_head()
        for _ in range(50):
            if b.store.get(env0.envelope_hash) and b.store.get(env1.envelope_hash):
                break
            await asyncio.sleep(0.05)

        assert b.store.get(env0.envelope_hash) is not None
        assert b.store.get(env1.envelope_hash) is not None

        # With max_payload chosen to fit the one-envelope sync_response, the adapter should
        # avoid host-level fragmentation (no F1 frames) during this sync.
        assert not any(p.startswith(b"F1") for p in delivered)
    finally:
        rhost._INPROC_BUS.deliver = orig_deliver  # type: ignore[attr-defined]
        await a.stop()
        await b.stop()


async def test_zlib_decode_respects_max_decompressed_bytes(tmp_path) -> None:
    a = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "a",
            host_mode="inproc",
            compress_zlib=True,
            compress_min_bytes=0,
        )
    )
    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b",
            host_mode="inproc",
            max_decompressed_bytes=200,
        )
    )

    await a.start()
    await b.start()

    a.config.peers = [b.address]
    b.config.peers = [a.address]

    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_zlib_too_large",
            "node_id": a.issuer,
            "status": "healthy",
            "sent_at": "demo",
            "payload": "x" * 5000,
        }
    )
    await asyncio.sleep(0.05)
    assert b.store.get(env.envelope_hash) is None

    await a.stop()
    await b.stop()


async def test_fork_detection_emits_incident(tmp_path) -> None:
    b = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "b", host_mode="inproc", peers=[]))
    await b.start()

    attacker_key = Ed25519Keypair.generate()
    attacker_issuer = issuer_from_public_key_hex(attacker_key.public_key_hex)

    def make_env(fact_id: str) -> dict:
        env = SignedEnvelope.new_unsigned(
            issuer=attacker_issuer,
            seq=0,
            prev_envelope_hash=None,
            fact={
                "schema": "aegis.spine.fact.heartbeat.v1",
                "fact_id": fact_id,
                "node_id": attacker_issuer,
                "status": "healthy",
                "sent_at": _now_iso_z(),
            },
        )
        d = env.to_dict()
        d["envelope_hash"] = compute_envelope_hash(d)
        d["signature"] = sign_envelope(d, attacker_key)
        return d

    env1 = make_env("hb_fork_1")
    env2 = make_env("hb_fork_2")  # same (issuer, seq), different hash

    await b._on_message(json.dumps(env1, separators=(",", ":"), sort_keys=True).encode("utf-8"), sender="peer")
    await b._on_message(json.dumps(env2, separators=(",", ":"), sort_keys=True).encode("utf-8"), sender="peer")

    # Incident emitted by receiver on fork detection.
    assert b.store.count_by_fact_schema("aegis.spine.fact.incident.v1") >= 1

    await b.stop()

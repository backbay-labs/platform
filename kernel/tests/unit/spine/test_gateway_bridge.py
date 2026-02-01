"""Tests for the Spine plane gateway bridge."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Awaitable, Callable
from dataclasses import dataclass

import pytest

from cyntra.trust.spine.capabilities import sign_capability_token
from cyntra.trust.spine.crypto import (
    Ed25519Keypair,
    compute_envelope_hash,
    issuer_from_public_key_hex,
    sign_envelope,
)
from cyntra.trust.spine.gateway.bridge import SpinePlaneBridge, SpinePlaneBridgeConfig
from cyntra.trust.spine.gateway.nats_plane import NATSPlaneConfig, NATSPlaneHost
from cyntra.trust.spine.schemas import SignedEnvelope


@dataclass
class _FakePlaneHost:
    name: str
    published: list[tuple[str | None, bytes]]
    _handler: Callable[[bytes, str, str | None], Awaitable[None]] | None = None

    @property
    def is_available(self) -> bool:
        return True

    def on_message(self, handler: Callable[[bytes, str, str | None], Awaitable[None]]) -> None:
        self._handler = handler

    async def start(self) -> None:
        return

    async def stop(self) -> None:
        return

    async def publish(self, payload: bytes, *, channel: str | None = None) -> None:
        self.published.append((channel, payload))

    async def inject(self, payload: bytes, *, sender: str, channel: str | None = None) -> None:
        assert self._handler is not None
        await self._handler(payload, sender, channel)


class _FakeNATSHost(NATSPlaneHost):
    def __init__(self) -> None:
        # Don't call super(): we don't want network deps in unit tests.
        self.config = NATSPlaneConfig(subject="aegis.spine.v1", subscribe_subjects=[], name="nats")
        self.published: list[tuple[str | None, bytes]] = []
        self._handler: Callable[[bytes, str, str | None], Awaitable[None]] | None = None
        self._running = False

    @property
    def is_available(self) -> bool:
        return True

    def on_message(self, handler: Callable[[bytes, str, str | None], Awaitable[None]]) -> None:
        self._handler = handler

    async def start(self) -> None:
        self._running = True

    async def stop(self) -> None:
        self._running = False

    async def publish(self, payload: bytes, *, channel: str | None = None) -> None:
        self.published.append((channel, payload))

    async def inject(self, payload: bytes, *, channel: str | None) -> None:
        assert self._handler is not None
        await self._handler(payload, "nats", channel)


def _make_signed_envelope(
    *,
    keypair: Ed25519Keypair,
    seq: int,
    prev: str | None,
    fact: dict,
    token: dict | None = None,
) -> dict:
    issuer = issuer_from_public_key_hex(keypair.public_key_hex)
    env = SignedEnvelope.new_unsigned(
        issuer=issuer,
        seq=seq,
        prev_envelope_hash=prev,
        fact=fact,
        capability_token=token,
    )
    d = env.to_dict()
    d["envelope_hash"] = compute_envelope_hash(d)
    d["signature"] = sign_envelope(d, keypair)
    return d


async def _wait_for(condition: Callable[[], bool], *, timeout: float = 0.5) -> None:
    deadline = asyncio.get_running_loop().time() + timeout
    while asyncio.get_running_loop().time() < deadline:
        if condition():
            return
        await asyncio.sleep(0.01)
    assert condition()


@pytest.mark.asyncio
async def test_gateway_default_deny_drops_unknown_fact_schema(tmp_path) -> None:
    a = _FakePlaneHost(name="a", published=[])
    b = _FakePlaneHost(name="b", published=[])

    bridge = SpinePlaneBridge(
        hosts=[a, b],
        config=SpinePlaneBridgeConfig(data_dir=tmp_path, audit_log_enabled=False, ledger_log_enabled=False),
    )
    await bridge.start()
    try:
        keypair = Ed25519Keypair.generate()
        env = _make_signed_envelope(
            keypair=keypair,
            seq=0,
            prev=None,
            fact={"schema": "aegis.spine.fact.unknown.v1", "fact_id": "x"},
        )
        payload = json.dumps(env, separators=(",", ":"), sort_keys=True).encode("utf-8")

        await a.inject(payload, sender="peer")

        await asyncio.sleep(0.05)
        assert b.published == []
    finally:
        await bridge.stop()


@pytest.mark.asyncio
async def test_gateway_priority_scheduling_revocation_beats_heartbeat(tmp_path) -> None:
    a = _FakePlaneHost(name="a", published=[])
    b = _FakePlaneHost(name="b", published=[])

    bridge = SpinePlaneBridge(
        hosts=[a, b],
        config=SpinePlaneBridgeConfig(
            data_dir=tmp_path,
            audit_log_enabled=False,
            ledger_log_enabled=False,
            forward_heartbeats=True,
        ),
    )
    await bridge.start()
    try:
        keypair = Ed25519Keypair.generate()
        issuer = issuer_from_public_key_hex(keypair.public_key_hex)

        token = sign_capability_token(
            {
                "token_id": "tok_rev",
                "issuer": issuer,
                "subject": issuer,
                "scopes": ["revocation:publish"],
                "constraints": None,
                "not_before": "2026-01-01T00:00:00Z",
                "expires_at": "2027-01-01T00:00:00Z",
                "revocation_id": None,
            },
            keypair,
        )

        hb = _make_signed_envelope(
            keypair=keypair,
            seq=0,
            prev=None,
            fact={"schema": "aegis.spine.fact.heartbeat.v1", "fact_id": "hb", "node_id": issuer},
        )
        rev = _make_signed_envelope(
            keypair=keypair,
            seq=1,
            prev=hb["envelope_hash"],
            token=token,
            fact={
                "schema": "aegis.spine.fact.revocation.v1",
                "fact_id": "rev",
                "node_id": issuer,
                "targets": [{"type": "node_id", "value": "aegis:ed25519:deadbeef"}],
                "issued_at": "2026-01-01T00:00:00Z",
            },
        )

        await a.inject(json.dumps(hb, separators=(",", ":"), sort_keys=True).encode("utf-8"), sender="peer")
        await a.inject(json.dumps(rev, separators=(",", ":"), sort_keys=True).encode("utf-8"), sender="peer")

        await _wait_for(lambda: len(b.published) == 2)

        first = json.loads(b.published[0][1].decode("utf-8"))
        assert str((first.get("fact") or {}).get("schema") or "").endswith("revocation.v1")
    finally:
        await bridge.stop()


@pytest.mark.asyncio
async def test_gateway_sets_nats_subjects_from_fact_kind(tmp_path) -> None:
    src = _FakePlaneHost(name="src", published=[])
    nats = _FakeNATSHost()

    bridge = SpinePlaneBridge(
        hosts=[src, nats],
        config=SpinePlaneBridgeConfig(data_dir=tmp_path, audit_log_enabled=False, ledger_log_enabled=False),
    )
    await bridge.start()
    try:
        keypair = Ed25519Keypair.generate()
        env = _make_signed_envelope(
            keypair=keypair,
            seq=0,
            prev=None,
            fact={"schema": "aegis.spine.fact.incident.v1", "fact_id": "i"},
        )
        payload = json.dumps(env, separators=(",", ":"), sort_keys=True).encode("utf-8")

        await src.inject(payload, sender="peer")

        await _wait_for(lambda: len(nats.published) == 1)
        subject, _ = nats.published[0]
        assert subject == "aegis.spine.envelope.incident.v1"
    finally:
        await bridge.stop()


@pytest.mark.asyncio
async def test_gateway_drops_envelope_on_nats_subject_mismatch(tmp_path) -> None:
    a = _FakeNATSHost()
    b = _FakePlaneHost(name="b", published=[])

    bridge = SpinePlaneBridge(
        hosts=[a, b],
        config=SpinePlaneBridgeConfig(data_dir=tmp_path, audit_log_enabled=False, ledger_log_enabled=False),
    )
    await bridge.start()
    try:
        keypair = Ed25519Keypair.generate()
        env = _make_signed_envelope(
            keypair=keypair,
            seq=0,
            prev=None,
            fact={"schema": "aegis.spine.fact.incident.v1", "fact_id": "i"},
        )
        payload = json.dumps(env, separators=(",", ":"), sort_keys=True).encode("utf-8")

        # Wrong subject for incident envelopes.
        await a.inject(payload, channel="aegis.spine.envelope.run.v1")
        await asyncio.sleep(0.05)
        assert b.published == []
    finally:
        await bridge.stop()


@pytest.mark.asyncio
async def test_gateway_revocation_bypasses_rate_limit(tmp_path) -> None:
    a = _FakePlaneHost(name="a", published=[])
    b = _FakePlaneHost(name="b", published=[])

    bridge = SpinePlaneBridge(
        hosts=[a, b],
        config=SpinePlaneBridgeConfig(
            data_dir=tmp_path,
            audit_log_enabled=False,
            ledger_log_enabled=False,
            inbound_bytes_per_sec=1,
            inbound_bytes_burst=0,
            inbound_messages_per_sec=1.0,
            inbound_messages_burst=0.0,
        ),
    )
    await bridge.start()
    try:
        keypair = Ed25519Keypair.generate()
        issuer = issuer_from_public_key_hex(keypair.public_key_hex)

        token = sign_capability_token(
            {
                "token_id": "tok_rev",
                "issuer": issuer,
                "subject": issuer,
                "scopes": ["revocation:publish"],
                "constraints": None,
                "not_before": "2026-01-01T00:00:00Z",
                "expires_at": "2027-01-01T00:00:00Z",
                "revocation_id": None,
            },
            keypair,
        )

        hb = _make_signed_envelope(
            keypair=keypair,
            seq=0,
            prev=None,
            fact={"schema": "aegis.spine.fact.heartbeat.v1", "fact_id": "hb", "node_id": issuer},
        )
        hb_payload = json.dumps(hb, separators=(",", ":"), sort_keys=True).encode("utf-8")
        await a.inject(hb_payload, sender="peer")

        await asyncio.sleep(0.05)
        assert b.published == []

        rev = _make_signed_envelope(
            keypair=keypair,
            seq=1,
            prev=hb["envelope_hash"],
            token=token,
            fact={
                "schema": "aegis.spine.fact.revocation.v1",
                "fact_id": "rev",
                "node_id": issuer,
                "targets": [{"type": "node_id", "value": "aegis:ed25519:deadbeef"}],
                "issued_at": "2026-01-01T00:00:00Z",
            },
        )
        rev_payload = json.dumps(rev, separators=(",", ":"), sort_keys=True).encode("utf-8")
        await a.inject(rev_payload, sender="peer")

        await _wait_for(lambda: len(b.published) == 1)
    finally:
        await bridge.stop()


@pytest.mark.asyncio
async def test_gateway_emits_ledger_events(tmp_path) -> None:
    a = _FakePlaneHost(name="a", published=[])
    b = _FakePlaneHost(name="b", published=[])

    ledger_path = tmp_path / "ledger.jsonl"
    bridge = SpinePlaneBridge(
        hosts=[a, b],
        config=SpinePlaneBridgeConfig(
            data_dir=tmp_path,
            audit_log_enabled=False,
            ledger_log_enabled=True,
            ledger_log_path=ledger_path,
            ledger_log_buffer_size=1,
        ),
    )
    await bridge.start()
    try:
        keypair = Ed25519Keypair.generate()
        env = _make_signed_envelope(
            keypair=keypair,
            seq=0,
            prev=None,
            fact={"schema": "aegis.spine.fact.incident.v1", "fact_id": "i"},
        )
        payload = json.dumps(env, separators=(",", ":"), sort_keys=True).encode("utf-8")

        await a.inject(payload, sender="peer")
        await _wait_for(lambda: len(b.published) == 1)

        assert ledger_path.exists()
        lines = ledger_path.read_text(encoding="utf-8").splitlines()
        assert any(json.loads(ln).get("type") == "spine_gateway_forward" for ln in lines)
    finally:
        await bridge.stop()


@pytest.mark.asyncio
async def test_gateway_rate_limit_bucket_maps_are_bounded(tmp_path) -> None:
    a = _FakePlaneHost(name="a", published=[])
    b = _FakePlaneHost(name="b", published=[])

    bridge = SpinePlaneBridge(
        hosts=[a, b],
        config=SpinePlaneBridgeConfig(
            data_dir=tmp_path,
            audit_log_enabled=False,
            ledger_log_enabled=False,
            sender_bucket_max_entries=1,
        ),
    )
    await bridge.start()
    try:
        # Invalid payloads still exercise per-sender rate limit caches.
        payload = b"{}"
        await a.inject(payload, sender="peer1")
        await a.inject(payload, sender="peer2")

        assert len(bridge._inbound_bytes) <= 1
        assert len(bridge._inbound_msgs) <= 1
    finally:
        await bridge.stop()

"""Tests for envelope forwarding (gossip fanout)."""

from __future__ import annotations

import asyncio

from cyntra.trust.spine.reticulum.node import ReticulumAdapter, ReticulumAdapterConfig


async def test_envelope_forwarding_to_third_peer(tmp_path) -> None:
    a = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "a",
            host_mode="inproc",
            peers=[],
            announce_period_secs=0,
            forward_heartbeats=True,
        )
    )
    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b",
            host_mode="inproc",
            peers=[],
            announce_period_secs=0,
            forward_heartbeats=True,
        )
    )
    c = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "c",
            host_mode="inproc",
            peers=[],
            announce_period_secs=0,
            forward_heartbeats=True,
        )
    )

    await a.start()
    await b.start()
    await c.start()

    # A can reach B; B can reach C.
    a.config.peers = [b.address]
    b.config.peers = [a.address, c.address]
    c.config.peers = [b.address]

    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_forward",
            "node_id": a.issuer,
            "status": "healthy",
            "sent_at": "demo",
        }
    )

    for _ in range(40):
        if c.store.get(env.envelope_hash) is not None:
            break
        await asyncio.sleep(0.05)

    assert c.store.get(env.envelope_hash) is not None

    await a.stop()
    await b.stop()
    await c.stop()


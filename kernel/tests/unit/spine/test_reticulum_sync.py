"""Tests for Reticulum adapter catch-up sync behavior."""

from __future__ import annotations

import asyncio

from cyntra.trust.spine.reticulum.node import ReticulumAdapter, ReticulumAdapterConfig


async def test_head_announcement_triggers_chunked_sync(tmp_path) -> None:
    # A publishes several envelopes while B is not connected.
    a = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "a",
            host_mode="inproc",
            peers=[],
            max_sync_envelopes=2,  # force chunked responses
            announce_period_secs=0,  # manual announce in test
        )
    )
    await a.start()

    hashes: list[str] = []
    for i in range(5):
        env = await a.publish_fact(
            {
                "schema": "aegis.spine.fact.heartbeat.v1",
                "fact_id": f"hb_{i}",
                "node_id": a.issuer,
                "status": "healthy",
                "sent_at": f"{i}",
            }
        )
        hashes.append(env.envelope_hash)

    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b",
            host_mode="inproc",
            peers=[],
            announce_period_secs=0,
        )
    )
    await b.start()

    # Wire peers after startup so we can simulate the "offline then reconnect" case.
    a.config.peers = [b.address]
    b.config.peers = [a.address]

    # A announces its head, B requests catch-up and receives envelopes in chunks.
    await a.announce_head()

    for _ in range(40):
        if all(b.store.get(h) is not None for h in hashes):
            break
        await asyncio.sleep(0.05)

    assert all(b.store.get(h) is not None for h in hashes)

    await a.stop()
    await b.stop()


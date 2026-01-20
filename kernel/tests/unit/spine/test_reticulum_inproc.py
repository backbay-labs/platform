"""Tests for the in-process Reticulum adapter scaffold."""

from __future__ import annotations

import asyncio

from cyntra.trust.spine.reticulum.node import ReticulumAdapter, ReticulumAdapterConfig


async def test_inproc_adapters_exchange_envelope(tmp_path) -> None:
    a = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "a", host_mode="inproc"))
    b = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "b", host_mode="inproc"))

    await a.start()
    await b.start()

    a.config.peers = [b.address]
    b.config.peers = [a.address]

    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_demo",
            "node_id": a.issuer,
            "status": "healthy",
            "sent_at": "demo",
        }
    )

    await asyncio.sleep(0.05)
    assert b.store.get(env.envelope_hash) is not None

    await a.stop()
    await b.stop()


async def test_inproc_adapters_exchange_envelope_zlib(tmp_path) -> None:
    a = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "a_z",
            host_mode="inproc",
            compress_zlib=True,
            compress_min_bytes=0,  # always compress in this test
        )
    )
    b = ReticulumAdapter(ReticulumAdapterConfig(data_dir=tmp_path / "b_z", host_mode="inproc"))

    await a.start()
    await b.start()

    a.config.peers = [b.address]
    b.config.peers = [a.address]

    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.heartbeat.v1",
            "fact_id": "hb_demo_zlib",
            "node_id": a.issuer,
            "status": "healthy",
            "sent_at": "demo",
        }
    )

    await asyncio.sleep(0.05)
    assert b.store.get(env.envelope_hash) is not None

    await a.stop()
    await b.stop()

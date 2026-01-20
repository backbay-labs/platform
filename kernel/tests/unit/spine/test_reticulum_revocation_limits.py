"""Tests for revocation bypass limits in Reticulum adapter."""

from __future__ import annotations

import asyncio

from cyntra.trust.spine.reticulum.node import ReticulumAdapter, ReticulumAdapterConfig


async def _wait_until(predicate, *, timeout: float = 1.0) -> bool:
    deadline = asyncio.get_running_loop().time() + timeout
    while asyncio.get_running_loop().time() < deadline:
        if predicate():
            return True
        await asyncio.sleep(0.05)
    return False


async def test_revocation_size_cap_blocks_large_payload_when_rate_limited(tmp_path) -> None:
    a = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "a",
            host_mode="inproc",
            require_capability_token_for_fact_schemas=[],
        )
    )
    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b",
            host_mode="inproc",
            inbound_bytes_per_sec=1,  # force rate_limited for any realistic payload
            inbound_messages_per_sec=0,
            revocation_max_bytes=200,
            require_capability_token_for_fact_schemas=[],
        )
    )

    await a.start()
    await b.start()

    a.config.peers = [b.address]

    targets = [{"type": "node_id", "value": "x" * 64} for _ in range(25)]
    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.revocation.v1",
            "fact_id": "rev_big",
            "targets": targets,
            "issued_at": "demo",
        }
    )

    received = await _wait_until(lambda: b.store.get(env.envelope_hash) is not None, timeout=0.5)
    assert not received

    await a.stop()
    await b.stop()


async def test_revocation_bypass_allows_small_payload_when_rate_limited(tmp_path) -> None:
    a = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "a_small",
            host_mode="inproc",
            require_capability_token_for_fact_schemas=[],
        )
    )
    b = ReticulumAdapter(
        ReticulumAdapterConfig(
            data_dir=tmp_path / "b_small",
            host_mode="inproc",
            inbound_bytes_per_sec=1,
            inbound_messages_per_sec=0,
            revocation_max_bytes=10_000,
            require_capability_token_for_fact_schemas=[],
        )
    )

    await a.start()
    await b.start()

    a.config.peers = [b.address]

    env = await a.publish_fact(
        {
            "schema": "aegis.spine.fact.revocation.v1",
            "fact_id": "rev_small",
            "targets": [{"type": "node_id", "value": "demo"}],
            "issued_at": "demo",
        }
    )

    received = await _wait_until(lambda: b.store.get(env.envelope_hash) is not None, timeout=1.0)
    assert received

    await a.stop()
    await b.stop()

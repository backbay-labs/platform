"""Tests for ledger merkle tree."""

from datetime import datetime, timezone

from cyntra.trust.ledger.events import EventType, LedgerEvent
from cyntra.trust.primitives.merkle import EventMerkleTree


def test_merkle_root_and_proof() -> None:
    ts = datetime(2024, 1, 1, tzinfo=timezone.utc)
    events = [
        LedgerEvent(type=EventType.RUN_STARTED, run_id="run-1", timestamp=ts),
        LedgerEvent(type=EventType.GATE_PASSED, run_id="run-1", timestamp=ts),
        LedgerEvent(type=EventType.RUN_COMPLETED, run_id="run-1", timestamp=ts),
    ]

    tree = EventMerkleTree(events)
    assert tree.root.startswith("0x")
    proof = tree.get_proof(1)
    assert proof.verify()

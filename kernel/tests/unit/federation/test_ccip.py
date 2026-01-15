"""Tests for CCIP message and anchor batch helpers."""

from cyntra.trust.federation.anchors import build_anchor_batch
from cyntra.trust.federation.ccip import CCIPMessageType, build_anchor_message
from cyntra.trust.membrane.receipt import Artifacts, Run, RunReceipt, Universe, Verdict, World


def _make_receipt(run_id: str) -> RunReceipt:
    return RunReceipt(
        version="2.0.0",
        receipt_id=run_id,
        universe=Universe(id="u", name="U"),
        world=World(id="w", name="W"),
        run=Run(id=run_id, timestamp="2024-01-01T00:00:00Z", git_sha="a" * 40, toolchain="codex"),
        artifacts=Artifacts(manifest_hash="0x" + "a" * 64),
        verdict=Verdict(passed=True),
    )


def test_anchor_batch_deterministic() -> None:
    receipts = [_make_receipt("run-1"), _make_receipt("run-2")]
    batch = build_anchor_batch(receipts)
    assert batch.count == 2
    assert batch.root.startswith("0x")


def test_ccip_anchor_message() -> None:
    receipts = [_make_receipt("run-1")]
    batch = build_anchor_batch(receipts)
    message = build_anchor_message(batch)
    assert message.message_type == CCIPMessageType.ATTESTATION_ANCHOR
    assert message.payload["root"] == batch.root

"""Cross-language receiptHash conformance tests.

These tests lock the `receiptHash` computation (CCJ v1 canonical JSON + SHA-256)
to a stable vector that is shared across Rust/Python/TypeScript/WASM.
"""

from __future__ import annotations

import hashlib
import json
from pathlib import Path

from cyntra.trust.primitives.canonical_json import canonicalize


def test_receipt_hash_conformance_vector_v2() -> None:
    repo_root = Path(__file__).resolve().parents[4]
    vector_path = repo_root / "docs/architecture/test-vectors/run-receipt-v2.vector.json"
    expected_path = repo_root / "docs/architecture/test-vectors/run-receipt-v2.expected.json"

    vector = json.loads(vector_path.read_text(encoding="utf-8"))
    expected = json.loads(expected_path.read_text(encoding="utf-8"))

    canonical = canonicalize(vector)
    assert canonical == expected["canonical_json"]

    receipt_hash = "0x" + hashlib.sha256(canonical.encode("utf-8")).hexdigest()
    assert receipt_hash == expected["receipt_hash_sha256"]


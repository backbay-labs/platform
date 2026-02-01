# Backbay RunReceipt (Attestable Run Summary)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** implementers (Kernel / Aegis / Membrane / Verify), external verifiers

**Related:**
- Canonical JSON: `docs/specs/cyntra-canonical-json.md`
- Proof bundle layout: `docs/specs/backbay/proof-bundle.md`
- Rust types: `crates/cyntra-trust/src/receipt.rs`
- Python generator: `kernel/src/cyntra/trust/membrane/receipt.py`
- TS schema (Membrane): `packages/membrane/src/types/receipt.ts`
- Browser verification: `packages/verify/README.md`, `crates/cyntra-trust-wasm/src/lib.rs`

---

## 0. Purpose

A `RunReceipt` is the **minimum attestable object** that answers:

1. *What was run?* (universe/world/run/toolchain)
2. *What was produced?* (artifact hashes/pointers)
3. *Did it pass?* (verdict)

Everything else belongs in the proof bundle or optional attestation layers.

---

## 1. Canonicalization and Hashing (MUST)

### 1.1 Canonical JSON

All receipt hashing and signing MUST use **CCJ v1 / RFC 8785 (JCS)**:
- `docs/specs/cyntra-canonical-json.md`

### 1.2 Receipt Hash

Define:
- `receipt_canonical` = `CCJ(run_receipt_json)`
- `receipt_hash_sha256` = `SHA256(receipt_canonical)` as `0x`-prefixed lowercase hex

This is the primary commitment used across:
- local verification,
- transparency logs,
- EAS attestations,
- Solana settlement programs.

---

## 2. RunReceipt JSON Object (v2.0.0)

`RunReceipt` is JSON with the following required top-level fields:

- `version` (string): currently `"2.0.0"` for in-repo receipts
- `universe` (object): `{ id, name }`
- `world` (object): `{ id, name, version? }`
- `run` (object): `{ id, timestamp, git_sha, toolchain }`
- `artifacts` (object): hashes/pointers for bundle contents
- `verdict` (object): minimal “pass/fail” + optional metadata

`receipt_id` is a stable identifier:
- **MUST** be present for `"2.0.0"` receipts produced by the kernel in this repo.
- **MAY** be absent in legacy `"0.1.0"` receipts; verifiers SHOULD treat missing `receipt_id` as `run.id`.

### 2.1 `run.toolchain` (IMPORTANT)

`run.toolchain` MUST be a string.

**Rationale:** toolchains evolve. Receipts must remain parseable even when new toolchains are introduced.

**Recommended values (non-exhaustive):**
- `codex`, `claude`, `opencode`, `crush`
- `fab-asset`, `fab-world`, `fab`
- `blender`, `blender-agent`, `comfyui`

Consumers SHOULD treat unknown values as “unknown toolchain”, not as an error.

### 2.2 `verdict.scores` (OPAQUE BY DEFAULT)

`verdict.scores` SHOULD be treated as an **opaque JSON object** (may be nested).

**Rationale:** different pipelines have different scoring structures (tests vs. 3D critics). The only portable, safety-critical field is `verdict.passed`.

If a consumer needs a stable numeric summary, it SHOULD prefer a pipeline-specific conventional key (e.g. `scores.overall`) and treat all other keys as advisory.

---

## 3. SignedRunReceipt (Envelope)

When signatures are present, they SHOULD be carried as a wrapper object:

```json
{
  "receipt": { /* RunReceipt */ },
  "signatures": {
    "kernel": "hex(ed25519_sig_64b)",
    "verifier": "hex(ed25519_sig_64b) | null",
    "provider": "hex(ed25519_sig_64b) | null"
  }
}
```

### 3.1 What is signed

Signatures MUST be over the **canonical receipt bytes** (`receipt_canonical`), not over a pretty-printed JSON file.

### 3.2 Encoding

Signatures are 64-byte Ed25519 signatures encoded as lowercase hex.
- `0x` prefix MAY be accepted by parsers, but producers SHOULD emit bare hex.

Public keys are 32-byte Ed25519 public keys encoded as lowercase hex (same `0x` rule).

---

## 4. Relationship to the Proof Bundle

The receipt is a summary. The **proof bundle** is what makes verification possible.

At minimum, a proof bundle MUST contain:
- `receipt.json` (the receipt)
- `manifest.json` (bundle manifest listing hashes/sizes)

See: `docs/specs/backbay/proof-bundle.md`.

---

## 5. Compatibility Notes (Current Repo Reality)

This repo currently contains receipts where:
- `run.toolchain` values include `fab-asset`
- `verdict.scores` may contain nested objects (e.g. critic breakdowns)

Implementations SHOULD NOT assume:
- a closed enum for toolchains, or
- `scores` is a flat `{ string: number }` map.

The Backbay spec suite exists to eliminate Rust/Python/TS drift by defining the receipt as:
- canonical JSON for hashing,
- a stable core with extensible metadata.

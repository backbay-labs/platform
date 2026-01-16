# Backbay Proof Bundle (Run Replay Pack)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** kernel implementers, verifiers, security reviewers

**Related:**
- Receipt spec: `docs/specs/backbay/run-receipt.md`
- Canonical JSON: `docs/specs/cyntra-canonical-json.md`
- Proof schema: `kernel/schemas/proof.schema.json`
- Run context schema: `kernel/schemas/cyntra/run_context.schema.json`

---

## 0. Purpose

A **proof bundle** is a deterministic, self-contained directory that lets an auditor:

1. verify file integrity by hashes,
2. recompute `receipt_hash`,
3. re-run relevant gates in an equivalent workcell,
4. reconstruct “what happened” without trusting the producer.

In this repo, proof bundles are materialized as:
- `.cyntra/runs/<run_id>/`

---

## 1. Bundle Layout (v0)

This is a pragmatic layout based on current runs; bundles MAY include additional files, but MUST follow the hashing rules below.

**Required:**
- `context.json` — universe/world binding (see schema)
- `manifest.json` — file manifest (hashes + sizes)
- `receipt.json` — `RunReceipt` (attestable summary)

**Common:**
- `proof.json` — gate results / patch proof (schema varies by pipeline)
- `verdict.json` — gate verdict (often duplicated in `proof.json`)

**Typical directories (pipeline-specific):**
- `input/` — input artifacts (e.g. `input/asset.glb`)
- `gate/` — gate execution outputs (reports, configs, verdicts)
- `proof/` — derived “asset-proof” or similar evaluator output
- `render/` — deterministic render outputs and logs (for 3D)

---

## 2. `manifest.json` (Bundle Manifest)

`manifest.json` enumerates the bundle’s files and their hashes.

### 2.1 Required fields (recommended shape)

Current runs commonly include:
- `schema_version` (string)
- `run_id` (string)
- `created_at` (timestamp)
- `toolchain` (string)
- `git_sha` (string)
- `files` (array)

Each `files[]` entry SHOULD include:
- `path` (string, bundle-relative, POSIX separators)
- `sha256` (`0x`-prefixed lowercase hex)
- `size_bytes` (integer)

### 2.2 Path rules (MUST)

All `files[].path` values MUST:
- be **relative** to bundle root,
- use `/` as separator,
- NOT contain `..`,
- NOT start with `/`.

### 2.3 Hash rules (MUST)

`files[].sha256` MUST be the SHA-256 of the raw bytes of the file at `path`.

**Manifest hash in the receipt**

`RunReceipt.artifacts.manifest_hash` MUST be the SHA-256 of **the manifest file bytes** as stored in the bundle.

**Recommendation (for determinism):**
Producers SHOULD serialize `manifest.json` in a deterministic form (CCJ v1) so that independent re-materializations do not drift.

---

## 3. `receipt.json` (Attestable Summary)

`receipt.json` MUST conform to `docs/specs/backbay/run-receipt.md`.

Receipt hashing/signing uses CCJ v1 and is defined in the receipt spec.

---

## 4. `proof.json` (Gate Proof)

`proof.json` is the “what happened inside the workcell” summary.

### 4.1 Portability requirement (SHOULD → MUST)

`proof.json` SHOULD NOT contain host-specific absolute paths.

**Reason:** absolute paths change across machines and undermine reproducibility if they influence receipt commitments.

**Migration guidance:**
- Host-local paths SHOULD live in a separate, non-attested file (e.g. `local_paths.json`) or in fields explicitly excluded from receipt commitments.

---

## 5. Optional: Bundle Pointer + External Storage

Some deployments also emit:

- `bundle_manifest.json` — a secondary manifest used when exporting a subset of files
- `bundle_pointer.json` — a pointer/signature for an exported bundle (IPFS/S3/etc)
- `ledger_root.json` — Merkle root of Aegis ledger events (for Aegis OS runs)
- `security_policy.json` — the concrete policy applied for the run

When present, these MAY be referenced from `RunReceipt.artifacts.*` and `RunReceipt.provenance.*`.

---

## 6. Verification Procedure (Local / L0)

A local verifier SHOULD:

1. Load `manifest.json`.
2. Hash every listed file and compare to `files[].sha256`.
3. Load `receipt.json` and compute `receipt_hash_sha256` from canonical JSON.
4. Confirm `receipt.artifacts.manifest_hash` matches the hash of `manifest.json`.
5. If `proof_hash` is present, confirm it matches `proof.json`.
6. Re-run the declared gates (or an equivalent verifier pipeline) and compare:
   - pass/fail outcome, and
   - any required thresholds.

Higher assurance levels (Rekor/EAS/Solana) are layered on top of this and do not replace it.


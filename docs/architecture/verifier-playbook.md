# Verifier Playbook (L0→L3)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** external verifiers, security reviewers, marketplace operators

**Canonical references:**
- `docs/specs/backbay/run-receipt.md` (receipt + `receiptHash`)
- `docs/specs/backbay/proof-bundle.md` (bundle integrity + replay)
- `docs/specs/backbay/attestation-chain.md` (Rekor/EAS/Solana references)
- `docs/architecture/protocol-surface-map.md` (repo surface inventory)

---

## 0. What you are verifying (in one sentence)

You are verifying that a **proof bundle** (files) produces a **RunReceipt** (canonical JSON) whose **`receiptHash`** matches one or more public commitments (Rekor/EAS/Solana), and that the bundle’s **minimal safety claim** is `verdict.passed == true`.

---

## 1. Non-negotiable rules (MUST)

1. **`receiptHash` is the cryptographic binding.** Treat `receiptId` / `receipt_id` as UI/legacy only.
2. **`run.toolchain` is an open string.** Unknown values must remain parseable.
3. **`verdict.scores` is opaque.** Only `verdict.passed` is portable and safety-critical.

---

## 2. Inputs you need

You typically start from *one* of these entry points:

- **A bundle pointer**: IPFS CID / `bundle_uri` (e.g., from Membrane publish output).
- **A `receiptHash`**: from a receipt file, marketplace task completion, or chain reference.
- **An attestation reference**:
  - Rekor UUID / log index,
  - EAS UID (Base),
  - Solana receipt PDA / tx signature.

To verify beyond “existence”, you also need:
- the proof bundle contents (`.cyntra/runs/<run_id>/`),
- a policy for “acceptable attesters/verifiers” (allowlist, SPIFFE trust domain, stake/credentials).

---

## 3. L0: Local bundle verification (integrity + replay)

**Goal:** verify the bundle is internally consistent and recompute `receiptHash`.

### 3.1 Required files (bundle root)

Per `docs/specs/backbay/proof-bundle.md`:
- `manifest.json`
- `receipt.json`
- (optional) `proof.json`, deterministic render outputs, gate reports, ledgers…

### 3.2 Steps (MUST)

1. **Hash every file listed in `manifest.json`** and confirm the `sha256` matches.
2. **Compute `manifest_hash`** as SHA-256 of the `manifest.json` bytes and confirm it equals `receipt.artifacts.manifest_hash`.
3. **Canonicalize `receipt.json` (CCJ v1 / RFC 8785)** and compute:
   - `receiptHash = SHA256(CCJ(receipt))`
4. **Verify minimal safety claim:** check `receipt.verdict.passed === true`.
5. If you need stronger assurance, **re-run deterministic gates** and compare pass/fail outcomes.

**Minimum trust basis (L0):**
- CCJ v1 canonicalization correctness,
- SHA-256 correctness,
- deterministic/replayable gate definitions for the pipeline you care about.

---

## 4. L1: Rekor (transparency log)

**Goal:** show that `receiptHash` was logged in an append-only transparency log.

Verification (per `docs/specs/backbay/attestation-chain.md`):
1. Fetch entry by UUID/log index.
2. Confirm the entry payload commits to the expected `receiptHash`.
3. Verify inclusion proof against Rekor’s signed checkpoint (when available).

**Trust basis (L1):**
- Rekor append-only properties + inclusion verification rules,
- acceptable publisher key policy (optional, deployment-dependent).

---

## 5. L2: EAS on Base (public attestation)

**Goal:** show that an EAS attestation exists whose schema/data bind to the same `receiptHash`.

Verification (per `docs/specs/backbay/attestation-chain.md`):
1. Fetch attestation by UID from the chain (or an indexer).
2. Confirm **schema UID** matches your expected receipt schema (if you require one).
3. Confirm the **attested `receiptHash` equals your locally computed `receiptHash`**.
4. Confirm attester policy (allowlist / credential / stake) for your trust tier.

**Notes:**
- Using `runId`/`receipt_id` to *find* an attestation is acceptable for discovery, but you MUST validate the binding using `receiptHash`.
- Revocation matters: a revoked attestation should not be treated as a valid commitment.

**Trust basis (L2):**
- chain finality policy for Base,
- schema binding rules,
- acceptable attester policy.

---

## 6. L3: Solana settlement (registry + verifier economy)

**Goal:** show that the Solana Aegis programs anchored the `receiptHash` and a verifier quorum finalized it.

Verification:
1. Fetch the `aegis_registry` receipt account PDA (seeded by `receipt_hash`).
2. Confirm onchain fields commit to the same `receiptHash` (and associated hashes, if you rely on them).
3. Confirm receipt status is `Verified` and quorum rules are satisfied.
4. If you rely on verifier attestations, apply your verifier policy (stake/credentials/allowlist) and check for slashing evidence where relevant.

**Trust basis (L3):**
- Solana consensus/finality,
- correct program IDs and account decoding,
- quorum + verifier eligibility rules.

---

## 7. Common failure modes (what “broken” looks like)

- **Hash mismatch:** local `receiptHash` doesn’t match chain commitment → treat as invalid.
- **Schema mismatch (EAS):** attestation exists but under a different schema → treat as invalid for receipt binding.
- **Revocation:** EAS attestation revoked → treat as non-binding at L2.
- **Availability loss:** CID/bundle URI fetch fails → integrity can’t be evaluated; require an availability policy (mirrors/vaults).
- **Score misuse:** systems treat `verdict.scores` as portable safety-critical fields → fix consumers; only `verdict.passed` is portable.

---

## 8. Recommended output format (for auditors)

When you publish a verification result, include:
- `receiptHash` (the primary key),
- which tier(s) you verified (L0/L1/L2/L3),
- the minimum trust basis you assumed (attester policy, chain finality policy),
- pointers to evidence (CID, Rekor UUID, EAS UID, Solana signature/PDA),
- an explicit statement of whether `verdict.passed` was confirmed.


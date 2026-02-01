# Backbay Attestation Chain (Rekor / EAS / Solana)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** verifiers, protocol implementers, marketplace operators

**Related:**
- Verified autonomy philosophy: `docs/philosophy/01-verified-autonomy.md`
- Trust infra spec (broader): `docs/specs/cyntra-aegis-trust-infrastructure.md`
- Rust attestation types: `crates/cyntra-trust/src/attestation.rs`
- Browser verification: `packages/verify/`
- Solana programs: `infra/solana/`

---

## 0. Purpose

The Backbay verification model is layered:

- **L0:** local proof bundle + deterministic re-run
- **L1:** transparency logs (audit-time)
- **L2:** public attestations (EAS)
- **L3:** settlement + verifier economy (Solana)

This document defines the *portable representation* of “anchoring facts” (attestation references) and the minimum verification rules for each layer.

---

## 1. AttestationBundle (Portable Container)

An `AttestationBundle` binds attestations to a single `receipt_hash`.

Recommended JSON shape:

```json
{
  "receipt_hash": "0x…", 
  "attestations": [
    { "type": "rekor",  /* RekorRef */ },
    { "type": "eas",    /* EasRef   */ },
    { "type": "solana", /* SolanaRef*/ }
  ],
  "created_at": "2026-01-01T00:00:00Z"
}
```

**Repo alignment:**
- Rust: `crates/cyntra-trust/src/attestation.rs` (`AttestationBundle`, `AttestationRef`)
- Python fallback: `kernel/src/cyntra/trust/attestation/schemas.py`

---

## 2. Rekor (Transparency Log / L1)

### 2.1 Reference object (RekorRef)

Fields (recommended):
- `uuid` (string)
- `log_index` (int)
- `integrated_time` (RFC3339)
- `body_hash` (sha256)
- `inclusion_proof` (optional, base64)
- `rekor_url` (default: `https://rekor.sigstore.dev`)

### 2.2 Verification rules (MUST)

A verifier MUST:
1. fetch the Rekor entry (by uuid or log index),
2. confirm the entry’s hashed payload matches the expected `receipt_hash`,
3. verify inclusion proof (when provided) against Rekor’s signed checkpoint (or fetch proof as needed).

---

## 3. EAS on Base (Public Attestation / L2)

### 3.1 Reference object (EasRef)

Fields (recommended):
- `uid` (bytes32 hex)
- `chain_id` (e.g. `8453` Base, `84532` Base Sepolia)
- `schema_uid` (bytes32 hex)
- `attester` (0x-address)
- `recipient` (optional)
- `block_number`, `tx_hash`, `timestamp`

### 3.2 Verification rules (MUST)

A verifier MUST:
1. fetch the attestation by `uid` from the configured chain,
2. confirm `schema_uid` matches the expected receipt schema,
3. confirm the attested payload commits to the expected `receipt_hash` (direct field or derived),
4. confirm the attester is acceptable for the verification context (e.g., allowlist, VC, SAS gating).

**Note:** EAS is a commitment layer. The proof bundle remains offchain (IPFS/S3).

---

## 4. Solana (Settlement / L3)

Backbay uses Solana programs to make verifier work economic:
- receipts are posted as commitments,
- verifiers stake and attest,
- disputes/slashing are adjudicated by objective rules where possible.

### 4.1 Reference object (SolanaRef)

Fields (recommended):
- `signature` (tx signature, base58)
- `slot` (u64)
- `cluster` (`mainnet-beta`, `devnet`, …)
- `program_id` (base58)
- `receipt_pda` (base58)
- `block_time` (unix seconds)

### 4.2 Verification rules (MUST)

A verifier MUST:
1. fetch the transaction by `signature`,
2. confirm it targets the expected Aegis program(s),
3. confirm the program logs/accounts commit to the expected `receipt_hash`,
4. validate any quorum/finalization rules for “verified” status.

**Repo alignment:**
- Programs: `infra/solana/programs/aegis_registry`, `infra/solana/programs/aegis_staking`, `infra/solana/programs/aegis_fee_market`
- Browser fetcher: `packages/verify/src/fetchers/solana.ts`

---

## 5. Storage and Distribution

Attestation bundles SHOULD be stored alongside proof bundles (bundle-relative), e.g.:
- `.cyntra/runs/<run_id>/attestation_bundle.json`

Receipts MAY also embed a single attestation reference for convenience, but the bundle is the canonical multi-chain container.

---

## 6. Non-Goals

- Defining staking economics and fee curves (see `infra/solana/README.md` and trust infra spec).
- Defining private-data availability and encryption envelopes (tracked in trust infra spec).
- Defining application-chain consumption (e.g. Base(EAS) → Starknet(Dojo) via Herodotus); see `docs/specs/backbay/starknet-crosschain-verification.md`.

# Starknet Cross-Chain Verification (EAS on Base → Dojo via Herodotus)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** protocol implementers (Membrane / Dojo), security reviewers

**Related:**
- Backbay receipt: `docs/specs/backbay/run-receipt.md`
- Attestation chain (Rekor/EAS/Solana): `docs/specs/backbay/attestation-chain.md`
- Web3 bridge: `packages/membrane/README.md`
- Dojo world: `packages/bb-dojo/README.md`

---

## 0. Purpose

Backbay supports “application-plane” consumption of verified production outcomes.

This spec defines how a **Starknet / Dojo world** can trustlessly verify that an **EAS attestation on Base** exists, using **Herodotus storage proofs**, and then record that verified fact onchain.

This enables:
- worlds that only accept *verified* assets/actions, and
- cross-chain “receipts with receipts” without trusting a centralized API.

---

## 1. Entities and Trust Assumptions

### 1.1 Source chain: Base (EVM)

**Fact we need:** an EAS attestation with UID `uid` exists in EAS contract storage at some Base block `B`.

**Implementation reference:** `packages/membrane/src/lib/eas.ts`

### 1.2 Proof provider: Herodotus

Herodotus indexes Base state and publishes verifiable storage proofs that a given `(chain_id, block, account, slot)` has a given value.

**Implementation references:**
- Proof request tooling: `packages/membrane/src/lib/herodotus.ts`
- HTTP surface: `packages/membrane/src/routes/crosschain.ts`

### 1.3 Destination chain: Starknet (Dojo ECS world)

Dojo contracts verify Herodotus’ “storage proven” fact via a Starknet facts registry contract, then write a `VerifiedAttestation` record to world state.

**Implementation reference:** `packages/bb-dojo/src/systems/attestation_verifier.cairo`

---

## 2. Storage Slot Computation (MUST)

EAS stores attestations in a Solidity mapping:

```
mapping(bytes32 => Attestation) attestations;
```

For a mapping key `uid` and mapping slot `S` (usually `0`), the attestation storage slot is:

```
slot = keccak256(abi.encode(uid, S))
```

**Repo alignment:**
- Membrane: `computeAttestationSlot()` in `packages/membrane/src/lib/herodotus.ts`
- Dojo: `compute_attestation_slot()` in `packages/bb-dojo/src/systems/attestation_verifier.cairo`

---

## 3. Verification Flow (Happy Path)

### 3.1 Publish + attest (offchain → Base)

1. Kernel produces `.cyntra/runs/<run_id>/` and `receipt.json`.
2. Membrane uploads the bundle to IPFS and creates an EAS attestation on Base.
3. The resulting `attestation_uid` is returned to the caller.

**Repo alignment:** `kernel/src/cyntra/trust/membrane/client.py`, `packages/membrane/src/routes/publish.ts`

### 3.2 Prove EAS attestation existence (Base → Starknet)

1. A client (or operator) requests a Herodotus proof task for `(chain_id, block=B, account=EAS_CONTRACT, slot=slot(uid))`.
2. After indexing, Herodotus marks that storage slot as “proven” and provides a value.

**Repo alignment:** `packages/membrane/src/routes/crosschain.ts`

### 3.3 Record verification in Dojo (Starknet)

1. Dojo verifier calls `verify_with_proof(...)` with:
   - `attestation_uid`
   - `artifacts_cid`
   - `manifest_hash`
   - `passed`
   - `source_block`
2. Contract checks Herodotus facts registry:
   - `is_storage_proven(...)` MUST be true
   - `get_storage_uint(...)` MUST be non-zero
3. Contract writes `VerifiedAttestation(attestation_uid, …)` to Dojo world state.

**Repo alignment:** `packages/bb-dojo/src/systems/attestation_verifier.cairo`

---

## 4. Onchain Record (Recommended Fields)

The Dojo onchain record SHOULD include enough fields for downstream gating decisions:
- `attestation_uid` (primary key)
- `artifacts_cid` (IPFS CID of the uploaded bundle)
- `manifest_hash` (ties to bundle integrity)
- `passed` (minimum safety-critical verdict)
- `source_block` (Base block number)
- `verified_at` (Starknet timestamp/block)
- `verifier` (who submitted the verification)

**Repo alignment:** `VerifiedAttestation` model in `packages/bb-dojo/src/systems/attestation_verifier.cairo`

---

## 5. Modes: Proof-only vs Optimistic (Dojo)

The Dojo verifier contract includes an optional “optimistic” path:
- proof-only mode: strictly requires Herodotus proof before accepting
- optimistic mode: allows bonded submissions + challenge period + later finalize

This spec treats optimistic mode as **experimental** until a concrete dispute/fraud-proof mechanism is documented and tested.

---

## 6. Security Notes

- **Do not “verify” semantics onchain:** this flow proves existence of an EAS storage entry, not that the underlying run was correct. Correctness remains an L0/L1 concern (bundle integrity + deterministic re-run + external verifiers).
- **Reorg / finality:** the `source_block` should be chosen with appropriate finality assumptions for the Base environment being used.
- **Schema binding:** a full implementation SHOULD verify the EAS attestation schema UID matches the expected receipt schema UID, not only that a storage slot is non-zero.

---

## 7. Non-Goals

- Defining the EAS schema itself (tracked in Membrane).
- Defining how worlds price or monetize verification (see `docs/specs/backbay/marketplace.md` and Solana programs).


# Marketplace ↔ Solana Mapping (Receipt-First)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** protocol implementers, marketplace operators, security reviewers

**Primary references:**
- OpenAPI: `docs/specs/openapi/aegis-marketplace.yaml`
- Marketplace routes (dev): `kernel/src/cyntra/infra/api/routes/marketplace.py`
- Solana programs: `infra/solana/programs/`
- Receipt semantics: `docs/specs/backbay/run-receipt.md`

---

## 0. Purpose

This document makes the marketplace surfaces auditable by mapping:

- HTTP control-plane endpoints → Solana program instructions,
- request/response fields → onchain account fields,
- and the exact point where each flow binds to **`receiptHash`**.

It is written to support Phase 2: moving from “dev in-memory marketplace” to an onchain-backed marketplace while keeping **Verified Autonomy** invariants.

---

## 1. Invariants (MUST)

1. **`receiptHash` is the primary key.** Do not treat `receiptId` as a cryptographic binding.
2. **Onchain facts are commitments.** The marketplace should store and transmit hashes + pointers by default, not bulk evidence.
3. **Authority is policy-gated.** Authentication proves identity; policy decides whether the identity is allowed to post offers, attest, or finalize.

---

## 2. Current state (repo reality)

- `kernel/src/cyntra/infra/api/routes/marketplace.py` is **in-memory** and intended for development.
- The OpenAPI spec already anticipates production auth and integrity headers:
  - `SASCredential`, `CyntraSignature`, `CyntraContentHash`, etc.
- The Solana programs in `infra/solana/programs/` are the intended **authoritative settlement layer** for offers/tasks/incidents.

In production, the HTTP API should be a thin wrapper around Solana (and/or a signed-facts mesh), not a second source of truth.

---

## 3. Mapping tables

### 3.1 Offers

| Marketplace endpoint | Solana program / instruction | Notes | `receiptHash` binding |
|---|---|---|---|
| `POST /api/market/offers` | `aegis_fee_market::offer_create` | Creates Builder/Verifier/Responder offers and allowed policy hashes. | None (offers are capability + policy constraints). |
| `GET /api/market/offers` | (indexing layer) | Onchain offers need an indexer or account scan. | None. |
| `POST /api/market/offers/{offer_id}` (update) | `aegis_fee_market::offer_update` / `offer_retire` | API should enforce owner auth. | None. |

Key fields:
- `policy_hashes_allowed[]` gates which policies an offer will accept.
- `min_stake`/credentials gate who is eligible to claim/attest depending on the role.

### 3.2 Tasks (escrowed work orders)

| Marketplace endpoint | Solana program / instruction | Notes | `receiptHash` binding |
|---|---|---|---|
| `POST /api/market/tasks` | `aegis_fee_market::task_create` | Locks escrow and records `manifest_hash` + `policy_hash`. | Indirect (pre-run). |
| `POST /api/market/tasks/{task_id}/claim` | `aegis_fee_market::task_claim` | Assigns a builder; should enforce eligibility. | None. |
| `POST /api/market/tasks/{task_id}/complete` | `aegis_fee_market::task_complete` | Submits `receipt_hash` and optional bundle URI. | **Direct:** `receipt_hash` is introduced here. |
| `POST /api/market/verifier/tasks/{task_id}/attest` | (two-step) `aegis_registry::submit_attestation` + (task linkage) | Verifiers attest Approve/Reject; task finalization depends on quorum. | **Direct:** attestations are keyed to `receipt_hash`. |
| (finalization) | `aegis_registry::finalize_receipt` + `aegis_fee_market::task_finalize` | Registry finalizes Verified/Quarantined; fee market finalizes payouts. | **Direct:** registry status is keyed to `receipt_hash`. |

Receipt-first rule:
- task completion MUST reference `receipt_hash` (not runId), and verifiers MUST re-bind it by recomputing `receiptHash` from `receipt.json`.

### 3.3 Receipt registry (commitment anchoring)

| Concept | Solana program / instruction | What it stores | `receiptHash` binding |
|---|---|---|---|
| Post receipt commitment | `aegis_registry::post_receipt` | `receipt_hash`, `manifest_hash`, `policy_hash`, `bundle_hash`, `bundle_uri`, `ledger_root` | **Direct** (receipt PDA seeded by `receipt_hash`). |
| Verifier attestation | `aegis_registry::submit_attestation` | per-verifier Approve/Reject; optional proof pointer | **Direct** (on the posted receipt). |
| Finalization | `aegis_registry::finalize_receipt` | status = Verified / Quarantined | **Direct**. |

### 3.4 Verifier staking (eligibility + slashing)

| Concept | Solana program / instruction | Notes | `receiptHash` binding |
|---|---|---|---|
| Stake / unbond | `aegis_staking::stake`, `begin_unbond`, `complete_unbond` | Collateral gating for verifiers. | None (identity gating). |
| Objective slashing | `aegis_staking::slash_double_sign` | Conflicting attestations on the same receipt can be punished. | **Direct:** conflict is defined against a single `receipt_hash`. |

### 3.5 Incidents (security reporting + decrypt grants)

| Marketplace endpoint | Solana program / instruction | Notes | `receiptHash` binding |
|---|---|---|---|
| `POST /api/market/incidents` | `aegis_incident::incident_report` | Reports IOC hashes, policy hash, incident bundle pointer, optional bounty. | Indirect (incidents can reference affected receipts via IOC hashes or explicit links). |
| (verification) | `aegis_incident::incident_verify`, `incident_finalize` | Verifiers confirm/reject; status transitions gate payout. | Indirect. |
| decrypt grants | `aegis_incident::incident_grant_decrypt` | Enables selective disclosure of encrypted incident bundles. | Indirect. |

---

## 4. Auth and integrity (what must be enforced)

The OpenAPI spec defines a signature-based request integrity envelope. Production implementations SHOULD enforce:

- timestamp freshness (`CyntraTimestamp`),
- request body hash (`CyntraContentHash`),
- request signature (`CyntraSignature`) bound to an identity credential (SAS / SPIFFE / allowlist),
- explicit policy gating for offer creation, claims, attestations, and decrypt grants.

Without this, the HTTP layer is not suitable as a trust boundary.

---

## 5. Recommended “receipt-first” lifecycle

1. **Task is created** with `(manifest_hash, policy_hash, requirements_hash, escrow)`.
2. **Builder runs in an enforced workcell** and produces a proof bundle.
3. **Builder posts `receipt_hash`** (and bundle pointers) as the completion commitment.
4. **Verifiers recompute and re-bind** `receiptHash` from `receipt.json`, then attest.
5. **Registry finalizes** Verified/Quarantined; fee market settles payout.

This keeps the whole market auditable and reduces trust to:
- correctness of hashing/canonicalization,
- policy-defined acceptable verifier set,
- and chain finality assumptions.


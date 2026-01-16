# Backbay Marketplace Semantics (Offers / Tasks / Incidents)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** marketplace implementers, protocol designers, UI builders

**Normative API surface:**
- `docs/specs/openapi/aegis-marketplace.yaml`

**Reference implementation (current):**
- `kernel/src/cyntra/infra/api/routes/marketplace.py`

---

## 0. Purpose

Backbay’s marketplace exists to buy and sell **verified outcomes** safely:

- builders offer production capacity (fabs),
- verifiers offer independent verification,
- responders handle incidents and disputes,
- the system pays for outputs only when receipts and verification checks pass.

This document specifies semantics and invariants; the OpenAPI file specifies endpoints and schemas.

---

## 1. Core Objects

### 1.1 Offer

An **Offer** is a standing listing with:
- `offer_type`: `builder | verifier | responder`
- `price_model`: `fixed | per_minute | per_artifact`
- `policy_hashes_allowed[]` and/or `capabilities_hash` constraints
- `min_stake` and SLA expectations

**Invariant:** offers are not tasks; they are *capability commitments*.

### 1.2 Task

A **Task** is a single unit of work created against an offer:
- identifies inputs by hash (`manifest_hash`, `policy_hash`)
- locks payment in `escrow_amount`
- has a deadline and (optional) verifier quorum

**Invariant:** tasks reference content by hash; bundles are fetched by pointer, then verified by hash.

### 1.3 Attestation (Verification)

Verifiers submit attestations over a task’s `receipt_hash`.

**Invariant:** attestation must bind to the canonical receipt hash (see `docs/specs/backbay/run-receipt.md`).

### 1.4 Incident

An **Incident** reports a security or integrity violation (policy breach, data exfil, malicious patch, etc.).

Incidents can include:
- `bundle_hash` + `bundle_uri` (evidence)
- an optional encryption envelope for controlled disclosure

---

## 2. State Machines (Required Transitions)

### 2.1 Task lifecycle

Tasks MUST follow a monotonic progression (no “time travel”):

`open → claimed → running → completed → verified → settled`

**Rules:**
- only one active claimer at a time (unless explicitly modeled as multi-claim),
- `completed` requires a `receipt_hash` and (optionally) `bundle_uri`,
- `verified` requires verifier attestations meeting quorum and policy constraints,
- `settled` finalizes payouts and closes disputes.

### 2.2 Incident lifecycle

`reported → triaged → verified → resolved → paid`

**Rules:**
- verification MUST be attributable (verifier identity + signatures),
- resolution SHOULD produce a redacted public summary + optional private evidence.

---

## 3. Security Expectations

The marketplace surface is part of Aegis Net, so requests SHOULD be authenticated and integrity-protected:

- signed request envelopes (timestamp + body hash)
- verifier credential gating (SAS / allowlist / VC checks)
- rate-limiting and anti-sybil controls at boundaries

See `docs/specs/openapi/aegis-marketplace.yaml` security schemes for the current shape.

---

## 4. Relationship to Solana Settlement (Optional)

The HTTP marketplace can be purely offchain, or it can be backed by onchain settlement:

- receipt commitments and attestations: `infra/solana/programs/aegis_registry`
- staking/slashing: `infra/solana/programs/aegis_staking`
- task payouts: `infra/solana/programs/aegis_fee_market`

The spec suite keeps these separable so local-first deployments can adopt the same API without requiring chain dependencies.


# Aegis Net Architecture (Verified Autonomy)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** system architects, protocol implementers, security reviewers

**Canonical framing:**
- Philosophy → code map: `docs/philosophy/08-implementation-mapping.md`
- Verified autonomy alignment: `docs/architecture/backbay-industries-verified-autonomy.md`
- Receipt + proofs: `docs/specs/backbay/run-receipt.md`, `docs/specs/backbay/proof-bundle.md`
- Attestation semantics: `docs/specs/backbay/attestation-chain.md`

**Deep spec references (for implementers):**
- Spine: `docs/specs/cyntra-aegis-spine.md`
- Trust infrastructure: `docs/specs/cyntra-aegis-trust-infrastructure.md`
- Policy + event model (Aegis OS): `docs/specs/backbay/aegis-policy.md`

---

## 0. One-line definition

**Aegis Net is the verification-first trust and coordination layer that moves small signed truth (receipts, hashes, attestations, policy commitments) and routes verification work across organizations — while keeping bulk evidence offchain and content-addressed.**

---

## 1. Scope: what Aegis Net is (and isn’t)

### 1.1 Aegis Net is

- A **control plane** for identity, policy/membership, capability gating, and marketplace workflows (offers/tasks/incidents).
- A **data plane** for distributing **commitments and pointers**: `receiptHash`, `manifest_hash`, `bundle_uri`, `ledger_root`, and attestation references.
- A bridge between **offchain verification** (L0/L1) and **optional public anchoring/settlement** (L2/L3).

### 1.2 Aegis Net is not

- A global filesystem or a bulk data replication system (it does not “mount the world over WAN”).
- A replacement for local verification; it is an *amplifier* that makes verification routable, economic, and publicly referenceable.

---

## 2. Core invariants (terminology + safety)

These match the Backbay receipt and attestation specs.

1. **`receiptHash` is the primary key (security-critical).** `receiptId` / `receipt_id` is UI/legacy only and MUST NOT be used as a cryptographic binding.
2. **`run.toolchain` is an open string.** Unknown values must remain parseable.
3. **`verdict.scores` is opaque.** Only `verdict.passed` is portable and safety-critical.
4. **Commitments, not telemetry.** The network moves signed facts and pointers by default; raw logs/evidence stay offchain unless explicitly shared.

---

## 3. Planes and components

### 3.1 Architecture diagram (planes + trust boundaries)

```
                    ┌──────────────────────────────────────────┐
                    │              AEGIS NET                    │
                    │  (identity + policy + commitments mesh)   │
                    └──────────────────────┬───────────────────┘
                                           │
     ┌─────────────────────────────────────┼─────────────────────────────────────┐
     │                                     │                                     │
     ▼                                     ▼                                     ▼
┌───────────────┐                 ┌──────────────────┐                 ┌──────────────────┐
│ CONTROL PLANE │                 │   DATA PLANE     │                 │  SETTLEMENT      │
│               │                 │                  │                 │ (optional)       │
│ Identity      │                 │ Receipts         │                 │  L2: EAS (Base)   │
│ Membership    │                 │ Bundles/pointers │                 │  L3: Solana       │
│ Policy distro │                 │ Attestation refs │                 │  + verifier econ  │
│ Marketplace   │                 │ Trails (advisory)│                 └──────────────────┘
│ Incidents     │                 └──────────────────┘
└───────────────┘
```

**Primary trust boundary:** Aegis Net assumes that **Aegis OS (local enforcement)** can produce integrity-addressed evidence and policy/ledger commitments. Without a trustworthy local boundary, the network can only route claims, not guarantee them.

### 3.2 Offchain components (what runs in this repo)

- **Kernel (Cyntra):** schedules workcells, runs gates, emits proof bundles + RunReceipts. (`kernel/`)
- **Aegis OS:** host enforcement, policy guards, egress mediation, tamper-evident ledger. (`crates/aegis-daemon/`)
- **Membrane:** Web3 bridge for IPFS uploads and EAS attestations; identity/session helpers. (`packages/membrane/`)
- **Verify:** browser/WASM verification and chain fetchers. (`packages/verify/`, `crates/cyntra-trust-wasm/`)
- **Marketplace API (dev surface):** OpenAPI-defined control plane routes (offers/tasks/incidents). (`kernel/src/cyntra/infra/api/routes/marketplace.py`)

### 3.3 Onchain / public components (anchoring surfaces)

- **Rekor (L1):** transparency log entries committing to `receiptHash` (offchain service).
- **EAS on Base (L2):** onchain attestations committing to `receiptHash` (+ metadata).
- **Solana (L3):** Aegis programs for receipt anchoring, staking/slashing, tasks/escrow, incidents.
- **Starknet / Dojo (application consumption):** records verified attestation facts for worlds; can gate gameplay/actions based on verification status.

---

## 4. Data formats (what moves across boundaries)

The network is organized around a small set of portable objects.

### 4.1 `receiptHash` (primary commitment)

Defined in `docs/specs/backbay/run-receipt.md`:

- `receiptHash = SHA256(CCJ(run_receipt_json))` (0x-prefixed lowercase hex).
- This is the identifier referenced by transparency logs, attestations, settlement programs, and “proof of work” claims.

### 4.2 `RunReceipt` (attestable run summary)

Defined in `docs/specs/backbay/run-receipt.md` and implemented in:
- Rust: `crates/cyntra-trust/src/receipt.rs`
- Python: `kernel/src/cyntra/trust/membrane/receipt.py`
- TS: `packages/membrane/src/types/receipt.ts`

Safety-critical subset:
- `run.*` (including `toolchain` as a string)
- `artifacts.manifest_hash` (+ optional `proof_hash`, `ledger_root`, `bundle_hash`)
- `verdict.passed`

### 4.3 Proof bundle (L0 evidence pack)

Defined in `docs/specs/backbay/proof-bundle.md`:
- directory: `.cyntra/runs/<run_id>/`
- integrity: `manifest.json` lists file hashes; receipt commits to `manifest_hash`
- optional evidence: `proof.json`, `ledger_root`, `bundle_uri`

### 4.4 Attestation bundle (portable chain references)

Defined in `docs/specs/backbay/attestation-chain.md`:
- binds `receiptHash` to one or more `AttestationRef`s (Rekor/EAS/Solana)
- stored alongside bundles (bundle-relative) when available

---

## 5. Flows (end-to-end)

### 5.1 Flow A — Publish + attest (offchain → EAS)

```
Kernel workcell completes run
  └─ writes `.cyntra/runs/<run_id>/` (manifest.json, receipt.json, proof.json…)
        └─ receiptHash = SHA256(CCJ(receipt))

Kernel → Membrane (HTTP)
  └─ POST /publish { runDir }

Membrane
  ├─ uploads bundle to IPFS (CID)
  └─ mints EAS attestation that commits to:
       - receiptHash (bytes32)
       - manifestHash (bytes32)
       - passed (bool)
       - artifactsCid (commitment/pointer)

Verifier / client
  ├─ fetches receipt.json + manifest.json (from CID / gateway)
  ├─ recomputes receiptHash and verifies bundle hashes (L0)
  └─ verifies EAS attestation commits to the expected receiptHash (L2)
```

### 5.2 Flow B — Cross-chain verification (EAS/Base → Starknet/Dojo via Herodotus)

```
EAS attestation exists on Base at block B
  └─ mapping attestations[uid] has non-zero value at B

Herodotus
  └─ produces a storage proof / “storage proven” fact for (uid, B, EAS contract)

Dojo verifier contract (Starknet)
  ├─ checks facts registry says the storage slot is proven at B
  └─ records VerifiedAttestation(attestation_uid, artifacts_cid, manifest_hash, passed, …)

World consumption
  └─ world logic gates actions based on verified attestation state

Important: this proves existence of an EAS UID at block B; correctness still depends on
L0 bundle verification and schema binding to receiptHash.
```

### 5.3 Flow C — Settlement + verifier economy (Solana)

```
Task creation (marketplace)
  └─ task_create(manifest_hash, policy_hash, requirements_hash, escrow)

Builder completes work
  └─ produces receiptHash + bundle_uri + commitment hashes

Registry anchoring
  ├─ post_receipt(receipt_hash, manifest_hash, policy_hash, bundle_hash, ledger_root, bundle_uri)
  ├─ submit_attestation(verdict=Approve/Reject) × N verifiers
  └─ finalize_receipt(quorum) → Verified or Quarantined

Payouts
  └─ fee market settles escrow based on finalization rules
```

### 5.4 Flow D — Incidents (security reporting + decrypt grants)

```
Aegis OS detects a violation (or an auditor reports one)
  └─ produces an integrity-addressed incident bundle (bundle_hash + bundle_uri)

Incident program / marketplace
  ├─ incident_report(ioc_hashes, severity, category, policy_hash, bundle_hash, bundle_uri, bounty)
  ├─ incident_verify(confirm/reject) × N
  ├─ incident_finalize(Verified/Resolved/Paid)
  └─ incident_grant_decrypt(recipient, expires_at) when encrypted evidence is used
```

---

## 6. Threat model (what can go wrong) and mitigations

This is the Aegis Net threat model, scoped to protocol surfaces (not UI-only threats).

### 6.1 Receipt and bundle integrity attacks

**Threats**
- Producer forges a receipt or edits bundle contents after publishing.
- Canonicalization drift causes different `receiptHash` values across languages.

**Mitigations**
- CCJ v1 canonicalization is normative (`docs/specs/cyntra-canonical-json.md`) and implemented in Rust/Python/TS.
- `manifest.json` hashes every file; `RunReceipt.artifacts.manifest_hash` commits to the manifest bytes.
- External verifiers recompute `receiptHash` and compare to chain commitments.

### 6.2 Attester key compromise / malicious attester

**Threats**
- A compromised Membrane/EAS key attests to malicious or non-existent bundles.
- A verifier signs attestations without actually verifying.

**Mitigations**
- Treat attestation layers as *references*; require L0 verification for safety-critical decisions.
- Gate acceptable attesters/verifiers via allowlists, SPIFFE/SPIRE, or stake/credentials (SAS) depending on context.
- Prefer quorum + objective slashing (double-sign, mismatched attestations) on Solana where applicable.

### 6.3 Availability and censorship

**Threats**
- IPFS gateways disappear; bundles become unavailable.
- Public endpoints censor fetching/verification.

**Mitigations**
- Content addressing preserves integrity; use multiple gateways and/or regional vaults for availability.
- Store attestation bundles alongside proof bundles; replicate pointers across multiple planes (spine + vault gateways).
- For high-assurance flows, require data availability guarantees as part of policy/offer requirements.

### 6.4 Cross-chain proof misverification (Herodotus / finality)

**Threats**
- Proof provider lies or destination verifier accepts insufficient finality (reorg risk).

**Mitigations**
- Treat source block finality as a policy parameter; verify schema UID binding to receiptHash (not just non-zero storage).
- Prefer conservative block confirmation and explicit chain-id configuration.

### 6.5 Privacy / secret leakage via evidence

**Threats**
- Proof bundles or ledgers include secrets, API keys, or proprietary data.

**Mitigations**
- Aegis policy guards deny secret leaks and restrict filesystem/network actions (`docs/specs/backbay/aegis-policy.md`).
- Keep the default network payload as commitments/pointers; use encryption envelopes and explicit decrypt grants for sensitive evidence.
- Treat trails and shared coordination signals as advisory and privacy-scrubbed.

### 6.6 Sybil and spam attacks on the network / marketplace

**Threats**
- Attackers flood offers/tasks/attestations or impersonate verifiers.

**Mitigations**
- Capability-gated publishing; rate limits; stake/credentials for verifier roles.
- Maintain a separation between “can speak” and “is trusted”: signatures authenticate identity, policies decide authority.

---

## 7. Practical verification checklist (external reader)

Given a proof bundle and some combination of chain references:

1. Compute `receiptHash` from `receipt.json` using CCJ v1.
2. Verify `manifest.json` hashes every listed file and matches `receipt.artifacts.manifest_hash`.
3. Confirm `verdict.passed` (and treat `scores` as opaque unless you understand the pipeline).
4. If Rekor ref exists: verify the Rekor entry commits to the same `receiptHash`.
5. If EAS UID exists: verify the attestation schema and that its `receiptHash` equals the computed value.
6. If Solana receipt PDA exists: verify the onchain account commits to the same `receiptHash` and that quorum/finalization rules are satisfied.

For a full “surface-by-surface” mapping (paths, I/O, trust assumptions), see:
- `docs/architecture/protocol-surface-map.md`

For a step-by-step verifier workflow (L0→L3), see:
- `docs/architecture/verifier-playbook.md`

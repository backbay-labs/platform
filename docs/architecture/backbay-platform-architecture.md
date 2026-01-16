# Backbay Platform Architecture (Verified Autonomous Production)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** system architects, implementers, security reviewers

**Read first (why):**
- `docs/philosophy/00-manifesto.md`
- `docs/philosophy/01-verified-autonomy.md`
- `docs/philosophy/05-security-architecture.md`

**Then (what exists today):**
- `docs/philosophy/08-implementation-mapping.md`
- `docs/architecture/backbay-industries-verified-autonomy.md`

**Then (what to implement):**
- `docs/specs/backbay/README.md`

---

## 0. One-Line Definition

Backbay is an operating system for **verified autonomous production**: agents execute inside reproducible workcells (“fabs”), and every artifact ships with a cryptographically-verifiable **receipt** and **proof bundle**.

---

## 1. Architecture in One Diagram

```
┌────────────────────────────────────────────────────────────────────────────┐
│                               CONTROL PLANE                                  │
│                       Backbay Kernel (Cyntra Scheduler)                       │
│   - selects tasks → dispatches workcells → runs gates → emits proof+receipt    │
└───────────────────────────────────┬─────────────────────────────────────────┘
                                    │
                                    │ (1) TaskManifest + Policy
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                               EXECUTION PLANE                                │
│                          Fab Workcell (deterministic)                         │
│   - agent toolchain (codex/claude/...)                                        │
│   - isolated repo/workspace snapshot                                           │
│   - deterministic gates (pytest/mypy/ruff, fab critics, godot QA, …)          │
└───────────────────────────────────┬─────────────────────────────────────────┘
                                    │
                                    │ (2) Proof bundle (.cyntra/runs/<run_id>/)
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                               VERIFICATION PLANE                             │
│  L0 Local: hashes + deterministic re-run                                      │
│  L1 Transparency: Rekor (optional)                                            │
│  L2 Public Attestation: EAS on Base (optional)                                │
│  L3 Settlement: Solana verifier economy (optional)                            │
└───────────────────────────────────┬─────────────────────────────────────────┘
                                    │
                                    │ (3) Optional onchain consumption
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                              APPLICATION PLANE                               │
│  - Dojo/Starknet worlds consume verified asset attestations                   │
│  - Backbay UI surfaces: VERIFY / OPS / EXCHANGE / LIVE                         │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. System Invariants (Non-Negotiables)

These are the “factory safety rules” implied by the philosophy docs.

1. **Receipts are canonical:** the same logical receipt hashes identically across languages (CCJ v1 / RFC 8785).
2. **Proof bundles are complete:** a verifier can reconstruct “what happened” using only bundle contents + documented fetches.
3. **Execution is policy-mediated:** actions are checked at runtime, in context, against a versioned policy.
4. **Isolation defaults to deny:** network egress and filesystem writes are denied unless explicitly granted.
5. **Verification is layered:** local → transparency → public attestation → settlement (each layer is independently useful).

---

## 3. Major Components (and where they live)

### 3.1 Backbay Kernel (orchestration brain)

**Role:** schedule work, create workcells, run gates, produce receipts/proofs.

**Repo:** `kernel/` (Python orchestrator), `crates/cyntra-cli/` (Rust CLI), `crates/cyntra-core/`.

**Key outputs:**
- `TaskManifest` (input contract): `kernel/schemas/manifest.schema.json`
- `PatchProof` (workcell output): `kernel/schemas/proof.schema.json`
- `RunReceipt` (attestable summary): see `docs/specs/backbay/run-receipt.md`

### 3.2 Fab Workcells (“fabs”)

**Role:** deterministic work environments where agents produce artifacts.

**Two execution modes (same external contract):**
- **Worktree mode:** isolated git worktree per job (fast, local-first).
- **MicroVM mode (Aegis OS):** Firecracker workcells with vsock + policy enforcement (high-assurance).

**Repo:**
- Workcells: `.workcells/`, `kernel/src/cyntra/core/providers/*`
- MicroVM: `crates/aegis-daemon/`, `crates/aegis-agent/`, `crates/aegis-microvm-supervisor/`

### 3.3 Aegis OS (security substrate)

**Role:** enforce policy, log actions, isolate execution, attest environment.

**Repo:**
- Enforcement + guards: `crates/aegis-daemon/src/guards/`
- Egress proxy: `crates/aegis-daemon/src/proxy.rs`
- Ledger + replication: `crates/aegis-daemon/src/ledger.rs`, `crates/aegis-daemon/src/replicator.rs`
- MicroVM orchestration: `crates/aegis-daemon/src/microvm.rs`

**Contract:** `docs/specs/backbay/aegis-policy.md`

### 3.4 Aegis Net (distribution + marketplace + truth mesh)

**Role:** move “small signed truth” (facts, hashes, receipts) and coordinate a verifier/worker marketplace.

**Repo:**
- Marketplace API: `docs/specs/openapi/aegis-marketplace.yaml`, `kernel/src/cyntra/infra/api/routes/marketplace.py`
- CNP protocol spec: `docs/specs/cyntra-network-protocol.md`
- Early gossip prototype: `kernel/src/cyntra/trust/network/`
- Spine design: `docs/specs/cyntra-aegis-spine.md`

### 3.5 Web3 Bridge + Onchain Consumption

Backbay’s “public verifiability” layer is intentionally modular:

**Membrane (Web3 bridge)**
- **Role:** publish proof bundles to IPFS and mint EAS attestations.
- **Repo:** `packages/membrane/` (TypeScript)

**Dojo/Starknet (“provable worlds”)**
- **Role:** store and enforce world/asset state on Starknet; require verified provenance for assets.
- **Repo:** `packages/bb-dojo/` (Cairo/Dojo)

**Solana (verifier economy / settlement)**
- **Role:** receipt commitments, staking/slashing, verification tasks, payouts.
- **Repo:** `infra/solana/` (Rust/Anchor-style programs)

**Browser verification**
- **Role:** verify receipts + Merkle proofs + chain attestations client-side.
- **Repo:** `packages/verify/`

---

## 4. Core Data Objects (Contracts)

Backbay is “protocol-first”: artifacts are defined by schemas and hashes, not by database rows.

| Object | What it is | Primary home |
|---|---|---|
| `TaskManifest` | input contract for a job/run | `kernel/schemas/manifest.schema.json` |
| `PatchProof` | workcell output (gates, patch refs, metadata) | `kernel/schemas/proof.schema.json` |
| `RunReceipt` | attestable summary (universe/world/run/artifacts/verdict) | `docs/specs/backbay/run-receipt.md` |
| `ProofBundle` | complete replay pack for a run | `docs/specs/backbay/proof-bundle.md` |
| `SecurityPolicy` | runtime authorization + containment rules | `docs/specs/backbay/aegis-policy.md` |
| `AttestationChain` | pointers to Rekor/EAS/Solana attestations | `docs/specs/backbay/attestation-chain.md` |
| `MarketplaceTask/Offer/Incident` | economic + dispute primitives | `docs/specs/backbay/marketplace.md` |

---

## 5. Primary Flows (End-to-End)

### 5.1 Verified Run (Local / L0)

1. Kernel emits a `TaskManifest` (inputs + policy + gates).
2. Workcell executes under policy; produces artifacts and `PatchProof`.
3. Kernel writes `RunReceipt` and a deterministic proof bundle at `.cyntra/runs/<run_id>/`.
4. Any verifier can:
   - hash all bundle files,
   - recompute `receipt_hash`,
   - re-run gates in an equivalent workcell.

### 5.2 Public Attestation (Optional / L2)

1. Membrane uploads `.cyntra/runs/<run_id>/` to IPFS (content-addressed).
2. Membrane mints an EAS attestation over `receipt_hash` + pointers (Base/Base Sepolia).
3. Verifiers can independently check:
   - receipt hash matches canonical JSON,
   - IPFS CID contains the expected bundle,
   - EAS attestation exists and matches the commitment.

### 5.3 Onchain World Consumption (Optional / Starknet)

1. Dojo world stores `attestation_uid` for an asset.
2. Dojo verifier checks EAS existence on Base using Herodotus proofs.
3. Only verified assets can be registered/spawned in higher-trust worlds.

### 5.4 Settlement + Verifier Economy (Optional / Solana)

1. A receipt commitment is posted to `AegisRegistry`.
2. Verifiers stake in `AegisStaking` and submit attestations.
3. Tasks/bounties are handled via `AegisFeeMarket` (quorum, payout, slashing).

---

## 6. “Implemented vs. Intended” (Reality Check)

Backbay already has real code for:
- deterministic run outputs (`.cyntra/runs/*`)
- receipts (unsigned) and canonical hashing primitives
- Aegis OS enforcement primitives (guards/proxy/microVM/ledger)
- Membrane (IPFS + EAS) and Dojo contracts for verified asset registration
- Solana programs (registry/staking/fee market) under `infra/solana/`

The specs in `docs/specs/backbay/` exist to:
- lock down canonical schemas and versioning,
- eliminate drift between Rust/Python/TypeScript implementations,
- make third-party verification reliable.


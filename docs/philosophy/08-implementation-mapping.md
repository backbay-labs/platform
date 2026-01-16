# Implementation Mapping: Philosophy to Code

> *Where the vision meets the metal*

This document maps the Backbay philosophy to the existing implementation across three core infrastructure packages: **bb-dojo** (Starknet), **membrane** (Web3 bridge), and **infra/solana** (Aegis trust layer).

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         BACKBAY KERNEL                                   │
│           (Python/Rust - Agent orchestration, Quality Gates)            │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
                                 │ RunReceipt + Artifacts
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                           MEMBRANE                                       │
│                    (TypeScript - Web3 Bridge)                           │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐    │
│  │   IPFS      │  │    EAS      │  │   SIWE      │  │  Herodotus  │    │
│  │  (w3up)     │  │  (Base L2)  │  │   Auth      │  │   Proofs    │    │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘    │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │
            ┌────────────────────┼────────────────────┐
            │                    │                    │
            ▼                    ▼                    ▼
┌───────────────────┐  ┌─────────────────┐  ┌────────────────────┐
│    BB-DOJO        │  │  SOLANA AEGIS   │  │    BACKBAY UI      │
│   (Starknet)      │  │   (Settlement)  │  │  (React Desktop)   │
│                   │  │                 │  │                    │
│ • Asset Registry  │  │ • Registry      │  │ • EXCHANGE         │
│ • Verified Reg.   │  │ • Staking       │  │ • VERIFY           │
│ • Attestation     │  │ • Fee Market    │  │ • OPS              │
│ • World State     │  │ • Incident      │  │ • PORTFOLIO        │
│ • Player/Spawn    │  │                 │  │ • etc.             │
└───────────────────┘  └─────────────────┘  └────────────────────┘
```

---

## Mapping: Philosophy Principles to Implementation

### Principle 1: Verify, Don't Trust

| Philosophy | Implementation |
|------------|----------------|
| Cryptographic proof over reputation | **Membrane**: RFC 8785 canonicalization → deterministic hash → EAS attestation |
| Never accept artifacts without verifying provenance | **bb-dojo**: `register_verified` requires EAS attestation proof |
| | **Solana**: `submit_attestation` requires verifier signature |
| Design as if every actor is adversarial | **Solana**: Multi-verifier quorum, slashing for double-signing |

**Code Locations:**
- `packages/membrane/src/lib/canonical.ts` — RFC 8785 deterministic hashing
- `packages/bb-dojo/src/systems/verified_registry.cairo` — Quality-gated registration
- `infra/solana/programs/aegis_registry/src/lib.rs` — Attestation quorum

### Principle 2: Transparency Through Provenance

| Philosophy | Implementation |
|------------|----------------|
| Every action has traceable lineage | **Membrane**: `RunReceipt` encodes full provenance chain |
| Parent-child relationships between artifacts | **RunReceipt.artifacts**: manifest_hash, proof_hash, bundle_hash |
| Machine-readable provenance | **Membrane**: Zod schemas for all receipt fields |

**RunReceipt Structure:**
```typescript
{
  universe: { id, name },
  world: { id, name, version },
  run: { id, timestamp, git_sha, toolchain },
  artifacts: { manifest_hash, proof_hash, ipfs_cid },
  verdict: { passed, gate_id, scores, risk_classification },
  attestation: { uid, chain_id, attester, timestamp }
}
```

**Code Locations:**
- `packages/membrane/src/types/receipt.ts` — RunReceipt schema
- `kernel/src/cyntra/trust/membrane/receipt.py` — Receipt generation

### Principle 3: Layered Verification

| Layer | Philosophy | Implementation |
|-------|------------|----------------|
| **Build-time** | SLSA provenance | Kernel quality gates (pytest, mypy, critics) |
| **Distribution-time** | Signed artifacts | **Membrane**: EAS attestation on Base L2 |
| **Runtime** | TEE attestation | **bb-dojo**: Herodotus storage proofs verify EAS from Starknet |
| **Audit-time** | Transparency logs | **Solana**: Immutable receipt registry on-chain |

**Cross-Chain Verification Flow:**
```
1. Kernel runs job, passes gates
2. Membrane uploads to IPFS (w3up)
3. Membrane creates EAS attestation (Base L2)
4. bb-dojo registers asset with attestation UID
5. Herodotus generates storage proof (Base → Starknet)
6. bb-dojo verifies proof, marks asset as Verified
7. Solana registry anchors final settlement
```

**Code Locations:**
- `packages/membrane/src/lib/eas.ts` — EAS attestation creation
- `packages/bb-dojo/src/systems/attestation_verifier.cairo` — Herodotus verification
- `packages/membrane/src/lib/herodotus.ts` — Cross-chain proof requests

### Principle 4: Dynamic Authorization

| Philosophy | Implementation |
|------------|----------------|
| Permissions evaluated in context at runtime | **bb-dojo**: `WorldAccess` levels (0-4) checked on every spawn |
| Task-scoped permissions | **Solana Fee Market**: Tasks have deadlines, escrow locked per-task |
| Intent-based access control | **bb-dojo**: `spawn_asset` checks access level + quality tier |

**bb-dojo Access Levels:**
```cairo
// WorldAccess.level meanings:
// 0 = none
// 1 = view (read-only)
// 2 = play (join/interact)
// 3 = build (spawn/modify)
// 4 = admin (full control)
```

**Code Locations:**
- `packages/bb-dojo/src/models/world_meta.cairo` — WorldAccess model
- `packages/bb-dojo/src/systems/spawn.cairo` — Access level checks

### Principle 5: Outcome Over Activity

| Philosophy | Implementation |
|------------|----------------|
| Measure deliverables, not effort | **RunReceipt.verdict**: `passed` boolean + `scores` map |
| Pay for verified outputs | **Solana Fee Market**: Builder gets 70% only if task passes verification |
| Gate releases on quality metrics | **bb-dojo**: QualityTier enforced on spawn (Verified/Standard/Unverified) |

**Solana Settlement Economics:**
```rust
// Builder share: 70% of escrow
pub const BUILDER_SHARE_BPS: u16 = 7000;

// Only paid if: task.approve_count > task.reject_count
// Verifiers split remaining 30% equally
```

**Code Locations:**
- `infra/solana/programs/aegis_fee_market/src/lib.rs` — Settlement logic
- `packages/bb-dojo/src/systems/verified_registry.cairo` — Quality tier enforcement

### Principle 6: Composable Trust

| Guarantee | Component | What It Proves |
|-----------|-----------|----------------|
| Built correctly | Kernel gates | Tests pass, types check, critics approve |
| Independently verified | Membrane EAS | Attestation signed by authorized attester |
| Ran in trusted environment | Herodotus | Storage proof confirms EAS exists on Base |
| Complete decision record | Solana Registry | Receipt anchored immutably on-chain |

**Trust Composition Example:**
```
Asset "SKY-CITADEL-001"
├── Kernel: gate_passed = true (realism: 0.89, geometry: 0.94)
├── Membrane: attestation_uid = "0x1234..." (Base L2)
├── Herodotus: storage_proof verified (Base → Starknet)
├── bb-dojo: quality_tier = QualityTier::Verified
└── Solana: receipt finalized, verifiers attested
```

### Principle 7: Operational Simplicity

| Philosophy | Implementation |
|------------|----------------|
| Simple systems scale | **Membrane**: Stateless HTTP API (Hono) |
| Prefer append-only over mutable | **Solana Registry**: Receipts never modified after post |
| Make the secure path the easy path | **bb-dojo**: `register_with_proof` = atomic register + verify |

**Code Locations:**
- `packages/membrane/src/server.ts` — Stateless Hono server
- `packages/bb-dojo/src/systems/verified_registry.cairo:register_with_proof`

### Principle 8: Progressive Trust

| Philosophy | Implementation |
|------------|----------------|
| Start with minimal permissions | **Solana Staking**: MIN_STAKE = 0.1 SOL to participate |
| Expand based on history | **bb-dojo**: Reputation could influence spawn permissions |
| Track reputation across dimensions | **Solana**: Track `total_slashed`, `jailed_until`, attestation history |

**Staking Lifecycle:**
```rust
StakeStatus::Active    // Can attest, earn rewards
StakeStatus::Unbonding // 7-day cooldown
StakeStatus::Jailed    // 24h penalty, cannot participate
StakeStatus::Withdrawn // Exited system
```

**Code Locations:**
- `infra/solana/programs/aegis_staking/src/lib.rs` — Staking state machine

---

## Mapping: Economic Primitives to Implementation

### Capacity Market

| Concept | Implementation |
|---------|----------------|
| Resource listings | **Solana Fee Market**: `OfferAccount` with pricing model |
| Pricing models | `PriceModel::Fixed`, `PerMinute`, `PerArtifact` |
| Trust tier requirements | `OfferAccount.min_stake` field |

**Offer Structure:**
```rust
pub struct OfferAccount {
    pub provider: Pubkey,
    pub offer_type: OfferType,      // Builder, Verifier, Responder
    pub price_model: PriceModel,
    pub price_lamports: u64,
    pub sla_seconds: u64,
    pub allowed_policies: Vec<[u8; 32]>,
    pub min_stake: u64,
    pub status: OfferStatus,
}
```

### Outcome Market

| Concept | Implementation |
|---------|----------------|
| Task creation | **Solana**: `task_create` with manifest_hash, escrow |
| Quality verification | **Solana**: `task_attest` with Approve/Reject verdicts |
| Settlement | **Solana**: `task_settle_builder`, `task_settle_verifier` |

### Escrow

| Concept | Implementation |
|---------|----------------|
| Lock funds until conditions met | **Solana**: Escrow vault PDA per task |
| Multi-sig release | Requires `task_finalize` after quorum |
| Dispute handling | Task fails if `reject_count >= approve_count` |

**Escrow Flow:**
```
task_create → escrow locked in vault PDA
task_claim → builder assigned
task_complete → receipt_hash submitted
task_attest × N → verifiers vote
task_finalize → payouts calculated
task_settle_* → funds released to builder/verifiers
```

### Staking & Reputation

| Concept | Implementation |
|---------|----------------|
| Collateral requirement | **Solana Staking**: `stake` instruction, MIN_STAKE enforced |
| Slashing conditions | `slash_double_sign` for conflicting attestations (10%) |
| Trust tiers | Implicit via stake amount and slash history |
| Reputation tracking | `StakeAccount.total_slashed`, `jailed_until` |

### Verification Market

| Concept | Implementation |
|---------|----------------|
| Verifier registration | **Solana Staking**: `stake` to become eligible |
| Attestation services | **Solana Registry**: `submit_attestation` |
| Verifier rewards | **Solana Fee Market**: 30% split among attesters |

---

## Mapping: Security Architecture (Aegis) to Implementation

### Layer 1: Identity

| Component | Implementation |
|-----------|----------------|
| Unique agent identity | **Membrane**: `linked_identities` table (Starknet ↔ EVM) |
| Session management | **Membrane**: SQLite sessions with expiration |
| Credential rotation | **Membrane**: Nonces expire in 10 minutes |

**Identity Linking:**
```sql
CREATE TABLE linked_identities (
    id TEXT PRIMARY KEY,
    starknet_address TEXT NOT NULL,
    evm_address TEXT NOT NULL,
    linked_at INTEGER,
    signature TEXT
);
```

### Layer 2: Isolation

| Component | Implementation |
|-----------|----------------|
| Process isolation | Kernel workcells (git worktrees) |
| Network segmentation | **bb-dojo**: World access levels |
| Resource limits | Kernel job timeouts |

### Layer 3: Policy Enforcement

| Component | Implementation |
|-----------|----------------|
| Platform policies | **bb-dojo**: `WorldConfig.min_quality_tier` |
| Task policies | **Solana Fee Market**: `allowed_policies` in offers |
| Runtime evaluation | **bb-dojo**: `spawn_asset` checks quality tier |

**bb-dojo World Config:**
```cairo
struct WorldConfig {
    is_public: bool,
    require_attestation: bool,
    min_quality_tier: u8,
    world_bounds: WorldBounds,
    allow_trading: bool,
    respawn_enabled: bool,
}
```

### Layer 4: Cryptographic Verification

| Primitive | Implementation |
|-----------|----------------|
| Hash verification | **Membrane**: SHA-256, Keccak-256 |
| Signature verification | **Membrane**: viem (EVM), starknet.js (Starknet) |
| Proof verification | **bb-dojo**: Herodotus storage proofs |
| Attestation verification | **Membrane**: EAS SDK, **Solana**: Registry quorum |

### Layer 5: Monitoring & Detection

| Component | Implementation |
|-----------|----------------|
| Action logging | **Membrane**: All endpoints logged |
| Anomaly detection | **Solana Incident**: Report + verify flow |
| Rate limiting | **Membrane**: Per-endpoint rate limits |

**Membrane Rate Limits:**
```typescript
MEMBRANE_RATE_LIMIT_GENERAL=100   // requests/min
MEMBRANE_RATE_LIMIT_AUTH=10
MEMBRANE_RATE_LIMIT_NONCE=20
MEMBRANE_RATE_LIMIT_EXECUTE=30
MEMBRANE_RATE_LIMIT_UPLOAD=5
```

### Layer 6: Incident Response

| Component | Implementation |
|-----------|----------------|
| Incident reporting | **Solana Incident**: `incident_report` |
| Verification | **Solana Incident**: `incident_verify` (confirm/reject) |
| Bounty payout | **Solana Incident**: `incident_payout` after verification |
| Decrypt grants | **Solana Incident**: `incident_grant_decrypt` for IOC access |

**Incident Categories:**
```rust
pub enum IncidentCategory {
    DataExfil,
    PolicyViolation,
    MaliciousPatch,
    SupplyChainCompromise,
    JailbreakAttempt,
}
```

---

## Component Relationship Matrix

| From | To | Relationship |
|------|-----|--------------|
| **Kernel** | Membrane | Publishes RunReceipts |
| **Membrane** | IPFS | Uploads artifact bundles |
| **Membrane** | EAS (Base) | Creates attestations |
| **Membrane** | bb-dojo | Provides attestation UIDs |
| **bb-dojo** | Herodotus | Verifies EAS attestations |
| **bb-dojo** | Starknet | Stores world state |
| **Solana** | (External) | Final settlement layer |
| **Backbay UI** | Membrane | Wallet auth, transactions |
| **Backbay UI** | bb-dojo (Torii) | Query world state |

---

## Trust Flow: End-to-End Example

**Scenario:** Artist creates verified 3D asset for game world

```
1. KERNEL: Agent generates citadel wall model
   └── Runs through quality gates (realism: 0.89, geometry: 0.94)
   └── Creates RunReceipt with artifacts + verdict

2. MEMBRANE: Publishes to decentralized storage
   └── POST /publish { runDir: ".cyntra/runs/run-4a2f" }
   └── Uploads bundle to IPFS → CID: bafybeig...
   └── Creates EAS attestation on Base → UID: 0x1234...
   └── Returns { cid, attestationUid, explorerUrl }

3. BB-DOJO: Registers asset on Starknet
   └── register_asset(cid, attestation_uid)
   └── verify_with_proof(attestation_uid, block_number)
   └── Herodotus confirms EAS exists on Base
   └── Asset marked: QualityTier::Verified

4. SOLANA: Anchors final settlement
   └── post_receipt(receipt_hash, manifest_hash, ...)
   └── Verifiers: submit_attestation(Approve)
   └── finalize_receipt() after quorum

5. BACKBAY UI: Artist lists asset for sale
   └── EXCHANGE app: Create listing
   └── Links to verified asset (bb-dojo)
   └── Shows attestation proof (Membrane)
   └── Enables trading (Solana escrow)

6. GAME CLIENT: Player spawns asset in world
   └── spawn_asset(asset_id, position, rotation)
   └── bb-dojo checks: quality_tier >= min_quality_tier ✓
   └── bb-dojo checks: access_level >= 3 (build) ✓
   └── Asset appears in-world
```

---

## Implementation Status

### Fully Implemented

| Component | Status | Notes |
|-----------|--------|-------|
| Membrane core | ✅ | IPFS, EAS, SIWE, identity linking |
| bb-dojo models | ✅ | Asset, Player, World, Inventory |
| bb-dojo asset registry | ✅ | Register, transfer, permissions |
| bb-dojo spawn system | ✅ | Spawn, transform, inventory |
| bb-dojo attestation verifier | ✅ | Herodotus integration |
| Solana registry | ✅ | Receipt + attestation |
| Solana staking | ✅ | Stake, unbond, slash, jail |
| Solana fee market | ✅ | Offers, tasks, settlement |
| Solana incident | ✅ | Report, verify, bounty |

### In Progress

| Component | Status | Notes |
|-----------|--------|-------|
| Membrane Cartridge bridge | 🔄 | Session management working |
| Membrane Tableland | 🔄 | Run indexing (Phase 2) |
| Membrane cross-chain proofs | 🔄 | Herodotus integration |
| Solana deployment | 🔄 | Registry on devnet, others pending |

### Future

| Component | Status | Notes |
|-----------|--------|-------|
| bb-dojo optimistic verification | 📋 | Bond mechanics pending |
| Membrane Lit Protocol | 📋 | Encrypted receipts |
| Membrane Bacalhau | 📋 | Distributed compute jobs |
| Token economics | 📋 | AEGIS token, USDC settlement |
| Governance | 📋 | DAO mechanics |

---

## Key Technical Decisions

### Why Two Chains? (Starknet + Solana)

**Starknet (bb-dojo):**
- Cairo ECS (Dojo) for game world state
- Native integration with Cartridge Controller
- Low-cost world updates for gameplay
- Herodotus enables cross-chain verification

**Solana (Aegis):**
- High-throughput settlement
- Established DeFi ecosystem
- SPL tokens for future AEGIS token
- Anchor framework maturity

**Bridge (Membrane + Herodotus):**
- Membrane provides EVM-side attestations
- Herodotus proves EVM state on Starknet
- Enables trustless cross-chain verification

### Why EAS on Base?

- Lower gas than Ethereum mainnet
- OP Stack compatibility (future Optimism support)
- EAS is the emerging standard for attestations
- Composable with other EAS-based projects

### Why IPFS via web3.storage?

- Decentralized, content-addressed storage
- w3up client provides reliable uploads
- CID becomes part of provenance chain
- No single point of failure for artifacts

---

## Future Integration Points

### Backbay UI Apps → Infrastructure

| App | Primary Integration |
|-----|---------------------|
| EXCHANGE | bb-dojo (listings), Solana (escrow) |
| VERIFY | Membrane (attestations), bb-dojo (proofs) |
| OPS | Kernel (jobs), Membrane (receipts) |
| PORTFOLIO | bb-dojo (holdings), Solana (staking) |
| VAULT | Solana (collateral), Membrane (identity) |
| NODES | bb-dojo (directory), Solana (staking) |
| LIVE | Membrane (events), Solana (feed) |

### Membrane API Surface for UI

```typescript
// Publishing
POST /publish         → Upload + attest
GET /verify/:uid      → Check attestation

// Auth
POST /auth/nonce      → Generate SIWE nonce
POST /auth/verify     → Verify signature

// Identity
POST /identity/link   → Link Starknet ↔ EVM
GET /identity/lookup  → Get linked addresses

// Cartridge Controller
POST /controller/connect    → Initiate connection
GET /controller/session/:id → Session status
POST /controller/execute    → Execute transaction

// Cross-chain
POST /crosschain/verify     → Full verification flow
```

---

## Aegis OS + Aegis Net (Security / Protocol Surfaces)

The “verified autonomy” stack in this repo is not just onchain anchoring. It also includes an **enforcement substrate** (Aegis OS) and an emerging **distribution/coordination mesh** (Aegis Net).

### Aegis OS (workcell isolation + policy enforcement)

**What it does:**
- isolates execution (microVM workcells),
- enforces tool/file/network policy,
- emits tamper-evident logs (ledger) and optional environment attestations.

**Where it lives (code):**
- Aegis daemon: `crates/aegis-daemon/`
  - guards: `crates/aegis-daemon/src/guards/`
  - proxy/egress mediation: `crates/aegis-daemon/src/proxy.rs`
  - ledger: `crates/aegis-daemon/src/ledger.rs`
- MicroVM plumbing: `crates/aegis-microvm-supervisor/`, `crates/aegis-agent/`, `crates/aegis-kernel-loader/`

**Where it lives (docs/specs):**
- Policy contract: `docs/specs/backbay/aegis-policy.md`
- Enforcement design (deeper): `docs/specs/cyntra-aegis-kernel-enforcement.md`

### Aegis Net (identity + trails + marketplace)

**What it does:**
- distributes “small signed truth” (receipts, hashes, trails),
- coordinates verifier/worker marketplaces,
- enables cross-org coordination without leaking proprietary code.

**Where it lives (code):**
- Early libp2p/trails prototype: `kernel/src/cyntra/trust/network/`
- Marketplace HTTP surface: `kernel/src/cyntra/infra/api/routes/marketplace.py`

**Where it lives (docs/specs):**
- Protocol spec (CNP): `docs/specs/cyntra-network-protocol.md`
- Spine design: `docs/specs/cyntra-aegis-spine.md`

### Extra Web3 protocols currently present (Membrane)

Membrane includes additional (optional/experimental) protocol integrations that support identity, privacy, and indexed discovery:

- ENS: `packages/membrane/src/routes/ens.ts`, `packages/membrane/src/lib/ens.ts`
- Lit Protocol: `packages/membrane/src/routes/lit.ts`, `packages/membrane/src/lib/lit.ts`
- Tableland: `packages/membrane/src/routes/tableland.ts`, `packages/membrane/src/lib/tableland.ts`
- Bacalhau: `packages/membrane/src/routes/bacalhau.ts`

These can be treated as “application-plane conveniences” layered on top of the core receipt/proof/attestation pipeline.

---

*This document is part of the Backbay Philosophy series. It bridges the abstract principles in previous documents to concrete implementation in `packages/bb-dojo`, `packages/membrane`, `infra/solana`, and the Aegis OS/Net layers (`crates/aegis-*`, `kernel/src/cyntra/trust/*`).*

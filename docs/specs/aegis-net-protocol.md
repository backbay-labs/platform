# Aegis Net Protocol Specification

**Version:** 1.0.0-draft
**Status:** RFC
**Authors:** Aegis Protocol Team
**Date:** 2026-01-22

**Related Specifications:**
- `docs/specs/cyntra-aegis-trust-infrastructure.md` (attestation schemas, layered verification)
- `docs/specs/cyntra-aegis-net-design-axioms.md` (security invariants, threat model)
- `docs/specs/cyntra-aegis-spine.md` (global identity mesh, truth log replication)
- `docs/specs/cyntra-network-protocol.md` (Proof of Useful Work, stigmergic coordination)

---

## Abstract

Aegis Net is a decentralized settlement protocol for Digital/Transphysical Fabrication (DTF) jobs, enabling trustless exchange of AI-generated work products between producers and consumers. The protocol introduces Run Capsules as content-addressed bundles of manifests, artifacts, and verifier results; Receipts as signed commitments to these capsules anchored in Merkle trees; and a tiered Evidence system (T0-T3) that prices verification cost against trust requirements. Settlement occurs through an optimistic challenge mechanism on Base L2, with high-throughput attestations on Solana, connected via LayerZero cross-chain messaging. Economic security derives from tranched collateral pools, BLS-aggregated multi-party signatures, and slashing conditions that make dishonest behavior unprofitable. The protocol achieves 95% gas reduction through Merkle batching while supporting dispute resolution in 1-3 days with 98.6% of settlements completing without challenge.

---

## 1. Introduction

### 1.1 Problem Statement

The emergence of autonomous AI agents capable of producing software, 3D assets, and other digital artifacts creates a coordination problem: how can parties exchange AI-generated work products when:

1. **Output quality is uncertain** - AI systems hallucinate, produce subtle bugs, or generate assets that fail quality criteria
2. **Verification is expensive** - Running comprehensive test suites, rendering 3D assets, or human review costs 1-40% of job value
3. **Trust is fragmented** - Producers, verifiers, and consumers operate across organizational and jurisdictional boundaries
4. **Settlement is slow** - Traditional escrow and dispute resolution takes weeks or months

Current solutions force participants to either trust centralized intermediaries (losing the benefits of decentralization) or accept high verification costs on every transaction (making the market economically unviable).

### 1.2 Design Goals

The Aegis Net Protocol is designed around five core objectives:

| Goal | Requirement |
|------|-------------|
| **Trustless Settlement** | Parties can transact without trusting each other or a central authority |
| **Economic Efficiency** | Verification costs scale with actual dispute rates, not transaction volume |
| **Evidence Tiering** | Participants choose verification depth based on value and risk tolerance |
| **Cross-Chain Reach** | Settlement on EVM for security, attestations on Solana for throughput |
| **Graceful Degradation** | Protocol remains functional when individual components fail |

### 1.3 Scope

This specification covers:
- Core primitives (DTF Jobs, Run Capsules, Receipts, Evidence Tiers)
- Participant roles and requirements
- Economic model (fees, staking, slashing, revenue splits)
- Settlement flow and dispute resolution
- Multi-chain deployment architecture
- Security model and trust assumptions

Out of scope:
- Application-layer interfaces (SDKs, CLIs)
- Specific toolchain integrations (Claude, Codex, etc.)
- Governance mechanisms for protocol upgrades

---

## 2. Protocol Overview

### 2.1 High-Level Architecture

```
                              AEGIS NET PROTOCOL ARCHITECTURE

    ┌─────────────────────────────────────────────────────────────────────────────┐
    │                              CONSUMER LAYER                                  │
    │    Job Requesters | Platforms | DAOs | Enterprises | Individual Users        │
    └─────────────────────────────────┬───────────────────────────────────────────┘
                                      │
                    ┌─────────────────▼─────────────────┐
                    │         JOB MARKETPLACE           │
                    │  DTF Job Specs | Pricing Oracle   │
                    │  Matching Engine | SLA Registry   │
                    └─────────────────┬─────────────────┘
                                      │
    ┌─────────────────────────────────▼───────────────────────────────────────────┐
    │                           EXECUTION LAYER                                    │
    │  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐    │
    │  │   Producer   │  │   Producer   │  │   Producer   │  │   Producer   │    │
    │  │   Node A     │  │   Node B     │  │   Node C     │  │   Node N     │    │
    │  │  (Claude)    │  │  (Codex)     │  │  (OpenCode)  │  │  (Custom)    │    │
    │  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘  └──────┬───────┘    │
    │         │                 │                 │                 │             │
    │         └─────────────────┴────────┬────────┴─────────────────┘             │
    │                                    │                                         │
    │                        ┌───────────▼───────────┐                            │
    │                        │     RUN CAPSULES      │                            │
    │                        │  manifest + artifacts │                            │
    │                        │  + telemetry + proof  │                            │
    │                        └───────────┬───────────┘                            │
    └────────────────────────────────────┬────────────────────────────────────────┘
                                         │
    ┌────────────────────────────────────▼────────────────────────────────────────┐
    │                          VERIFICATION LAYER                                  │
    │  ┌─────────────────────────────────────────────────────────────────────┐    │
    │  │                      VERIFIER NETWORK                                │    │
    │  │  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐   │    │
    │  │  │Tier 0   │  │Tier 1   │  │Tier 2   │  │Tier 2   │  │Tier 3   │   │    │
    │  │  │Automated│  │Automated│  │Automated│  │Human    │  │Expert   │   │    │
    │  │  │Hash Only│  │Deterministic│Multi-Sig│  │Review  │  │Panel    │   │    │
    │  │  └────┬────┘  └────┬────┘  └────┬────┘  └────┬────┘  └────┬────┘   │    │
    │  │       │            │            │            │            │         │    │
    │  │       └────────────┴────────────┴─────┬──────┴────────────┘         │    │
    │  │                                       │                              │    │
    │  │                           ┌───────────▼───────────┐                 │    │
    │  │                           │       RECEIPTS        │                 │    │
    │  │                           │  signed commitments   │                 │    │
    │  │                           │  + BLS aggregation    │                 │    │
    │  │                           └───────────┬───────────┘                 │    │
    │  └───────────────────────────────────────┼──────────────────────────────┘    │
    └──────────────────────────────────────────┬───────────────────────────────────┘
                                               │
    ┌──────────────────────────────────────────▼───────────────────────────────────┐
    │                           SETTLEMENT LAYER                                    │
    │                                                                               │
    │  ┌─────────────────────┐          ┌─────────────────────┐                    │
    │  │     BASE L2         │◄────────►│      SOLANA         │                    │
    │  │  ┌───────────────┐  │  Layer   │  ┌───────────────┐  │                    │
    │  │  │ Settlement    │  │   Zero   │  │ Attestation   │  │                    │
    │  │  │ Contracts     │  │   OFT    │  │ Service (SAS) │  │                    │
    │  │  │ - Escrow      │  │          │  │ - High        │  │                    │
    │  │  │ - Challenge   │  │  3/5/7   │  │   Throughput  │  │                    │
    │  │  │ - Slashing    │  │   DVN    │  │ - Low Cost    │  │                    │
    │  │  │ - Timelock    │  │          │  │ - Fast Final  │  │                    │
    │  │  └───────────────┘  │          │  └───────────────┘  │                    │
    │  │                     │          │                     │                    │
    │  │  EAS Attestations   │          │  SAS Attestations   │                    │
    │  │  Merkle Batching    │          │  Parallel Signing   │                    │
    │  │  48hr Timelock      │          │  Sub-second Confirm │                    │
    │  └─────────────────────┘          └─────────────────────┘                    │
    │                                                                               │
    └───────────────────────────────────────────────────────────────────────────────┘
                                               │
    ┌──────────────────────────────────────────▼───────────────────────────────────┐
    │                           COLLATERAL LAYER                                    │
    │  ┌─────────────────────────────────────────────────────────────────────┐     │
    │  │                    TRANCHED SLASHING VAULTS                          │     │
    │  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                  │     │
    │  │  │   JUNIOR    │  │  MEZZANINE  │  │   SENIOR    │                  │     │
    │  │  │   Tranche   │  │   Tranche   │  │   Tranche   │                  │     │
    │  │  │             │  │             │  │             │                  │     │
    │  │  │  First Loss │  │ Second Loss │  │  Last Loss  │                  │     │
    │  │  │  15-25% APY │  │  8-12% APY  │  │  3-5% APY   │                  │     │
    │  │  │  40% Haircut│  │ 30% Haircut │  │ 20% Haircut │                  │     │
    │  │  └─────────────┘  └─────────────┘  └─────────────┘                  │     │
    │  │                                                                      │     │
    │  │  Multi-Asset: ETH | stETH | USDC | AEGIS                            │     │
    │  │  EigenLayer Unique Stake Allocation                                  │     │
    │  │  14-Day Withdrawal Delay                                             │     │
    │  └─────────────────────────────────────────────────────────────────────┘     │
    └───────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Transaction Flow Summary

1. **Job Creation**: Consumer posts DTF Job specification with payment to escrow
2. **Producer Selection**: Matching engine assigns job to qualified producer(s)
3. **Execution**: Producer runs AI agent, generates Run Capsule
4. **Verification**: Verifier(s) check capsule against job spec, sign receipt
5. **Settlement**: Optimistic settlement after challenge window (1-3 days)
6. **Payout**: Funds released: 70% Producer, 25% Verifier, 5% Protocol

---

## 3. Core Primitives

### 3.1 DTF Jobs

A DTF (Digital/Transphysical Fabrication) Job is the atomic unit of trade in Aegis Net. It represents a request for AI-generated work product with specified acceptance criteria.

#### 3.1.1 Definition

```typescript
interface DTFJob {
  // Identity
  job_id: bytes32;           // Keccak256(creator || nonce || timestamp)
  version: uint8;            // Schema version (current: 1)

  // Specification
  spec: JobSpecification;    // What to produce
  constraints: Constraints;  // Resource limits, deadline
  acceptance: AcceptanceCriteria;  // How to verify success

  // Economics
  payment: Payment;          // Amount, token, vesting
  evidence_tier: EvidenceTier;  // T0-T3 required verification
  insurance_tier: InsuranceTier; // Coverage level

  // Lifecycle
  status: JobStatus;         // draft | posted | assigned | completed | disputed | settled
  created_at: uint64;        // Unix timestamp
  deadline: uint64;          // Must complete by

  // Participants
  creator: address;          // Job poster
  assigned_producer: address | null;  // Selected worker
  assigned_verifiers: address[];      // Verification quorum
}

interface JobSpecification {
  job_type: JobType;         // code_patch | asset_3d | document | custom
  input_hash: bytes32;       // Content-addressed input bundle
  output_schema: JSONSchema; // Expected output structure
  quality_gates: Gate[];     // Required checks (pytest, mypy, etc.)

  // Type-specific
  code_spec?: CodeSpec;      // For code_patch jobs
  asset_spec?: AssetSpec;    // For asset_3d jobs
  custom_spec?: bytes;       // Arbitrary specification
}

interface Constraints {
  max_compute_credits: uint64;  // Budget in credits
  max_wall_time: uint32;        // Seconds
  required_capabilities: string[];  // e.g., ["gpu", "blender"]
  geographic_restrictions?: string[];  // Allowed regions
}

interface AcceptanceCriteria {
  gate_config: GateConfig[];    // Required quality gates
  min_coverage?: uint8;         // Code coverage percentage
  human_review_required: boolean;
  custom_validator?: bytes32;   // Hash of custom validation script
}
```

#### 3.1.2 Job Types

| Type | Description | Typical Gates | Evidence Tier |
|------|-------------|---------------|---------------|
| `code_patch` | Bug fix, feature, refactor | pytest, mypy, ruff | T1-T2 |
| `asset_3d` | 3D model, texture, animation | fab-critics, Godot validator | T2-T3 |
| `document` | Technical writing, specification | lint, spell, schema | T0-T1 |
| `custom` | User-defined work type | Custom validator | T1-T3 |

#### 3.1.3 Lifecycle State Machine

```
                    ┌─────────────┐
                    │    DRAFT    │
                    │ (unpaid)    │
                    └──────┬──────┘
                           │ post + fund
                           ▼
                    ┌─────────────┐
              ┌─────│   POSTED    │─────┐
              │     │ (in escrow) │     │
              │     └──────┬──────┘     │
              │            │ assign     │ expire
              │            ▼            │
              │     ┌─────────────┐     │
              │     │  ASSIGNED   │     │
              │     │ (locked)    │     │
              │     └──────┬──────┘     │
              │            │            │
              │     ┌──────┴──────┐     │
              │     │             │     │
              │     ▼             ▼     ▼
       ┌─────────────┐    ┌─────────────┐
       │  COMPLETED  │    │  DISPUTED   │────┐
       │ (challenge  │    │ (bonded)    │    │
       │  window)    │    └──────┬──────┘    │
       └──────┬──────┘           │           │
              │                  │           │
              │ window close     │ resolve   │ timeout
              │                  │           │
              ▼                  ▼           ▼
       ┌─────────────────────────────────────────┐
       │              SETTLED                     │
       │  (funds distributed, receipts anchored) │
       └─────────────────────────────────────────┘
```

### 3.2 Run Capsules

A Run Capsule is the immutable, content-addressed bundle containing everything needed to verify a DTF Job execution. It serves as the evidence package that verifiers evaluate and that settlement contracts reference.

#### 3.2.1 Structure

```typescript
interface RunCapsule {
  // Identity (derived from content)
  capsule_id: bytes32;       // Keccak256(canonical_json(this))

  // Reference
  job_id: bytes32;           // Parent DTF Job
  run_id: bytes32;           // Execution instance ID

  // Manifest (execution specification)
  manifest: RunManifest;

  // Artifacts (work products)
  artifacts: ArtifactBundle;

  // Verification
  verifier_results: VerifierResult[];

  // Provenance
  ledger_root: bytes32;      // Merkle root of execution log

  // Metadata
  created_at: uint64;
  producer: address;
  producer_signature: bytes;  // Ed25519 over capsule_id
}

interface RunManifest {
  // Input specification
  input_hash: bytes32;       // Content hash of inputs
  prompt_genome_hash: bytes32;  // Hash of prompt configuration

  // Environment
  toolchain: string;         // "claude" | "codex" | "opencode" | "crush"
  toolchain_version: string;
  workcell_image_hash: bytes32;  // Deterministic execution environment

  // Policy
  security_policy_hash: bytes32;
  capability_grants: CapabilityGrant[];

  // Constraints
  compute_budget: uint64;
  wall_time_limit: uint32;
}

interface ArtifactBundle {
  // Primary output
  output_hash: bytes32;      // Content hash of main deliverable
  output_schema_version: uint8;

  // Supporting artifacts
  patch_hash?: bytes32;      // For code jobs
  asset_hash?: bytes32;      // For 3D asset jobs
  renders_root?: bytes32;    // Merkle root of rendered images

  // Evidence
  telemetry_hash: bytes32;   // Execution trace
  logs_hash: bytes32;        // Stdout/stderr

  // Storage pointers
  ipfs_cid?: string;         // IPFS content identifier
  arweave_tx?: string;       // Arweave transaction ID
  vault_uri?: string;        // Aegis Vault reference
}

interface VerifierResult {
  verifier: address;
  verifier_tier: uint8;      // T0-T3

  // Gate results
  gate_verdicts: GateVerdict[];
  overall_verdict: Verdict;   // pass | fail | inconclusive

  // Attestation
  timestamp: uint64;
  signature: bytes;          // Over (capsule_id, overall_verdict, timestamp)

  // Evidence (for disputes)
  evidence_hash: bytes32;    // Hash of detailed gate outputs
}

interface GateVerdict {
  gate_type: string;         // "pytest" | "mypy" | "ruff" | "fab-critic"
  gate_version: string;

  passed: boolean;
  score?: uint16;            // 0-10000 (for scored gates)
  details_hash: bytes32;     // Hash of detailed output

  // Reproducibility
  deterministic: boolean;
  seed?: uint64;             // For reproducible randomness
}

type Verdict = "pass" | "fail" | "inconclusive";
```

#### 3.2.2 Content Addressing

Run Capsules are content-addressed using Keccak256 over CCJ v1 (RFC 8785 / JCS) canonical JSON encoding. This ensures:

1. **Determinism**: Same content always produces same hash across implementations
2. **Ethereum Compatibility**: Keccak256 for on-chain verification
3. **Immutability**: Any modification invalidates the capsule_id

```
capsule_id = keccak256(ccj_encode({
  job_id,
  run_id,
  manifest: ccj_encode(manifest),
  artifacts: ccj_encode(artifacts),
  ledger_root,
  created_at,
  producer
}))
```

#### 3.2.3 Storage and Availability

Capsules are stored across multiple backends for durability:

| Backend | Purpose | Retention | Access |
|---------|---------|-----------|--------|
| Aegis Vault | Primary hot storage | 90 days | Capability-gated |
| IPFS | Decentralized availability | Pinned indefinitely | Public CID |
| Arweave | Permanent archival | Forever | Public TX |
| Local | Producer/Consumer caches | Variable | Private |

Merkle proofs enable verification of capsule inclusion without fetching full content.

### 3.3 Receipts

Receipts are signed commitments to Run Capsules that enable efficient on-chain settlement. They attest that a verifier has examined a capsule and rendered a verdict.

#### 3.3.1 Schema

```typescript
interface Receipt {
  // Identity
  receipt_id: bytes32;       // Keccak256(canonical_json(this))

  // References
  capsule_id: bytes32;       // Run Capsule being attested
  job_id: bytes32;           // Parent job for indexing

  // Verdict
  verdict: Verdict;          // pass | fail | inconclusive
  evidence_tier: EvidenceTier;  // T0-T3

  // Signers
  signers: ReceiptSigner[];
  aggregate_signature?: bytes;  // BLS aggregate if multiple signers

  // Timestamps
  created_at: uint64;
  valid_until: uint64;       // Expiry for time-bounded attestations

  // Chain anchoring
  chain_id: uint64;          // Target settlement chain
  batch_root?: bytes32;      // If part of Merkle batch
  batch_index?: uint32;      // Position in batch
}

interface ReceiptSigner {
  signer: address;
  role: SignerRole;          // "producer" | "verifier" | "witness"
  signature: bytes;          // Ed25519 or BLS

  // For BLS aggregation
  bls_pubkey?: bytes48;
  bls_signature?: bytes96;
}

type SignerRole = "producer" | "verifier" | "witness";
```

#### 3.3.2 Signing Protocol

Receipts use a two-phase signing protocol:

**Phase 1: Individual Signatures (Ed25519)**
```
signature = ed25519_sign(
  private_key,
  keccak256(
    "\x19Aegis Receipt\n",
    capsule_id,
    verdict,
    evidence_tier,
    chain_id,
    timestamp
  )
)
```

**Phase 2: BLS Aggregation (for multi-party)**
```
// Each signer produces BLS signature
bls_sig_i = bls_sign(bls_sk_i, message_hash)

// Aggregator combines
aggregate_sig = bls_aggregate([bls_sig_1, ..., bls_sig_n])

// On-chain verification: 113k gas for any n signers
bls_verify(aggregate_sig, message_hash, [bls_pk_1, ..., bls_pk_n])
```

#### 3.3.3 Merkle Batching

Receipts are batched into Merkle trees for gas-efficient on-chain anchoring:

```
                        Batch Root
                            │
              ┌─────────────┴─────────────┐
              │                           │
         Hash(R0,R1)                 Hash(R2,R3)
              │                           │
        ┌─────┴─────┐               ┌─────┴─────┐
        │           │               │           │
   Receipt 0   Receipt 1       Receipt 2   Receipt 3
```

**Gas Comparison:**

| Method | Gas per Receipt | 1000 Receipts |
|--------|-----------------|---------------|
| Individual TX | ~45,000 | 45,000,000 |
| Batch (naive) | ~25,000 | 25,000,000 |
| Merkle Root | ~20 | 20,000 |

Merkle batching achieves **95% gas reduction** - a single 20k gas transaction anchors unlimited receipts.

### 3.4 Evidence Tiers

Evidence Tiers define the depth of verification required for a DTF Job. Higher tiers provide stronger guarantees but cost more, enabling participants to match verification effort to job value and risk tolerance.

#### 3.4.1 Tier Definitions

```typescript
enum EvidenceTier {
  T0 = 0,  // Minimal: Hash verification only
  T1 = 1,  // Standard: Automated deterministic gates
  T2 = 2,  // Enhanced: Multi-verifier + stochastic checks
  T3 = 3,  // Premium: Human expert review
}
```

#### 3.4.2 Tier Requirements

| Tier | Verification | Verifiers | Challenge Window | Premium |
|------|--------------|-----------|------------------|---------|
| **T0** | Hash match, schema validation | 1 automated | 24 hours | 1x (base) |
| **T1** | Deterministic gates (pytest, mypy, ruff) | 1 automated | 48 hours | 3x |
| **T2** | Multi-verifier quorum + stochastic sampling | 3 automated (2-of-3) | 72 hours | 9x |
| **T3** | Human expert panel + full reproduction | 3 human (2-of-3) | 7 days | 18x |

#### 3.4.3 Tier Selection Matrix

| Job Value | Risk Level | Recommended Tier |
|-----------|------------|------------------|
| < $100 | Low | T0 |
| $100 - $1,000 | Low | T1 |
| $100 - $1,000 | Medium | T2 |
| $1,000 - $10,000 | Any | T2 |
| > $10,000 | Any | T3 |
| Security-critical | Any | T3 |

#### 3.4.4 Tier Economics

Premium multipliers justify increased verification costs:

```
T0: 1-5% of job value (automated hash check only)
T1: 3-8% of job value (deterministic gate re-run)
T2: 9-15% of job value (multi-party verification)
T3: 18-40% of job value (human expert review)
```

The 9-18x premium range for T2/T3 is justified by:
- Multi-party coordination overhead
- Human opportunity cost (T3)
- Insurance reserve requirements
- Dispute resolution complexity

---

## 4. Participants

### 4.1 Producers

Producers are entities that execute DTF Jobs using AI agents and submit Run Capsules for verification.

#### 4.1.1 Requirements

| Requirement | Description | Enforcement |
|-------------|-------------|-------------|
| **Identity** | SPIFFE identity with attestation | Protocol registration |
| **Stake** | Minimum collateral by evidence tier | Smart contract |
| **Capability Proof** | Demonstrated ability to complete job type | On-chain registry |
| **Reputation** | Minimum score for high-value jobs | Historical performance |

**Stake Requirements by Tier:**

| Evidence Tier | Minimum Stake | Slash Risk |
|---------------|---------------|------------|
| T0 | 0.1 ETH | 50% |
| T1 | 0.5 ETH | 50% |
| T2 | 2.0 ETH | 75% |
| T3 | 10.0 ETH | 100% |

#### 4.1.2 Responsibilities

1. **Job Selection**: Accept jobs matching capabilities
2. **Execution**: Run AI agent in isolated workcell
3. **Capsule Creation**: Bundle manifest, artifacts, and evidence
4. **Signing**: Sign receipt attesting to work completion
5. **Availability**: Respond to verification requests within SLA
6. **Dispute Response**: Provide evidence during challenges

#### 4.1.3 Producer Registration

```solidity
interface IProducerRegistry {
  struct Producer {
    address addr;
    bytes32 spiffeId;
    uint256 stake;
    uint256 reputation;
    string[] capabilities;
    bool active;
  }

  function register(
    bytes32 spiffeId,
    string[] calldata capabilities
  ) external payable;

  function updateStake() external payable;

  function withdrawStake(uint256 amount) external;  // 14-day delay

  function slash(address producer, uint256 amount, bytes32 reason) external;
}
```

### 4.2 Verifiers

Verifiers examine Run Capsules and sign receipts attesting to verdict correctness. They form the trust anchor of the protocol.

#### 4.2.1 Verifier Tiers

| Tier | Type | Requirements | Capacity |
|------|------|--------------|----------|
| **Automated T0** | Bot | API access, deterministic | Unlimited |
| **Automated T1** | Bot | Gate runner, compute capacity | 1000+ jobs/day |
| **Automated T2** | Bot cluster | Multi-machine, consensus | 100+ jobs/day |
| **Human T3** | Expert panel | Domain expertise, KYC | 10+ jobs/day |

#### 4.2.2 Qualification Process

**Automated Verifiers (T0-T2):**
1. Register with stake (min 1 ETH for T1, 5 ETH for T2)
2. Pass capability assessment (run test gates on sample capsules)
3. Maintain 99.9% uptime and <5% error rate
4. Automated monitoring and demotion on failure

**Human Verifiers (T3):**
1. Identity verification (KYC/domain credential)
2. Domain expertise assessment (code review history, certifications)
3. Stake requirement (min 20 ETH or equivalent)
4. Ongoing performance evaluation (peer review, accuracy tracking)

#### 4.2.3 Routing Algorithm

Verifiers are assigned to jobs based on:

```python
def select_verifiers(job: DTFJob, available: List[Verifier]) -> List[Verifier]:
    tier = job.evidence_tier

    # Filter by capability
    capable = [v for v in available if job.job_type in v.capabilities]

    # Filter by tier
    tier_match = [v for v in capable if v.tier >= tier]

    # Reputation-weighted random selection
    weights = [v.reputation * v.availability_score for v in tier_match]

    # Select quorum
    quorum_size = {T0: 1, T1: 1, T2: 3, T3: 3}[tier]
    return weighted_sample(tier_match, weights, quorum_size)
```

#### 4.2.4 Verifier Economics

| Metric | T0 | T1 | T2 | T3 |
|--------|----|----|----|----|
| Fee per verification | $0.01 | $0.10 | $1.00 | $50.00 |
| Stake requirement | 0.1 ETH | 1 ETH | 5 ETH | 20 ETH |
| Expected jobs/day | 10,000 | 1,000 | 100 | 5 |
| Daily revenue | $100 | $100 | $100 | $250 |
| Annual yield on stake | 50%+ | 15%+ | 8%+ | 5%+ |

### 4.3 Capital Providers

Capital Providers supply collateral to the protocol's tranched slashing vaults, earning yield from verification fees and insurance premiums.

#### 4.3.1 Tranche Structure

```
┌─────────────────────────────────────────────────────────────────┐
│                    TRANCHED SLASHING VAULT                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  SENIOR TRANCHE (60% of pool)                              │ │
│  │  - Last to absorb losses                                    │ │
│  │  - 3-5% APY                                                 │ │
│  │  - 20% haircut on accepted collateral                       │ │
│  │  - 14-day withdrawal delay                                  │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  MEZZANINE TRANCHE (25% of pool)                           │ │
│  │  - Second loss position                                     │ │
│  │  - 8-12% APY                                                │ │
│  │  - 30% haircut on accepted collateral                       │ │
│  │  - 14-day withdrawal delay                                  │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  JUNIOR TRANCHE (15% of pool)                              │ │
│  │  - First loss position                                      │ │
│  │  - 15-25% APY                                               │ │
│  │  - 40% haircut on accepted collateral                       │ │
│  │  - 14-day withdrawal delay                                  │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### 4.3.2 Accepted Collateral

| Asset | Haircut | Oracle | Notes |
|-------|---------|--------|-------|
| ETH | 20% | Chainlink | Primary collateral |
| stETH | 25% | Chainlink + Lido | Liquid staking derivative |
| USDC | 10% | Chainlink | Stablecoin baseline |
| AEGIS | 40% | TWAP AMM | Native token, higher volatility |

#### 4.3.3 Yield Sources

Capital providers earn from:

1. **Verification Fees**: 25% of all verification fees flow to vault
2. **Insurance Premiums**: 2.6-10% of job value (tier-dependent)
3. **Slashing Events**: Absorb slashed stake, receive at discount
4. **AEGIS Incentives**: Protocol token rewards for early depositors

#### 4.3.4 EigenLayer Integration

The protocol supports restaking via EigenLayer's unique stake allocation:

```solidity
interface IAegisAVS {
  // Register as Aegis operator
  function registerOperator(
    bytes calldata quorumNumbers,
    string calldata socket
  ) external;

  // Opt-in to slashing conditions
  function optIntoSlashing(address serviceManager) external;

  // Unique stake - not shared with other AVSs
  function getUniqueStake(address operator) external view returns (uint256);
}
```

Unique stake allocation ensures slashing events in Aegis Net don't affect other EigenLayer services.

---

## 5. Economic Model

### 5.1 Fee Structure

#### 5.1.1 Base Fees

| Component | Rate | Recipient |
|-----------|------|-----------|
| Protocol Fee | 0.5% of job value | Treasury |
| Matching Fee | 0.1% of job value | Marketplace operators |
| Settlement Fee | 20,000 gas | Network (Base L2) |

#### 5.1.2 Tier Premiums

Evidence tier premiums are additive to base fees:

| Tier | Premium | Total Fee Range |
|------|---------|-----------------|
| T0 | 1.0% | 1.6% |
| T1 | 3.0% | 3.6% |
| T2 | 9.0% | 9.6% |
| T3 | 18.0% | 18.6% |

#### 5.1.3 Insurance Premiums

Optional insurance coverage protects against verifier failure:

| Coverage Level | Premium | Payout |
|----------------|---------|--------|
| Basic | 2.6% | Up to job value |
| Standard | 5.0% | Up to 2x job value |
| Premium | 10.0% | Up to 5x job value |

### 5.2 Staking Requirements

#### 5.2.1 Producer Stakes

| Evidence Tier | Minimum Stake | Maximum Leverage |
|---------------|---------------|------------------|
| T0 | 0.1 ETH | 100x (10 ETH capacity) |
| T1 | 0.5 ETH | 50x (25 ETH capacity) |
| T2 | 2.0 ETH | 25x (50 ETH capacity) |
| T3 | 10.0 ETH | 10x (100 ETH capacity) |

Leverage = maximum total job value a producer can have in-flight relative to stake.

#### 5.2.2 Verifier Stakes

| Verifier Tier | Minimum Stake | Slashing Cap |
|---------------|---------------|--------------|
| Automated T0 | 0.1 ETH | 100% per offense |
| Automated T1 | 1.0 ETH | 50% per offense |
| Automated T2 | 5.0 ETH | 25% per offense |
| Human T3 | 20.0 ETH | 10% per offense |

Lower-tier verifiers face higher slashing percentages to compensate for lower absolute stakes.

#### 5.2.3 Challenge Bonds

Challengers must post bonds to initiate disputes:

| Evidence Tier | Challenge Bond | Winner Receives |
|---------------|----------------|-----------------|
| T0 | 0.05 ETH | Bond + 50% of slashed stake |
| T1 | 0.25 ETH | Bond + 50% of slashed stake |
| T2 | 1.0 ETH | Bond + 50% of slashed stake |
| T3 | 5.0 ETH | Bond + 50% of slashed stake |

Reference: Arbitrum BoLD uses 3,600 ETH bonds with 6.46:1 resource ratio - our bonds are proportional to job value.

### 5.3 Slashing Conditions

#### 5.3.1 Fault Types

| Fault | Severity | Slash % | Description |
|-------|----------|---------|-------------|
| **Invalid Output** | Major | 50-100% | Capsule fails verification |
| **Timeout** | Minor | 10-25% | Missed deadline without extension |
| **Unavailable** | Minor | 5-15% | Failed to respond to queries |
| **Collusion** | Critical | 100% | Coordinated fraud with verifier |
| **False Attestation** | Critical | 100% | Verifier signed incorrect verdict |
| **Double Signing** | Critical | 100% | Signed conflicting receipts |

#### 5.3.2 Slashing Mechanics

```solidity
interface ISlashingController {
  struct SlashingEvent {
    address target;
    bytes32 jobId;
    FaultType fault;
    uint256 amount;
    address challenger;
    bytes evidence;
  }

  // Initiate slashing (requires bond)
  function initiateSlash(
    address target,
    bytes32 jobId,
    FaultType fault,
    bytes calldata evidence
  ) external payable returns (bytes32 slashId);

  // Target can dispute within window
  function dispute(bytes32 slashId, bytes calldata counterEvidence) external;

  // Escalate to higher tier resolution
  function escalate(bytes32 slashId) external payable;

  // Execute after challenge window
  function executeSlash(bytes32 slashId) external;
}
```

#### 5.3.3 Slashing Distribution

Slashed funds are distributed:

| Recipient | Share | Purpose |
|-----------|-------|---------|
| Challenger | 50% | Incentivize fraud detection |
| Insurance Pool | 30% | Cover affected consumers |
| Protocol Treasury | 20% | Fund operations |

### 5.4 Revenue Splits

#### 5.4.1 Standard Distribution

For successfully completed jobs:

```
┌─────────────────────────────────────────────────────────────────┐
│                    REVENUE DISTRIBUTION                          │
│                                                                  │
│  Job Payment: $1,000                                            │
│  Evidence Tier: T1 (3% premium = $30)                           │
│  Total: $1,030                                                   │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  PRODUCER: 70%                                              │ │
│  │  $721.00                                                    │ │
│  │  (Job completion + reputation bonus)                        │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  VERIFIER(S): 25%                                           │ │
│  │  $257.50                                                    │ │
│  │  (Split among quorum if multi-verifier)                     │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  PROTOCOL: 5%                                               │ │
│  │  $51.50                                                     │ │
│  │  (Treasury + operations + insurance reserve)                │ │
│  └────────────────────────────────────────────────────────────┘ │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### 5.4.2 Dispute Scenario

When a challenge succeeds:

| Recipient | Share | Amount ($1,000 job) |
|-----------|-------|---------------------|
| Consumer (refund) | 100% of job value | $1,000 |
| Challenger | 50% of slashed stake | Variable |
| Insurance Pool | 30% of slashed stake | Variable |
| Protocol | 20% of slashed stake | Variable |

Producer and colluding verifiers receive nothing; their stake is slashed.

---

## 6. Settlement Protocol

### 6.1 Optimistic Settlement

The protocol uses optimistic settlement: transactions are assumed valid unless challenged within a window. This achieves scalability by only invoking expensive verification when disputes arise.

#### 6.1.1 Settlement Flow

```
Time ────────────────────────────────────────────────────────────────►

 T=0          T=1           T=2           T=3           T=4
  │            │             │             │             │
  │            │             │             │             │
  ▼            ▼             ▼             ▼             ▼

┌─────┐    ┌─────┐      ┌─────────┐   ┌─────────┐   ┌─────────┐
│ Job │───►│Exec │─────►│ Receipt │──►│Challenge│──►│ Settle  │
│Post │    │     │      │ Submit  │   │ Window  │   │         │
└─────┘    └─────┘      └─────────┘   └─────────┘   └─────────┘
                              │             │             │
                              │             │             │
                        ┌─────▼─────┐ ┌─────▼─────┐ ┌─────▼─────┐
                        │  Merkle   │ │ No Chal-  │ │  Release  │
                        │  Batch    │ │   lenge   │ │  Funds    │
                        │  Anchor   │ │           │ │  70/25/5  │
                        └───────────┘ └───────────┘ └───────────┘
                              │
                              │ If challenged:
                              ▼
                        ┌───────────┐
                        │  Dispute  │
                        │Resolution │
                        └───────────┘
```

#### 6.1.2 Timing Parameters

| Evidence Tier | Challenge Window | Extension (if disputed) | Max Total |
|---------------|------------------|-------------------------|-----------|
| T0 | 24 hours | +24 hours | 48 hours |
| T1 | 48 hours | +48 hours | 96 hours |
| T2 | 72 hours | +72 hours | 144 hours |
| T3 | 7 days | +7 days | 14 days |

#### 6.1.3 State Transitions

```solidity
enum SettlementState {
  Pending,      // Receipt submitted, in challenge window
  Challenged,   // Active dispute
  Escalated,    // Moved to higher resolution tier
  Settled,      // Funds distributed
  Refunded      // Job failed, consumer refunded
}

interface ISettlement {
  function submitReceipt(
    bytes32 jobId,
    bytes32 capsuleId,
    Verdict verdict,
    bytes calldata aggregateSignature,
    bytes32[] calldata merkleProof
  ) external;

  function challenge(
    bytes32 jobId,
    bytes calldata evidence
  ) external payable;

  function settle(bytes32 jobId) external;

  function claimRefund(bytes32 jobId) external;
}
```

### 6.2 Challenge Mechanism

#### 6.2.1 Challenge Initiation

Anyone can challenge a settlement by:

1. Posting a challenge bond (see Section 5.2.3)
2. Providing evidence of fault
3. Specifying the fault type

```solidity
struct Challenge {
  bytes32 jobId;
  address challenger;
  uint256 bond;
  FaultType fault;
  bytes evidence;
  uint64 timestamp;
  ChallengeState state;
}

function challenge(
  bytes32 jobId,
  FaultType fault,
  bytes calldata evidence
) external payable {
  require(msg.value >= challengeBond[jobs[jobId].evidenceTier]);
  require(settlements[jobId].state == SettlementState.Pending);
  require(block.timestamp < settlements[jobId].challengeDeadline);

  challenges[jobId] = Challenge({
    jobId: jobId,
    challenger: msg.sender,
    bond: msg.value,
    fault: fault,
    evidence: evidence,
    timestamp: block.timestamp,
    state: ChallengeState.Active
  });

  settlements[jobId].state = SettlementState.Challenged;
  settlements[jobId].challengeDeadline += challengeExtension[jobs[jobId].evidenceTier];

  emit ChallengeInitiated(jobId, msg.sender, fault);
}
```

#### 6.2.2 Evidence Requirements

| Fault Type | Required Evidence |
|------------|-------------------|
| Invalid Output | Reproduction steps + gate output diff |
| Timeout | Timestamp proof + job deadline |
| Unavailable | Query logs + timeout proof |
| Collusion | Communication records or pattern analysis |
| False Attestation | Re-verification results + verifier signature |
| Double Signing | Two conflicting signed receipts |

#### 6.2.3 Challenge Resolution

Challenges are resolved through tiered escalation:

```
              ┌─────────────────┐
              │   Challenge     │
              │   Initiated     │
              └────────┬────────┘
                       │
                       ▼
              ┌─────────────────┐
              │  Automated      │
              │  Re-verification│
              │  (T0-T2 jobs)   │
              └────────┬────────┘
                       │
            ┌──────────┴──────────┐
            │                     │
            ▼                     ▼
     ┌─────────────┐       ┌─────────────┐
     │  Resolved   │       │  Escalate   │
     │ (automated  │       │ (conflicts  │
     │  matches)   │       │  or T3)     │
     └─────────────┘       └──────┬──────┘
                                  │
                                  ▼
                          ┌─────────────┐
                          │   Expert    │
                          │   Panel     │
                          │  (3-of-5)   │
                          └──────┬──────┘
                                 │
                      ┌──────────┴──────────┐
                      │                     │
                      ▼                     ▼
               ┌─────────────┐       ┌─────────────┐
               │  Resolved   │       │  Escalate   │
               │ (consensus) │       │  to DAO     │
               └─────────────┘       └─────────────┘
```

### 6.3 Dispute Resolution

#### 6.3.1 Escalation Tiers

| Tier | Authority | Threshold | Cost | Timeframe |
|------|-----------|-----------|------|-----------|
| 1 | Automated re-run | Deterministic match | Gas only | Hours |
| 2 | Verifier quorum | 3-of-5 agreement | 0.5 ETH | 1-3 days |
| 3 | Expert panel | 3-of-5 domain experts | 2 ETH | 3-7 days |
| 4 | DAO governance | Token vote | 10 ETH | 7-14 days |

#### 6.3.2 UMA-Style Resolution

For subjective disputes (especially T3 jobs), the protocol uses UMA's Data Verification Mechanism (DVM) pattern:

1. **Proposal**: Challenger proposes resolution
2. **Dispute Window**: Counter-party can dispute (bond required)
3. **Voting**: If disputed, token holders vote on outcome
4. **Settlement**: Winning side receives bonds; losing side slashed

Historical data shows 98.6% of UMA disputes resolve without escalation to voting.

#### 6.3.3 Resolution Outcomes

| Outcome | Producer | Verifier | Challenger | Consumer |
|---------|----------|----------|------------|----------|
| Challenge Fails | Receives payment | Receives fee | Loses bond | N/A |
| Challenge Succeeds | Slashed | Slashed (if complicit) | Receives bond + reward | Refunded |
| Inconclusive | Partial payment | Partial fee | Bond returned | Partial refund |

---

## 7. Multi-Chain Architecture

### 7.1 Base (EVM) Deployment

Base L2 serves as the primary settlement layer for Aegis Net, chosen for:

- Low transaction costs (~$0.01 per transaction)
- Ethereum security inheritance
- EAS (Ethereum Attestation Service) native support
- Coinbase ecosystem alignment

#### 7.1.1 Contract Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     BASE L2 CONTRACTS                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐    │
│  │                    PROXY LAYER (UUPS)                    │    │
│  │  TransparentUpgradeableProxy + 48hr Timelock            │    │
│  └────────────────────────────┬────────────────────────────┘    │
│                               │                                  │
│  ┌────────────────────────────▼────────────────────────────┐    │
│  │                   ACCESS CONTROL                         │    │
│  │  Roles: ADMIN, OPERATOR, VERIFIER, CHALLENGER           │    │
│  │  Multi-sig: 3-of-5 for critical operations              │    │
│  └────────────────────────────┬────────────────────────────┘    │
│                               │                                  │
│  ┌───────────┬───────────┬────┴────┬───────────┬───────────┐   │
│  │           │           │         │           │           │    │
│  ▼           ▼           ▼         ▼           ▼           ▼    │
│┌─────────┐┌─────────┐┌─────────┐┌─────────┐┌─────────┐┌─────────┐
││  Job    ││ Escrow  ││ Receipt ││Challenge││ Slash   ││Registry │
││Registry ││         ││ Anchor  ││ Handler ││ Vault   ││         │
│└─────────┘└─────────┘└─────────┘└─────────┘└─────────┘└─────────┘
│                                                                  │
│  EAS Integration:                                                │
│  - RunReceipt schema (uid: 0x...)                               │
│  - Verdict schema (uid: 0x...)                                   │
│  - Provenance schema (uid: 0x...)                               │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

#### 7.1.2 UUPS Proxy Pattern

```solidity
// UUPS Proxy with Timelock
contract AegisSettlement is
  Initializable,
  UUPSUpgradeable,
  AccessControlUpgradeable,
  ReentrancyGuardUpgradeable
{
  // 48-hour timelock for upgrades
  uint256 public constant UPGRADE_TIMELOCK = 48 hours;

  mapping(bytes32 => uint256) public pendingUpgrades;

  function proposeUpgrade(address newImplementation) external onlyRole(ADMIN_ROLE) {
    bytes32 upgradeId = keccak256(abi.encodePacked(newImplementation, block.timestamp));
    pendingUpgrades[upgradeId] = block.timestamp + UPGRADE_TIMELOCK;
    emit UpgradeProposed(upgradeId, newImplementation);
  }

  function executeUpgrade(bytes32 upgradeId, address newImplementation) external onlyRole(ADMIN_ROLE) {
    require(pendingUpgrades[upgradeId] != 0, "No pending upgrade");
    require(block.timestamp >= pendingUpgrades[upgradeId], "Timelock not expired");

    _upgradeToAndCallUUPS(newImplementation, new bytes(0), false);
    delete pendingUpgrades[upgradeId];
  }

  function _authorizeUpgrade(address) internal override onlyRole(ADMIN_ROLE) {}
}
```

#### 7.1.3 EAS Attestation Schemas

```json
{
  "RunReceipt": {
    "schemaId": "0x...",
    "schema": "bytes32 capsuleId, bytes32 jobId, uint8 verdict, uint8 evidenceTier, address producer, address[] verifiers, bytes aggregateSignature",
    "resolver": "0x...",
    "revocable": true
  },
  "Verdict": {
    "schemaId": "0x...",
    "schema": "bytes32 receiptId, bool passed, uint16 score, bytes32 evidenceHash",
    "resolver": "0x...",
    "revocable": false
  }
}
```

### 7.2 Solana Deployment

Solana hosts the Solana Attestation Service (SAS) for high-throughput, low-latency attestations that don't require immediate settlement finality.

#### 7.2.1 Program Architecture

```rust
// Aegis SAS Program
#[program]
pub mod aegis_sas {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>, config: Config) -> Result<()> {
        ctx.accounts.config.authority = ctx.accounts.authority.key();
        ctx.accounts.config.fee_recipient = config.fee_recipient;
        ctx.accounts.config.attestation_fee = config.attestation_fee;
        Ok(())
    }

    pub fn create_attestation(
        ctx: Context<CreateAttestation>,
        capsule_id: [u8; 32],
        verdict: u8,
        evidence_tier: u8,
        signature: [u8; 64],
    ) -> Result<()> {
        let attestation = &mut ctx.accounts.attestation;
        attestation.capsule_id = capsule_id;
        attestation.verdict = verdict;
        attestation.evidence_tier = evidence_tier;
        attestation.attester = ctx.accounts.attester.key();
        attestation.timestamp = Clock::get()?.unix_timestamp;
        attestation.signature = signature;

        emit!(AttestationCreated {
            capsule_id,
            attester: ctx.accounts.attester.key(),
            verdict,
        });

        Ok(())
    }

    pub fn batch_attest(
        ctx: Context<BatchAttest>,
        attestations: Vec<AttestationData>,
    ) -> Result<()> {
        // Process up to 10 attestations per transaction
        require!(attestations.len() <= 10, AegisError::BatchTooLarge);

        for data in attestations {
            // Create attestation PDA
            // ...
        }

        Ok(())
    }
}
```

#### 7.2.2 Attestation Account Structure

```rust
#[account]
pub struct Attestation {
    pub capsule_id: [u8; 32],    // Run capsule identifier
    pub verdict: u8,              // 0=fail, 1=pass, 2=inconclusive
    pub evidence_tier: u8,        // T0-T3
    pub attester: Pubkey,         // Verifier public key
    pub timestamp: i64,           // Unix timestamp
    pub signature: [u8; 64],      // Ed25519 signature
    pub batch_root: Option<[u8; 32]>,  // If batched
    pub bump: u8,                 // PDA bump
}

// Size: 32 + 1 + 1 + 32 + 8 + 64 + 33 + 1 = 172 bytes
// Rent: ~0.00134 SOL
```

#### 7.2.3 Performance Characteristics

| Metric | Value |
|--------|-------|
| Transaction cost | ~$0.0001 |
| Confirmation time | 400ms |
| Throughput | 65,000 TPS (theoretical) |
| Batch size | 10 attestations/tx |
| Rent per attestation | 0.00134 SOL |

### 7.3 Cross-Chain Bridging

LayerZero connects Base and Solana deployments, enabling:
- Attestation synchronization
- Settlement finality propagation
- Token bridging (OFT standard)

#### 7.3.1 LayerZero OFT Configuration

```solidity
// Base L2 OFT Adapter
contract AegisOFT is OFTCore {
    constructor(
        address _endpoint,
        address _token
    ) OFTCore(
        _endpoint,
        _token
    ) {}

    // Configure DVN security
    function setDVNConfig(
        uint32 dstEid,
        address[] calldata requiredDVNs,
        uint8 threshold
    ) external onlyOwner {
        // 3/5/7 DVN configuration based on value
        // Low value: 3-of-5 DVNs
        // High value: 5-of-7 DVNs
        // Critical: 7-of-9 DVNs
    }
}
```

#### 7.3.2 DVN Security Model

| Value Tier | DVN Requirement | Confirmation Time |
|------------|-----------------|-------------------|
| < $1,000 | 3-of-5 | 5 minutes |
| $1,000 - $10,000 | 5-of-7 | 15 minutes |
| > $10,000 | 7-of-9 | 30 minutes |

#### 7.3.3 Cross-Chain Message Flow

```
BASE L2                                              SOLANA
   │                                                    │
   │  1. Receipt anchored                               │
   │     (Merkle root)                                  │
   │                                                    │
   ├──────────────────────────────────────────────────►│
   │         LayerZero Message                          │
   │         (DVN validated)                            │  2. Attestation
   │                                                    │     created on SAS
   │                                                    │
   │◄──────────────────────────────────────────────────┤
   │         Confirmation                               │
   │                                                    │
   │  3. Settlement                                     │
   │     finalized                                      │
   │                                                    │
```

---

## 8. Security Model

### 8.1 Threat Model

#### 8.1.1 Adversary Capabilities

| Adversary | Capabilities | Mitigation |
|-----------|--------------|------------|
| **Malicious Producer** | Submit invalid capsules, exfiltrate data | Verification, isolation, slashing |
| **Colluding Verifiers** | Sign false attestations | Multi-verifier quorum, staking |
| **Network Attacker** | MITM, eclipse, Sybil | TLS, DVN validation, stake requirements |
| **Front-runner** | MEV extraction, tx ordering | Commit-reveal, private mempools |
| **Governance Attacker** | Malicious upgrades | Timelock, multi-sig, escape hatch |

#### 8.1.2 Attack Scenarios

**Scenario 1: Producer-Verifier Collusion**
```
Attack: Producer and verifier collude to approve invalid work
Defense:
- Multi-verifier quorum (2-of-3 minimum for T2+)
- Random verifier assignment (no pre-selection)
- Slashing on detection (100% for both parties)
- Challenge mechanism allows any party to dispute
Economic analysis: Cost of bribing 2+ verifiers exceeds potential gain
```

**Scenario 2: Sybil Attack on Verifier Network**
```
Attack: Attacker registers many verifier identities
Defense:
- Stake requirements scale with capability
- Reputation system based on historical accuracy
- Geographic and identity diversity requirements
- EigenLayer unique stake prevents re-use
Economic analysis: Capital requirements make Sybil uneconomical
```

**Scenario 3: Long-Range Attack on Settlement**
```
Attack: Attempt to revert settled transactions
Defense:
- Challenge windows provide finality delay
- Merkle roots anchored to Ethereum via Base
- Multiple data availability layers (IPFS, Arweave)
Economic analysis: 6.46:1 resource ratio (Arbitrum BoLD model)
```

### 8.2 Economic Security Analysis

#### 8.2.1 Cost of Attack

For an attacker to profit from submitting invalid work:

```
Attack profit = Job value - Detection probability * Slashing penalty

For attack to be profitable:
Job value > P(detection) * (Producer stake + Verifier stake * P(collusion))

Given:
- P(detection) >= 0.986 (UMA dispute-free rate)
- Producer stake >= 0.5 ETH (T1 minimum)
- Verifier stake >= 1.0 ETH (T1 minimum)
- P(collusion success with 2+ verifiers) < 0.01

Maximum profitable attack:
Job value < 0.986 * (0.5 + 1.0 * 0.01) = 0.503 ETH

Conclusion: Jobs above ~$1,500 are economically secure at T1
```

#### 8.2.2 Insurance Coverage

The protocol maintains insurance reserves to cover edge cases:

| Evidence Tier | Reserve Ratio | Coverage |
|---------------|---------------|----------|
| T0 | 2% of TVL | Up to job value |
| T1 | 5% of TVL | Up to 2x job value |
| T2 | 10% of TVL | Up to 5x job value |
| T3 | 20% of TVL | Up to 10x job value |

#### 8.2.3 ZK Proof Economics

For privacy-preserving verification (future phase):

| Proof Type | Generation Cost | Verification Cost |
|------------|-----------------|-------------------|
| Groth16 | $0.10-0.50 | $0.02-0.05 |
| PLONK | $0.05-0.20 | $0.05-0.10 |
| STARK | $0.15-0.40 | $0.10-0.17 |

ZK proofs enable:
- Private verification of execution correctness
- Batch verification of multiple capsules
- Selective disclosure of job details

### 8.3 Trust Assumptions

The protocol's security depends on the following assumptions:

| Assumption | Consequence if Violated |
|------------|------------------------|
| **Honest majority of verifiers** (>50%) | Settlement correctness compromised |
| **Base L2 liveness** | Settlement delays (not losses) |
| **LayerZero DVN honesty** (>threshold) | Cross-chain messages corrupted |
| **EAS availability** | Attestation queries fail |
| **Solana availability** | High-throughput attestations fail |

**Degradation Modes:**

1. **Solana unavailable**: Fall back to Base-only attestations (higher cost)
2. **LayerZero congested**: Increase DVN threshold, extend confirmation times
3. **Base congested**: Batch more aggressively, increase Merkle tree depth
4. **Verifier shortage**: Expand verifier pool, reduce tier requirements temporarily

---

## 9. Appendix: Parameter Summary Table

### 9.1 Protocol Parameters

| Parameter | Value | Governance |
|-----------|-------|------------|
| Protocol fee | 0.5% | DAO vote |
| Producer share | 70% | DAO vote |
| Verifier share | 25% | DAO vote |
| Protocol share | 5% | DAO vote |
| Upgrade timelock | 48 hours | Immutable |
| Withdrawal delay | 14 days | DAO vote |

### 9.2 Evidence Tier Parameters

| Parameter | T0 | T1 | T2 | T3 |
|-----------|----|----|----|----|
| Premium multiplier | 1x | 3x | 9x | 18x |
| Challenge window | 24h | 48h | 72h | 7d |
| Verifier count | 1 | 1 | 3 | 3 |
| Quorum threshold | N/A | N/A | 2-of-3 | 2-of-3 |
| Min producer stake | 0.1 ETH | 0.5 ETH | 2 ETH | 10 ETH |
| Challenge bond | 0.05 ETH | 0.25 ETH | 1 ETH | 5 ETH |

### 9.3 Collateral Parameters

| Asset | Haircut | Max Allocation |
|-------|---------|----------------|
| ETH | 20% | Unlimited |
| stETH | 25% | 50% of pool |
| USDC | 10% | 30% of pool |
| AEGIS | 40% | 20% of pool |

### 9.4 Tranche Parameters

| Tranche | Pool Share | APY Range | Loss Position |
|---------|------------|-----------|---------------|
| Junior | 15% | 15-25% | First |
| Mezzanine | 25% | 8-12% | Second |
| Senior | 60% | 3-5% | Third |

### 9.5 Cross-Chain Parameters

| Route | DVN Config | Confirmation Time | Gas Estimate |
|-------|------------|-------------------|--------------|
| Base -> Solana | 3-of-5 | 5-30 min | 150k gas |
| Solana -> Base | 3-of-5 | 5-30 min | N/A (Solana) |

### 9.6 Gas Estimates (Base L2)

| Operation | Gas | Cost @ 1 gwei |
|-----------|-----|---------------|
| Submit receipt (individual) | 45,000 | $0.045 |
| Submit receipt (Merkle batch) | 20,000 | $0.020 |
| Initiate challenge | 80,000 | $0.080 |
| Execute slash | 120,000 | $0.120 |
| BLS verify (n signers) | 113,000 | $0.113 |
| Withdraw stake | 50,000 | $0.050 |

---

## 10. Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0-draft | 2026-01-22 | Initial specification |

---

## 11. References

1. Ethereum Attestation Service (EAS) - https://attest.sh
2. LayerZero OFT Standard - https://docs.layerzero.network
3. Arbitrum BoLD - https://docs.arbitrum.io/bold
4. UMA Data Verification Mechanism - https://docs.uma.xyz
5. EigenLayer AVS - https://docs.eigenlayer.xyz
6. RFC 8785 (JCS) - https://tools.ietf.org/html/rfc8785
7. BLS Signatures - https://eips.ethereum.org/EIPS/eip-2537

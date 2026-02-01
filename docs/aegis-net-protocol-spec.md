# Aegis Net Protocol Specification

**Version:** 1.0.0
**Status:** Draft
**Date:** 2026-01-22
**Authors:** Cyntra Protocol Team
**Audience:** Protocol implementers, verifiers, capital providers, security reviewers

---

## Abstract

Aegis Net is a decentralized settlement and verification protocol for Digital/Transphysical Fabrication (DTF) jobs. The protocol introduces **Run Capsules** as the atomic unit of verifiable work, **Receipts** as cryptographic commitments to those capsules, and a tiered **Evidence System** (T0-T3) that enables premium pricing proportional to verification rigor. Settlement occurs optimistically across EVM (Base via EAS) and Solana (via SAS) with challenge windows, multi-party splits, and economic security derived from staked collateral with haircuts and withdrawal delays. The protocol achieves 98%+ dispute-free resolution while supporting 9-18x verification premiums for high-assurance evidence tiers.

---

## 1. Introduction

### 1.1 Problem Statement

Current AI agent work products lack verifiable provenance. When an agent completes a software engineering task, refactors code, or produces a 3D asset, there is no cryptographic proof that:

1. The work was actually performed (not cached or plagiarized)
2. Quality gates passed with specific parameters
3. Security policies were enforced during execution
4. The artifacts are tamper-evident and reproducible

This creates trust deficits that prevent:
- Cross-organizational work trading
- Automated settlement of AI labor
- Premium pricing for verified outputs
- Insurance products for AI-produced work

### 1.2 Design Goals

1. **Verifiable Work**: Every DTF job produces a cryptographically-attestable Run Capsule
2. **Tiered Evidence**: Support multiple verification levels from deterministic replay to human review
3. **Optimistic Settlement**: Default to fast settlement with economically-secured challenge windows
4. **Multi-Chain**: Native support for both EVM (Base) and Solana ecosystems
5. **Economic Sustainability**: Verifier costs bounded at 1-40% depending on tier; premiums justified by evidence quality

### 1.3 Non-Goals

- Replacing local enforcement (Aegis OS handles that)
- Bulk telemetry on-chain (only commitments and pointers)
- Single global authority (trust is plural and opt-in)

---

## 2. Protocol Overview

### 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           AEGIS NET PROTOCOL                                 │
└─────────────────────────────────────────────────────────────────────────────┘
                                    │
        ┌───────────────────────────┼───────────────────────────┐
        │                           │                           │
        ▼                           ▼                           ▼
┌───────────────────┐   ┌───────────────────┐   ┌───────────────────────────┐
│   PRODUCER LAYER  │   │   VERIFIER LAYER  │   │   SETTLEMENT LAYER        │
│                   │   │                   │   │                           │
│ • DTF Job Exec    │   │ • Evidence Check  │   │ • EAS (Base) Attestations │
│ • Run Capsule Gen │   │ • Gate Replay     │   │ • SAS (Solana) Anchors    │
│ • Receipt Signing │   │ • Quorum Voting   │   │ • Challenge Windows       │
│ • Bundle Upload   │   │ • Stake/Slash     │   │ • Multi-Party Splits      │
└─────────┬─────────┘   └─────────┬─────────┘   └─────────────┬─────────────┘
          │                       │                           │
          └───────────────────────┼───────────────────────────┘
                                  │
                                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                           COLLATERAL LAYER                                   │
│                                                                              │
│  • Multi-Asset Staking (20-40% haircuts)                                    │
│  • EigenLayer Unique Stake Allocation                                        │
│  • 14-Day Deallocation/Withdrawal Delays                                     │
│  • Capital Pools for Insurance                                               │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow

```
1. PRODUCE
   Producer executes DTF Job in isolated workcell
   └─> Generates Run Capsule (manifest + artifacts + ledger_root)

2. ATTEST
   Producer signs Receipt committing to Run Capsule
   └─> Uploads proof bundle to data availability layer

3. ANCHOR
   Receipt posted to settlement chains
   └─> EAS attestation on Base + SAS anchor on Solana

4. VERIFY
   Verifiers claim and execute verification tasks
   └─> Submit attestations based on Evidence Tier

5. SETTLE
   After challenge window, settlement finalizes
   └─> Multi-party split: Producer / Verifier / Capital Pool
```

---

## 3. Core Primitives

### 3.1 DTF Jobs (Digital/Transphysical Fabrication)

A DTF Job is the atomic unit of work in Aegis Net. It represents any bounded task that produces verifiable outputs.

**Job Types:**
| Type | Description | Typical Evidence Tier |
|------|-------------|----------------------|
| `software.patch` | Code changes with test gates | T1-T2 |
| `software.refactor` | Structural improvements | T1-T2 |
| `fab.asset` | 3D asset generation | T2-T3 |
| `fab.render` | Deterministic rendering | T0-T1 |
| `security.audit` | Code security analysis | T2-T3 |
| `data.transform` | Data pipeline execution | T0-T1 |

**Job Schema:**
```yaml
dtf_job:
  id: string                    # UUID
  type: enum                    # Job type from above
  producer_id: string           # SPIFFE identity or DID
  manifest_hash: bytes32        # Hash of input manifest
  policy_hash: bytes32          # Hash of SecurityPolicy
  requirements:
    evidence_tier: T0|T1|T2|T3
    min_verifiers: uint8
    challenge_window_hours: uint16
  constraints:
    max_runtime_seconds: uint32
    max_token_budget: uint32
    allowed_toolchains: string[]
```

### 3.2 Run Capsules

A Run Capsule is the complete, content-addressed package of a DTF Job execution. It contains everything needed to verify the work was performed correctly.

**Capsule Contents:**
```
run_capsule/
├── manifest.json           # Job inputs (canonical JSON)
├── artifacts/
│   ├── primary_output.*    # Main deliverable (patch, GLB, etc.)
│   ├── secondary/          # Supporting outputs
│   └── hashes.json         # Hash tree of all artifacts
├── verification/
│   ├── gate_results.json   # Quality gate verdicts
│   ├── proof.json          # Execution proof (varies by tier)
│   └── policy_compliance.json
├── ledger/
│   ├── events.jsonl        # Anchored event subset
│   └── merkle_root.json    # Merkle root of events
└── metadata/
    ├── timing.json         # Execution timestamps
    ├── provider.json       # Execution environment attestation
    └── toolchain.json      # Agent/model identification
```

**Capsule Hash:**
```
capsule_hash = keccak256(
  manifest_hash ||
  artifacts_root ||
  ledger_root ||
  verification_hash ||
  metadata_hash
)
```

### 3.3 Receipts

A Receipt is a signed commitment to a Run Capsule. It is the primary object anchored on settlement chains.

**Receipt Schema:**
```yaml
receipt:
  version: "2.0.0"

  # Identity
  receipt_id: string              # UUID (UI/indexing only)
  receipt_hash: bytes32           # PRIMARY KEY: SHA256(CCJ(receipt))

  # Job binding
  job:
    id: string
    type: string
    producer_id: string

  # Capsule commitment
  capsule:
    hash: bytes32                 # capsule_hash
    manifest_hash: bytes32
    artifacts_root: bytes32
    ledger_root: bytes32
    bundle_uri: string            # s3://, ipfs://, ar://
    bundle_size_bytes: uint64

  # Verdict
  verdict:
    passed: boolean               # SAFETY-CRITICAL: only portable field
    evidence_tier: T0|T1|T2|T3
    gate_id: string?
    scores: map<string, number>   # Opaque to protocol

  # Provenance
  provenance:
    kernel_version: string
    provider: string
    provider_attestation: bytes?
    policy_hash: bytes32
    started_at: ISO8601
    completed_at: ISO8601

  # Signatures (Ed25519)
  signatures:
    producer: Signature
    kernel: Signature
    verifiers: Signature[]?       # Added during verification
```

**Critical Invariants:**
1. `receipt_hash` is the primary key for all protocol operations
2. `verdict.passed` is the only portable verdict field
3. `verdict.scores` is opaque; consumers must not rely on structure
4. Canonical JSON (CCJ v1 / RFC 8785) is mandatory for hashing

### 3.4 Evidence Tiers

Evidence Tiers define the verification rigor applied to a DTF Job. Higher tiers command premium pricing but require more expensive verification.

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           EVIDENCE TIER HIERARCHY                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  T0: DETERMINISTIC REPLAY                                                    │
│  ├─ Verifier cost: 1-5% of job value                                        │
│  ├─ Verification: Exact artifact hash match via replay                       │
│  ├─ Premium: 1x (baseline)                                                   │
│  ├─ Use cases: Deterministic renders, data transforms, builds               │
│  └─ Settlement: 1-3 day challenge window                                    │
│                                                                              │
│  T1: GATE VERIFICATION                                                       │
│  ├─ Verifier cost: 5-15% of job value                                       │
│  ├─ Verification: Re-run quality gates (pytest, mypy, ruff)                 │
│  ├─ Premium: 3-5x over T0                                                   │
│  ├─ Use cases: Software patches, code refactors                             │
│  └─ Settlement: 2-3 day challenge window                                    │
│                                                                              │
│  T2: MULTI-VERIFIER QUORUM                                                   │
│  ├─ Verifier cost: 15-25% of job value                                      │
│  ├─ Verification: 2-of-3 or 3-of-5 independent verifiers                    │
│  ├─ Premium: 9-12x over T0                                                  │
│  ├─ Use cases: Security audits, complex assets                              │
│  └─ Settlement: 3-5 day challenge window                                    │
│                                                                              │
│  T3: HUMAN-IN-THE-LOOP                                                       │
│  ├─ Verifier cost: 20-40% of job value                                      │
│  ├─ Verification: Expert human review + gate verification                   │
│  ├─ Premium: 15-18x over T0                                                 │
│  ├─ Use cases: Critical security, regulatory compliance                     │
│  └─ Settlement: 5-7 day challenge window                                    │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Tier Selection Criteria:**
```python
def select_evidence_tier(job: DTFJob) -> EvidenceTier:
    if job.type in ["fab.render", "data.transform"]:
        if job.is_fully_deterministic:
            return T0

    if job.type.startswith("software"):
        if job.risk_classification == "low":
            return T1
        elif job.risk_classification == "medium":
            return T2

    if job.type == "security.audit":
        return T2 if job.automated else T3

    if job.requires_human_judgment:
        return T3

    return T1  # Default
```

---

## 4. Participants

### 4.1 Producers

Producers execute DTF Jobs and generate Run Capsules. They are the primary source of work in the protocol.

**Requirements:**
- SPIFFE identity (`spiffe://aegis.net/producer/{org}/{instance}`)
- Minimum stake: 100 AEGIS (configurable by venue)
- Signed attestation capability (Ed25519)

**Responsibilities:**
1. Execute jobs in compliant execution environments
2. Generate complete Run Capsules with all required artifacts
3. Sign Receipts committing to capsule contents
4. Upload proof bundles to data availability layer
5. Pay verification fees based on Evidence Tier

**Economic Model:**
```
Producer Revenue = Job Payment - Verification Fee - Protocol Fee
                 = Job Payment × (1 - verifier_rate - protocol_rate)

Where:
  verifier_rate = f(evidence_tier)  # 1-40%
  protocol_rate = 5% (governance adjustable)
```

### 4.2 Verifiers

Verifiers validate Run Capsules and attest to their correctness. They stake collateral and risk slashing for misbehavior.

**Requirements:**
- SPIFFE identity (`spiffe://aegis.net/verifier/{org}/{instance}`)
- Minimum stake: 500 AEGIS (T1), 2000 AEGIS (T2), 10000 AEGIS (T3)
- SAS credential (Solana) or EAS schema attestation capability (Base)
- Ability to execute verification procedures for claimed tiers

**Responsibilities:**
1. Claim verification tasks within their tier capabilities
2. Download and validate Run Capsules
3. Execute tier-appropriate verification procedures
4. Submit signed attestations before deadline
5. Participate in dispute resolution when challenged

**Verification Procedures by Tier:**
| Tier | Procedure | Max Duration |
|------|-----------|--------------|
| T0 | Hash comparison + deterministic replay | 1 hour |
| T1 | Gate execution (pytest, mypy, ruff) | 4 hours |
| T2 | Independent execution + gate verification | 24 hours |
| T3 | Human expert review + documentation | 72 hours |

**Slashing Conditions (Objective Only):**
| Offense | Slash Amount | Evidence |
|---------|--------------|----------|
| Double-sign (conflicting verdicts) | 100% of stake | On-chain proof |
| Invalid signature | 50% of stake | Cryptographic proof |
| Missed deadline (claimed task) | 10% of stake | On-chain timestamp |

**Non-Slashable:**
- Unclaimed tasks (no penalty for not claiming)
- Minority vote in quorum (honest disagreement)
- Network/infrastructure failures (if properly documented)

### 4.3 Capital Providers

Capital Providers supply collateral to secure the verification economy and insurance pools.

**Roles:**
1. **Stake Delegators**: Delegate stake to verifiers for yield
2. **Insurance Underwriters**: Provide capital for coverage pools
3. **Liquidity Providers**: Supply AEGIS/USDC liquidity on Orca

**Yield Sources:**
| Source | Typical APY | Risk |
|--------|-------------|------|
| Verifier delegation | 8-15% | Slashing risk |
| Insurance underwriting | 12-25% | Claim payouts |
| LP provision | 15-40% | Impermanent loss |

**Risk Mitigation:**
- Diversification across multiple verifiers
- Insurance pool caps per job type
- LP rewards offset IL during normal conditions

---

## 5. Economic Model

### 5.1 Fee Structure

**Base Fee Components:**
```
Total Job Cost = Base Fee + Verification Fee + Insurance Premium + Protocol Fee

Where:
  Base Fee = f(job_type, complexity, market_rate)
  Verification Fee = Base Fee × tier_multiplier
  Insurance Premium = Base Fee × coverage_rate × risk_factor
  Protocol Fee = Total × 5%
```

**Tier Multipliers:**
| Tier | Verifier Rate | Typical Premium |
|------|---------------|-----------------|
| T0 | 1-5% | 1.0x |
| T1 | 5-15% | 3-5x |
| T2 | 15-25% | 9-12x |
| T3 | 20-40% | 15-18x |

**Insurance Premiums (Based on Evidence Tier):**
| Tier | Premium Rate | Rationale |
|------|--------------|-----------|
| T0 | 2.6-4% | Deterministic, low dispute risk |
| T1 | 4-6% | Gate-verified, medium risk |
| T2 | 6-8% | Quorum-verified, lower risk |
| T3 | 8-10% | Human-reviewed, lowest risk |

### 5.2 Staking Requirements

**Minimum Stakes by Role:**
| Role | Minimum Stake | Unbonding Period |
|------|---------------|------------------|
| Producer (Bronze) | 100 AEGIS | 7 days |
| Producer (Silver) | 500 AEGIS | 7 days |
| Producer (Gold) | 2,000 AEGIS | 14 days |
| Verifier (T1) | 500 AEGIS | 14 days |
| Verifier (T2) | 2,000 AEGIS | 14 days |
| Verifier (T3) | 10,000 AEGIS | 21 days |

**Collateral Haircuts:**
| Asset Type | Haircut | Rationale |
|------------|---------|-----------|
| AEGIS | 0% | Native token |
| USDC | 0% | Stable |
| SOL | 20% | Volatility |
| ETH | 25% | Volatility |
| Liquid staking tokens | 30-40% | Depeg + volatility |

### 5.3 Slashing Conditions

**Objective Slashing (Automatic):**
```
Event: Double-Sign
Condition: Same verifier signs conflicting verdicts for same receipt_id
Evidence: Both signatures on-chain
Slash: 100% of job-allocated stake
Distribution: 50% to challenger, 50% to insurance pool

Event: Invalid Signature
Condition: Signature fails cryptographic verification
Evidence: Failed sig_verify() on-chain
Slash: 50% of job-allocated stake
Distribution: 100% to insurance pool

Event: Missed Deadline
Condition: Verifier claims task but fails to submit before deadline_ts
Evidence: On-chain claim timestamp + missing attestation
Slash: 10% of job-allocated stake
Distribution: 100% to job requester
```

**Subjective Slashing (DAO Vote Required):**
- Persistent low-quality attestations (pattern detection)
- Collusion evidence (statistical analysis)
- Egregious misconduct (case-by-case)

### 5.4 Multi-Party Splits

**Standard Distribution:**
```
Job Payment Distribution:
  ├── Producer: 70%
  ├── Verifiers: 15% (split by participation)
  ├── Capital Pool: 10% (insurance + treasury)
  └── Protocol: 5%
```

**Tiered Distribution (T2-T3):**
```
T2 Job Payment:
  ├── Producer: 60%
  ├── Verifiers: 25% (split by quorum)
  ├── Capital Pool: 10%
  └── Protocol: 5%

T3 Job Payment:
  ├── Producer: 50%
  ├── Verifiers: 30% (human reviewer gets 60% of verifier share)
  ├── Capital Pool: 15%
  └── Protocol: 5%
```

---

## 6. Settlement Protocol

### 6.1 Optimistic Settlement

The default settlement path assumes honest behavior and settles quickly unless challenged.

**Settlement Flow:**
```
                    ┌─────────────────────────────────────────┐
                    │           OPTIMISTIC SETTLEMENT          │
                    └─────────────────────────────────────────┘
                                        │
                                        ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  1. ANCHOR (Producer submits receipt)                                        │
│     └─> Receipt posted to EAS (Base) + SAS (Solana)                         │
│     └─> Challenge window begins                                              │
└─────────────────────────────────────────────────────────────────────────────┘
                                        │
                           ┌────────────┴────────────┐
                           │                         │
                           ▼                         ▼
┌──────────────────────────────────────┐  ┌──────────────────────────────────┐
│  2a. NO CHALLENGE                    │  │  2b. CHALLENGE RAISED            │
│      └─> Window expires              │  │      └─> Challenger posts bond   │
│      └─> Settlement finalizes        │  │      └─> Dispute resolution      │
└──────────────────────────────────────┘  └──────────────────────────────────┘
                           │                         │
                           ▼                         ▼
┌──────────────────────────────────────┐  ┌──────────────────────────────────┐
│  3a. PAYOUT                          │  │  3b. DISPUTE OUTCOME             │
│      └─> Multi-party split executes  │  │      └─> Winner receives bond    │
│      └─> Producer receives payment   │  │      └─> Loser forfeits stake    │
└──────────────────────────────────────┘  └──────────────────────────────────┘
```

**Challenge Windows by Tier:**
| Tier | Window | Bond Requirement |
|------|--------|------------------|
| T0 | 24-72 hours | 5% of job value |
| T1 | 48-72 hours | 10% of job value |
| T2 | 72-120 hours | 15% of job value |
| T3 | 120-168 hours | 20% of job value |

**Historical Dispute Rate:**
- UMA Protocol: 98.6% dispute-free resolution
- Expected Aegis Net: 97-99% (similar mechanism)

### 6.2 Challenge Mechanism

**Challenge Initiation:**
```solidity
struct Challenge {
    bytes32 receipt_hash;
    address challenger;
    uint256 bond;
    uint256 deadline;
    ChallengeType challenge_type;
    bytes evidence_hash;
}

enum ChallengeType {
    INVALID_CAPSULE,      // Capsule hash mismatch
    GATE_FAILURE,         // Gates don't pass on replay
    POLICY_VIOLATION,     // Security policy breach
    ARTIFACT_MISMATCH,    // Deliverable doesn't match commitment
    FRAUD                 // Fabricated execution
}
```

**Challenge Resolution:**
```
Challenge Submitted
        │
        ▼
┌───────────────────────────────────────┐
│  Evidence Collection (24-48 hours)    │
│  • Challenger provides proof bundle   │
│  • Producer provides counter-evidence │
└───────────────────────────────────────┘
        │
        ▼
┌───────────────────────────────────────┐
│  Arbitration Committee Vote           │
│  • 3-of-5 randomly selected verifiers │
│  • Each must be T2+ certified         │
│  • Vote within 48 hours               │
└───────────────────────────────────────┘
        │
        ├─── Challenger Wins ───┐
        │                        │
        ▼                        ▼
┌─────────────────┐    ┌─────────────────┐
│ Producer Slashed│    │ Challenger Paid │
│ (stake forfeit) │    │ (bond + reward) │
└─────────────────┘    └─────────────────┘
        │
        └─── Producer Wins ────┐
                               │
                               ▼
                     ┌─────────────────┐
                     │ Challenger bond │
                     │ forfeited       │
                     └─────────────────┘
```

### 6.3 Dispute Resolution

**Resolution Methods:**

1. **Automatic (Objective):**
   - Hash mismatch: Compare `capsule_hash` against committed value
   - Signature failure: Cryptographic verification
   - Deadline miss: On-chain timestamp comparison

2. **Arbitrated (Subjective):**
   - Gate disputes: Arbitrators re-run gates independently
   - Quality disputes: Human assessment required
   - Fraud allegations: Evidence review by committee

**Arbitration Committee:**
- 5 verifiers randomly selected from T2+ pool
- Weighted by stake (higher stake = higher selection probability)
- 3-of-5 majority required for decision
- Arbitrators receive 1% of disputed amount each

**Economic Security (Arbitrum BoLD-Inspired):**
```
Challenge Bond = max(MIN_BOND, job_value × bond_rate)

Where:
  MIN_BOND = 100 USDC
  bond_rate = f(evidence_tier, job_value)

Resource Ratio: 6.46:1 (attacker must spend 6.46x defender's cost to win)

Max Delay Attack Cost:
  cost = defender_bond × resource_ratio × num_rounds
  Example: 3,600 ETH equivalent for max delay on high-value job
```

---

## 7. Multi-Chain Architecture

### 7.1 Base (EVM) Deployment

**Primary Settlement Chain:**
Base provides low-cost, high-throughput settlement for EVM-native users.

**Components:**
```
contracts/base/
├── AegisSchemas.sol          # EAS schema registration
├── AegisSettlement.sol       # Main settlement contract
├── AegisStaking.sol          # Producer/verifier staking
├── AegisDisputes.sol         # Challenge resolution
└── AegisInsurance.sol        # Coverage pool management
```

**EAS Schema:**
```json
{
  "name": "AegisNetReceipt",
  "schema": "bytes32 receiptHash, bytes32 capsuleHash, bytes32 manifestHash, bool passed, uint8 evidenceTier, address producer, uint256 timestamp",
  "resolver": "0x...",
  "revocable": true
}
```

**Cost Model:**
| Operation | Gas | Cost (@ 0.001 gwei) |
|-----------|-----|---------------------|
| Receipt anchor | ~150,000 | ~$0.02 |
| Batch anchor (100) | ~300,000 | ~$0.04 |
| Challenge initiate | ~200,000 | ~$0.03 |
| Settlement finalize | ~100,000 | ~$0.01 |

### 7.2 Solana Deployment

**High-Performance Settlement:**
Solana provides sub-second finality and minimal fees for high-frequency settlement.

**Programs:**
```
programs/solana/
├── aegis_registry/           # Receipt commitments + attestations
│   ├── post_receipt
│   ├── submit_attestation
│   └── finalize_receipt
├── aegis_staking/            # Stake/unbond/slash
│   ├── stake
│   ├── begin_unbond
│   ├── finalize_unbond
│   └── slash
├── aegis_fee_market/         # Verification tasks + payouts
│   ├── create_task
│   ├── claim_task
│   └── finalize_payout
└── aegis_insurance/          # Coverage pools
    ├── underwrite
    ├── claim
    └── withdraw
```

**SAS (Solana Attestation Service) Integration:**
```rust
#[account]
pub struct ReceiptAttestation {
    pub receipt_hash: [u8; 32],
    pub attester: Pubkey,
    pub attestation_data: AttestationData,
    pub timestamp: i64,
    pub schema_id: Pubkey,
}

pub struct AttestationData {
    pub capsule_hash: [u8; 32],
    pub passed: bool,
    pub evidence_tier: u8,
    pub verifier_count: u8,
}
```

**Cost Model:**
| Operation | Compute Units | Cost |
|-----------|---------------|------|
| Receipt anchor | ~50,000 | ~$0.001 |
| Attestation submit | ~30,000 | ~$0.0005 |
| Settlement finalize | ~80,000 | ~$0.002 |

### 7.3 Cross-Chain Bridging

**Message Types:**
```solidity
enum CrossChainMessage {
    RECEIPT_ANCHOR,       // Sync receipt across chains
    ATTESTATION_SYNC,     // Propagate verifier attestations
    STAKE_SYNC,           // Mirror stake positions
    DISPUTE_ALERT,        // Notify of challenge on other chain
    SETTLEMENT_FINAL      // Confirm final settlement
}
```

**Bridge Architecture:**
```
┌─────────────────┐                    ┌─────────────────┐
│   Base (EVM)    │                    │     Solana      │
│                 │                    │                 │
│  EAS Attestation│    ┌──────────┐    │ SAS Attestation │
│        │        │◄───│  Bridge  │───►│        │        │
│        ▼        │    │ (CCIP or │    │        ▼        │
│  Settlement     │    │ Wormhole)│    │  Settlement     │
└─────────────────┘    └──────────┘    └─────────────────┘
```

**Bridge Options:**
| Bridge | Finality | Cost | Trust Model |
|--------|----------|------|-------------|
| Chainlink CCIP | ~20 min | 0.063% + gas | DON consensus |
| Wormhole | ~15 min | ~$0.50 flat | Guardian set |
| LayerZero | ~15 min | Variable | Oracles + Relayers |

**Cross-Chain Settlement Flow:**
1. Primary settlement occurs on originating chain
2. Settlement proof bridged to secondary chain within 1 hour
3. Secondary chain updates local state
4. Disputes can be raised on either chain (escalate to primary)

---

## 8. Security Model

### 8.1 Threat Model

**Adversaries:**
| Adversary | Capability | Goal |
|-----------|------------|------|
| Malicious Producer | Control of execution environment | Submit fraudulent work |
| Lazy Verifier | Stake in system | Earn rewards without verifying |
| Colluding Cartel | Multiple verifier identities | Approve bad work |
| Economic Attacker | Large capital | Profit via manipulation |
| Network Adversary | MITM position | Censor/delay transactions |

**Trust Assumptions:**
1. At least 2/3 of verifiers in any quorum are honest
2. Challenge bonds exceed expected attack profit
3. Cryptographic primitives (Ed25519, Keccak256) are secure
4. Settlement chains maintain liveness and safety

### 8.2 Economic Security Analysis

**Attack: False Receipt Submission**
```
Attacker: Malicious producer submits fake work
Cost:
  - Lost stake if challenged: S
  - Bond if challenge succeeds: B

Expected Profit:
  - Job payment if unchallenged: P
  - Probability unchallenged: (1 - p_detect)

Security Condition:
  E[Attack Profit] < 0
  P × (1 - p_detect) - S × p_detect - B × p_detect < 0

With p_detect = 0.95, S = P, B = 0.1P:
  P × 0.05 - P × 0.95 - 0.1P × 0.95 < 0
  0.05P - 0.95P - 0.095P < 0
  -0.895P < 0 ✓
```

**Attack: Verifier Cartel**
```
Attacker: Colluding verifiers approve bad work
Cost:
  - Stake at risk per verifier: S_v
  - Number of colluding verifiers: n
  - Detection probability: p_cartel

Security Condition:
  n × S_v × p_cartel > Cartel Profit

With n=3, S_v = 2000 AEGIS, p_cartel = 0.8:
  3 × 2000 × 0.8 = 4800 AEGIS at risk

Cartel must extract > 4800 AEGIS per detected attack
```

**Attack: Challenge Spam**
```
Attacker: Spam challenges to grief producers
Cost:
  - Bond per challenge: B
  - Lost bond if challenge fails: B

Defense:
  - Bond = max(100 USDC, 10% of job value)
  - Repeated failed challenges → increased bond requirements
  - Reputation-weighted challenge acceptance
```

### 8.3 Trust Assumptions

**Layer 0 (Local Enforcement):**
- Aegis OS provides tamper-evident execution
- Workcell isolation prevents cross-contamination
- Policy guards enforce security constraints

**Layer 1 (Offchain Trust):**
- Sigstore Rekor is append-only
- SPIFFE/SPIRE provides reliable workload identity
- Data availability layer maintains bundles

**Layer 2 (On-Chain):**
- Settlement chain provides finality
- Smart contracts execute correctly
- Oracle data is fresh and accurate

**Layer 3 (Economic):**
- Rational actors respond to incentives
- Stake is valuable (not attacking own stake)
- Insurance pools are adequately capitalized

---

## 9. Appendix: Parameter Summary

### 9.1 Protocol Parameters

| Parameter | Value | Governance |
|-----------|-------|------------|
| Protocol Fee | 5% | DAO vote |
| Min Producer Stake (Bronze) | 100 AEGIS | DAO vote |
| Min Producer Stake (Silver) | 500 AEGIS | DAO vote |
| Min Producer Stake (Gold) | 2,000 AEGIS | DAO vote |
| Min Verifier Stake (T1) | 500 AEGIS | DAO vote |
| Min Verifier Stake (T2) | 2,000 AEGIS | DAO vote |
| Min Verifier Stake (T3) | 10,000 AEGIS | DAO vote |
| Unbonding Period (Standard) | 14 days | DAO vote |
| Unbonding Period (T3) | 21 days | DAO vote |

### 9.2 Evidence Tier Parameters

| Parameter | T0 | T1 | T2 | T3 |
|-----------|----|----|----|----|
| Verifier Rate | 1-5% | 5-15% | 15-25% | 20-40% |
| Challenge Window | 24-72h | 48-72h | 72-120h | 120-168h |
| Challenge Bond | 5% | 10% | 15% | 20% |
| Min Verifiers | 1 | 1 | 3 | 5 |
| Insurance Premium | 2.6-4% | 4-6% | 6-8% | 8-10% |

### 9.3 Slashing Parameters

| Offense | Slash % | Distribution |
|---------|---------|--------------|
| Double-sign | 100% | 50% challenger, 50% pool |
| Invalid signature | 50% | 100% pool |
| Missed deadline | 10% | 100% requester |
| Fraud (arbitrated) | 100% | 50% challenger, 50% pool |

### 9.4 Collateral Parameters

| Asset | Haircut | Max Allocation |
|-------|---------|----------------|
| AEGIS | 0% | 100% |
| USDC | 0% | 100% |
| SOL | 20% | 50% |
| ETH | 25% | 50% |
| stSOL/mSOL | 30% | 30% |
| stETH/rETH | 35% | 30% |
| Other LSTs | 40% | 20% |

### 9.5 Cost Estimates

| Operation | Base (EVM) | Solana |
|-----------|------------|--------|
| Receipt anchor | ~$0.02 | ~$0.001 |
| Batch anchor (100) | ~$0.04 | ~$0.01 |
| Attestation submit | ~$0.01 | ~$0.0005 |
| Settlement finalize | ~$0.01 | ~$0.002 |
| ZK proof verification | $0.02-0.17 | $0.01-0.05 |

### 9.6 Reference Implementations

| Component | Location | Status |
|-----------|----------|--------|
| Receipt Schema | `kernel/schemas/receipt.schema.json` | Implemented |
| Trust Primitives (Rust) | `crates/cyntra-trust/` | Implemented |
| Python Bindings | `crates/cyntra-trust-py/` | Implemented |
| EAS Schemas | `contracts/base/AegisSchemas.sol` | Draft |
| Solana Programs | `programs/solana/aegis_*` | Draft |

---

## Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | 2026-01-22 | Initial protocol specification |

---

## References

1. Cyntra Network Protocol (CNP) Specification - `docs/specs/cyntra-network-protocol.md`
2. Aegis Net Architecture - `docs/architecture/aegis-net.md`
3. Aegis Net Design Axioms - `docs/specs/cyntra-aegis-net-design-axioms.md`
4. Trust Infrastructure Specification - `docs/specs/cyntra-aegis-trust-infrastructure.md`
5. UMA Protocol Documentation - https://docs.uma.xyz/
6. Arbitrum BoLD - https://docs.arbitrum.io/how-arbitrum-works/bold/
7. EigenLayer Documentation - https://docs.eigenlayer.xyz/
8. EAS Documentation - https://attest.org/
9. Solana Attestation Service - https://solana.com/news/solana-attestation-service

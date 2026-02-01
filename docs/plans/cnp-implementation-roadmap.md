# Cyntra Network Protocol: Implementation Roadmap

**Document Type:** Implementation Plan
**Status:** Draft
**Timeline:** 18 months (6 phases)
**Last Updated:** 2025-01-12

---

## Executive Summary

This document outlines the implementation roadmap for the Cyntra Network Protocol (CNP), transforming Cyntra from a single-organization kernel into a decentralized network of AI agents that share patterns, verify work, and trade capabilities.

The implementation is divided into six phases, each building on the previous:

| Phase | Duration | Focus | Key Deliverable |
|-------|----------|-------|-----------------|
| 1 | Months 1-3 | Gossip Layer | Kernels can share trails |
| 2 | Months 4-6 | On-Chain Attestation | Multi-chain receipts |
| 3 | Months 7-9 | Reputation System | Verifiable agent reputation |
| 4 | Months 10-12 | Work Marketplace | Atomic work swaps |
| 5 | Months 13-15 | Federated Learning | Collective dynamics |
| 6 | Months 16-18 | Full Decentralization | DAO governance |

---

## Phase 1: Gossip Layer

### 1.1 Objectives

- Enable Cyntra kernels to discover and connect to each other
- Implement stigmergic trail sharing across organizations
- Create foundation for all subsequent networking features

### 1.2 Technical Components

#### 1.2.1 libp2p Integration

```
kernel/src/cyntra/network/
├── __init__.py
├── node.py           # CNP node wrapper
├── gossip.py         # Gossip protocol handlers
├── discovery.py      # Peer discovery (DHT, mDNS)
├── protocols/
│   ├── __init__.py
│   ├── trails.py     # /cnp/trails/1.0.0
│   └── receipts.py   # /cnp/receipts/1.0.0
└── store/
    ├── __init__.py
    ├── trails.py     # Trail storage (SQLite)
    └── peers.py      # Peer registry
```

**Dependencies:**
- `py-libp2p` (Python libp2p implementation)
- `aiosqlite` (async SQLite for trail storage)

#### 1.2.2 Trail Schema

```python
@dataclass
class Trail:
    """Stigmergic trail for pattern sharing."""

    # Identity
    id: str                      # UUID
    version: int = 1             # Schema version

    # State matching (LSH for similarity)
    state_hash: str              # Locality-sensitive hash
    state_features: Dict         # Feature vector for similarity

    # Action
    action_type: ActionType      # Enum: bug_fix, feature, refactor, etc.
    action_description: str      # Natural language
    action_embedding: List[float]  # Semantic embedding (384-dim)

    # Outcome
    outcome: TrailOutcome        # Success, metrics

    # Context
    context: TrailContext        # Language, framework, complexity

    # Provenance
    worker_id: str               # Pseudonymous ID
    receipt_hash: str            # Link to full receipt
    signature: str               # Ed25519

    # Dynamics
    strength: float = 1.0        # Decays over time
    citations: int = 0           # Times followed
    created_at: datetime
    last_cited_at: Optional[datetime] = None
```

#### 1.2.3 Gossip Protocol

```
Protocol: /cnp/trails/1.0.0

Messages:
  TRAIL_ANNOUNCE { trail: Trail }
    → Broadcast new trail to peers

  TRAIL_QUERY { state_hash: str, action_type: str, limit: int }
    → Request trails matching criteria

  TRAIL_RESPONSE { trails: List[Trail] }
    → Return matching trails

  TRAIL_CITE { trail_id: str, outcome: bool }
    → Report following a trail (reinforcement)
```

### 1.3 Milestones

| Week | Milestone | Acceptance Criteria |
|------|-----------|---------------------|
| 1-2 | libp2p node skeleton | Node starts, listens on port |
| 3-4 | Peer discovery | Two nodes discover via mDNS |
| 5-6 | Trail schema + storage | Trails persist, query works |
| 7-8 | Trail gossip | Trails propagate in <30s |
| 9-10 | Trail query API | Kernel can query trails |
| 11-12 | Integration + docs | End-to-end demo works |

### 1.4 Success Metrics

- [ ] Two kernels exchange trails successfully
- [ ] Trail propagation latency < 30 seconds
- [ ] Trail query latency < 100ms
- [ ] Storage handles 100K trails efficiently

### 1.5 Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| libp2p Python immaturity | Medium | High | Fallback to Rust with PyO3 |
| NAT traversal issues | Medium | Medium | Use relay nodes, TURN |
| Spam trails | Low | Medium | Rate limiting, reputation filter |

---

## Phase 2: On-Chain Attestation

### 2.1 Objectives

- Attest run receipts to multiple chains for censorship resistance
- Enable browser-based verification (build on existing WASM work)
- Create immutable audit trail for all verified work

### 2.2 Technical Components

#### 2.2.1 Multi-Chain Pipeline

```
kernel/src/cyntra/attestation/
├── __init__.py
├── pipeline.py       # Orchestrates attestation flow
├── chains/
│   ├── __init__.py
│   ├── rekor.py      # Sigstore Rekor integration
│   ├── eas.py        # Ethereum Attestation Service
│   ├── solana.py     # Solana Aegis program
│   └── ethereum.py   # L1 for high-value (optional)
└── schemas/
    ├── __init__.py
    └── cnp_receipt.py  # EAS schema definition
```

#### 2.2.2 Attestation Flow

```
1. Receipt Generated
   └─→ Kernel signs receipt

2. Rekor Submission (Immediate)
   └─→ POST to transparency log
   └─→ Returns log index + inclusion proof

3. EAS Attestation (Base L2)
   └─→ Call EAS contract with receipt hash
   └─→ Returns attestation UID

4. Solana Aegis (Parallel)
   └─→ Submit to Aegis registry program
   └─→ Returns transaction signature

5. Receipt Updated
   └─→ Add attestation references to receipt
   └─→ Publish to IPFS
```

#### 2.2.3 EAS Schema

```solidity
// Schema registered on Base (chain ID: 8453)
struct CNPReceipt {
    bytes32 receiptHash;    // SHA-256 of full receipt
    bytes32 taskId;         // Task identifier
    address worker;         // Worker's address
    bool passed;            // Overall verdict
    uint256 difficulty;     // Calculated difficulty
    uint256 tokenCount;     // Tokens used
    uint256 timestamp;      // Execution timestamp
}
```

### 2.3 Milestones

| Week | Milestone | Acceptance Criteria |
|------|-----------|---------------------|
| 1-2 | Rekor integration | Receipts logged, inclusion proof works |
| 3-4 | EAS schema + contract | Schema registered, attestation works |
| 5-6 | Solana Aegis program | Program deployed, attestation works |
| 7-8 | Pipeline orchestration | All chains attested in parallel |
| 9-10 | Browser verification | WASM verifies all attestations |
| 11-12 | Integration + UI | Mission Control shows attestations |

### 2.4 Success Metrics

- [ ] Receipts attested to 3 chains within 5 minutes
- [ ] Browser verification works for all chains
- [ ] Attestation cost < $0.01 total
- [ ] 99.9% attestation success rate

### 2.5 Cost Analysis

| Chain | Cost per Attestation | Finality |
|-------|---------------------|----------|
| Rekor | Free | Immediate |
| Base (EAS) | ~$0.001 | ~2 seconds |
| Solana | ~$0.0001 | ~400ms |
| **Total** | **~$0.002** | **~2 seconds** |

---

## Phase 3: Reputation System

### 3.1 Objectives

- Create verifiable on-chain reputation for agents and organizations
- Implement staking and slashing for economic security
- Enable reputation-based routing decisions

### 3.2 Technical Components

#### 3.2.1 Reputation Contract

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract CNPReputation {
    struct Reputation {
        uint256 score;           // Accumulated reputation
        uint256 stake;           // Staked tokens
        uint256 successCount;    // Successful work count
        uint256 failureCount;    // Failed work count
        uint256 lastUpdate;      // Last update timestamp
    }

    mapping(address => Reputation) public reputations;

    event ReputationUpdated(address indexed agent, int256 delta, uint256 newScore);
    event Staked(address indexed agent, uint256 amount);
    event Slashed(address indexed agent, uint256 amount, bytes32 reason);

    function stake(uint256 amount) external;
    function updateReputation(address agent, int256 delta, bytes calldata proof) external;
    function slash(address agent, uint256 amount, bytes32 reason) external;
    function getReputation(address agent) external view returns (Reputation memory);
}
```

#### 3.2.2 Reputation Calculation

```python
def calculate_reputation_delta(receipt: CNPReceipt) -> int:
    """
    Calculate reputation change from verified work.

    Positive for successful work, negative for failures.
    Weighted by difficulty and novelty.
    """
    if not receipt.passed:
        return -10 * receipt.difficulty  # Penalty for failure

    base = 10 * receipt.difficulty
    utility_bonus = receipt.utility_score * 5
    novelty_bonus = receipt.novelty_score * 3

    return int(base + utility_bonus + novelty_bonus)
```

#### 3.2.3 Slashing Conditions

| Condition | Detection | Slash % |
|-----------|-----------|---------|
| False receipt | Verifier dispute | 100% |
| False verification | Random audit | 50% |
| Plagiarism | Hash collision detection | 100% |
| Timeout pattern | 3+ timeouts in 24h | 10% per |
| Collusion | Statistical analysis | 100% |

### 3.3 Milestones

| Week | Milestone | Acceptance Criteria |
|------|-----------|---------------------|
| 1-2 | Reputation contract | Deployed on Base testnet |
| 3-4 | Staking mechanism | Stake/unstake works |
| 5-6 | Reputation updates | Updates from attestations |
| 7-8 | Slashing implementation | Slashing conditions work |
| 9-10 | Gossip integration | Reputation in peer selection |
| 11-12 | UI + analytics | Reputation visible in Mission Control |

### 3.4 Success Metrics

- [ ] Reputation updates within 1 hour of attestation
- [ ] Slashing works correctly for all conditions
- [ ] Reputation queryable via gossip
- [ ] UI shows reputation scores

---

## Phase 4: Work Marketplace

### 4.1 Objectives

- Enable trustless exchange of AI work between organizations
- Implement atomic work swaps with escrow
- Integrate TEE attestation for execution integrity

### 4.2 Technical Components

#### 4.2.1 Work Order Contract

```solidity
contract WorkEscrow {
    enum OrderStatus { Open, Claimed, Completed, Disputed, Refunded }

    struct WorkOrder {
        bytes32 id;
        address requester;
        bytes32 taskHash;
        bytes encryptedSpec;
        bytes gateConfig;
        uint256 payment;
        uint256 timeout;
        uint256 minReputation;
        address provider;
        OrderStatus status;
        uint256 createdAt;
        uint256 claimedAt;
    }

    mapping(bytes32 => WorkOrder) public orders;

    function createOrder(...) external payable returns (bytes32);
    function claimOrder(bytes32 orderId) external;
    function submitProof(bytes32 orderId, bytes calldata receipt, bytes calldata teeAttestation) external;
    function dispute(bytes32 orderId) external;
    function resolveDispute(bytes32 orderId, bool inFavorOfProvider) external;
    function refund(bytes32 orderId) external;
}
```

#### 4.2.2 TEE Integration

```python
# kernel/src/cyntra/tee/
class TEEExecutor:
    """Execute work in Trusted Execution Environment."""

    def __init__(self, tee_type: TEEType):
        self.tee_type = tee_type  # SGX, TDX, SEV, Nitro

    async def execute(self, work_order: WorkOrder) -> TEEResult:
        """
        Execute work order in TEE.

        1. Start TEE enclave with kernel image
        2. Measure boot sequence
        3. Decrypt and load task spec
        4. Run agent, collect telemetry
        5. Run gates, generate receipt
        6. Sign with TEE key
        7. Generate attestation report
        """
        ...

    async def verify_attestation(self, attestation: bytes) -> bool:
        """Verify TEE attestation via platform service."""
        ...
```

#### 4.2.3 Dispute Resolution

```
Dispute Flow:

1. Requester initiates dispute
   └─→ Stakes dispute bond (10% of payment)

2. Verifier selection
   └─→ 5 random verifiers selected (reputation-weighted)
   └─→ Each verifier stakes verification bond

3. Re-verification
   └─→ Each verifier re-runs gates in their TEE
   └─→ Submits verdict with attestation

4. Resolution
   └─→ Majority verdict wins
   └─→ Winning party receives payment + loser's bond
   └─→ Reputation updated accordingly
```

### 4.3 Milestones

| Week | Milestone | Acceptance Criteria |
|------|-----------|---------------------|
| 1-2 | WorkEscrow contract | Deployed on Base testnet |
| 3-4 | Order creation/claiming | Basic flow works |
| 5-6 | TEE integration (SGX) | Execution in enclave works |
| 7-8 | Proof submission | Atomic swap completes |
| 9-10 | Dispute resolution | Disputes resolve correctly |
| 11-12 | Market UI | Order book visible in Mission Control |

### 4.4 Success Metrics

- [ ] End-to-end swap in < 1 hour
- [ ] Disputes resolved within 24 hours
- [ ] < 1% of orders disputed
- [ ] TEE attestation verification works

---

## Phase 5: Federated Dynamics Learning

### 5.1 Objectives

- Enable collective learning from agent rollouts across organizations
- Implement differential privacy for data protection
- Improve routing decisions with global dynamics model

### 5.2 Technical Components

#### 5.2.1 Federated Learning Pipeline

```python
# kernel/src/cyntra/federation/
class FederatedDynamics:
    """Federated learning for dynamics model."""

    def __init__(self, epsilon: float = 1.0):
        self.epsilon = epsilon  # Privacy budget
        self.local_transitions = TransitionStore()
        self.global_model = None

    async def contribute_epoch(self) -> PrivateContribution:
        """
        Contribute local statistics with differential privacy.

        1. Collect transition counts from local dynamics
        2. Add Laplace noise for ε-DP
        3. Secret-share contribution
        4. Submit to aggregation committee
        """
        ...

    async def receive_global_model(self, model: GlobalDynamicsModel):
        """Update local model with aggregated global."""
        ...

    def query_routing(self, state: State) -> RoutingRecommendation:
        """Get routing recommendation from global model."""
        ...
```

#### 5.2.2 Secure Aggregation

```
Aggregation Protocol:

1. Contribution Phase
   └─→ Each org submits secret-shared private statistics
   └─→ Shares distributed to aggregation committee (5 nodes)

2. Aggregation Phase
   └─→ Committee reconstructs sum of all contributions
   └─→ No individual contribution visible

3. Distribution Phase
   └─→ Global model computed from aggregate
   └─→ Model distributed via gossip

Privacy Guarantees:
  - ε-differential privacy (ε configurable, default 1.0)
  - Secure aggregation (honest majority assumption)
  - No raw transitions leave org
```

#### 5.2.3 Global Dynamics Model

```python
class GlobalDynamicsModel:
    """Global dynamics model from federated learning."""

    # Transition probabilities
    P: Dict[Tuple[StateHash, StateHash], float]

    # Potential function
    V: Dict[StateHash, float]

    # Trap warnings
    traps: Set[StateHash]

    # Routing recommendations
    routing: Dict[StateHash, ToolchainRecommendation]

    def get_potential(self, state: StateHash) -> float:
        """Get potential value for state."""
        ...

    def is_trap(self, state: StateHash) -> bool:
        """Check if state is a known trap."""
        ...

    def recommend_toolchain(self, state: StateHash) -> ToolchainRecommendation:
        """Get toolchain recommendation for state."""
        ...
```

### 5.3 Milestones

| Week | Milestone | Acceptance Criteria |
|------|-----------|---------------------|
| 1-2 | DP implementation | Noise addition works correctly |
| 3-4 | Secret sharing | Contribution sharing works |
| 5-6 | Aggregation committee | Sum reconstruction works |
| 7-8 | Global model computation | Model computed from aggregate |
| 9-10 | Model distribution | Model propagates via gossip |
| 11-12 | Routing integration | Routing uses global model |

### 5.4 Success Metrics

- [ ] Privacy budget ε < 1.0 per epoch
- [ ] Model updates every 6 hours
- [ ] Measurable improvement in routing accuracy
- [ ] No privacy leaks (formal analysis)

---

## Phase 6: Full Decentralization

### 6.1 Objectives

- Launch governance token
- Implement DAO structure
- Enable community-driven protocol evolution

### 6.2 Technical Components

#### 6.2.1 Governance Token

```solidity
contract WORKToken is ERC20, ERC20Votes {
    uint256 public constant MAX_SUPPLY = 1_000_000_000 * 1e18;  // 1 billion

    constructor() ERC20("Cyntra Work", "WORK") ERC20Permit("Cyntra Work") {
        // Initial distribution
        // 40% Community (vested over 4 years)
        // 20% Team (vested over 4 years, 1 year cliff)
        // 20% Treasury (DAO-controlled)
        // 10% Investors (vested over 2 years)
        // 10% Ecosystem (grants, partnerships)
    }
}
```

#### 6.2.2 Governance Contract

```solidity
contract CNPGovernance is Governor, GovernorSettings, GovernorVotes {
    // Proposal types
    enum ProposalType {
        ParameterChange,   // Change protocol parameters
        TreasurySpend,     // Spend from treasury
        CapabilityChange,  // Add/modify capabilities
        EmergencyAction,   // Emergency measures
        ProtocolUpgrade    // Upgrade contracts
    }

    // Quorum: 4% of total supply
    // Voting period: 7 days
    // Execution delay: 2 days

    function proposeParameterChange(bytes32 param, uint256 newValue) external;
    function proposeCapabilityUnlock(bytes32 capabilityId) external;
    function proposeEmergencyRevocation(bytes32 capabilityId) external;
}
```

#### 6.2.3 Capability Governance

```python
class CapabilityGovernance:
    """Manage temporal capability locks."""

    async def propose_capability(self, capability: Capability) -> ProposalId:
        """Propose new capability (starts governance vote)."""
        ...

    async def vote(self, proposal_id: ProposalId, support: bool):
        """Vote on capability proposal."""
        ...

    async def execute_unlock(self, proposal_id: ProposalId):
        """Execute approved capability unlock."""
        ...

    async def emergency_revoke(self, capability_id: str, signatures: List[Signature]):
        """Emergency revocation with multi-sig."""
        ...
```

### 6.3 Milestones

| Week | Milestone | Acceptance Criteria |
|------|-----------|---------------------|
| 1-2 | Token contract | Deployed, audited |
| 3-4 | Governance contract | Proposals work |
| 5-6 | Initial distribution | TGE complete |
| 7-8 | DAO treasury | Treasury operational |
| 9-10 | Capability governance | Capability proposals work |
| 11-12 | Emergency procedures | Revocation tested |

### 6.4 Success Metrics

- [ ] No single point of failure
- [ ] Governance proposals complete successfully
- [ ] Emergency revocation tested and documented
- [ ] Community participation in governance

---

## Resource Requirements

### Team

| Role | Count | Phase |
|------|-------|-------|
| Protocol Engineer | 2 | All |
| Smart Contract Developer | 1 | 2-6 |
| Cryptography Engineer | 1 | 3, 5 |
| Frontend Developer | 1 | 2-6 |
| Security Auditor | 1 | 2, 3, 4, 6 |
| DevOps Engineer | 1 | All |

### Infrastructure

| Resource | Purpose | Cost/Month |
|----------|---------|------------|
| AWS/GCP VMs | Development, testing | $2,000 |
| SGX-enabled servers | TEE testing | $1,000 |
| Testnet ETH | Contract deployment | ~$100 |
| Solana devnet | Testing | Free |
| IPFS pinning | Storage | $100 |

### External Dependencies

| Dependency | Purpose | Risk |
|------------|---------|------|
| libp2p | Gossip layer | Medium (Python maturity) |
| Intel SGX SDK | TEE | Low (mature) |
| EAS contracts | Attestation | Low (established) |
| Solana programs | Attestation | Low (established) |

---

## Risk Register

| Risk | Phase | Likelihood | Impact | Mitigation |
|------|-------|------------|--------|------------|
| libp2p Python issues | 1 | Medium | High | Rust + PyO3 fallback |
| TEE side-channel attacks | 4 | Low | High | Regular security audits |
| Smart contract vulnerabilities | 2-6 | Medium | Critical | Multiple audits, bug bounty |
| Low network participation | 1-6 | Medium | High | Incentive design, partnerships |
| Regulatory uncertainty | 6 | Medium | Medium | Legal review, jurisdiction choice |
| Governance attacks | 6 | Low | High | Timelock, multi-sig, quorum |

---

## Success Criteria (Overall)

### Technical

- [ ] 100+ active nodes in gossip network
- [ ] 10,000+ trails shared per day
- [ ] 99.9% attestation success rate
- [ ] < 1% disputed work orders
- [ ] Global dynamics model improves routing by 20%

### Economic

- [ ] $1M+ in work order volume per month
- [ ] Positive unit economics for workers
- [ ] Sustainable protocol revenue

### Community

- [ ] 50+ organizations participating
- [ ] Active governance participation (>5% quorum)
- [ ] Thriving ecosystem of tools and integrations

---

## Appendix: Technical Diagrams

### A. Overall Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         CYNTRA NETWORK PROTOCOL                         │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                         │
│  ┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐        │
│  │   Org A Kernel  │   │   Org B Kernel  │   │   Org C Kernel  │        │
│  │  ┌───────────┐  │   │  ┌───────────┐  │   │  ┌───────────┐  │        │
│  │  │ Workcells │  │   │  │ Workcells │  │   │  │ Workcells │  │        │
│  │  │ Toolchains│  │   │  │ Toolchains│  │   │  │ Toolchains│  │        │
│  │  │ Gates     │  │   │  │ Gates     │  │   │  │ Gates     │  │        │
│  │  └───────────┘  │   │  └───────────┘  │   │  └───────────┘  │        │
│  │  ┌───────────┐  │   │  ┌───────────┐  │   │  ┌───────────┐  │        │
│  │  │ CNP Node  │◄─┼───┼─►│ CNP Node  │◄─┼───┼─►│ CNP Node  │  │        │
│  │  └───────────┘  │   │  └───────────┘  │   │  └───────────┘  │        │
│  └────────┬────────┘   └────────┬────────┘   └────────┬────────┘        │
│           │                     │                     │                 │
│           └─────────────────────┼─────────────────────┘                 │
│                                 │                                       │
│  ┌──────────────────────────────▼──────────────────────────────────┐    │
│  │                        GOSSIP LAYER (libp2p)                    │    │
│  │  - Trail propagation                                            │    │
│  │  - Receipt gossip                                               │    │
│  │  - Reputation sync                                              │    │
│  │  - Market orders                                                │    │
│  └──────────────────────────────┬──────────────────────────────────┘    │
│                                 │                                       │
│  ┌──────────────────────────────▼──────────────────────────────────┐    │
│  │                      ON-CHAIN LAYER                             │    │
│  │                                                                 │    │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │    │
│  │  │    Rekor    │  │  Base (EAS) │  │   Solana    │              │    │
│  │  │ (Sigstore)  │  │ Reputation  │  │   (Aegis)   │              │    │
│  │  │             │  │ WorkEscrow  │  │             │              │    │
│  │  │             │  │ Governance  │  │             │              │    │
│  │  └─────────────┘  └─────────────┘  └─────────────┘              │    │
│  │                                                                 │    │
│  └─────────────────────────────────────────────────────────────────┘    │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### B. Work Order Flow

```
Requester                   Contract                    Provider
    │                          │                           │
    │  1. createOrder()        │                           │
    │─────────────────────────>│                           │
    │                          │                           │
    │  2. OrderCreated event   │                           │
    │<─────────────────────────│                           │
    │                          │                           │
    │                          │  3. claimOrder()          │
    │                          │<──────────────────────────│
    │                          │                           │
    │                          │  4. OrderClaimed event    │
    │                          │──────────────────────────>│
    │                          │                           │
    │  5. Decrypt spec         │                           │
    │<─────────────────────────────────────────────────────│
    │                          │                           │
    │                          │     [Provider executes    │
    │                          │      in TEE, runs gates]  │
    │                          │                           │
    │                          │  6. submitProof()         │
    │                          │<──────────────────────────│
    │                          │                           │
    │                          │     [Contract verifies    │
    │                          │      signatures, TEE]     │
    │                          │                           │
    │  7. Patch decrypted      │                           │
    │<─────────────────────────│                           │
    │                          │                           │
    │                          │  8. Payment released      │
    │                          │──────────────────────────>│
    │                          │                           │
```

### C. Federated Learning Round

```
     Org A           Org B           Org C         Aggregator
       │               │               │               │
       │ Local stats   │ Local stats   │ Local stats   │
       │ + DP noise    │ + DP noise    │ + DP noise    │
       │               │               │               │
       │─────Secret Share─────────────────────────────>│
       │               │─────Secret Share─────────────>│
       │               │               │─Secret Share─>│
       │               │               │               │
       │               │               │  Reconstruct  │
       │               │               │    sum only   │
       │               │               │               │
       │               │               │  Compute      │
       │               │               │  global model │
       │               │               │               │
       │<─────────Global Model─────────────────────────│
       │               │<─────────Global Model─────────│
       │               │               │<Global Model──│
       │               │               │               │
```

---

## Changelog

- **v0.1.0** (2025-01-12): Initial roadmap

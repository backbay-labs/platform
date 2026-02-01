# Cyntra Network Protocol (CNP) Specification

**Version:** 0.1.0-draft
**Status:** Proposal
**Authors:** Cyntra Team
**Last Updated:** 2025-01-12

---

## Abstract

The Cyntra Network Protocol (CNP) is a decentralized infrastructure for orchestrating, verifying, and incentivizing AI agent work across organizational boundaries. Unlike existing decentralized AI protocols that focus on training (Gensyn) or inference marketplaces (Bittensor, Ritual), CNP introduces **Proof of Useful Work (PoUW)** — a consensus mechanism where the "work" is intrinsically valuable software engineering tasks (bug fixes, features, refactors) verified through deterministic quality gates.

CNP builds on Cyntra's existing trust infrastructure (Ed25519 signatures, Merkle proofs, multi-chain attestations) to create a protocol where:

1. AI agents produce cryptographically-attested work products
2. Work is verified through reproducible quality gates (tests, types, lints)
3. Patterns are shared via stigmergic coordination (pheromone trails)
4. Economic incentives align all participants toward useful outcomes

---

## Table of Contents

1. [Motivation](#1-motivation)
2. [Protocol Overview](#2-protocol-overview)
3. [Proof of Useful Work](#3-proof-of-useful-work)
4. [Stigmergic Coordination](#4-stigmergic-coordination)
5. [Atomic Work Swaps](#5-atomic-work-swaps)
6. [Federated Dynamics Learning](#6-federated-dynamics-learning)
7. [Zero-Knowledge Capability Proofs](#7-zero-knowledge-capability-proofs)
8. [Recursive Agent Verification](#8-recursive-agent-verification)
9. [Temporal Capability Governance](#9-temporal-capability-governance)
10. [Network Architecture](#10-network-architecture)
11. [Economic Model](#11-economic-model)
12. [Security Analysis](#12-security-analysis)
13. [Implementation Phases](#13-implementation-phases)
14. [Prior Art & Differentiation](#14-prior-art--differentiation)

---

## 1. Motivation

### 1.1 The Problem with Current AI Infrastructure

Current AI systems face a fundamental coordination problem:

1. **Siloed Learning**: Each organization trains agents independently, duplicating effort and missing collective intelligence opportunities.

2. **Unverifiable Work**: AI-generated code is accepted on faith. There's no cryptographic proof that an agent actually performed the work claimed.

3. **No Reputation**: Agents have no persistent identity or accountability. A hallucinating model faces no consequences.

4. **Centralized Chokepoints**: Access to frontier models is controlled by a handful of providers with opaque policies.

5. **Wasted Compute**: Inference results are discarded after use. There's no mechanism to capture and reuse successful patterns.

### 1.2 What CNP Provides

CNP addresses these problems through:

| Problem | CNP Solution |
|---------|--------------|
| Siloed Learning | Stigmergic trails share successful patterns across organizations |
| Unverifiable Work | Signed receipts with gate verdicts create proof of useful work |
| No Reputation | On-chain reputation accumulated from verified outcomes |
| Centralized Chokepoints | Decentralized agent marketplace with capability proofs |
| Wasted Compute | Federated dynamics learning extracts reusable meta-strategies |

### 1.3 Design Principles

1. **Work First**: The protocol values work products (passing code), not arbitrary computation
2. **Verification by Gates**: Quality gates (pytest, mypy, ruff) provide deterministic verdicts
3. **Privacy by Default**: Organizations share patterns, not proprietary code
4. **Economic Alignment**: Incentives reward useful work and honest verification
5. **Progressive Decentralization**: Start with gossip, evolve to full consensus

---

## 2. Protocol Overview

### 2.1 Layered Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      APPLICATION LAYER                          │
│  Mission Control UI, CLI tools, IDE integrations                │
└────────────────────────────────┬────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────┐
│                      GOVERNANCE LAYER                           │
│  Temporal capability locks, threshold signatures, proposals     │
└────────────────────────────────┬────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────┐
│                        MARKET LAYER                             │
│  Capability prediction markets, atomic work swaps, compute      │
└────────────────────────────────┬────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────┐
│                      CONSENSUS LAYER                            │
│  Proof of Useful Work, reputation staking, multi-chain finality │
└────────────────────────────────┬────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────┐
│                       GOSSIP LAYER                              │
│  libp2p mesh, signed receipts, stigmergic trails, attestations  │
└────────────────────────────────┬────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────┐
│                      EXECUTION LAYER                            │
│  Cyntra Kernel, Workcells, Toolchains (Claude, Codex, etc.)     │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 Core Components

#### 2.2.1 Cyntra Kernel (Existing)

The kernel orchestrates AI agents within a single organization:
- **Beads**: Work graph of issues/tasks
- **Workcells**: Isolated git worktree sandboxes
- **Toolchains**: Claude, Codex, OpenCode, Crush adapters
- **Gates**: pytest, mypy, ruff quality checks
- **Receipts**: Signed attestations of run outcomes

#### 2.2.2 CNP Node (New)

A CNP node extends the kernel with network capabilities:
- **Gossip Client**: libp2p connection to peer nodes
- **Trail Store**: Local database of stigmergic trails
- **Reputation Tracker**: Aggregated reputation scores
- **Market Client**: Connection to prediction markets and swap contracts

#### 2.2.3 On-Chain Contracts

Smart contracts on EVM-compatible chains:
- **Reputation Registry**: Stores agent/organization reputation
- **Work Escrow**: Holds funds for atomic work swaps
- **Capability Registry**: ZK proofs of agent capabilities
- **Governance**: Proposals and voting for protocol changes

### 2.3 Participant Roles

| Role | Description | Incentive |
|------|-------------|-----------|
| **Worker** | Runs AI agents to complete tasks | Receives payment for verified work |
| **Verifier** | Re-runs gates to confirm verdicts | Receives fees for honest verification |
| **Trail Publisher** | Shares successful patterns | Earns when patterns help others |
| **Staker** | Stakes reputation on workers | Shares in worker rewards |
| **Governance** | Votes on protocol changes | Influence over protocol direction |

---

## 3. Proof of Useful Work (PoUW)

### 3.1 Concept

Traditional Proof of Work (PoW) wastes compute on arbitrary hash puzzles. Proof of Useful Work inverts this: the "work" is intrinsically valuable (software that passes tests), and the "proof" is the signed receipt with gate verdicts.

```
┌─────────────────────────────────────────────────────────────────┐
│  PROOF OF USEFUL WORK                                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Work = Task completion (bug fix, feature, refactor)            │
│  Proof = SignedRunReceipt with gate verdicts                    │
│  Verification = Re-run gates, compare verdicts                  │
│  Reward = f(difficulty, utility, novelty)                       │
│                                                                 │
│  Key Properties:                                                │
│  1. Work is intrinsically valuable (not arbitrary hashing)      │
│  2. Verification is deterministic (gates are reproducible)      │
│  3. Difficulty is measurable (token count, complexity)          │
│  4. Utility is observable (downstream usage, citations)         │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Work Lifecycle

```
1. COMMIT
   ┌──────────────────────────────────────────────────┐
   │ Worker commits to task before seeing solution:   │
   │   commitment = H(task_id || worker_id || nonce)  │
   │ Posted to chain with stake                       │
   └──────────────────────────────────────────────────┘
                         │
                         ▼
2. EXECUTE
   ┌──────────────────────────────────────────────────┐
   │ Worker runs AI agent in isolated workcell:       │
   │   - Agent produces patch                         │
   │   - Gates run: pytest, mypy, ruff                │
   │   - Telemetry logged for verification            │
   └──────────────────────────────────────────────────┘
                         │
                         ▼
3. ATTEST
   ┌──────────────────────────────────────────────────┐
   │ Kernel signs receipt with gate verdicts:         │
   │   receipt = {                                    │
   │     task_id, worker_id, patch_hash,              │
   │     verdicts: { pytest: pass, mypy: pass, ... }, │
   │     token_count, duration_ms                     │
   │   }                                              │
   │   signature = Ed25519(kernel_key, H(receipt))    │
   └──────────────────────────────────────────────────┘
                         │
                         ▼
4. VERIFY
   ┌──────────────────────────────────────────────────┐
   │ Verifier samples and re-runs gates:              │
   │   - Fetches patch from IPFS/Arweave              │
   │   - Applies to clean workcell                    │
   │   - Runs same gates                              │
   │   - Compares verdicts                            │
   │                                                  │
   │ If match: signs verification attestation         │
   │ If mismatch: initiates dispute                   │
   └──────────────────────────────────────────────────┘
                         │
                         ▼
5. FINALIZE
   ┌──────────────────────────────────────────────────┐
   │ After verification threshold reached:            │
   │   - Receipt posted to Rekor (transparency log)   │
   │   - Attestation to EAS (Ethereum)                │
   │   - Finality on Solana (Aegis registry)          │
   │   - Rewards distributed                          │
   └──────────────────────────────────────────────────┘
```

### 3.3 Difficulty Calculation

Work difficulty is computed from observable metrics:

```python
def calculate_difficulty(receipt: RunReceipt) -> float:
    """
    Difficulty combines multiple factors:
    - Token count (more tokens = harder task)
    - File count (more files = harder coordination)
    - Test count (more tests = stricter verification)
    - Complexity score (cyclomatic complexity of changes)
    """
    token_factor = log2(receipt.token_count + 1) / 10
    file_factor = len(receipt.files_changed) / 5
    test_factor = receipt.tests_passed / 100
    complexity_factor = receipt.cyclomatic_delta / 20

    return (
        0.4 * token_factor +
        0.2 * file_factor +
        0.2 * test_factor +
        0.2 * complexity_factor
    )
```

### 3.4 Utility Scoring

Utility is measured through downstream signals:

| Signal | Weight | Description |
|--------|--------|-------------|
| Merge | 0.4 | Patch was merged to main branch |
| Citation | 0.3 | Receipt was referenced by other work |
| Derivative | 0.2 | Pattern was reused (trail following) |
| Longevity | 0.1 | Code still in codebase after N days |

### 3.5 Novelty Bonus

First solutions to new problem classes receive a novelty bonus:

```python
def novelty_bonus(task: Task, history: TrailStore) -> float:
    """
    Bonus for solving previously-unsolved problem types.
    Uses locality-sensitive hashing to find similar past tasks.
    """
    similar_tasks = history.find_similar(task.embedding, threshold=0.8)

    if not similar_tasks:
        return 1.0  # Full novelty bonus for first-of-kind

    # Decay based on similarity to past solutions
    max_similarity = max(t.similarity for t in similar_tasks)
    return 1.0 - max_similarity
```

### 3.6 Reward Formula

```
Reward = BaseReward × Difficulty × (1 + Utility) × (1 + Novelty) × ReputationMultiplier
```

Where:
- `BaseReward`: Protocol-defined base rate (adjusted by governance)
- `Difficulty`: Computed from task metrics (0.1 - 10.0)
- `Utility`: Accumulated from downstream signals (0.0 - 5.0)
- `Novelty`: Bonus for first solutions (0.0 - 1.0)
- `ReputationMultiplier`: Based on worker's track record (0.5 - 2.0)

---

## 4. Stigmergic Coordination

### 4.1 Concept

Stigmergy is indirect coordination through the environment, inspired by how ants leave pheromone trails. In CNP, agents leave cryptographically-signed "trails" after successful actions, which guide future agents.

```
┌─────────────────────────────────────────────────────────────────┐
│  STIGMERGIC TRAIL                                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Trail = {                                                      │
│    id: UUID,                                                    │
│    state_hash: H(codebase_state),  // LSH for similarity        │
│    action: "refactor auth module to use JWT",                   │
│    outcome: {                                                   │
│      passed: true,                                              │
│      tests: 47,                                                 │
│      coverage: 0.82,                                            │
│      token_count: 12400                                         │
│    },                                                           │
│    context: {                                                   │
│      language: "python",                                        │
│      framework: "fastapi",                                      │
│      task_type: "refactor"                                      │
│    },                                                           │
│    signature: Ed25519(agent_key, ...),                          │
│    strength: 1.0,        // Decays over time                    │
│    timestamp: ISO8601,                                          │
│    citations: 0          // Increments when followed            │
│  }                                                              │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 Trail Lifecycle

```
1. DEPOSIT
   Agent completes task successfully
   → Creates signed trail with outcome
   → Publishes to gossip network

2. PROPAGATE
   Peer nodes receive trail
   → Validate signature
   → Store in local trail database
   → Forward to other peers

3. QUERY
   Agent encounters similar state
   → Computes state_hash (LSH)
   → Queries trail store for similar states
   → Ranks trails by strength × relevance

4. FOLLOW
   Agent follows promising trail
   → Attempts similar action
   → If successful, increments citation count
   → Publishes new trail (reinforcement)

5. DECAY
   Over time, trails weaken:
   strength(t) = initial × e^(-λt) × (1 + citations)

   Trails that are never followed eventually expire
```

### 4.3 State Hashing (LSH)

States are hashed using Locality-Sensitive Hashing (LSH) so similar codebases produce similar hashes:

```python
def compute_state_hash(codebase: Codebase) -> StateHash:
    """
    Compute LSH of codebase state for similarity matching.

    Features extracted:
    - File structure (directory tree)
    - Import graph (dependencies between modules)
    - Symbol table (function/class names)
    - Test coverage distribution
    - Recent commit patterns
    """
    features = extract_features(codebase)
    embedding = embed_features(features)  # Dense vector
    lsh = locality_sensitive_hash(embedding, num_bands=10)
    return StateHash(lsh)
```

### 4.4 Routing via Trails

When an agent needs to solve a task, it queries the trail store:

```python
def route_via_trails(task: Task, trails: TrailStore) -> ActionRecommendation:
    """
    Use stigmergic trails to inform action selection.
    """
    state_hash = compute_state_hash(task.codebase)

    # Find trails from similar states
    candidates = trails.query(
        state_hash=state_hash,
        task_type=task.type,
        min_strength=0.1
    )

    if not candidates:
        return ActionRecommendation(strategy="explore")

    # Rank by expected success
    scored = []
    for trail in candidates:
        similarity = cosine_sim(state_hash, trail.state_hash)
        expected_success = trail.outcome.passed * similarity * trail.strength
        scored.append((trail, expected_success))

    scored.sort(key=lambda x: -x[1])

    return ActionRecommendation(
        strategy="exploit",
        suggested_action=scored[0][0].action,
        confidence=scored[0][1]
    )
```

### 4.5 Privacy Considerations

Trails share patterns without revealing proprietary code:

| Shared | Not Shared |
|--------|------------|
| Action description (natural language) | Actual patch content |
| Outcome metrics (tests passed, coverage) | Test file contents |
| State hash (LSH, not reversible) | Source code |
| Context (language, framework) | Business logic |

Organizations can configure privacy levels:
- **Public**: Full trails shared
- **Anonymized**: Trails shared without org identity
- **Aggregated**: Only contribute to aggregate statistics
- **Private**: No sharing (still consumes trails)

---

## 5. Atomic Work Swaps

### 5.1 Concept

Atomic Work Swaps enable trustless exchange of AI work across organizations. An organization with a task but no capacity can trade with one that has capacity but needs work.

```
┌─────────────────────────────────────────────────────────────────┐
│  ATOMIC WORK SWAP                                               │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Org A (Requester)              Org B (Provider)                │
│  ┌─────────────────┐            ┌─────────────────┐             │
│  │ Has: Task spec  │            │ Has: GPU/agents │             │
│  │ Needs: Work done│            │ Needs: Payment  │             │
│  └────────┬────────┘            └────────┬────────┘             │
│           │                              │                      │
│           │  1. Publish WorkOrder        │                      │
│           │     (task_hash, payment,     │                      │
│           │      acceptance_criteria)    │                      │
│           │─────────────────────────────>│                      │
│           │                              │                      │
│           │  2. Claim Order              │                      │
│           │<─────────────────────────────│                      │
│           │                              │                      │
│           │  3. Execute in TEE           │                      │
│           │     (produces patch +        │                      │
│           │      receipt + attestation)  │                      │
│           │                              │                      │
│           │  4. Submit Proof             │                      │
│           │<─────────────────────────────│                      │
│           │                              │                      │
│           │  5. Smart contract verifies: │                      │
│           │     - Receipt signatures     │                      │
│           │     - Gate verdicts pass     │                      │
│           │     - TEE attestation valid  │                      │
│           │                              │                      │
│           │  6. Atomic swap:             │                      │
│           │     Payment → Provider       │                      │
│           │     Patch → Requester        │                      │
│           │                              │                      │
└─────────────────────────────────────────────────────────────────┘
```

### 5.2 Work Order Schema

```typescript
interface WorkOrder {
  // Identification
  id: string;                    // Unique order ID
  requester: Address;            // Requester's address

  // Task specification (encrypted until claimed)
  task_hash: Hash;               // H(encrypted_spec)
  encrypted_spec: Ciphertext;    // Encrypted with requester's key

  // Acceptance criteria
  gate_config: GateConfig;       // pytest, mypy, ruff settings
  min_coverage: number;          // Minimum test coverage
  max_tokens: number;            // Token budget

  // Economics
  payment: TokenAmount;          // Escrowed payment
  timeout: Duration;             // Max time to complete

  // Requirements
  required_attestation: AttestationType;  // TEE, zkML, etc.
  min_provider_reputation: number;        // Minimum reputation score
}
```

### 5.3 Escrow Contract

```solidity
contract WorkEscrow {
    struct Order {
        address requester;
        bytes32 taskHash;
        uint256 payment;
        uint256 timeout;
        address provider;
        OrderStatus status;
    }

    enum OrderStatus { Open, Claimed, Completed, Disputed, Refunded }

    mapping(bytes32 => Order) public orders;

    function createOrder(
        bytes32 taskHash,
        bytes calldata encryptedSpec,
        bytes calldata gateConfig,
        uint256 timeout
    ) external payable returns (bytes32 orderId) {
        // Create order, escrow payment
    }

    function claimOrder(bytes32 orderId) external {
        // Provider claims order, receives encrypted spec
    }

    function submitProof(
        bytes32 orderId,
        bytes calldata signedReceipt,
        bytes calldata teeAttestation
    ) external {
        // Verify receipt, release payment if valid
    }

    function dispute(bytes32 orderId) external {
        // Initiate dispute resolution
    }

    function refund(bytes32 orderId) external {
        // Refund if timeout or dispute won
    }
}
```

### 5.4 TEE Attestation

Work is executed in a Trusted Execution Environment (TEE) to prove:
1. The provider actually ran the agent (not cached results)
2. The agent had access to the real task spec
3. Gates were executed honestly

Supported TEE types:
- **Intel SGX**: Process-level isolation, mature tooling
- **Intel TDX**: VM-level isolation, better for complex workloads
- **AMD SEV**: VM-level, alternative to Intel
- **AWS Nitro**: Cloud-native, easy deployment

Attestation flow:
```
1. Provider starts TEE with kernel image
2. TEE measures boot sequence → measurement hash
3. Agent executes, produces receipt
4. TEE signs (measurement || receipt_hash) with platform key
5. Requester verifies attestation via Intel/AMD attestation service
```

### 5.5 Dispute Resolution

If requester and provider disagree on verdict:

```
1. Requester initiates dispute with stake
2. N random verifiers selected (weighted by reputation)
3. Each verifier re-runs gates in their own TEE
4. Majority verdict wins
5. Losing party forfeits stake to winners
```

---

## 6. Federated Dynamics Learning

### 6.1 Concept

Cyntra's dynamics layer computes potential V(state) and action metrics from rollout data. Federating this across organizations enables collective learning without sharing proprietary code.

```
┌─────────────────────────────────────────────────────────────────┐
│  FEDERATED DYNAMICS                                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Each organization runs local dynamics:                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │   Org A     │  │   Org B     │  │   Org C     │              │
│  │ V_local(s)  │  │ V_local(s)  │  │ V_local(s)  │              │
│  │ transitions │  │ transitions │  │ transitions │              │
│  │ trap warns  │  │ trap warns  │  │ trap warns  │              │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘              │
│         │                │                │                     │
│         └────────────────┼────────────────┘                     │
│                          ▼                                      │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                AGGREGATION (MPC/DP)                      │   │
│  │  - Differentially-private transition counts              │   │
│  │  - Secure aggregation (no raw data leaves org)           │   │
│  │  - Weighted by stake/reputation                          │   │
│  └──────────────────────────────────────────────────────────┘   │
│                          │                                      │
│                          ▼                                      │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │                   GLOBAL MODEL                           │   │
│  │  - V_global(s) from combined Laplacian                   │   │
│  │  - Universal trap warnings                               │   │
│  │  - Routing recommendations                               │   │
│  └──────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 6.2 Privacy Guarantees

**Differential Privacy**: Each organization adds calibrated noise:

```python
def privatize_transitions(
    transitions: Dict[Tuple[State, State], int],
    epsilon: float
) -> Dict[Tuple[State, State], float]:
    """
    Add Laplace noise for ε-differential privacy.
    """
    sensitivity = 1  # One transition per task
    scale = sensitivity / epsilon

    private = {}
    for (s1, s2), count in transitions.items():
        noise = np.random.laplace(0, scale)
        private[(s1, s2)] = max(0, count + noise)

    return private
```

**Secure Aggregation**: Organizations never see each other's data:

```
1. Each org secret-shares their private statistics
2. Shares distributed to aggregation committee
3. Committee reconstructs only the sum
4. No individual org's contribution visible
```

### 6.3 What's Learned

| Local Input | Global Output |
|-------------|---------------|
| Transition counts | P(state_j \| state_i) |
| Success/failure rates | V(state) potential |
| Tool usage patterns | Optimal tool routing |
| Trap occurrences | Universal trap warnings |

### 6.4 Incentives

Organizations that contribute more data get:
- Higher weight in aggregation
- Earlier access to global model updates
- Priority in pattern matching

Free-riders (consume but don't contribute) receive:
- Delayed updates
- Lower-quality routing recommendations
- Eventual exclusion from network

---

## 7. Zero-Knowledge Capability Proofs

### 7.1 Concept

Prove an agent can solve a problem class without revealing:
- The solution itself
- The model weights
- The training data
- The prompt

```
┌─────────────────────────────────────────────────────────────────┐
│  ZK CAPABILITY PROOF                                            │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Setup (one-time):                                              │
│    - Trusted benchmark set B = {(input_i, H(output_i))}         │
│    - Published as Merkle root R_B                               │
│    - Benchmark maintained by governance                         │
│                                                                 │
│  Proving (per capability claim):                                │
│    1. Verifier selects random challenge set S ⊂ B               │
│    2. Prover runs agent on S in TEE                             │
│    3. Prover creates ZK-SNARK:                                  │
│       π = Prove(                                                │
│         public: { R_B, S, expected_hashes },                    │
│         private: { outputs },                                   │
│         relation: ∀i∈S: H(output_i) = expected_i                │
│       )                                                         │
│    4. Verifier checks π (O(1) time)                             │
│                                                                 │
│  Properties:                                                    │
│    - Soundness: Can't fake without capability                   │
│    - Zero-knowledge: Verifier learns nothing about HOW          │
│    - Succinct: Proof size and verification time O(1)            │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 7.2 Benchmark Categories

Capabilities are proven against specific benchmark categories:

| Category | Description | Metrics |
|----------|-------------|---------|
| `bug-fix` | Fix failing tests | Tests passing, no regressions |
| `feature` | Implement from spec | Spec compliance, test coverage |
| `refactor` | Improve code quality | Unchanged behavior, reduced complexity |
| `security` | Fix vulnerabilities | CVE resolution, no new vulns |
| `perf` | Optimize performance | Benchmark improvements |

### 7.3 Use Cases

1. **Competitive Bidding**: Prove capability without revealing approach
2. **Agent Marketplace**: Verifiable skill listings
3. **Regulatory Compliance**: Prove safety without full audit
4. **Model Selection**: Compare agents fairly

---

## 8. Recursive Agent Verification

### 8.1 Concept

Human verification doesn't scale. RAV creates a hierarchy where each layer verifies the one below:

```
┌─────────────────────────────────────────────────────────────────┐
│  RECURSIVE AGENT VERIFICATION                                   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Layer 0: Formal Verifiers (Coq, Lean, SMT)                     │
│    ├─ Mathematically proven correct                             │
│    ├─ Tiny, auditable                                           │
│    └─ Can only verify simple properties                         │
│           │                                                     │
│           ▼ verifies                                            │
│  Layer 1: Symbolic Checkers (Type systems, Model checkers)      │
│    ├─ Verified by Layer 0                                       │
│    ├─ Can verify richer properties                              │
│    └─ Still deterministic                                       │
│           │                                                     │
│           ▼ verifies                                            │
│  Layer 2: AI Verifiers (LLMs checking semantic properties)      │
│    ├─ Output must pass Layer 1 checks                           │
│    ├─ Can verify natural language specs                         │
│    └─ Multiple verifiers for consensus                          │
│           │                                                     │
│           ▼ verifies                                            │
│  Layer 3: AI Workers (Agents producing code)                    │
│    ├─ Verified by Layer 2                                       │
│    └─ Bulk of the actual work                                   │
│                                                                 │
│  Trust propagation:                                             │
│    P(Layer_n correct) ≥ P(Layer_{n-1} correct) × P(check)       │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 8.2 Economic Security

Each layer stakes reputation:
- Incorrect verification → stake slashed
- Caught by higher layer → bounty to catcher
- Consistent correctness → reputation grows

---

## 9. Temporal Capability Governance

### 9.1 Concept

Some AI capabilities should be time-locked or require multi-party consent:

```
┌─────────────────────────────────────────────────────────────────┐
│  CAPABILITY GOVERNANCE                                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Capability = {                                                 │
│    id: "autonomous-code-execution",                             │
│    risk_level: "high",                                          │
│    unlock_conditions: [                                         │
│      { type: "timelock", until: "2025-06-01" },                 │
│      { type: "threshold", signers: 3, of: 5 },                  │
│      { type: "governance", min_approval: 0.66 },                │
│    ],                                                           │
│    rate_limit: { max_per_hour: 100 },                           │
│    revocation: {                                                │
│      emergency_keys: [...],  // Can instant-revoke              │
│      cool_down: "7 days",    // Normal revocation               │
│    }                                                            │
│  }                                                              │
│                                                                 │
│  Lifecycle:                                                     │
│    1. Capability proposed via governance                        │
│    2. Community votes (token-weighted + reputation)             │
│    3. If approved, timelock starts                              │
│    4. After timelock, threshold signers enable                  │
│    5. Agents can request capability tokens                      │
│    6. Tokens are time-bounded, usage-limited                    │
│    7. Emergency revocation possible anytime                     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 9.2 Example Capabilities

| Capability | Risk | Unlock Requirements |
|------------|------|---------------------|
| Read-only code analysis | Low | None |
| Local test execution | Low | Org approval |
| File modification | Medium | Timelock + org approval |
| Autonomous commits | High | 3/5 signers + governance |
| Production deployment | Critical | Timelock + 5/7 signers + governance |

---

## 10. Network Architecture

### 10.1 Gossip Layer (libp2p)

```
┌─────────────────────────────────────────────────────────────────┐
│  GOSSIP TOPOLOGY                                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│      ┌──────┐         ┌──────┐         ┌──────┐                 │
│      │Node A│◄───────►│Node B│◄───────►│Node C│                 │
│      └──┬───┘         └──┬───┘         └──┬───┘                 │
│         │                │                │                     │
│         │                │                │                     │
│      ┌──▼───┐         ┌──▼───┐         ┌──▼───┐                 │
│      │Node D│◄───────►│Node E│◄───────►│Node F│                 │
│      └──────┘         └──────┘         └──────┘                 │
│                                                                 │
│  Protocols:                                                     │
│    - /cnp/trails/1.0.0  → Stigmergic trail propagation          │
│    - /cnp/receipts/1.0.0 → Signed receipt gossip                │
│    - /cnp/reputation/1.0.0 → Reputation updates                 │
│    - /cnp/markets/1.0.0 → Market order propagation              │
│                                                                 │
│  Discovery:                                                     │
│    - Bootstrap nodes (hardcoded)                                │
│    - DHT for peer discovery                                     │
│    - mDNS for local network                                     │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 10.2 Multi-Chain Finality

Receipts are attested across multiple chains for censorship resistance:

| Chain | Purpose | Finality Time |
|-------|---------|---------------|
| Rekor (Sigstore) | Transparency log, timestamping | Immediate |
| Base (EAS) | Ethereum L2, smart contract integration | ~2 seconds |
| Solana (Aegis) | Fast finality, low cost | ~400ms |
| Ethereum L1 | Ultimate settlement (for high-value) | ~12 minutes |

### 10.3 Data Storage

| Data Type | Storage | Availability |
|-----------|---------|--------------|
| Receipts | IPFS + Arweave | Permanent |
| Trails | Local DB + Gossip | Eventually consistent |
| Patches | IPFS (encrypted) | Provider-dependent |
| Contracts | On-chain | Permanent |

---

## 11. Economic Model

### 11.1 Token Utility

The CNP token (working name: `WORK`) has the following uses:

| Use | Description |
|-----|-------------|
| **Staking** | Workers and verifiers stake to participate |
| **Payment** | Requesters pay for work in WORK tokens |
| **Governance** | Token holders vote on protocol changes |
| **Trail Publishing** | Small fee to publish trails (spam prevention) |
| **Reputation** | Reputation scores are token-weighted |

### 11.2 Fee Structure

```
Work Order Fee = Base Fee + (Difficulty × Rate) + Verification Fee

Where:
  Base Fee = 1 WORK (minimum)
  Rate = Market-determined (≈0.001 WORK per 1000 tokens)
  Verification Fee = 10% of work fee (split among verifiers)
```

### 11.3 Distribution

```
Worker: 80% of work fee
Verifiers: 10% of work fee (split by participation)
Protocol Treasury: 5% of work fee
Trail Publishers: 5% of work fee (if trail was followed)
```

### 11.4 Slashing Conditions

| Offense | Slash Amount | Evidence Required |
|---------|--------------|-------------------|
| False receipt (worker) | 100% stake | Verifier consensus |
| False verification | 50% stake | Re-verification proof |
| Plagiarism (copying solution) | 100% stake | Hash collision |
| Denial of service | 10% stake per incident | Timeout pattern |

---

## 12. Security Analysis

### 12.1 Threat Model

**Adversaries:**
- Malicious workers submitting false receipts
- Lazy verifiers rubber-stamping without checking
- Sybil attacks on reputation system
- Collusion between workers and verifiers

**Assumptions:**
- TEE attestation is trustworthy (Intel/AMD roots of trust)
- At least 50% of verifiers are honest
- Cryptographic primitives (Ed25519, SHA-256) are secure

### 12.2 Attack Analysis

| Attack | Mitigation |
|--------|------------|
| False receipt | Multiple verifiers + TEE attestation |
| Lazy verification | Random audits + slashing |
| Sybil | Stake requirements + reputation decay |
| Collusion | Random verifier selection + reputation at stake |
| Front-running | Commit-reveal for work orders |
| Denial of service | Stake slashing + rate limiting |

### 12.3 Economic Security

The protocol is economically secure when:

```
Cost of Attack > Expected Gain from Attack

For false receipt attack:
  Cost = Stake_worker + P(caught) × Slash_worker
  Gain = Work_reward × P(not caught)

With 3 verifiers and 10% catch rate each:
  P(caught) = 1 - (1 - 0.1)^3 = 0.271

If Stake = 10 × Work_reward and Slash = 100%:
  Cost = 10W + 0.271 × 10W = 12.71W
  Gain = W × 0.729 = 0.729W

Cost >> Gain ✓
```

---

## 13. Implementation Phases

### Phase 1: Gossip Layer (Months 1-3)

**Goal**: Kernels can discover each other and share trails.

**Deliverables:**
- [ ] libp2p integration in kernel
- [ ] Trail schema and local storage
- [ ] Basic gossip protocol
- [ ] Trail query API

**Success Criteria:**
- Two kernels can exchange trails
- Trails propagate within 30 seconds
- Query latency < 100ms

### Phase 2: On-Chain Attestation (Months 4-6)

**Goal**: Receipts are attested on multiple chains.

**Deliverables:**
- [ ] EAS schema registration on Base
- [ ] Solana Aegis program deployment
- [ ] Rekor integration
- [ ] Multi-chain attestation pipeline

**Success Criteria:**
- Receipts attested within 5 minutes
- Verification works in browser (WASM)
- Cost < $0.01 per attestation

### Phase 3: Reputation System (Months 7-9)

**Goal**: Agents accumulate verifiable reputation.

**Deliverables:**
- [ ] Reputation contract on Base
- [ ] Stake management
- [ ] Slashing conditions
- [ ] Reputation queries in gossip

**Success Criteria:**
- Reputation updates within 1 hour
- Slashing works correctly
- Reputation visible in UI

### Phase 4: Work Marketplace (Months 10-12)

**Goal**: Organizations can trade AI work.

**Deliverables:**
- [ ] Work order contract
- [ ] TEE integration (SGX/TDX)
- [ ] Dispute resolution
- [ ] Market UI

**Success Criteria:**
- End-to-end swap in < 1 hour
- Disputes resolved within 24 hours
- < 1% disputed orders

### Phase 5: Federated Learning (Months 13-15)

**Goal**: Organizations collectively learn from outcomes.

**Deliverables:**
- [ ] Differential privacy implementation
- [ ] Secure aggregation protocol
- [ ] Global dynamics model
- [ ] Pattern distribution

**Success Criteria:**
- Privacy budget ε < 1.0
- Model updates every 6 hours
- Measurable improvement in routing

### Phase 6: Full Decentralization (Months 16-18)

**Goal**: Protocol operates without central coordination.

**Deliverables:**
- [ ] Governance token launch
- [ ] DAO structure
- [ ] Capability governance
- [ ] Emergency procedures

**Success Criteria:**
- No single point of failure
- Governance proposals work
- Emergency revocation tested

---

## 14. Prior Art & Differentiation

### 14.1 Comparison with Existing Protocols

| Protocol | Focus | Verification | Work Type | Differentiation from CNP |
|----------|-------|--------------|-----------|--------------------------|
| **Bittensor** | Inference marketplace | Yuma consensus (subjective) | LLM inference | CNP uses objective gates, not subjective scoring |
| **Gensyn** | Training verification | Verde (probabilistic PoL) | ML training | CNP verifies software engineering, not training |
| **Ritual** | On-chain AI | TEE + ZK | Smart contract AI | CNP is off-chain first, on-chain attestation |
| **EZKL** | zkML | ZK-SNARKs | Model inference | CNP uses ZK for capability, not every inference |
| **Truebit** | Verifiable compute | Interactive verification | General compute | CNP's gates are simpler than Truebit's game |

### 14.2 Novel Contributions

1. **Proof of Useful Work**: First consensus mechanism where work is intrinsically valuable software
2. **Stigmergic Coordination**: Bio-inspired pattern sharing for AI agents
3. **Federated Dynamics**: Privacy-preserving collective learning from agent rollouts
4. **Atomic Work Swaps**: Trustless exchange of AI work products
5. **Recursive Agent Verification**: Scalable verification through agent hierarchies

### 14.3 Academic References

- Jia et al. (2021). "Proof-of-Learning: Definitions and Practice" [[arXiv]](https://arxiv.org/abs/2103.05633)
- Zheng et al. (2021). "Verification of Deep Learning" [[arXiv]](https://arxiv.org/abs/2105.04919)
- Teutsch & Reitwießner (2019). "A scalable verification solution for blockchains" [[arXiv]](https://arxiv.org/abs/1908.04756)
- Grassé (1959). "La reconstruction du nid et les coordinations interindividuelles" (Stigmergy origin)
- Dwork & Roth (2014). "The Algorithmic Foundations of Differential Privacy"

---

## Appendix A: Schemas

### A.1 SignedRunReceipt (Extended for CNP)

```typescript
interface CNPRunReceipt extends SignedRunReceipt {
  // Standard Cyntra receipt fields
  receipt: RunReceipt;
  signatures: Signatures;

  // CNP extensions
  cnp: {
    // Commitment (from step 1)
    commitment_hash: string;
    commitment_block: number;

    // Work metrics
    difficulty: number;
    token_count: number;
    file_count: number;

    // Verification
    verifier_attestations: VerifierAttestation[];
    tee_attestation?: TEEAttestation;

    // Trail reference (if followed)
    followed_trail?: TrailReference;

    // Multi-chain attestations
    attestations: {
      rekor?: RekorEntry;
      eas?: EASAttestation;
      solana?: SolanaAttestation;
    };
  };
}
```

### A.2 Trail Schema

```typescript
interface Trail {
  // Identity
  id: string;                    // UUID
  version: number;               // Schema version

  // State matching
  state_hash: string;            // LSH of codebase state
  state_features: StateFeatures; // For similarity computation

  // Action
  action_type: ActionType;       // bug-fix, feature, refactor, etc.
  action_description: string;    // Natural language description
  action_embedding: number[];    // For semantic search

  // Outcome
  outcome: {
    success: boolean;
    tests_passed: number;
    tests_failed: number;
    coverage: number;
    token_count: number;
    duration_ms: number;
  };

  // Context
  context: {
    language: string;
    framework?: string;
    task_complexity: 'trivial' | 'simple' | 'moderate' | 'complex' | 'extreme';
  };

  // Provenance
  worker_id: string;             // Anonymized worker ID
  receipt_hash: string;          // Link to full receipt
  signature: string;             // Ed25519 signature

  // Dynamics
  strength: number;              // Current strength (decays)
  citations: number;             // Times followed successfully
  created_at: string;            // ISO8601
  last_cited_at?: string;        // ISO8601
}
```

---

## Appendix B: Cryptographic Primitives

### B.1 Key Types

| Key Type | Algorithm | Purpose |
|----------|-----------|---------|
| Kernel Key | Ed25519 | Sign receipts |
| Agent Key | Ed25519 | Sign trails, attestations |
| TEE Key | Platform-specific | TEE attestation |
| Governance Key | secp256k1 | On-chain voting |

### B.2 Hash Functions

| Hash | Algorithm | Use |
|------|-----------|-----|
| Receipt Hash | SHA-256 | Receipt integrity |
| State Hash | LSH (SimHash) | Codebase similarity |
| Merkle Root | Keccak-256 | Ethereum compatibility |

---

## Appendix C: Governance Parameters

| Parameter | Initial Value | Governance |
|-----------|---------------|------------|
| Base Reward | 1 WORK | Adjustable |
| Verification Fee | 10% | Adjustable |
| Min Stake (Worker) | 100 WORK | Adjustable |
| Min Stake (Verifier) | 50 WORK | Adjustable |
| Trail Decay Rate (λ) | 0.01/day | Adjustable |
| Difficulty Weights | [0.4, 0.2, 0.2, 0.2] | Adjustable |
| Verifier Count | 3 | Adjustable |
| Dispute Timeout | 24 hours | Adjustable |

---

## Changelog

- **0.1.0-draft** (2025-01-12): Initial draft

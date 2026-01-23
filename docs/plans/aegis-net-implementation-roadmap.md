# Aegis Net Implementation Roadmap

**Version:** 1.0.0
**Status:** Planning
**Date:** 2026-01-22
**Authors:** Cyntra Team

---

## 1. Executive Summary

Aegis Net is a decentralized verification and incentive layer for AI agent work, built on top of the Cyntra kernel's existing receipt and attestation infrastructure. The protocol enables:

1. **Cryptographic Work Receipts**: Every AI task produces a signed receipt with gate verdicts
2. **Multi-Chain Attestation**: Receipts anchored to Base (EAS), Solana, and Rekor transparency logs
3. **Economic Incentives**: Collateral vaults with slashing for dishonest verification
4. **Cross-Organization Verification**: Decentralized verifier network validates work products

This roadmap covers a 32-week implementation spanning four phases: Foundation, Core Protocol, Advanced Features, and Production Hardening.

### Key Milestones

| Phase | Duration | Primary Deliverable |
|-------|----------|---------------------|
| Phase 0 | Weeks 1-8 | Legal entity, testnet infrastructure, core team |
| Phase 1 | Weeks 9-16 | UUPS proxy, Merkle receipts, basic vault, verifier onboarding |
| Phase 2 | Weeks 17-24 | Solana programs, LayerZero bridge, tranched vaults |
| Phase 3 | Weeks 25-32 | Security audit, stress testing, DAO governance, launch |

### Budget Summary

| Category | Estimate |
|----------|----------|
| Personnel (32 weeks) | $1.2M - $1.8M |
| Infrastructure | $50K - $100K |
| Security Audit | $200K - $400K |
| Legal & Compliance | $75K - $150K |
| Bootstrap Capital | $100K - $500K |
| **Total** | **$1.6M - $2.9M** |

---

## 2. Current State

### 2.1 What Exists Today

The Cyntra kernel already implements core primitives that Aegis Net will build upon:

**Receipt Infrastructure** (`kernel/src/cyntra/adapters/base.py`)
```
PatchProof = {
  workcell_id, issue_id, status,
  patch: { branch, base_commit, head_commit, files_modified, diff_stats },
  verification: { all_passed, blocking_failures, gates: {...} },
  metadata: { toolchain, model, duration_ms, cost_usd },
  confidence, risk_classification
}
```

**Telemetry System** (`kernel/src/cyntra/adapters/telemetry.py`)
- JSONL event streaming for all adapter executions
- Events: started, prompt_sent, response_chunk, tool_call, tool_result, completed
- Thread-safe writer with timestamped events

**Quality Gates** (`kernel/src/cyntra/kernel/verifier.py`)
- Deterministic gate execution: pytest, mypy, ruff
- Fab gates: realism critics, Godot contract compliance
- Reproducible verdicts with duration_ms and output capture

**Dynamics Layer** (`kernel/src/cyntra/dynamics/`)
- T1 state hashing for Markov analysis
- Transition logging to SQLite
- Potential fitting from detailed-balance constraints

**Existing Cryptographic Primitives**
- Ed25519 signatures for kernel attestations
- SHA-256 for content hashing
- Merkle tree support in rollout builder

### 2.2 Architecture Gap Analysis

| Capability | Current State | Aegis Net Requirement |
|------------|---------------|----------------------|
| Receipt Signing | Local Ed25519 | Multi-party signatures + on-chain anchoring |
| Verification | Single kernel | Decentralized verifier network |
| Incentives | None | Collateral vaults + slashing |
| Cross-Chain | None | Base + Solana + Rekor |
| Governance | None | DAO with capability locks |

---

## 3. Phase 0: Foundation (Weeks 1-8)

### Gantt Chart

```
Week    1    2    3    4    5    6    7    8
        |----|----|----|----|----|----|----|----|
WS-A    [====Legal Entity Setup=====]
             [===Regulatory Review===]
                       [===Banking/Treasury===]
WS-B    [==Core Hiring===========]
                  [===Advisor Onboarding===]
                            [===Team Ramp===]
WS-C         [===Testnet Infra Setup===]
                  [===CI/CD Pipeline====]
                            [===Monitoring===]
WS-D    [=====Design Spec=====]
              [===Schema Design====]
                       [===Security Model===]
                                 [Gate]
```

### Workstream A: Legal & Operations

**Owner:** CEO/COO
**Duration:** Weeks 1-6

| Week | Deliverable | Acceptance Criteria |
|------|-------------|---------------------|
| 1-2 | Legal entity formation | Delaware C-Corp or Foundation established |
| 2-3 | Regulatory assessment | Opinion letter on token classification (utility vs security) |
| 3-4 | Employment contracts | Standard offer letters, IP assignment agreements |
| 4-5 | Banking setup | Business bank account, multi-sig treasury wallet |
| 5-6 | Insurance | D&O, cyber liability, E&O policies bound |

**Key Decisions:**
- [ ] Entity structure: C-Corp vs Cayman Foundation vs Swiss Association
- [ ] Token launch jurisdiction: US-compliant vs offshore
- [ ] Treasury management: Multi-sig configuration (3-of-5 recommended)

### Workstream B: Team & Hiring

**Owner:** CTO
**Duration:** Weeks 1-8

**Core Team Composition (5-7 people):**

| Role | Responsibilities | Hiring Priority |
|------|------------------|-----------------|
| Protocol Lead | Smart contract architecture, security model | Week 1-2 |
| Solidity Engineer | EVM contracts, UUPS proxy, EAS integration | Week 2-3 |
| Rust/Solana Engineer | Anchor programs, cross-chain bridge | Week 3-4 |
| Backend Engineer | Verifier node, API server, monitoring | Week 2-3 |
| DevOps/SRE | Testnet infrastructure, CI/CD, observability | Week 1-2 |
| Frontend Engineer | Dashboard, verifier UI, staking interface | Week 4-5 |
| Community/Ops | Verifier onboarding, documentation, support | Week 6-7 |

**Advisor Network:**
- Smart contract security advisor (Trail of Bits/OpenZeppelin alumni)
- Tokenomics advisor (mechanism design background)
- Regulatory advisor (crypto securities law)

### Workstream C: Infrastructure Setup

**Owner:** DevOps Lead
**Duration:** Weeks 2-8

**Testnet Infrastructure:**

```yaml
# infrastructure/testnet-config.yaml
networks:
  base_sepolia:
    chain_id: 84532
    rpc_url: "https://sepolia.base.org"
    block_explorer: "https://sepolia.basescan.org"
    eas_contract: "0x4200000000000000000000000000000000000021"

  solana_devnet:
    cluster: devnet
    rpc_url: "https://api.devnet.solana.com"

  rekor_staging:
    url: "https://rekor.sigstore.dev"

monitoring:
  grafana_cloud: true
  prometheus_retention_days: 30
  alert_channels:
    - pagerduty
    - slack

ci_cd:
  github_actions: true
  foundry_version: "0.2.0"
  anchor_version: "0.30.0"
```

**Infrastructure Deliverables:**

| Component | Tool/Service | Week |
|-----------|--------------|------|
| EVM Development | Foundry + Hardhat | Week 2 |
| Solana Development | Anchor CLI + Solana CLI | Week 3 |
| Testnet RPC | Alchemy/QuickNode | Week 2 |
| CI/CD | GitHub Actions + Foundry | Week 3 |
| Monitoring | Grafana Cloud + Prometheus | Week 4 |
| Secrets Management | Vault or AWS Secrets Manager | Week 4 |
| Documentation | GitBook or Docusaurus | Week 5 |

### Workstream D: Design & Specification

**Owner:** Protocol Lead
**Duration:** Weeks 1-8

**Specification Documents:**

| Document | Content | Week |
|----------|---------|------|
| Protocol Spec v1 | Receipt schema, verification flow, economic model | Week 1-3 |
| Smart Contract Architecture | Contract hierarchy, upgrade paths, access control | Week 2-4 |
| Security Model | Threat model, attack vectors, mitigations | Week 3-5 |
| Tokenomics | Supply schedule, distribution, incentive curves | Week 4-6 |
| Verifier Spec | Node requirements, verification protocol, rewards | Week 5-7 |

**Receipt Schema (Extended for Aegis Net):**

```typescript
// schemas/aegis-receipt.ts
interface AegisReceipt {
  // Core receipt (from Cyntra)
  receipt: {
    workcell_id: string;
    issue_id: string;
    status: "success" | "partial" | "failed" | "timeout";
    patch: {
      base_commit: string;
      head_commit: string;
      files_modified: string[];
      diff_hash: string;  // SHA-256 of unified diff
    };
    verification: {
      all_passed: boolean;
      gates: Record<string, {
        passed: boolean;
        duration_ms: number;
        output_hash: string;  // Hash of gate output
      }>;
    };
    metadata: {
      toolchain: string;
      model: string;
      duration_ms: number;
      token_count: number;
    };
  };

  // Aegis Net extensions
  aegis: {
    // Merkle commitment
    receipt_hash: string;         // SHA-256(canonicalize(receipt))
    merkle_root: string;          // Root of receipt batch
    merkle_proof: string[];       // Inclusion proof

    // Signatures
    producer_signature: string;   // Ed25519 from producer kernel
    verifier_attestations: {
      verifier_id: string;
      signature: string;
      timestamp: string;
      verdict: "confirm" | "dispute";
    }[];

    // Chain anchors
    anchors: {
      eas?: {
        attestation_uid: string;
        schema_uid: string;
        tx_hash: string;
      };
      solana?: {
        signature: string;
        slot: number;
      };
      rekor?: {
        log_index: number;
        uuid: string;
      };
    };

    // Economics
    stake_amount: string;         // Amount staked by producer
    reward_amount: string;        // Reward if verified
    slashing_amount: string;      // Slash if disputed
  };
}
```

### Phase 0 Validation Gate

```yaml
# gates/phase-0-validation.yaml
phase: 0
name: foundation_complete
description: All foundational elements in place before core protocol work

criteria:
  legal:
    - entity_formed: true
    - regulatory_opinion_received: true
    - banking_operational: true
    - insurance_bound: true

  team:
    - protocol_lead_hired: true
    - solidity_engineer_hired: true
    - backend_engineer_hired: true
    - devops_hired: true
    - min_team_size: 5

  infrastructure:
    - base_sepolia_connected: true
    - solana_devnet_connected: true
    - ci_pipeline_passing: true
    - monitoring_dashboard_live: true

  design:
    - protocol_spec_v1_approved: true
    - contract_architecture_approved: true
    - security_model_documented: true
    - receipt_schema_finalized: true

validation_command: |
  ./scripts/validate-phase-gate.sh phase-0

blockers:
  - "Cannot proceed to Phase 1 without legal entity"
  - "Cannot proceed to Phase 1 without core security model"
```

---

## 4. Phase 1: Core Protocol (Weeks 9-16)

### Gantt Chart

```
Week    9   10   11   12   13   14   15   16
        |----|----|----|----|----|----|----|----|
WS-A    [===UUPS Proxy Deploy===]
             [===EAS Schema Registry===]
                  [===Basic Vault====]
                            [===Slashing Logic===]
WS-B         [===Receipt Hasher===]
                  [===Merkle Batcher===]
                       [===Rekor Integration===]
                                 [===API===]
WS-C    [===Verifier Node Scaffold===]
              [===Verification Protocol===]
                        [===Seed Verifiers===]
                                 [===Testing===]
WS-D         [===OTel Exporter===]
                  [===Receipt Publisher===]
                            [===Cyntra CLI===]
                                      [Gate]
```

### Workstream A: Smart Contracts (Base)

**Owner:** Solidity Engineer
**Duration:** Weeks 9-16

#### 4.1.1 UUPS Proxy Architecture

```solidity
// contracts/core/AegisRegistry.sol
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/access/AccessControlUpgradeable.sol";
import "@openzeppelin/contracts-upgradeable/utils/PausableUpgradeable.sol";

contract AegisRegistry is
    UUPSUpgradeable,
    AccessControlUpgradeable,
    PausableUpgradeable
{
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant VERIFIER_ROLE = keccak256("VERIFIER_ROLE");
    bytes32 public constant PAUSER_ROLE = keccak256("PAUSER_ROLE");

    // Merkle roots for receipt batches
    mapping(bytes32 => BatchInfo) public batches;

    // Individual receipt attestations
    mapping(bytes32 => ReceiptAttestation) public receipts;

    // Verifier registry
    mapping(address => VerifierInfo) public verifiers;

    struct BatchInfo {
        bytes32 merkleRoot;
        uint256 timestamp;
        uint256 receiptCount;
        address submitter;
        bool finalized;
    }

    struct ReceiptAttestation {
        bytes32 batchRoot;
        uint256 verificationCount;
        bool disputed;
        bool finalized;
    }

    struct VerifierInfo {
        uint256 stakedAmount;
        uint256 reputationScore;
        uint256 verificationsCompleted;
        uint256 slashCount;
        bool active;
    }

    event BatchSubmitted(
        bytes32 indexed batchRoot,
        address indexed submitter,
        uint256 receiptCount
    );

    event ReceiptVerified(
        bytes32 indexed receiptHash,
        address indexed verifier,
        bool confirmed
    );

    event VerifierSlashed(
        address indexed verifier,
        uint256 amount,
        bytes32 indexed receiptHash
    );

    function initialize(address admin) public initializer {
        __UUPSUpgradeable_init();
        __AccessControl_init();
        __Pausable_init();

        _grantRole(DEFAULT_ADMIN_ROLE, admin);
        _grantRole(ADMIN_ROLE, admin);
        _grantRole(PAUSER_ROLE, admin);
    }

    function submitBatch(
        bytes32 merkleRoot,
        uint256 receiptCount,
        bytes32[] calldata receiptHashes
    ) external whenNotPaused {
        require(batches[merkleRoot].timestamp == 0, "Batch exists");

        batches[merkleRoot] = BatchInfo({
            merkleRoot: merkleRoot,
            timestamp: block.timestamp,
            receiptCount: receiptCount,
            submitter: msg.sender,
            finalized: false
        });

        for (uint i = 0; i < receiptHashes.length; i++) {
            receipts[receiptHashes[i]] = ReceiptAttestation({
                batchRoot: merkleRoot,
                verificationCount: 0,
                disputed: false,
                finalized: false
            });
        }

        emit BatchSubmitted(merkleRoot, msg.sender, receiptCount);
    }

    function verifyReceipt(
        bytes32 receiptHash,
        bytes32[] calldata merkleProof,
        bool confirmed
    ) external onlyRole(VERIFIER_ROLE) whenNotPaused {
        ReceiptAttestation storage receipt = receipts[receiptHash];
        require(receipt.batchRoot != bytes32(0), "Receipt not found");
        require(!receipt.finalized, "Already finalized");

        // Verify Merkle proof
        require(
            _verifyMerkleProof(merkleProof, receipt.batchRoot, receiptHash),
            "Invalid proof"
        );

        if (confirmed) {
            receipt.verificationCount++;
        } else {
            receipt.disputed = true;
        }

        emit ReceiptVerified(receiptHash, msg.sender, confirmed);
    }

    function _verifyMerkleProof(
        bytes32[] calldata proof,
        bytes32 root,
        bytes32 leaf
    ) internal pure returns (bool) {
        bytes32 computedHash = leaf;
        for (uint256 i = 0; i < proof.length; i++) {
            computedHash = _hashPair(computedHash, proof[i]);
        }
        return computedHash == root;
    }

    function _hashPair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return a < b
            ? keccak256(abi.encodePacked(a, b))
            : keccak256(abi.encodePacked(b, a));
    }

    function _authorizeUpgrade(address newImplementation)
        internal
        override
        onlyRole(ADMIN_ROLE)
    {}

    function pause() external onlyRole(PAUSER_ROLE) {
        _pause();
    }

    function unpause() external onlyRole(PAUSER_ROLE) {
        _unpause();
    }
}
```

#### 4.1.2 EAS Schema Registration

```solidity
// contracts/eas/AegisEASSchema.sol
// Schema for Aegis receipts on Ethereum Attestation Service

/*
Schema Definition (register via EAS SchemaRegistry):

schema: "bytes32 receiptHash, bytes32 batchRoot, address producer, uint256 gatesPassed, uint256 gatesTotal, uint256 timestamp"
resolver: AegisSchemaResolver (optional)
revocable: true
*/

import { IEAS, AttestationRequest } from "@ethereum-attestation-service/eas-contracts/IEAS.sol";

contract AegisEASIntegration {
    IEAS public immutable eas;
    bytes32 public immutable schemaUID;

    constructor(address _eas, bytes32 _schemaUID) {
        eas = IEAS(_eas);
        schemaUID = _schemaUID;
    }

    function attestReceipt(
        bytes32 receiptHash,
        bytes32 batchRoot,
        address producer,
        uint256 gatesPassed,
        uint256 gatesTotal
    ) external returns (bytes32 attestationUID) {
        AttestationRequest memory request = AttestationRequest({
            schema: schemaUID,
            data: AttestationRequestData({
                recipient: producer,
                expirationTime: 0, // No expiration
                revocable: true,
                refUID: bytes32(0),
                data: abi.encode(
                    receiptHash,
                    batchRoot,
                    producer,
                    gatesPassed,
                    gatesTotal,
                    block.timestamp
                ),
                value: 0
            })
        });

        return eas.attest(request);
    }
}
```

#### 4.1.3 Basic Single-Asset Collateral Vault

```solidity
// contracts/vault/AegisVault.sol
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract AegisVault is ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public immutable stakeToken;

    uint256 public constant MIN_STAKE = 100e18;        // 100 tokens
    uint256 public constant SLASH_PERCENTAGE = 10;     // 10%
    uint256 public constant LOCK_PERIOD = 7 days;

    struct Stake {
        uint256 amount;
        uint256 lockedUntil;
        uint256 pendingRewards;
    }

    mapping(address => Stake) public stakes;

    event Staked(address indexed user, uint256 amount);
    event Unstaked(address indexed user, uint256 amount);
    event Slashed(address indexed user, uint256 amount, bytes32 reason);
    event RewardClaimed(address indexed user, uint256 amount);

    constructor(address _stakeToken) {
        stakeToken = IERC20(_stakeToken);
    }

    function stake(uint256 amount) external nonReentrant {
        require(amount >= MIN_STAKE, "Below minimum stake");

        stakeToken.safeTransferFrom(msg.sender, address(this), amount);

        stakes[msg.sender].amount += amount;
        stakes[msg.sender].lockedUntil = block.timestamp + LOCK_PERIOD;

        emit Staked(msg.sender, amount);
    }

    function unstake(uint256 amount) external nonReentrant {
        Stake storage userStake = stakes[msg.sender];
        require(userStake.amount >= amount, "Insufficient stake");
        require(block.timestamp >= userStake.lockedUntil, "Still locked");

        userStake.amount -= amount;
        stakeToken.safeTransfer(msg.sender, amount);

        emit Unstaked(msg.sender, amount);
    }

    function slash(
        address user,
        bytes32 reason
    ) external /* onlySlasher */ {
        Stake storage userStake = stakes[user];
        uint256 slashAmount = (userStake.amount * SLASH_PERCENTAGE) / 100;

        userStake.amount -= slashAmount;
        // Transfer to protocol treasury or burn

        emit Slashed(user, slashAmount, reason);
    }

    function claimRewards() external nonReentrant {
        Stake storage userStake = stakes[msg.sender];
        uint256 rewards = userStake.pendingRewards;
        require(rewards > 0, "No rewards");

        userStake.pendingRewards = 0;
        stakeToken.safeTransfer(msg.sender, rewards);

        emit RewardClaimed(msg.sender, rewards);
    }
}
```

### Workstream B: Receipt System

**Owner:** Backend Engineer
**Duration:** Weeks 10-16

#### 4.2.1 Receipt Hasher (Python)

```python
# kernel/src/cyntra/aegis/receipt_hasher.py
"""
Canonical JSON hashing for Aegis receipts.
Uses RFC 8785 (JCS) for deterministic serialization.
"""

import hashlib
import json
from typing import Any
from dataclasses import dataclass

# JCS-compliant JSON canonicalization
def canonicalize(obj: Any) -> bytes:
    """
    Canonicalize JSON per RFC 8785 (JSON Canonicalization Scheme).
    - Object keys sorted lexicographically
    - No whitespace
    - Numbers without leading zeros
    - Unicode escape sequences lowercase
    """
    def _sort_keys(o):
        if isinstance(o, dict):
            return {k: _sort_keys(v) for k, v in sorted(o.items())}
        elif isinstance(o, list):
            return [_sort_keys(v) for v in o]
        return o

    sorted_obj = _sort_keys(obj)
    return json.dumps(
        sorted_obj,
        separators=(',', ':'),
        ensure_ascii=False,
        sort_keys=True
    ).encode('utf-8')


def hash_receipt(receipt: dict) -> str:
    """
    Compute SHA-256 hash of canonicalized receipt.
    Returns hex-encoded hash.
    """
    canonical = canonicalize(receipt)
    return hashlib.sha256(canonical).hexdigest()


@dataclass
class AegisReceiptHash:
    """Receipt hash with metadata for verification."""
    receipt_hash: str
    algorithm: str = "sha256"
    canonicalization: str = "rfc8785"

    @classmethod
    def from_receipt(cls, receipt: dict) -> "AegisReceiptHash":
        return cls(receipt_hash=hash_receipt(receipt))

    def verify(self, receipt: dict) -> bool:
        """Verify receipt matches hash."""
        return hash_receipt(receipt) == self.receipt_hash
```

#### 4.2.2 Merkle Batcher

```python
# kernel/src/cyntra/aegis/merkle_batcher.py
"""
Batch receipts into Merkle trees for efficient on-chain anchoring.
"""

import hashlib
from typing import List, Tuple
from dataclasses import dataclass


def hash_pair(a: bytes, b: bytes) -> bytes:
    """Hash two nodes together, smaller first for consistency."""
    if a < b:
        return hashlib.sha256(a + b).digest()
    return hashlib.sha256(b + a).digest()


def build_merkle_tree(leaves: List[bytes]) -> Tuple[bytes, List[List[bytes]]]:
    """
    Build Merkle tree from leaf hashes.
    Returns (root, tree_layers) where tree_layers[0] = leaves.
    """
    if not leaves:
        return b'\x00' * 32, []

    # Pad to power of 2
    n = len(leaves)
    padded_n = 1
    while padded_n < n:
        padded_n *= 2

    padded_leaves = list(leaves) + [b'\x00' * 32] * (padded_n - n)

    layers = [padded_leaves]
    current = padded_leaves

    while len(current) > 1:
        next_layer = []
        for i in range(0, len(current), 2):
            next_layer.append(hash_pair(current[i], current[i+1]))
        layers.append(next_layer)
        current = next_layer

    return current[0], layers


def get_merkle_proof(
    leaf_index: int,
    tree_layers: List[List[bytes]]
) -> List[bytes]:
    """
    Get Merkle proof (sibling hashes) for leaf at index.
    """
    proof = []
    idx = leaf_index

    for layer in tree_layers[:-1]:
        sibling_idx = idx ^ 1  # XOR to get sibling
        if sibling_idx < len(layer):
            proof.append(layer[sibling_idx])
        idx //= 2

    return proof


def verify_merkle_proof(
    leaf: bytes,
    proof: List[bytes],
    root: bytes
) -> bool:
    """Verify Merkle inclusion proof."""
    current = leaf
    for sibling in proof:
        current = hash_pair(current, sibling)
    return current == root


@dataclass
class MerkleBatch:
    """A batch of receipts with Merkle tree."""
    root: str
    leaves: List[str]
    tree_layers: List[List[str]]

    @classmethod
    def from_receipts(cls, receipt_hashes: List[str]) -> "MerkleBatch":
        """Create batch from list of receipt hashes."""
        leaves = [bytes.fromhex(h) for h in receipt_hashes]
        root, layers = build_merkle_tree(leaves)

        return cls(
            root=root.hex(),
            leaves=receipt_hashes,
            tree_layers=[
                [h.hex() for h in layer]
                for layer in layers
            ]
        )

    def get_proof(self, receipt_hash: str) -> List[str]:
        """Get proof for specific receipt."""
        try:
            idx = self.leaves.index(receipt_hash)
        except ValueError:
            raise ValueError(f"Receipt {receipt_hash} not in batch")

        layers = [
            [bytes.fromhex(h) for h in layer]
            for layer in self.tree_layers
        ]
        proof = get_merkle_proof(idx, layers)
        return [p.hex() for p in proof]
```

#### 4.2.3 Rekor Integration

```python
# kernel/src/cyntra/aegis/rekor_client.py
"""
Integration with Rekor transparency log (Sigstore).
"""

import httpx
import base64
import json
from typing import Optional
from dataclasses import dataclass
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import ed25519


REKOR_URL = "https://rekor.sigstore.dev"


@dataclass
class RekorEntry:
    """Entry in Rekor transparency log."""
    log_index: int
    uuid: str
    integrated_time: int
    body: str

    def verification_url(self) -> str:
        return f"{REKOR_URL}/api/v1/log/entries/{self.uuid}"


class RekorClient:
    """Client for Rekor transparency log."""

    def __init__(self, base_url: str = REKOR_URL):
        self.base_url = base_url
        self.client = httpx.AsyncClient(timeout=30.0)

    async def submit_receipt(
        self,
        receipt_hash: str,
        signature: bytes,
        public_key: bytes
    ) -> RekorEntry:
        """
        Submit receipt hash to Rekor.
        Uses hashedrekord type for arbitrary data.
        """
        # Create hashedrekord entry
        entry = {
            "apiVersion": "0.0.1",
            "kind": "hashedrekord",
            "spec": {
                "data": {
                    "hash": {
                        "algorithm": "sha256",
                        "value": receipt_hash
                    }
                },
                "signature": {
                    "content": base64.b64encode(signature).decode(),
                    "publicKey": {
                        "content": base64.b64encode(public_key).decode()
                    }
                }
            }
        }

        response = await self.client.post(
            f"{self.base_url}/api/v1/log/entries",
            json=entry
        )
        response.raise_for_status()

        result = response.json()
        uuid = list(result.keys())[0]
        entry_data = result[uuid]

        return RekorEntry(
            log_index=entry_data["logIndex"],
            uuid=uuid,
            integrated_time=entry_data["integratedTime"],
            body=entry_data["body"]
        )

    async def verify_entry(self, uuid: str) -> bool:
        """Verify entry exists in log."""
        response = await self.client.get(
            f"{self.base_url}/api/v1/log/entries/{uuid}"
        )
        return response.status_code == 200

    async def get_log_info(self) -> dict:
        """Get current log state (tree size, root hash)."""
        response = await self.client.get(
            f"{self.base_url}/api/v1/log"
        )
        response.raise_for_status()
        return response.json()
```

### Workstream C: Verifier Onboarding

**Owner:** Community Lead + Backend Engineer
**Duration:** Weeks 9-16

#### 4.3.1 Verifier Node Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                     VERIFIER NODE                                │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌───────────────┐  ┌───────────────┐  ┌───────────────┐       │
│  │   Receipt     │  │  Verification │  │   Signature   │       │
│  │   Fetcher     │──│    Engine     │──│   Submitter   │       │
│  │ (IPFS/HTTP)   │  │ (Gate Runner) │  │  (On-Chain)   │       │
│  └───────────────┘  └───────────────┘  └───────────────┘       │
│          │                  │                  │                 │
│          │                  ▼                  │                 │
│          │         ┌───────────────┐           │                 │
│          │         │   Workcell    │           │                 │
│          └────────>│   Sandbox     │<──────────┘                 │
│                    │ (git worktree)│                             │
│                    └───────────────┘                             │
│                            │                                     │
│                            ▼                                     │
│                    ┌───────────────┐                             │
│                    │ Local SQLite  │                             │
│                    │ (attestations)│                             │
│                    └───────────────┘                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Verifier Node Requirements:**

| Resource | Minimum | Recommended |
|----------|---------|-------------|
| CPU | 4 cores | 8 cores |
| RAM | 8 GB | 16 GB |
| Storage | 100 GB SSD | 500 GB SSD |
| Network | 100 Mbps | 1 Gbps |
| Uptime | 95% | 99.5% |

#### 4.3.2 Seed Verifier Onboarding Plan

**Target: 50-100 verifiers before launch**

| Week | Activity | Target Count |
|------|----------|--------------|
| 9-10 | Internal team testing | 5 |
| 11-12 | Alpha partner onboarding | 15 |
| 13-14 | Public waitlist opens | 30 |
| 15-16 | Testnet incentive program | 50-100 |

**Onboarding Checklist:**

```yaml
# verifier-onboarding-checklist.yaml
prerequisites:
  - [ ] Staking wallet funded (testnet tokens)
  - [ ] Node hardware meets requirements
  - [ ] Docker installed and configured
  - [ ] Static IP or DNS hostname

setup:
  - [ ] Clone verifier node repository
  - [ ] Configure environment variables
  - [ ] Register verifier on-chain
  - [ ] Stake minimum collateral
  - [ ] Run health check

verification:
  - [ ] Complete 10 test verifications
  - [ ] Achieve 95%+ accuracy on test set
  - [ ] Join verifier Discord channel
  - [ ] Complete KYC (if required by jurisdiction)
```

### Workstream D: Cyntra Integration

**Owner:** Protocol Lead + Backend Engineer
**Duration:** Weeks 10-16

#### 4.4.1 OpenTelemetry Exporter

```python
# kernel/src/cyntra/aegis/otel_exporter.py
"""
OpenTelemetry exporter for Aegis receipt telemetry.
"""

from opentelemetry import trace, metrics
from opentelemetry.exporter.otlp.proto.grpc.trace_exporter import OTLPSpanExporter
from opentelemetry.exporter.otlp.proto.grpc.metric_exporter import OTLPMetricExporter
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.metrics import MeterProvider
from opentelemetry.sdk.resources import Resource


def setup_aegis_telemetry(
    service_name: str = "cyntra-aegis",
    otlp_endpoint: str = "http://localhost:4317"
):
    """Configure OpenTelemetry for Aegis metrics."""

    resource = Resource.create({
        "service.name": service_name,
        "service.version": "1.0.0",
    })

    # Tracing
    trace_provider = TracerProvider(resource=resource)
    trace_provider.add_span_processor(
        BatchSpanProcessor(OTLPSpanExporter(endpoint=otlp_endpoint))
    )
    trace.set_tracer_provider(trace_provider)

    # Metrics
    meter_provider = MeterProvider(
        resource=resource,
        metric_readers=[
            PeriodicExportingMetricReader(
                OTLPMetricExporter(endpoint=otlp_endpoint)
            )
        ]
    )
    metrics.set_meter_provider(meter_provider)

    return trace.get_tracer(__name__), metrics.get_meter(__name__)


# Aegis-specific metrics
tracer, meter = setup_aegis_telemetry()

receipts_submitted = meter.create_counter(
    "aegis.receipts.submitted",
    description="Total receipts submitted to network"
)

receipts_verified = meter.create_counter(
    "aegis.receipts.verified",
    description="Total receipts verified"
)

verification_latency = meter.create_histogram(
    "aegis.verification.latency_ms",
    description="Verification latency in milliseconds"
)

stake_amount = meter.create_observable_gauge(
    "aegis.stake.amount",
    description="Current stake amount"
)
```

#### 4.4.2 Receipt Publisher

```python
# kernel/src/cyntra/aegis/publisher.py
"""
Publish receipts to Aegis network after successful gate passage.
"""

import asyncio
from pathlib import Path
from typing import Optional
from dataclasses import dataclass

from cyntra.adapters.base import PatchProof
from cyntra.aegis.receipt_hasher import AegisReceiptHash, hash_receipt
from cyntra.aegis.merkle_batcher import MerkleBatch
from cyntra.aegis.rekor_client import RekorClient


@dataclass
class PublishResult:
    """Result of publishing receipt to Aegis network."""
    receipt_hash: str
    batch_root: Optional[str]
    rekor_entry: Optional[str]
    eas_attestation: Optional[str]
    solana_signature: Optional[str]


class AegisPublisher:
    """Publish verified receipts to Aegis network."""

    def __init__(
        self,
        private_key: bytes,
        rekor_client: Optional[RekorClient] = None,
        batch_size: int = 100,
        batch_interval_seconds: int = 60
    ):
        self.private_key = private_key
        self.rekor_client = rekor_client or RekorClient()
        self.batch_size = batch_size
        self.batch_interval = batch_interval_seconds

        self._pending_receipts: list[dict] = []
        self._batch_task: Optional[asyncio.Task] = None

    async def publish_receipt(
        self,
        proof: PatchProof,
        immediate: bool = False
    ) -> PublishResult:
        """
        Publish receipt to Aegis network.

        If immediate=False, batches receipts for efficient anchoring.
        If immediate=True, publishes immediately (higher cost).
        """
        # Convert PatchProof to Aegis receipt format
        receipt = self._proof_to_receipt(proof)
        receipt_hash = hash_receipt(receipt)

        if immediate:
            return await self._publish_immediate(receipt, receipt_hash)

        # Add to batch
        self._pending_receipts.append({
            "receipt": receipt,
            "hash": receipt_hash
        })

        # Check if batch is full
        if len(self._pending_receipts) >= self.batch_size:
            await self._flush_batch()

        return PublishResult(
            receipt_hash=receipt_hash,
            batch_root=None,  # Will be set after batch flush
            rekor_entry=None,
            eas_attestation=None,
            solana_signature=None
        )

    def _proof_to_receipt(self, proof: PatchProof) -> dict:
        """Convert PatchProof to Aegis receipt format."""
        return {
            "workcell_id": proof.workcell_id,
            "issue_id": proof.issue_id,
            "status": proof.status,
            "patch": {
                "base_commit": proof.patch.base_commit,
                "head_commit": proof.patch.head_commit,
                "files_modified": proof.patch.files_modified,
                "diff_hash": proof.patch.diff_hash
            },
            "verification": {
                "all_passed": proof.verification.all_passed,
                "gates": {
                    name: {
                        "passed": gate.passed,
                        "duration_ms": gate.duration_ms
                    }
                    for name, gate in proof.verification.gates.items()
                }
            },
            "metadata": {
                "toolchain": proof.metadata.toolchain,
                "model": proof.metadata.model,
                "duration_ms": proof.metadata.duration_ms,
                "token_count": proof.metadata.token_count
            },
            "timestamp": proof.timestamp
        }

    async def _publish_immediate(
        self,
        receipt: dict,
        receipt_hash: str
    ) -> PublishResult:
        """Publish single receipt immediately."""
        # Sign receipt
        signature = self._sign(receipt_hash.encode())

        # Submit to Rekor
        rekor_entry = await self.rekor_client.submit_receipt(
            receipt_hash=receipt_hash,
            signature=signature,
            public_key=self._get_public_key()
        )

        # TODO: Submit to EAS and Solana

        return PublishResult(
            receipt_hash=receipt_hash,
            batch_root=None,
            rekor_entry=rekor_entry.uuid,
            eas_attestation=None,
            solana_signature=None
        )

    async def _flush_batch(self):
        """Flush pending receipts as a Merkle batch."""
        if not self._pending_receipts:
            return

        hashes = [r["hash"] for r in self._pending_receipts]
        batch = MerkleBatch.from_receipts(hashes)

        # Sign batch root
        signature = self._sign(bytes.fromhex(batch.root))

        # Submit batch root to Rekor
        rekor_entry = await self.rekor_client.submit_receipt(
            receipt_hash=batch.root,
            signature=signature,
            public_key=self._get_public_key()
        )

        # TODO: Submit to on-chain registry

        self._pending_receipts.clear()

    def _sign(self, data: bytes) -> bytes:
        """Sign data with private key."""
        from cryptography.hazmat.primitives.asymmetric import ed25519
        private_key = ed25519.Ed25519PrivateKey.from_private_bytes(
            self.private_key
        )
        return private_key.sign(data)

    def _get_public_key(self) -> bytes:
        """Get public key from private key."""
        from cryptography.hazmat.primitives.asymmetric import ed25519
        private_key = ed25519.Ed25519PrivateKey.from_private_bytes(
            self.private_key
        )
        return private_key.public_key().public_bytes_raw()
```

### Phase 1 Validation Gate

```yaml
# gates/phase-1-validation.yaml
phase: 1
name: core_protocol_complete
description: Core protocol functionality deployed and tested on testnet

criteria:
  smart_contracts:
    - uups_proxy_deployed:
        network: base_sepolia
        verified: true
    - eas_schema_registered:
        schema_uid: "0x..."
    - vault_contract_deployed: true
    - all_contracts_verified_on_explorer: true

  receipt_system:
    - merkle_batcher_tests_passing: true
    - rekor_integration_working: true
    - receipt_publisher_integrated: true
    - e2e_receipt_flow_tested: true

  verifier_network:
    - verifier_node_docker_image_published: true
    - min_testnet_verifiers: 20
    - verification_accuracy_rate: ">= 0.95"
    - avg_verification_latency_ms: "<= 30000"

  cyntra_integration:
    - otel_exporter_integrated: true
    - receipt_publisher_in_kernel: true
    - cli_commands_implemented:
        - "cyntra aegis publish"
        - "cyntra aegis verify"
        - "cyntra aegis status"
    - testnet_receipts_published: ">= 1000"

validation_command: |
  ./scripts/validate-phase-gate.sh phase-1

blockers:
  - "Cannot proceed to Phase 2 without verified contracts"
  - "Cannot proceed to Phase 2 without 20+ active verifiers"
```

---

## 5. Phase 2: Advanced Features (Weeks 17-24)

### Gantt Chart

```
Week   17   18   19   20   21   22   23   24
        |----|----|----|----|----|----|----|----|
WS-A    [===Anchor Program===]
              [===IDL + Tests===]
                       [===Devnet Deploy===]
                                 [===Integration===]
WS-B         [===LayerZero Setup===]
                  [===OApp Contracts===]
                            [===Bridge Testing===]
                                      [===Audit Prep===]
WS-C    [===VetoSlasher Design===]
              [===Tranched Vault===]
                       [===Oracle Integration===]
                                 [===Multi-Asset===]
WS-D         [===Dashboard UI===]
                  [===Staking Interface===]
                            [===Analytics===]
                                      [Gate]
```

### Workstream A: Solana Programs

**Owner:** Rust/Solana Engineer
**Duration:** Weeks 17-24

#### 5.1.1 Anchor Program Architecture

```rust
// programs/aegis-solana/src/lib.rs
use anchor_lang::prelude::*;

declare_id!("AeGiS11111111111111111111111111111111111111");

#[program]
pub mod aegis_solana {
    use super::*;

    pub fn initialize(ctx: Context<Initialize>, config: AegisConfig) -> Result<()> {
        let state = &mut ctx.accounts.state;
        state.authority = ctx.accounts.authority.key();
        state.merkle_root_count = 0;
        state.total_receipts = 0;
        state.config = config;
        state.bump = ctx.bumps.state;
        Ok(())
    }

    pub fn submit_batch(
        ctx: Context<SubmitBatch>,
        merkle_root: [u8; 32],
        receipt_count: u64,
    ) -> Result<()> {
        let state = &mut ctx.accounts.state;
        let batch = &mut ctx.accounts.batch;

        batch.merkle_root = merkle_root;
        batch.receipt_count = receipt_count;
        batch.submitter = ctx.accounts.submitter.key();
        batch.timestamp = Clock::get()?.unix_timestamp;
        batch.verification_count = 0;
        batch.finalized = false;

        state.merkle_root_count += 1;
        state.total_receipts += receipt_count;

        emit!(BatchSubmitted {
            merkle_root,
            submitter: ctx.accounts.submitter.key(),
            receipt_count,
            timestamp: batch.timestamp,
        });

        Ok(())
    }

    pub fn verify_receipt(
        ctx: Context<VerifyReceipt>,
        receipt_hash: [u8; 32],
        merkle_proof: Vec<[u8; 32]>,
        confirmed: bool,
    ) -> Result<()> {
        let batch = &ctx.accounts.batch;
        let verifier_info = &mut ctx.accounts.verifier_info;

        // Verify Merkle proof
        require!(
            verify_merkle_proof(&receipt_hash, &merkle_proof, &batch.merkle_root),
            AegisError::InvalidMerkleProof
        );

        // Record verification
        verifier_info.verifications_completed += 1;

        emit!(ReceiptVerified {
            receipt_hash,
            verifier: ctx.accounts.verifier.key(),
            confirmed,
        });

        Ok(())
    }

    pub fn stake(ctx: Context<Stake>, amount: u64) -> Result<()> {
        let verifier_info = &mut ctx.accounts.verifier_info;

        // Transfer tokens to vault
        let cpi_ctx = CpiContext::new(
            ctx.accounts.token_program.to_account_info(),
            anchor_spl::token::Transfer {
                from: ctx.accounts.verifier_token_account.to_account_info(),
                to: ctx.accounts.vault_token_account.to_account_info(),
                authority: ctx.accounts.verifier.to_account_info(),
            },
        );
        anchor_spl::token::transfer(cpi_ctx, amount)?;

        verifier_info.staked_amount += amount;
        verifier_info.locked_until = Clock::get()?.unix_timestamp + 7 * 24 * 60 * 60;

        Ok(())
    }

    pub fn slash(ctx: Context<Slash>, amount: u64, reason: [u8; 32]) -> Result<()> {
        let verifier_info = &mut ctx.accounts.verifier_info;

        require!(
            verifier_info.staked_amount >= amount,
            AegisError::InsufficientStake
        );

        verifier_info.staked_amount -= amount;
        verifier_info.slash_count += 1;

        emit!(VerifierSlashed {
            verifier: ctx.accounts.verifier.key(),
            amount,
            reason,
        });

        Ok(())
    }
}

#[derive(Accounts)]
pub struct Initialize<'info> {
    #[account(
        init,
        payer = authority,
        space = 8 + AegisState::INIT_SPACE,
        seeds = [b"aegis-state"],
        bump
    )]
    pub state: Account<'info, AegisState>,
    #[account(mut)]
    pub authority: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SubmitBatch<'info> {
    #[account(mut)]
    pub state: Account<'info, AegisState>,
    #[account(
        init,
        payer = submitter,
        space = 8 + BatchAccount::INIT_SPACE,
        seeds = [b"batch", &state.merkle_root_count.to_le_bytes()],
        bump
    )]
    pub batch: Account<'info, BatchAccount>,
    #[account(mut)]
    pub submitter: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[account]
#[derive(InitSpace)]
pub struct AegisState {
    pub authority: Pubkey,
    pub merkle_root_count: u64,
    pub total_receipts: u64,
    pub config: AegisConfig,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct BatchAccount {
    pub merkle_root: [u8; 32],
    pub receipt_count: u64,
    pub submitter: Pubkey,
    pub timestamp: i64,
    pub verification_count: u64,
    pub finalized: bool,
}

#[account]
#[derive(InitSpace)]
pub struct VerifierInfo {
    pub verifier: Pubkey,
    pub staked_amount: u64,
    pub locked_until: i64,
    pub verifications_completed: u64,
    pub slash_count: u64,
    pub reputation_score: u64,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, InitSpace)]
pub struct AegisConfig {
    pub min_stake: u64,
    pub slash_percentage: u8,
    pub lock_period_seconds: i64,
    pub min_verifications: u8,
}

#[event]
pub struct BatchSubmitted {
    pub merkle_root: [u8; 32],
    pub submitter: Pubkey,
    pub receipt_count: u64,
    pub timestamp: i64,
}

#[event]
pub struct ReceiptVerified {
    pub receipt_hash: [u8; 32],
    pub verifier: Pubkey,
    pub confirmed: bool,
}

#[event]
pub struct VerifierSlashed {
    pub verifier: Pubkey,
    pub amount: u64,
    pub reason: [u8; 32],
}

#[error_code]
pub enum AegisError {
    #[msg("Invalid Merkle proof")]
    InvalidMerkleProof,
    #[msg("Insufficient stake")]
    InsufficientStake,
    #[msg("Stake still locked")]
    StakeLocked,
}

fn verify_merkle_proof(
    leaf: &[u8; 32],
    proof: &[[u8; 32]],
    root: &[u8; 32],
) -> bool {
    let mut computed = *leaf;
    for sibling in proof {
        computed = if computed < *sibling {
            anchor_lang::solana_program::keccak::hashv(&[&computed, sibling]).0
        } else {
            anchor_lang::solana_program::keccak::hashv(&[sibling, &computed]).0
        };
    }
    computed == *root
}
```

### Workstream B: Cross-Chain Bridge

**Owner:** Solidity Engineer + Rust Engineer
**Duration:** Weeks 18-24

#### 5.2.1 LayerZero OApp Integration

```solidity
// contracts/bridge/AegisBridge.sol
pragma solidity ^0.8.20;

import { OApp, MessagingFee, Origin } from "@layerzerolabs/oapp-evm/contracts/oapp/OApp.sol";
import { OptionsBuilder } from "@layerzerolabs/oapp-evm/contracts/oapp/libs/OptionsBuilder.sol";

contract AegisBridge is OApp {
    using OptionsBuilder for bytes;

    // Message types
    uint8 public constant MSG_TYPE_BATCH = 1;
    uint8 public constant MSG_TYPE_ATTESTATION = 2;
    uint8 public constant MSG_TYPE_SLASH = 3;

    // Peer chain registry
    AegisRegistry public immutable registry;

    // Chain ID mappings
    mapping(uint32 => bool) public supportedChains;

    event BatchBridged(
        uint32 indexed dstEid,
        bytes32 indexed batchRoot,
        uint256 receiptCount
    );

    event AttestationBridged(
        uint32 indexed srcEid,
        bytes32 indexed receiptHash,
        address verifier
    );

    constructor(
        address _endpoint,
        address _delegate,
        address _registry
    ) OApp(_endpoint, _delegate) {
        registry = AegisRegistry(_registry);
    }

    function bridgeBatch(
        uint32 dstEid,
        bytes32 batchRoot,
        uint256 receiptCount,
        bytes calldata options
    ) external payable {
        require(supportedChains[dstEid], "Chain not supported");

        bytes memory payload = abi.encode(
            MSG_TYPE_BATCH,
            batchRoot,
            receiptCount,
            msg.sender
        );

        _lzSend(
            dstEid,
            payload,
            options,
            MessagingFee(msg.value, 0),
            payable(msg.sender)
        );

        emit BatchBridged(dstEid, batchRoot, receiptCount);
    }

    function quoteBridgeFee(
        uint32 dstEid,
        bytes32 batchRoot,
        uint256 receiptCount,
        bytes calldata options
    ) external view returns (MessagingFee memory) {
        bytes memory payload = abi.encode(
            MSG_TYPE_BATCH,
            batchRoot,
            receiptCount,
            msg.sender
        );

        return _quote(dstEid, payload, options, false);
    }

    function _lzReceive(
        Origin calldata origin,
        bytes32 /*guid*/,
        bytes calldata payload,
        address /*executor*/,
        bytes calldata /*extraData*/
    ) internal override {
        uint8 msgType = abi.decode(payload, (uint8));

        if (msgType == MSG_TYPE_ATTESTATION) {
            _handleAttestationMessage(origin.srcEid, payload);
        } else if (msgType == MSG_TYPE_SLASH) {
            _handleSlashMessage(origin.srcEid, payload);
        }
    }

    function _handleAttestationMessage(
        uint32 srcEid,
        bytes calldata payload
    ) internal {
        (
            ,
            bytes32 receiptHash,
            address verifier,
            bool confirmed
        ) = abi.decode(payload, (uint8, bytes32, address, bool));

        // Record cross-chain attestation
        // This could update local registry or emit event for indexers

        emit AttestationBridged(srcEid, receiptHash, verifier);
    }

    function _handleSlashMessage(
        uint32 srcEid,
        bytes calldata payload
    ) internal {
        (
            ,
            address verifier,
            uint256 amount,
            bytes32 reason
        ) = abi.decode(payload, (uint8, address, uint256, bytes32));

        // Propagate slash to local vault
        // This enables cross-chain slashing for multi-chain verifiers
    }

    function setSupportedChain(
        uint32 eid,
        bool supported
    ) external onlyOwner {
        supportedChains[eid] = supported;
    }
}
```

### Workstream C: Tranched Vaults

**Owner:** Solidity Engineer
**Duration:** Weeks 17-24

#### 5.3.1 VetoSlasher Design

```solidity
// contracts/vault/VetoSlasher.sol
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";

/**
 * @title VetoSlasher
 * @notice Slashing mechanism with veto period for disputed slashes.
 *
 * Slashing flow:
 * 1. Proposer submits slash request with evidence
 * 2. Slash enters veto period (default 7 days)
 * 3. During veto period, vetoers can block the slash
 * 4. If veto threshold reached, slash is cancelled
 * 5. If veto period passes without veto, slash is executed
 */
contract VetoSlasher is ReentrancyGuard, AccessControl {
    bytes32 public constant PROPOSER_ROLE = keccak256("PROPOSER_ROLE");
    bytes32 public constant VETOER_ROLE = keccak256("VETOER_ROLE");

    struct SlashRequest {
        address target;
        uint256 amount;
        bytes32 reason;
        uint256 proposedAt;
        uint256 vetoCount;
        bool executed;
        bool cancelled;
    }

    uint256 public vetoPeriod = 7 days;
    uint256 public vetoThreshold = 3;  // Number of vetos to cancel

    mapping(bytes32 => SlashRequest) public slashRequests;
    mapping(bytes32 => mapping(address => bool)) public hasVetoed;

    IAegisVault public immutable vault;

    event SlashProposed(
        bytes32 indexed requestId,
        address indexed target,
        uint256 amount,
        bytes32 reason
    );

    event SlashVetoed(
        bytes32 indexed requestId,
        address indexed vetoer
    );

    event SlashExecuted(
        bytes32 indexed requestId,
        address indexed target,
        uint256 amount
    );

    event SlashCancelled(
        bytes32 indexed requestId
    );

    constructor(address _vault) {
        vault = IAegisVault(_vault);
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
    }

    function proposeSlash(
        address target,
        uint256 amount,
        bytes32 reason,
        bytes calldata evidence
    ) external onlyRole(PROPOSER_ROLE) returns (bytes32 requestId) {
        requestId = keccak256(abi.encodePacked(
            target, amount, reason, block.timestamp
        ));

        require(slashRequests[requestId].proposedAt == 0, "Request exists");

        slashRequests[requestId] = SlashRequest({
            target: target,
            amount: amount,
            reason: reason,
            proposedAt: block.timestamp,
            vetoCount: 0,
            executed: false,
            cancelled: false
        });

        emit SlashProposed(requestId, target, amount, reason);
    }

    function veto(bytes32 requestId) external onlyRole(VETOER_ROLE) {
        SlashRequest storage request = slashRequests[requestId];
        require(request.proposedAt != 0, "Request not found");
        require(!request.executed, "Already executed");
        require(!request.cancelled, "Already cancelled");
        require(!hasVetoed[requestId][msg.sender], "Already vetoed");
        require(
            block.timestamp < request.proposedAt + vetoPeriod,
            "Veto period ended"
        );

        hasVetoed[requestId][msg.sender] = true;
        request.vetoCount++;

        emit SlashVetoed(requestId, msg.sender);

        if (request.vetoCount >= vetoThreshold) {
            request.cancelled = true;
            emit SlashCancelled(requestId);
        }
    }

    function executeSlash(bytes32 requestId) external nonReentrant {
        SlashRequest storage request = slashRequests[requestId];
        require(request.proposedAt != 0, "Request not found");
        require(!request.executed, "Already executed");
        require(!request.cancelled, "Cancelled by veto");
        require(
            block.timestamp >= request.proposedAt + vetoPeriod,
            "Veto period active"
        );

        request.executed = true;

        vault.slash(request.target, request.reason);

        emit SlashExecuted(requestId, request.target, request.amount);
    }

    function setVetoPeriod(uint256 _period) external onlyRole(DEFAULT_ADMIN_ROLE) {
        vetoPeriod = _period;
    }

    function setVetoThreshold(uint256 _threshold) external onlyRole(DEFAULT_ADMIN_ROLE) {
        vetoThreshold = _threshold;
    }
}
```

#### 5.3.2 Multi-Asset Tranched Vault

```solidity
// contracts/vault/TranchedVault.sol
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@chainlink/contracts/src/v0.8/interfaces/AggregatorV3Interface.sol";

/**
 * @title TranchedVault
 * @notice Multi-asset vault with risk tranches.
 *
 * Tranches:
 * - Senior (A): Lower yield, first in line for repayment, last to slash
 * - Mezzanine (B): Medium yield, medium risk
 * - Junior (C): Highest yield, first to slash
 */
contract TranchedVault {
    using SafeERC20 for IERC20;

    enum Tranche { Junior, Mezzanine, Senior }

    struct Asset {
        address token;
        address priceFeed;  // Chainlink oracle
        uint256 collateralFactor;  // 1e18 = 100%
        bool active;
    }

    struct Position {
        Tranche tranche;
        address asset;
        uint256 amount;
        uint256 depositTime;
    }

    // Supported collateral assets
    mapping(address => Asset) public assets;
    address[] public assetList;

    // User positions
    mapping(address => Position[]) public positions;

    // Tranche parameters
    uint256 public constant JUNIOR_YIELD_MULTIPLIER = 3e18;   // 3x base yield
    uint256 public constant MEZZANINE_YIELD_MULTIPLIER = 2e18; // 2x base yield
    uint256 public constant SENIOR_YIELD_MULTIPLIER = 1e18;   // 1x base yield

    uint256 public constant JUNIOR_SLASH_PRIORITY = 1;
    uint256 public constant MEZZANINE_SLASH_PRIORITY = 2;
    uint256 public constant SENIOR_SLASH_PRIORITY = 3;

    // Tranche totals (in USD, 1e18 decimals)
    mapping(Tranche => uint256) public trancheTotals;

    event Deposited(
        address indexed user,
        address indexed asset,
        uint256 amount,
        Tranche tranche
    );

    event Withdrawn(
        address indexed user,
        address indexed asset,
        uint256 amount
    );

    event AssetAdded(
        address indexed token,
        address priceFeed,
        uint256 collateralFactor
    );

    function addAsset(
        address token,
        address priceFeed,
        uint256 collateralFactor
    ) external /* onlyAdmin */ {
        require(!assets[token].active, "Asset exists");
        require(collateralFactor <= 1e18, "Factor > 100%");

        assets[token] = Asset({
            token: token,
            priceFeed: priceFeed,
            collateralFactor: collateralFactor,
            active: true
        });
        assetList.push(token);

        emit AssetAdded(token, priceFeed, collateralFactor);
    }

    function deposit(
        address token,
        uint256 amount,
        Tranche tranche
    ) external {
        Asset storage asset = assets[token];
        require(asset.active, "Asset not supported");

        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);

        positions[msg.sender].push(Position({
            tranche: tranche,
            asset: token,
            amount: amount,
            depositTime: block.timestamp
        }));

        uint256 usdValue = _getUSDValue(token, amount);
        trancheTotals[tranche] += usdValue;

        emit Deposited(msg.sender, token, amount, tranche);
    }

    function withdraw(uint256 positionIndex) external {
        Position[] storage userPositions = positions[msg.sender];
        require(positionIndex < userPositions.length, "Invalid index");

        Position memory pos = userPositions[positionIndex];

        // Check lock period based on tranche
        uint256 lockPeriod = _getLockPeriod(pos.tranche);
        require(
            block.timestamp >= pos.depositTime + lockPeriod,
            "Still locked"
        );

        // Remove position (swap with last and pop)
        uint256 lastIndex = userPositions.length - 1;
        if (positionIndex != lastIndex) {
            userPositions[positionIndex] = userPositions[lastIndex];
        }
        userPositions.pop();

        // Update tranche total
        uint256 usdValue = _getUSDValue(pos.asset, pos.amount);
        trancheTotals[pos.tranche] -= usdValue;

        // Transfer tokens
        IERC20(pos.asset).safeTransfer(msg.sender, pos.amount);

        emit Withdrawn(msg.sender, pos.asset, pos.amount);
    }

    function slash(uint256 usdAmount) external /* onlySlasher */ {
        // Slash from junior tranche first
        uint256 remaining = usdAmount;

        if (trancheTotals[Tranche.Junior] > 0 && remaining > 0) {
            uint256 juniorSlash = remaining > trancheTotals[Tranche.Junior]
                ? trancheTotals[Tranche.Junior]
                : remaining;
            trancheTotals[Tranche.Junior] -= juniorSlash;
            remaining -= juniorSlash;
        }

        if (trancheTotals[Tranche.Mezzanine] > 0 && remaining > 0) {
            uint256 mezzSlash = remaining > trancheTotals[Tranche.Mezzanine]
                ? trancheTotals[Tranche.Mezzanine]
                : remaining;
            trancheTotals[Tranche.Mezzanine] -= mezzSlash;
            remaining -= mezzSlash;
        }

        if (trancheTotals[Tranche.Senior] > 0 && remaining > 0) {
            uint256 seniorSlash = remaining > trancheTotals[Tranche.Senior]
                ? trancheTotals[Tranche.Senior]
                : remaining;
            trancheTotals[Tranche.Senior] -= seniorSlash;
            remaining -= seniorSlash;
        }
    }

    function _getUSDValue(
        address token,
        uint256 amount
    ) internal view returns (uint256) {
        Asset storage asset = assets[token];
        AggregatorV3Interface priceFeed = AggregatorV3Interface(asset.priceFeed);

        (, int256 price,,,) = priceFeed.latestRoundData();
        require(price > 0, "Invalid price");

        uint8 decimals = priceFeed.decimals();

        // Normalize to 18 decimals
        return (amount * uint256(price) * 1e18) / (10 ** decimals) / (10 ** 18);
    }

    function _getLockPeriod(Tranche tranche) internal pure returns (uint256) {
        if (tranche == Tranche.Junior) return 30 days;
        if (tranche == Tranche.Mezzanine) return 14 days;
        return 7 days;  // Senior
    }

    function getTotalValueLocked() public view returns (uint256) {
        return trancheTotals[Tranche.Junior]
            + trancheTotals[Tranche.Mezzanine]
            + trancheTotals[Tranche.Senior];
    }
}
```

### Workstream D: Dashboard UI

**Owner:** Frontend Engineer
**Duration:** Weeks 18-24

#### 5.4.1 Dashboard Components

```typescript
// apps/aegis-dashboard/src/components/VerifierDashboard.tsx
import { useState, useEffect } from 'react';
import { useAccount, useContractRead } from 'wagmi';
import { formatEther, formatUnits } from 'viem';

interface VerifierStats {
  stakedAmount: bigint;
  verificationsCompleted: number;
  reputationScore: number;
  pendingRewards: bigint;
  lastVerification: Date | null;
}

export function VerifierDashboard() {
  const { address } = useAccount();
  const [stats, setStats] = useState<VerifierStats | null>(null);

  const { data: verifierInfo } = useContractRead({
    address: AEGIS_REGISTRY_ADDRESS,
    abi: AegisRegistryABI,
    functionName: 'verifiers',
    args: [address],
    enabled: !!address,
  });

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
      {/* Staked Amount */}
      <StatCard
        title="Staked Amount"
        value={formatEther(stats?.stakedAmount ?? 0n)}
        unit="AEGIS"
        trend={+5.2}
      />

      {/* Verifications Completed */}
      <StatCard
        title="Verifications"
        value={stats?.verificationsCompleted ?? 0}
        unit="total"
        trend={+12}
      />

      {/* Reputation Score */}
      <StatCard
        title="Reputation"
        value={stats?.reputationScore ?? 0}
        unit="/ 100"
        trend={+2}
      />

      {/* Pending Rewards */}
      <StatCard
        title="Pending Rewards"
        value={formatEther(stats?.pendingRewards ?? 0n)}
        unit="AEGIS"
        trend={null}
        action={
          <button
            className="btn btn-primary btn-sm"
            onClick={handleClaimRewards}
          >
            Claim
          </button>
        }
      />

      {/* Recent Verifications */}
      <div className="col-span-full">
        <RecentVerificationsTable verifierAddress={address} />
      </div>

      {/* Network Stats */}
      <div className="col-span-full lg:col-span-2">
        <NetworkStatsChart />
      </div>

      {/* Staking Actions */}
      <div className="col-span-full lg:col-span-2">
        <StakingPanel />
      </div>
    </div>
  );
}

function StatCard({
  title,
  value,
  unit,
  trend,
  action
}: {
  title: string;
  value: string | number;
  unit: string;
  trend: number | null;
  action?: React.ReactNode;
}) {
  return (
    <div className="card bg-base-200 shadow-xl">
      <div className="card-body">
        <h2 className="card-title text-sm opacity-70">{title}</h2>
        <div className="flex items-end gap-2">
          <span className="text-3xl font-bold">{value}</span>
          <span className="text-sm opacity-70">{unit}</span>
        </div>
        {trend !== null && (
          <div className={`text-sm ${trend >= 0 ? 'text-success' : 'text-error'}`}>
            {trend >= 0 ? '+' : ''}{trend}% this week
          </div>
        )}
        {action && <div className="card-actions justify-end mt-2">{action}</div>}
      </div>
    </div>
  );
}
```

### Phase 2 Validation Gate

```yaml
# gates/phase-2-validation.yaml
phase: 2
name: advanced_features_complete
description: Advanced features deployed and integrated

criteria:
  solana:
    - anchor_program_deployed:
        network: devnet
    - idl_published: true
    - program_verified: true
    - integration_tests_passing: true

  bridge:
    - layerzero_oapp_deployed:
        networks: [base_sepolia, solana_devnet]
    - cross_chain_messages_tested: true
    - bridge_latency_ms: "<= 60000"

  vaults:
    - tranched_vault_deployed: true
    - veto_slasher_deployed: true
    - multi_asset_support: true
    - oracle_integration_tested: true

  dashboard:
    - verifier_dashboard_live: true
    - staking_interface_functional: true
    - analytics_charts_rendering: true
    - mobile_responsive: true

validation_command: |
  ./scripts/validate-phase-gate.sh phase-2

blockers:
  - "Cannot proceed to Phase 3 without cross-chain bridge"
  - "Cannot proceed to Phase 3 without tranched vault"
```

---

## 6. Phase 3: Production Hardening (Weeks 25-32)

### Gantt Chart

```
Week   25   26   27   28   29   30   31   32
        |----|----|----|----|----|----|----|----|
WS-A    [===Audit Prep===]
              [===Audit (OZ/ToB)================]
                                      [===Fixes===]
WS-B         [===Load Testing===]
                  [===10k Receipts/Day===]
                            [===Chaos Testing===]
                                      [===Report===]
WS-C    [===Governance Token===]
              [===DAO Contracts===]
                       [===Voting UI===]
                                 [===Proposals===]
WS-D         [===Emergency Pause===]
                  [===Runbooks===]
                            [===Launch Prep===]
                                      [Gate]
```

### Workstream A: Security Audit

**Owner:** Protocol Lead
**Duration:** Weeks 25-32

**Audit Scope:**

| Component | Lines of Code | Auditor | Priority |
|-----------|---------------|---------|----------|
| AegisRegistry.sol | ~300 | Primary | Critical |
| AegisVault.sol | ~200 | Primary | Critical |
| TranchedVault.sol | ~400 | Primary | Critical |
| VetoSlasher.sol | ~200 | Primary | High |
| AegisBridge.sol | ~250 | Primary | High |
| Solana Program | ~500 | Secondary | High |

**Audit Timeline:**

| Week | Activity | Deliverable |
|------|----------|-------------|
| 25 | Audit preparation | Documentation, test coverage, formal spec |
| 26-28 | Primary audit | Findings report (interim) |
| 28-29 | Finding remediation | Fixed contracts |
| 30 | Re-audit | Clean report |
| 31-32 | Final fixes + sign-off | Audit certificate |

**Recommended Auditors:**
- Primary: OpenZeppelin or Trail of Bits
- Secondary: Neodyme (Solana specialist)
- Budget: $200K - $400K

### Workstream B: Stress Testing

**Owner:** Backend Engineer + DevOps
**Duration:** Weeks 26-31

**Load Testing Targets:**

| Metric | Target | Stretch |
|--------|--------|---------|
| Receipts/day | 10,000 | 50,000 |
| Concurrent verifiers | 100 | 500 |
| Verification latency P99 | 30s | 15s |
| Chain submission latency | 60s | 30s |
| System uptime | 99.5% | 99.9% |

**Chaos Testing Scenarios:**

```yaml
# chaos/scenarios.yaml
scenarios:
  - name: verifier_dropout
    description: "50% of verifiers go offline suddenly"
    action: kill_random_verifiers
    params:
      percentage: 50
      duration_minutes: 30
    expected:
      - receipts_still_verified: true
      - verification_latency_increase: "<= 2x"

  - name: chain_congestion
    description: "Base network congestion spike"
    action: simulate_high_gas
    params:
      gas_price_multiplier: 10
      duration_minutes: 60
    expected:
      - batching_increases: true
      - no_receipt_loss: true

  - name: oracle_stale
    description: "Chainlink oracle returns stale price"
    action: mock_stale_oracle
    params:
      stale_seconds: 3600
    expected:
      - deposits_paused: true
      - alert_triggered: true

  - name: bridge_partition
    description: "LayerZero relayer offline"
    action: block_layerzero_traffic
    params:
      duration_minutes: 120
    expected:
      - local_operations_continue: true
      - cross_chain_queued: true
```

### Workstream C: Governance

**Owner:** Protocol Lead + Frontend Engineer
**Duration:** Weeks 25-31

**DAO Structure:**

```solidity
// contracts/governance/AegisGovernor.sol
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/governance/Governor.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorSettings.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorCountingSimple.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorVotes.sol";
import "@openzeppelin/contracts/governance/extensions/GovernorTimelockControl.sol";

contract AegisGovernor is
    Governor,
    GovernorSettings,
    GovernorCountingSimple,
    GovernorVotes,
    GovernorTimelockControl
{
    constructor(
        IVotes _token,
        TimelockController _timelock
    )
        Governor("Aegis Governor")
        GovernorSettings(
            1 days,    // voting delay
            7 days,    // voting period
            100_000e18 // proposal threshold (100k tokens)
        )
        GovernorVotes(_token)
        GovernorTimelockControl(_timelock)
    {}

    function quorum(uint256 /* blockNumber */)
        public
        pure
        override
        returns (uint256)
    {
        return 1_000_000e18; // 1M tokens (4% of 25M supply)
    }

    // Required overrides...
}
```

**Governance Parameters:**

| Parameter | Value | Rationale |
|-----------|-------|-----------|
| Voting delay | 1 day | Time to review proposals |
| Voting period | 7 days | Allow global participation |
| Proposal threshold | 100,000 AEGIS | Prevent spam |
| Quorum | 1,000,000 AEGIS (4%) | Ensure meaningful participation |
| Timelock | 2 days | Emergency response window |

### Workstream D: Launch Preparation

**Owner:** Community Lead + DevOps
**Duration:** Weeks 27-32

**Emergency Pause Mechanism:**

```solidity
// Already included in AegisRegistry via Pausable
// Multi-sig controlled with 2-of-3 threshold

// Emergency contacts:
// - Pauser 1: Protocol Lead
// - Pauser 2: Security Advisor
// - Pauser 3: Investor Rep (post-funding)
```

**Runbook Index:**

| Runbook | Trigger | Response Time |
|---------|---------|---------------|
| Emergency Pause | Security incident | < 15 minutes |
| Verifier Slashing | Verified dishonesty | < 1 hour |
| Bridge Pause | Cross-chain exploit | < 15 minutes |
| Upgrade Rollback | Failed upgrade | < 30 minutes |
| Oracle Fallback | Stale price feed | < 15 minutes |

### Phase 3 Validation Gate

```yaml
# gates/phase-3-validation.yaml
phase: 3
name: production_ready
description: All systems audited, tested, and ready for mainnet

criteria:
  security:
    - primary_audit_complete: true
    - all_critical_findings_resolved: true
    - all_high_findings_resolved: true
    - reaudit_passed: true
    - bug_bounty_launched: true

  stress_testing:
    - 10k_receipts_day_achieved: true
    - 100_concurrent_verifiers_tested: true
    - chaos_scenarios_passed:
        - verifier_dropout
        - chain_congestion
        - oracle_stale
    - no_data_loss_incidents: true

  governance:
    - governor_contract_deployed: true
    - timelock_configured: true
    - voting_ui_functional: true
    - test_proposals_executed: ">= 3"

  operations:
    - emergency_pause_tested: true
    - runbooks_documented: true
    - on_call_rotation_established: true
    - monitoring_alerts_configured: true
    - incident_response_drilled: true

validation_command: |
  ./scripts/validate-phase-gate.sh phase-3

blockers:
  - "Cannot launch without clean audit"
  - "Cannot launch without emergency pause tested"
  - "Cannot launch without on-call rotation"
```

---

## 7. Launch Plan

### 7.1 Pre-Launch Checklist

```yaml
# launch/pre-launch-checklist.yaml
legal:
  - [ ] Terms of service finalized
  - [ ] Privacy policy published
  - [ ] SAFT/token agreements (if applicable)
  - [ ] Regulatory sign-off (per jurisdiction)

security:
  - [ ] All audit findings resolved
  - [ ] Bug bounty program live (Immunefi)
  - [ ] Multi-sig wallets configured
  - [ ] Admin keys secured (hardware wallets)
  - [ ] Monitoring dashboards operational

infrastructure:
  - [ ] Mainnet contracts deployed
  - [ ] Contract verification on block explorers
  - [ ] Frontend deployed to production CDN
  - [ ] API rate limiting configured
  - [ ] DDoS protection active

operations:
  - [ ] On-call rotation staffed
  - [ ] Incident response runbooks distributed
  - [ ] War room channel created
  - [ ] Escalation contacts confirmed

community:
  - [ ] Launch announcement drafted
  - [ ] Documentation site live
  - [ ] Discord/Telegram support channels ready
  - [ ] FAQ published
  - [ ] Early access verifiers notified
```

### 7.2 Launch Sequence (4 Weeks)

```
┌─────────────────────────────────────────────────────────────────┐
│                      LAUNCH SEQUENCE                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  WEEK 1: Verifiers Only                                         │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ - Verifier node registration opens                       │   │
│  │ - Staking enabled (testnet tokens → mainnet migration)   │   │
│  │ - Practice verification environment                      │   │
│  │ - Verifier onboarding support (Discord office hours)     │   │
│  │ - Target: 50+ active verifiers                           │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  WEEK 2: Producer Beta                                          │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ - Whitelisted producer access (3-5 launch partners)      │   │
│  │ - Receipt publishing enabled                             │   │
│  │ - Real verification with real stakes                     │   │
│  │ - Slashing disabled (monitoring only)                    │   │
│  │ - Target: 1,000+ receipts verified                       │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  WEEK 3: Capital Providers                                      │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ - Vault deposits enabled (invite-only LPs)               │   │
│  │ - 90-day yield multiplier active (2x rewards)            │   │
│  │ - Slashing enabled with veto safeguards                  │   │
│  │ - Target: $100K+ TVL                                     │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  WEEK 4: Public Launch                                          │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ - Open registration for all roles                        │   │
│  │ - Marketing campaign activation                          │   │
│  │ - Governance proposals enabled                           │   │
│  │ - Full feature set available                             │   │
│  │ - Target: 100+ verifiers, 10+ producers, $500K+ TVL      │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 7.3 Post-Launch Monitoring

**Key Metrics Dashboard:**

| Metric | Alert Threshold | Escalation |
|--------|-----------------|------------|
| Verification latency P99 | > 60s | PagerDuty |
| Dispute rate | > 5% | Slack |
| Verifier dropout rate | > 10%/hour | PagerDuty |
| TVL change | > 20%/hour | Slack |
| Contract errors | Any | PagerDuty |
| Gas costs | > 2x baseline | Slack |

**Monitoring Stack:**
- Metrics: Prometheus + Grafana Cloud
- Logs: Datadog or Loki
- Traces: Jaeger or Honeycomb
- Alerts: PagerDuty + Slack
- Uptime: Betteruptime or Pingdom

---

## 8. Risk Mitigation

### 8.1 Technical Risks

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Smart contract vulnerability | Medium | Critical | Multi-audit, bug bounty, upgrade path |
| Cross-chain bridge exploit | Medium | High | Conservative limits, pause mechanism |
| Oracle manipulation | Low | High | Multiple feeds, circuit breakers |
| Verifier collusion | Low | Medium | Random assignment, reputation staking |
| Scalability bottleneck | Medium | Medium | Batching, L2 optimization |

### 8.2 Economic Risks

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Insufficient verifier participation | Medium | High | Early incentives, easy onboarding |
| Token price volatility | High | Medium | Treasury reserves, stablecoin option |
| Capital flight (TVL drop) | Medium | Medium | Lock periods, yield optimization |
| Reward gaming | Medium | Low | Rate limiting, anti-sybil measures |
| Competitor emergence | Medium | Low | First-mover advantage, network effects |

### 8.3 Operational Risks

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Key person dependency | Medium | High | Documentation, cross-training |
| Regulatory action | Low | Critical | Legal counsel, jurisdiction selection |
| Infrastructure failure | Low | High | Multi-cloud, redundancy |
| Community management | Medium | Medium | Dedicated community team |
| Support overload | High | Low | Self-service docs, community helpers |

---

## 9. Success Metrics (KPIs by Phase)

### Phase 0 KPIs

| Metric | Target | Measurement |
|--------|--------|-------------|
| Team size | 5-7 people | Headcount |
| Legal entity formed | Yes/No | Documentation |
| Testnet infrastructure | Operational | Uptime |
| Design specs approved | 4 documents | Sign-off |

### Phase 1 KPIs

| Metric | Target | Measurement |
|--------|--------|-------------|
| Contracts deployed | 4 contracts | Verified on explorer |
| Testnet receipts | 1,000+ | On-chain count |
| Active verifiers | 20+ | Staked addresses |
| Verification accuracy | 95%+ | Correct/total |

### Phase 2 KPIs

| Metric | Target | Measurement |
|--------|--------|-------------|
| Solana program live | Yes | Devnet deployment |
| Cross-chain latency | < 60s | Bridge monitoring |
| TVL (testnet) | $10K equivalent | Contract balance |
| Dashboard MAU | 50+ | Analytics |

### Phase 3 KPIs

| Metric | Target | Measurement |
|--------|--------|-------------|
| Audit completion | Clean report | Auditor sign-off |
| Stress test pass | 10k receipts/day | Load test results |
| Governance test | 3+ proposals | On-chain transactions |
| Incident drill | 15 min response | Drill log |

### Launch KPIs (Week 4+)

| Metric | Target | Measurement |
|--------|--------|-------------|
| Active verifiers | 100+ | Staked addresses |
| Active producers | 10+ | Receipt submitters |
| TVL | $500K+ | Contract balance |
| Daily receipts | 1,000+ | On-chain count |
| Dispute rate | < 1% | Disputes/verifications |

---

## 10. Resource Requirements

### 10.1 Team Composition

| Role | FTE | Monthly Cost | Duration |
|------|-----|--------------|----------|
| Protocol Lead | 1 | $25K | 8 months |
| Solidity Engineer | 1 | $20K | 7 months |
| Rust/Solana Engineer | 1 | $22K | 6 months |
| Backend Engineer | 1 | $18K | 7 months |
| Frontend Engineer | 1 | $16K | 5 months |
| DevOps/SRE | 1 | $18K | 8 months |
| Community Lead | 1 | $12K | 6 months |
| **Total Core Team** | **7** | **$131K/month** | |

**Contractor/Advisor Budget:**
- Security Advisor: $10K/month retainer
- Tokenomics Advisor: $5K/month retainer
- Legal Counsel: $15K/month average

### 10.2 Infrastructure Costs

| Item | Monthly Cost | Notes |
|------|--------------|-------|
| Cloud (AWS/GCP) | $5K | Verifier nodes, API servers |
| RPC Providers | $2K | Alchemy/QuickNode |
| Monitoring (Grafana/Datadog) | $1K | Observability stack |
| CI/CD (GitHub Actions) | $500 | Build minutes |
| Domain/CDN | $200 | Cloudflare |
| **Total Infrastructure** | **~$9K/month** | |

### 10.3 Budget Summary

| Category | Phase 0-1 | Phase 2-3 | Total |
|----------|-----------|-----------|-------|
| Personnel | $600K | $600K | $1.2M |
| Infrastructure | $35K | $35K | $70K |
| Security Audit | - | $300K | $300K |
| Legal | $50K | $50K | $100K |
| Marketing | $20K | $50K | $70K |
| Contingency (15%) | $106K | $156K | $262K |
| **Total** | **$811K** | **$1.19M** | **$2.0M** |

---

## 11. Dependencies (Critical Path)

```
┌─────────────────────────────────────────────────────────────────┐
│                    CRITICAL PATH DIAGRAM                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  Phase 0                                                        │
│  ┌──────────────┐   ┌──────────────┐   ┌──────────────┐        │
│  │ Legal Entity │──>│ Hire Team    │──>│ Testnet Infra│        │
│  └──────────────┘   └──────────────┘   └──────────────┘        │
│         │                  │                  │                 │
│         └──────────────────┼──────────────────┘                 │
│                            ▼                                    │
│  Phase 1         ┌──────────────────┐                           │
│                  │ Design Spec v1   │                           │
│                  └────────┬─────────┘                           │
│                           │                                     │
│         ┌─────────────────┼─────────────────┐                   │
│         ▼                 ▼                 ▼                   │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐            │
│  │ Smart        │ │ Receipt      │ │ Verifier     │            │
│  │ Contracts    │ │ System       │ │ Onboarding   │            │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘            │
│         │                │                │                     │
│         └────────────────┼────────────────┘                     │
│                          ▼                                      │
│  Phase 2        ┌─────────────────┐                             │
│                 │ Core Protocol   │                             │
│                 │ Validated       │                             │
│                 └────────┬────────┘                             │
│                          │                                      │
│         ┌────────────────┼────────────────┐                     │
│         ▼                ▼                ▼                     │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐            │
│  │ Solana       │ │ Cross-Chain  │ │ Tranched     │            │
│  │ Program      │ │ Bridge       │ │ Vaults       │            │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘            │
│         │                │                │                     │
│         └────────────────┼────────────────┘                     │
│                          ▼                                      │
│  Phase 3        ┌─────────────────┐                             │
│                 │ Advanced        │                             │
│                 │ Features        │                             │
│                 └────────┬────────┘                             │
│                          │                                      │
│         ┌────────────────┼────────────────┐                     │
│         ▼                ▼                ▼                     │
│  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐            │
│  │ Security     │ │ Stress       │ │ Governance   │            │
│  │ Audit        │ │ Testing      │ │ Setup        │            │
│  └──────┬───────┘ └──────┬───────┘ └──────┬───────┘            │
│         │                │                │                     │
│         └────────────────┼────────────────┘                     │
│                          ▼                                      │
│  Launch         ┌─────────────────┐                             │
│                 │ Mainnet Launch  │                             │
│                 └─────────────────┘                             │
│                                                                 │
│  CRITICAL BLOCKERS:                                             │
│  - Legal entity required before hiring                          │
│  - Design spec required before all Phase 1 work                 │
│  - Smart contracts required before verifier onboarding          │
│  - Core protocol required before Solana/bridge work             │
│  - Clean audit required before mainnet launch                   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### External Dependencies

| Dependency | Provider | Risk Level | Mitigation |
|------------|----------|------------|------------|
| EAS (Attestation Service) | Ethereum Foundation | Low | Fallback to direct contract |
| Rekor (Transparency Log) | Sigstore/Linux Foundation | Low | Self-hosted mirror |
| LayerZero (Bridge) | LayerZero Labs | Medium | Alternative: Wormhole |
| Chainlink (Oracles) | Chainlink Labs | Low | Multi-oracle aggregation |
| Base Network | Coinbase | Low | Alternative: Arbitrum |
| Solana Network | Solana Foundation | Medium | Primary on EVM, Solana optional |

---

## Appendix A: Contract Deployment Addresses

```yaml
# addresses/testnet.yaml
base_sepolia:
  aegis_registry_proxy: "0x..."
  aegis_registry_impl: "0x..."
  aegis_vault: "0x..."
  aegis_bridge: "0x..."
  veto_slasher: "0x..."
  eas_schema_uid: "0x..."

solana_devnet:
  aegis_program: "AeGiS..."

rekor:
  log_url: "https://rekor.sigstore.dev"

# addresses/mainnet.yaml (post-launch)
base:
  aegis_registry_proxy: "0x..."
  # ...
```

---

## Appendix B: API Reference

See `/docs/api/aegis-api-reference.md` for complete API documentation including:

- REST API endpoints for receipt submission and verification
- WebSocket API for real-time verification events
- GraphQL API for historical queries
- SDK documentation (TypeScript, Python, Rust)

---

## Appendix C: Glossary

| Term | Definition |
|------|------------|
| Receipt | Cryptographically signed attestation of AI work completion |
| Verifier | Node that re-runs quality gates to confirm receipt validity |
| Producer | Entity that generates receipts (runs Cyntra kernel) |
| Batch | Merkle tree of multiple receipts for efficient anchoring |
| Slash | Penalty applied to dishonest verifiers by reducing their stake |
| Tranche | Risk tier in collateral vault (Junior/Mezzanine/Senior) |
| EAS | Ethereum Attestation Service - on-chain attestation protocol |
| Rekor | Sigstore transparency log for immutable audit trail |
| UUPS | Universal Upgradeable Proxy Standard - upgrade pattern |

---

## Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.0.0 | 2026-01-22 | Initial roadmap |

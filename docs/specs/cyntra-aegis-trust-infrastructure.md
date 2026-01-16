# Cyntra Aegis Trust Infrastructure Specification

> **Version:** 1.5.0-draft
> **Status:** Research Complete, Architecture Decided
> **Authors:** Research Agents (Explore, Web-Researcher, Plan)
> **Date:** 2026-01-12

**Related:**
- `docs/specs/cyntra-aegis-net-design-axioms.md` (top-level invariants: commitments not telemetry; transparency constraints)
- `docs/specs/cyntra-aegis-spine.md` (global identity mesh + truth log replication)
- `docs/specs/cyntra-aegis-defender-swarm.md` (incident pipeline and enforcement actions)
- `docs/specs/cyntra-canonical-json.md` (CCJ v1 for cross-language hashing/signatures)

## Executive Summary

This specification defines the trust infrastructure for Cyntra's Aegis Net - a layered system for attestation, verification, and audit of AI agent executions. It enables tamper-evident history, public verifiability, cross-chain federation, privacy-preserving proofs, and a Solana-based verifier economy with Orca liquidity.

**Current Readiness:** 60% - Foundation layer (Aegis EDR, Ledger, RunReceipt) is strong; settlement, data availability, and verifier economy still need implementation.

---

## Table of Contents

1. [Trust Model](#1-trust-model)
2. [Layered Architecture](#2-layered-architecture)
3. [Implementation Language Architecture](#3-implementation-language-architecture)
4. [Core Components](#4-core-components)
5. [Technology Assessment](#5-technology-assessment)
6. [Integration Points](#6-integration-points)
7. [Implementation Phases](#7-implementation-phases)
8. [Key Decisions](#8-key-decisions)
9. [Aegis Swarm Marketplace](#9-aegis-swarm-marketplace)
10. [Appendix](#appendix)

---

## 1. Trust Model

### 1.1 Claims to Attest

#### Run Claims (Core)
| Claim | Description | Hash Included |
|-------|-------------|---------------|
| Run identity | run_id, manifest_id, workcell_id | Yes |
| Universe/World binding | Namespace isolation | Yes |
| Toolchain used | claude, codex, opencode, crush | Yes |
| Input hash | manifest + context + prompt genome | Yes |
| Output hash | patch + artifacts | Yes |
| Verdict hash | gate results | Yes |
| Temporal bounds | started_at, completed_at | Yes |

#### Provenance Claims (Chain of Custody)
- Git commit lineage (base_commit → head_commit)
- Manifest source (kernel version, who scheduled)
- Provider used (local, e2b, modal, mcp)
- Policy applied (SecurityPolicy hash)
- Shield evaluations (Aegis guard verdicts)

#### Quality Claims (Verification)
- Gate results (pytest, mypy, ruff, fab-critics)
- Coverage metrics (if available)
- Risk classification (low/medium/high/critical)
- Agent confidence score

#### Security Claims (Compliance)
- Policy violations (or absence thereof)
- Containment actions taken
- Secret handling compliance
- Network egress compliance

### 1.2 Trust Participants

```
┌─────────────────────────────────────────────────────────────────┐
│                       CYNTRA TRUST DOMAIN                        │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────┐     ┌──────────┐     ┌──────────┐                │
│  │  Kernel  │────>│ Workcell │────>│ Verifier │                │
│  │          │     │          │     │          │                │
│  │ spiffe://│     │ spiffe://│     │ spiffe://│                │
│  │ .../kernel│    │ .../workcell   │ .../verifier              │
│  └────┬─────┘     └────┬─────┘     └────┬─────┘                │
│       │                │                │                       │
│       └────────────────┼────────────────┘                       │
│                        │                                         │
│                        ▼                                         │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                    Provider Layer                            ││
│  │  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐        ││
│  │  │  Local  │  │   E2B   │  │  Modal  │  │   MCP   │        ││
│  │  │(worktree)│  │(sandbox)│  │(container)│ │(server) │        ││
│  │  └─────────┘  └─────────┘  └─────────┘  └─────────┘        ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                  │
└──────────────────────────┬──────────────────────────────────────┘
                           │
        ┌──────────────────┼──────────────────┐
        ▼                  ▼                  ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│ Transparency │  │  Blockchain  │  │  Enterprise  │
│     Log      │  │  (EAS/CCIP)  │  │  Verifiers   │
│   (Rekor)    │  │              │  │              │
└──────────────┘  └──────────────┘  └──────────────┘
```

| Participant | SPIFFE Identity Pattern | Role | Trust Anchor |
|-------------|------------------------|------|--------------|
| Kernel | `spiffe://cyntra.local/kernel/{org}/{instance}` | Manifest creation, orchestration | Signs manifests |
| Workcell | `spiffe://cyntra.local/workcell/{run_id}/{step_id}` | Executes toolchains | Short-lived identity |
| Verifier | `spiffe://cyntra.local/verifier/{org}/{instance}` | Runs quality gates | Signs verdicts |
| Provider | `spiffe://cyntra.local/provider/{name}/{region}` | Provides execution env | Provider attestation |

### 1.3 Threat Model

#### Threats Addressed
| ID | Threat | Mitigation |
|----|--------|------------|
| T1 | Malicious agent output | Quality gates + speculate+vote |
| T2 | Compromised workcell | Isolation + forensics bundle |
| T3 | Kernel manipulation | Signed manifests + transparency log |
| T4 | Verifier collusion | Multi-verifier quorum (2-of-3) |
| T5 | Provider tampering | Provider attestation + log anchoring |
| T6 | History rewriting | Append-only log + blockchain anchor |
| T7 | Secret exfiltration | Aegis guards + network policy |
| T11 | Data availability withheld | Bundle commitments + multi-store retention |
| T12 | Oracle manipulation | TWAP + freshness + bounds |

#### Threats Deferred
| ID | Threat | Future Phase |
|----|--------|--------------|
| T8 | Supply chain attacks on toolchains | Phase 4 (SBOM + in-toto) |
| T9 | Zero-day in isolation | Future (formal verification) |
| T10 | Side-channel attacks | Out of scope |

#### Trust Assumptions
- Kernel operator is honest but potentially compromised
- At least 2/3 of speculate+vote agents are honest
- Provider attestation is valid (hardware root of trust)
- Transparency log is append-only (Rekor security model)

---

## 2. Layered Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Layer 4: Privacy Proofs                      │
│            zkTLS (TLSNotary, Reclaim) | DECO                    │
│                   [Phase 4 - Future]                            │
├─────────────────────────────────────────────────────────────────┤
│                 Layer 3: Cross-Chain Federation                 │
│                  Chainlink CCIP + Automation                    │
│                     [Phase 3 - 6-12 months]                     │
├─────────────────────────────────────────────────────────────────┤
│                Layer 2: Public Attestations                     │
│            EAS (Ethereum Attestation Service)                   │
│            Chainlink Functions (optional verifier)              │
│                    [Phase 2 - 3-6 months]                       │
├─────────────────────────────────────────────────────────────────┤
│                 Layer 1: Offchain-First                         │
│   SPIFFE/SPIRE | Sigstore Rekor | in-toto | TUF                │
│                   [Phase 1 - 0-3 months]                        │
├─────────────────────────────────────────────────────────────────┤
│                   Foundation: Existing                          │
│        Aegis EDR | Ledger | RunReceipt | Proof.json            │
│                      [60% Complete]                             │
└─────────────────────────────────────────────────────────────────┘
```

### 2.1 Layer 1: Offchain-First (Default)

**Purpose:** Practical, fast, enterprise-credible attestation without blockchain.

| Component | Technology | Status | Description |
|-----------|------------|--------|-------------|
| Workload Identity | SPIFFE/SPIRE | Production-ready | mTLS, auto-rotation |
| Transparency Log | Sigstore Rekor | Production-ready | Append-only, Merkle proofs |
| Attestation Format | in-toto | CNCF graduated | DSSE-signed statements |
| Secure Distribution | TUF | CNCF graduated | Policy/sensor updates |

**Local Verification Flow:**
1. All proofs verifiable locally via hashes
2. Canonical JSON encoding MUST use CCJ v1 (RFC 8785 / JCS): `docs/specs/cyntra-canonical-json.md`
3. Keccak256 for Ethereum-compatible hashing
4. Artifacts stored in `.cyntra/runs/<run_id>/`

### 2.2 Layer 2: Public Attestations (EAS)

**Purpose:** On-chain verifiability for enterprise customers and public trust.

| Component | Technology | Chain | Description |
|-----------|------------|-------|-------------|
| Schema Registry | EAS | Base/Arbitrum | RunReceipt, Verdict, Provenance schemas |
| Attestation Store | EAS | Base (primary) | Low-cost, high-throughput |
| Verifier Quorum | Chainlink Functions | Optional | Decentralized offchain verification |

**Cost Optimization:**
- Batch attestations in Merkle tree
- Single root anchored on-chain
- Individual proofs available offchain
- Estimated: ~$0.01-0.05 per batch (not per attestation)

### 2.3 Layer 3: Cross-Chain Federation (CCIP)

**Purpose:** Multi-chain customers, cross-region coordination.

| Component | Technology | Description |
|-----------|------------|-------------|
| Message Bridge | Chainlink CCIP | AttestationRoot, Revocation, PolicyUpdate |
| Scheduled Anchoring | Chainlink Automation | Periodic batch anchoring |
| Multi-Cloud | SPIFFE Federation | E2B, Modal trust bundles |

**CCIP Message Types:**
```solidity
enum MessageType {
    ATTESTATION_ANCHOR,  // Merkle root of batch
    REVOCATION,          // Invalidate attestation
    POLICY_UPDATE        // New SecurityPolicy hash
}
```

### 2.4 Layer 4: Privacy-Preserving Proofs

**Purpose:** Prove facts without revealing sensitive data.

| Component | Technology | Status | Use Case |
|-----------|------------|--------|----------|
| API Provenance | TLSNotary/Reclaim | Production-ready | Prove API calls without keys |
| Secret Compliance | DECO | Research phase | Prove secret validity |
| Selective Disclosure | Custom ZK | Future | Prove verdict without details |

**Deferred to Phase 4+** - Requires zkSNARK circuit development.

### 2.5 Solana Settlement + Verifier Economy

**Purpose:** public receipts, staking, slashing, and payouts without exposing raw telemetry.

**Onchain Programs (SVM):**
- **AegisRegistry**: Stores RunReceipt commitments and verifier attestations (hashes only).
- **AegisStaking**: Stake/unbond, objective slashing, and jailing.
- **AegisFeeMarket**: Verification tasks, USDC bounties, payouts.
- **AegisLPIncentives (optional)**: Rewards for AEGIS/USDC liquidity providers.

**Credential gating:**
- **Primary:** Solana Attestation Service (SAS) for verifier credentials.
- **Fallback:** allowlist + offchain VC checks while SAS is not configured.

**Data access boundary:** onchain stores only commitments and pointers; raw proof bundles live offchain with explicit data availability guarantees (see 4.4).

### 2.6 Liquidity + Price Discovery (Orca)

**Purpose:** make AEGIS staking and rewards liquid, and provide market pricing.

- Create a canonical **AEGIS/USDC Whirlpool** on Orca.
- Use it for verifier reward conversions and treasury buybacks.
- For security-critical parameters, use oracle TWAPs instead of DEX spot (see 4.7).

---

## 3. Implementation Language Architecture

**Decision: Rust core with PyO3 bindings**

Cryptographic primitives are implemented in Rust for memory safety, performance, and WASM compilation capability. Python bindings via PyO3 enable seamless integration with the existing Python kernel.

### 3.1 Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                    cyntra-trust (Rust)                          │
│  ┌─────────────────┐ ┌─────────────────┐ ┌───────────────────┐ │
│  │ ed25519-dalek   │ │ sha2 / sha3     │ │ merkle-tree       │ │
│  │ (signing)       │ │ (hashing)       │ │ (proofs)          │ │
│  └────────┬────────┘ └────────┬────────┘ └─────────┬─────────┘ │
│           └───────────────────┼────────────────────┘           │
│                               ▼                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │              TrustContext / AttestationBuilder              ││
│  │  - sign_receipt(receipt, keypair) → SignedReceipt           ││
│  │  - verify_signature(signed, pubkey) → bool                  ││
│  │  - build_merkle_tree(events) → MerkleRoot                   ││
│  │  - get_inclusion_proof(event, tree) → MerkleProof           ││
│  └─────────────────────────────────────────────────────────────┘│
└──────────────────────────────┬──────────────────────────────────┘
                               │ PyO3
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                    cyntra-trust-py                              │
│  from cyntra_trust import TrustContext, sign_receipt, ...      │
└─────────────────────────────────────────────────────────────────┘
                               │
          ┌────────────────────┼────────────────────┐
          ▼                    ▼                    ▼
    Python Kernel        Rust CLI             WASM (future)
    (API, adapters)      (direct use)         (browser verify)
```

### 3.2 Language Selection Rationale

| Factor | Pure Rust | Rust + PyO3 | Pure Python |
|--------|-----------|-------------|-------------|
| **Crypto security** | Best | Best | Acceptable |
| **Performance** (Merkle, batch) | Best | Best | Slower |
| **Python kernel integration** | HTTP/subprocess | Native import | Native |
| **WASM compilation** | Yes | Yes (core) | No |
| **Build complexity** | Low | Medium | Low |
| **Existing pattern** | Yes (logos) | Yes (logos-py) | N/A |

**Key reasons for Rust + PyO3:**
1. **Crypto is security-critical** — Rust's memory safety matters for signing/verification
2. **Pattern exists** — `logos-py` already exposes proofs to Python via PyO3
3. **Python API needed** — HTTP API and adapters need trust features
4. **Performance** — Merkle trees over 1000s of events, batch signing
5. **WASM future** — Browser-side verification of attestations

### 3.3 Rust Crate Structure

```
crates/
├── cyntra-trust/               # Core trust primitives
│   ├── Cargo.toml
│   └── src/
│       ├── lib.rs
│       ├── signing.rs          # Ed25519 keypair, sign, verify
│       ├── hashing.rs          # SHA256, Keccak256 canonical hashing
│       ├── merkle.rs           # Merkle tree construction, proofs
│       ├── receipt.rs          # SignedRunReceipt, serialization
│       ├── attestation.rs      # AttestationBuilder, batch ops
│       └── spiffe.rs           # SVID validation (future)
│
├── cyntra-trust-py/            # PyO3 bindings
│   ├── Cargo.toml
│   ├── pyproject.toml          # maturin build config
│   └── src/
│       └── lib.rs              # #[pyclass] wrappers
│
├── cyntra-core/                # Existing: kernel logic
├── cyntra-cli/                 # Existing: CLI binary
└── logos-ffi/                  # Existing: formal proofs (can use cyntra-trust)
```

### 3.4 Rust Dependencies

```toml
# crates/cyntra-trust/Cargo.toml
[package]
name = "cyntra-trust"
version = "0.1.0"
edition = "2021"

[dependencies]
# Signing
ed25519-dalek = { version = "2.1", features = ["serde", "rand_core"] }
rand = "0.8"

# Hashing
sha2 = "0.10"
sha3 = "0.10"  # Keccak256 for Ethereum compatibility

# Serialization (canonical JSON)
serde = { version = "1", features = ["derive"] }
serde_json = "1"

# Time
chrono = { version = "0.4", features = ["serde"] }

# Error handling
thiserror = "1"

# Optional: WASM support
[target.'cfg(target_arch = "wasm32")'.dependencies]
getrandom = { version = "0.2", features = ["js"] }

[features]
default = []
wasm = []
```

```toml
# crates/cyntra-trust-py/Cargo.toml
[package]
name = "cyntra-trust-py"
version = "0.1.0"
edition = "2021"

[lib]
name = "cyntra_trust"
crate-type = ["cdylib"]

[dependencies]
cyntra-trust = { path = "../cyntra-trust" }
pyo3 = { version = "0.22", features = ["extension-module"] }
```

### 3.5 Python Integration

```python
# Usage in Python kernel
from cyntra_trust import (
    TrustContext,
    Keypair,
    SignedReceipt,
    MerkleTree,
    MerkleProof,
)

# Initialize context with org keypair
ctx = TrustContext.from_keyfile("/etc/cyntra/keys/org.key")

# Sign a run receipt
receipt = RunReceipt.load(run_dir / "receipt.json")
signed = ctx.sign_receipt(receipt.to_canonical_json())

# Build Merkle tree from events
events = [e.to_canonical_json() for e in ledger_events]
tree = MerkleTree.build(events)
root = tree.root()

# Get inclusion proof for specific event
proof = tree.get_proof(event_index=5)
assert proof.verify(events[5], root)
```

### 3.6 Components by Language

| Component | Language | Location | Reason |
|-----------|----------|----------|--------|
| **Signing primitives** | Rust | `cyntra-trust` | Security, performance |
| **Merkle tree** | Rust | `cyntra-trust` | Performance |
| **Canonical hashing** | Rust | `cyntra-trust` | Determinism |
| **Receipt signing** | Rust | `cyntra-trust` | Security |
| **HTTP API (FastAPI)** | Python | `kernel/src/cyntra/api/` | Framework |
| **Rekor client** | Python | `kernel/src/cyntra/trust/` | HTTP calls |
| **EAS client** | Python | `kernel/src/cyntra/trust/` | HTTP + Rust signing |
| **SPIFFE client** | Python | `kernel/src/cyntra/trust/` | gRPC libs |
| **MCP server** | Python | `kernel/src/cyntra/mcp/` | Existing |
| **Adapters** | Python | `kernel/src/cyntra/adapters/` | Existing |

### 3.7 Build & Distribution

```bash
# Build Rust crates
cd crates && cargo build --release

# Build Python wheel (using maturin)
cd crates/cyntra-trust-py
maturin build --release

# Install in Python environment
pip install target/wheels/cyntra_trust-*.whl

# Or develop mode
maturin develop
```

**CI/CD considerations:**
- Build wheels for Linux (manylinux), macOS (arm64/x86_64), Windows
- Publish to private PyPI or include in monorepo
- WASM build for browser verification (future)

---

## 4. Core Components

### 4.1 RunReceipt v2 Schema

```yaml
# RunReceipt v2 Schema (extends existing)
version: "2.0.0"

# Identity (existing)
receipt_id: string  # UUID
universe:
  id: string
  name: string
world:
  id: string
  name: string
  version: string?
run:
  id: string
  timestamp: ISO8601
  git_sha: string  # 40 hex chars
  toolchain: enum [claude, codex, opencode, crush, blender-agent, fab]

# Hashes (extended)
artifacts:
  manifest_hash: string      # 0x-prefixed keccak256
  proof_hash: string
  primary_asset_hash: string?
  ledger_root: string        # NEW: Merkle root of LedgerEvents
  bundle_hash: string        # NEW: content hash of proof bundle
  bundle_uri: string?
  bundle_size_bytes: int?
  bundle_sig: string?
  ipfs_cid: string?

# Verdict (existing)
verdict:
  passed: boolean
  gate_id: string?
  scores: map<string, number>
  risk_classification: enum [low, medium, high, critical]  # NEW

# Provenance (NEW)
provenance:
  kernel_version: string
  provider: enum [local, e2b, modal, mcp]
  provider_attestation: string?  # Provider-specific proof
  policy_hash: string            # Hash of SecurityPolicy
  violations: array<ViolationRef>

# Signatures (NEW)
signatures:
  kernel: Ed25519Signature
  verifier: Ed25519Signature?
  provider: Ed25519Signature?

# External Anchors (existing, extended)
attestation:
  uid: string           # EAS attestation UID
  chain_id: number
  attester: address
  timestamp: ISO8601
transparency_log:       # NEW
  log_id: string
  log_index: number
  inclusion_proof: string  # Base64 Merkle proof
```

### 4.2 Attestation Registry Interface

```python
# kernel/src/cyntra/trust/registry.py

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Protocol

@dataclass
class AttestationRef:
    """Reference to a published attestation."""
    registry: str        # "rekor", "eas", "composite"
    ref_id: str          # Registry-specific ID
    chain_id: int | None # For on-chain registries
    timestamp: str

@dataclass
class VerificationResult:
    """Result of attestation verification."""
    valid: bool
    errors: list[str]
    inclusion_proof: str | None
    attestation_data: dict | None

class AttestationRegistry(Protocol):
    """Abstract interface for attestation backends."""

    async def publish(
        self,
        receipt: RunReceipt,
        signer: Signer,
    ) -> AttestationRef:
        """Publish attestation, return reference."""
        ...

    async def verify(
        self,
        ref: AttestationRef,
    ) -> VerificationResult:
        """Verify attestation exists and is valid."""
        ...

    async def revoke(
        self,
        ref: AttestationRef,
        reason: str,
        signer: Signer,
    ) -> bool:
        """Revoke an attestation."""
        ...

    async def batch_publish(
        self,
        receipts: list[RunReceipt],
        signer: Signer,
    ) -> AttestationRef:
        """Publish batch as Merkle tree, anchor root."""
        ...
```

### 4.3 Ledger Merkle Tree

```python
# kernel/src/cyntra/trust/merkle.py

from hashlib import sha256
from dataclasses import dataclass

@dataclass
class MerkleProof:
    """Merkle inclusion proof for a single event."""
    leaf_hash: str
    siblings: list[str]
    path_bits: list[bool]  # Left (False) or Right (True)
    root: str

class EventMerkleTree:
    """Build Merkle tree from LedgerEvents at run completion."""

    ANCHORED_EVENTS = {
        "RUN_STARTED", "RUN_COMPLETED",
        "GATE_PASSED", "GATE_FAILED",
        "POLICY_VIOLATION", "CONTAINMENT_ACTION",
        "VERDICT",
    }

    def __init__(self, events: list[LedgerEvent]):
        self.leaves = [
            self._hash_event(e) for e in events
            if e.type.name in self.ANCHORED_EVENTS
        ]
        self.root = self._build_tree()

    def _hash_event(self, event: LedgerEvent) -> str:
        canonical = event.to_canonical_json()
        return "0x" + sha256(canonical.encode()).hexdigest()

    def _build_tree(self) -> str:
        if not self.leaves:
            return "0x" + "0" * 64
        # Standard Merkle tree construction
        ...

    def get_proof(self, event_index: int) -> MerkleProof:
        """Get inclusion proof for a specific event."""
        ...
```

### 4.4 Data Availability + Proof Bundle Storage

**Goal:** verifiers can retrieve the exact artifacts referenced by receipts without exposing raw telemetry onchain.

**Proof Bundle (content-addressed):**
- `manifest.json` (canonical)
- `security_policy.json`
- `ledger.jsonl` (anchored subset + event indices)
- `proof.json`
- `patch.diff`
- `artifacts/` (hash tree, optional binaries)
- `shield_alerts.jsonl` (optional)
- `run_metadata.json` (timing, provider, toolchain)

**RunReceipt commitments:**
- `bundle_hash` (sha256 or keccak256)
- `bundle_size_bytes`
- `bundle_uri` (s3://, gs://, ipfs://, ar://)
- `bundle_sig` (kernel signature over hash + uri)
- `availability_window_days`

**Storage policy:**
- Primary object store per tenant (S3/GCS/Azure Blob).
- Optional IPFS pinning for public runs.
- Access control via signed URLs or VC-gated API.
- Retention: 30 days default, 180+ days for quarantined runs.
- Tombstones keep `bundle_hash` + metadata even after deletion.

**Retrieval API:**
```
GET /api/trust/bundles/{bundle_hash}
-> 302 to signed URL (or direct stream)
```

### 4.5 Verifier Task Assignment + Liveness (Objective)

**State machine:**
```
OPEN -> CLAIMED -> SUBMITTED -> FINALIZED
   \-> EXPIRED (no claim) -> OPEN
   \-> EXPIRED (missed deadline) -> SLASHED/JAIL (objective)
```

**Objective liveness:** slashing only applies when a verifier explicitly claims a task and fails to submit before the onchain deadline. Unclaimed tasks are never slashable.

**Attestation payload:** `receipt_hash`, `verdict`, `proof_pointer`, `policy_hash`, `signature`.

**Objective slashing conditions:**
- Double-sign: same verifier signs conflicting verdicts for the same `receipt_id`.
- Invalid signature or malformed attestation.
- Missed deadline for a claimed task (onchain timestamp).

### 4.6 Solana Program Model (SVM)

**AegisRegistry**
- Accounts: `ReceiptAccount`, `AttestationAccount`, `PolicyAccount` (optional)
- Instructions:
  - `post_receipt(receipt_hash, policy_hash, bundle_ptr)`
  - `submit_attestation(receipt_id, verdict, proof_ptr, signature)`
  - `finalize_receipt(receipt_id, quorum)`

**AegisStaking**
- Accounts: `StakeAccount`, `BondAccount`, `JailAccount`
- Instructions:
  - `stake(amount)`, `begin_unbond(amount)`, `finalize_unbond()`
  - `slash_double_sign(verifier, proof)`
  - `jail_for_liveness(verifier, receipt_id)`

**AegisFeeMarket**
- Accounts: `TaskAccount`, `EscrowAccount`
- Instructions:
  - `create_task(receipt_id, bounty, quorum)`
  - `claim_task(receipt_id)`
  - `submit_attestation(receipt_id, attestation)`
  - `finalize_task(receipt_id)` (payouts)

**AegisLPIncentives (optional)**
- Accounts: `LPPosition`, `RewardsAccount`
- Instructions: `register_position`, `claim_rewards`

### 4.7 Oracle Safety + Pricing

**Rule:** never use DEX spot price for security-critical parameters.

- Use Pyth or Chainlink TWAP with freshness and deviation checks.
- If oracle is stale or missing, freeze stake minimums and dynamic bounties.
- Keep all price-derived parameters bounded by fixed min/max ranges.

### 4.8 Orca Integration (AEGIS/USDC)

- Create a canonical **AEGIS/USDC Whirlpool** on Orca.
- Treasury buybacks happen offchain initially (signed receipts), then onchain CPI.
- LP incentives can be offchain in v1, onchain in v2.
- Slippage limits and MEV guards are mandatory for onchain swaps.

---

## 5. Technology Assessment

### 5.1 Production-Ready (Phase 1)

| Technology | Maturity | Integration Effort | Cost |
|------------|----------|-------------------|------|
| **SPIFFE/SPIRE** | Production | 2 weeks | Free (self-hosted) |
| **Sigstore Rekor** | Production | 1 week | Free (public instance) |
| **in-toto** | CNCF Graduated | 2 weeks | Free |
| **TUF** | CNCF Graduated | 1 week | Free |
| **EAS** | Production | 2 weeks | Gas only (~$0.01/batch) |
| **Orca Whirlpools** | Production | 1-2 weeks | Pool creation + LP fees |

### 5.2 Emerging (Phase 2-3)

| Technology | Maturity | Integration Effort | Cost |
|------------|----------|-------------------|------|
| **Chainlink CCIP** | Production | 3-4 weeks | 0.063% fee + gas |
| **Chainlink Functions** | Production | 2-3 weeks | DON fees + gas |
| **Chainlink Automation** | Production | 1 week | LINK per upkeep |
| **TLSNotary** | Production | 3-4 weeks | Free |
| **Reclaim Protocol** | Production | 2-3 weeks | Per-proof fees |
| **Solana Attestation Service (SAS)** | Production | 2-3 weeks | RPC + credential ops |

### 5.3 Experimental (Phase 4+)

| Technology | Maturity | Integration Effort | Notes |
|------------|----------|-------------------|-------|
| **DECO** | Research | Unknown | Wait for production |
| **zkPass** | Beta | 4-6 weeks | Complex crypto setup |
| **Lit Protocol** | Production | 3-4 weeks | Good for key management |
| **EigenLayer AVS** | Evolving | 2-3 months | High capital requirements |
| **SCITT** | Draft | Monitor | IETF standardization ongoing |

### 5.4 Recommended Stack by Phase

```
Phase 1 (Foundation):     SPIFFE/SPIRE + Rekor + in-toto + TUF
Phase 2 (Public):         + EAS + Solana settlement MVP
Phase 3 (Federation):     + CCIP + Automation + Lit Protocol
Phase 4 (Privacy):        + TLSNotary/Reclaim + DECO (when ready)
```

---

## 6. Integration Points

### 6.1 Ledger → Trust Anchor

**Events Anchored (via Merkle tree):**
- RUN_STARTED, RUN_COMPLETED
- GATE_PASSED, GATE_FAILED
- POLICY_VIOLATION, CONTAINMENT_ACTION
- VERDICT

**Events NOT Anchored (too verbose):**
- TOOL_CALL, TOOL_RESULT (summarized)
- FILE_READ, FILE_WRITE (in artifacts hash)
- RESPONSE_CHUNK (ephemeral)

**Anchoring Triggers:**
| Trigger | Latency | Use Case |
|---------|---------|----------|
| Immediate | < 1 min | SECURITY_VIOLATION, CONTAINMENT_ACTION |
| Batch | 5 min | Normal run completions |
| Deferred | 1 hour | Optional metrics, coverage |

### 6.2 Verifier Quorum

```yaml
# .cyntra/config.yaml
verifier_quorum:
  enabled: true
  min_verifiers: 3
  threshold: 2        # 2-of-3 must agree
  selection: random   # Or: weighted, geographic
  timeout: 300s

  # Optional: Chainlink Functions DON
  chainlink_functions:
    enabled: false
    subscription_id: 123
    don_id: "fun-ethereum-mainnet-1"
```

### 6.3 Mission Control UI

**Trust Dashboard Components:**
- `<TrustBadge status="verified" />` - Green checkmark with hover details
- `<AttestationPanel run={run} />` - Links to Rekor, EAS
- `<AuditTimeline events={events} />` - Expandable with Merkle proofs

### 6.4 Multi-Cloud SPIFFE

```yaml
# Provider federation config
providers:
  local:
    spire_server: unix:///tmp/spire-agent/public/api.sock
    trust_bundle: /etc/cyntra/spire/bundle.pem

  e2b:
    spire_server: https://spire.e2b.dev
    federated: true
    attestation_type: aws_iid

  modal:
    spire_server: https://spire.modal.com
    federated: true
    attestation_type: gcp_iit
```

### 6.5 Solana Settlement Pipeline

**Flow:**
1. Kernel writes `RunReceipt` and proof bundle.
2. `AegisRegistry.post_receipt()` anchors receipt hash + bundle pointer.
3. `AegisFeeMarket.create_task()` opens a verification task with USDC bounty.
4. Verifiers claim and submit attestations.
5. Quorum finalizes receipt and triggers payouts.

### 6.6 Data Availability Service

**Responsibilities:**
- Store and serve proof bundles (`bundle_hash` -> signed URL).
- Enforce retention and access policy.
- Provide bundle metadata for verifier preflight checks.

**Minimum API:**
```
POST /api/trust/bundles     # upload or register bundle
GET  /api/trust/bundles/{bundle_hash}
```

### 6.7 Treasury + Orca Operations

**Initial approach (v1):**
- Offchain treasury bot executes buybacks and LP rewards.
- All swaps emit signed receipts anchored in the ledger.

**Later (v2):**
- Onchain CPI swaps into Orca Whirlpool with slippage guards.
- LP incentives moved onchain via position account reads.

---

## 7. Implementation Phases

### Phase 1: Foundation (Weeks 1-4)

| Task | Deliverable | Owner |
|------|-------------|-------|
| Deploy SPIRE server | Helm chart, trust domain | DevOps |
| Implement RekorRegistry | `cyntra.trust.rekor` module | Backend |
| Add in-toto wrapper | `cyntra.trust.intoto` module | Backend |
| Extend RunReceipt v2 | Updated `receipt.py` | Backend |
| CLI: `cyntra trust verify` | Verification command | Backend |

**Success Criteria:**
- [ ] Workcells have SPIFFE identities
- [ ] All runs uploaded to Rekor
- [ ] `cyntra trust verify <run_id>` works

### Phase 2: Public Attestations (Weeks 5-8)

| Task | Deliverable | Owner |
|------|-------------|-------|
| Register EAS schemas | Schema UIDs on Base | Smart Contracts |
| Implement EASRegistry | `cyntra.trust.eas` module | Backend |
| Batch attestation | Merkle tree batching | Backend |
| Mission Control integration | Trust badges, links | Frontend |

**Success Criteria:**
- [ ] Runs have EAS attestations
- [ ] Batch anchoring every 5 min
- [ ] UI shows verification status

### Phase 2b: Solana Settlement MVP (Weeks 6-10)

| Task | Deliverable | Owner |
|------|-------------|-------|
| Deploy AegisRegistry | Solana program + IDL | Smart Contracts |
| Deploy AegisStaking | Solana program + IDL | Smart Contracts |
| Deploy AegisFeeMarket | Solana program + IDL | Smart Contracts |
| Data availability service | Bundle API + storage | Backend |
| Kernel integration | Post receipts + tasks | Backend |
| Verifier runner | Claim + submit attestations | Backend |

**Success Criteria:**
- [ ] Receipt commitments visible on Solana
- [ ] Verifier tasks claimable with deadlines
- [ ] Quorum finalizes and pays out bounties

### Phase 2c: Liquidity + Pricing (Weeks 10-12)

| Task | Deliverable | Owner |
|------|-------------|-------|
| Create AEGIS SPL token | Mint + metadata | Smart Contracts |
| Seed Orca Whirlpool | AEGIS/USDC pool | DevOps |
| Treasury bot | Buyback + reward receipts | Backend |
| Oracle guardrails | TWAP checks + bounds | Backend |

**Success Criteria:**
- [ ] Pool live with minimum liquidity
- [ ] Buyback receipts anchored and auditable
- [ ] Oracle safety checks enforced

### Phase 3: Federation (Weeks 9-12)

| Task | Deliverable | Owner |
|------|-------------|-------|
| CCIP sender/receiver | Solidity contracts | Smart Contracts |
| Chainlink Automation | Upkeep for anchoring | Smart Contracts |
| E2B/Modal federation | SPIFFE trust bundles | DevOps |
| TUF repository | Policy distribution | DevOps |

**Success Criteria:**
- [ ] Cross-chain attestation sync works
- [ ] Automated periodic anchoring
- [ ] Federated workload identity

### Phase 4: Privacy (Weeks 13+)

| Task | Deliverable | Owner |
|------|-------------|-------|
| zkTLS evaluation | Research report | Research |
| TLSNotary integration | Prototype | Backend |
| Selective disclosure | ZK proof design | Research |

**Success Criteria:**
- [ ] API provenance proof POC
- [ ] Go/no-go decision on DECO

### Final Plan Outline

1. Finish offchain trust stack: SPIFFE + Rekor + in-toto + RunReceipt v2.
2. Define data availability contract and ship the proof bundle service.
3. Launch Solana settlement MVP: Registry + Staking + FeeMarket.
4. Stand up AEGIS/USDC Whirlpool and treasury buyback automation.
5. Add oracle guardrails and SAS-based verifier gating.
6. Expand to cross-chain federation (CCIP) and optional privacy proofs.

---

## 8. Key Decisions

### 8.1 Architecture Decisions (Pending)

| ID | Decision | Options | Recommendation |
|----|----------|---------|----------------|
| AD-1 | Primary blockchain | Base, Arbitrum, Optimism | **Base** (cost, throughput) |
| AD-2 | Transparency log | Rekor, custom Trillian | **Rekor** (mature, free) |
| AD-3 | Signing algorithm | Ed25519, secp256k1 | **Ed25519** (default), ECDSA for Ethereum |
| AD-4 | SPIFFE deployment | Self-hosted, managed | **Self-hosted SPIRE** |
| AD-5 | zkTLS approach | Reclaim, TLSNotary, custom | **Defer to Phase 4** |
| AD-6 | Settlement chain for verifier economy | Solana, EVM | **Solana** (fees, speed, SAS) |
| AD-7 | DEX liquidity venue | Orca, Raydium, Meteora | **Orca** (Whirlpool CLAMM) |
| AD-8 | Oracle source | Pyth, Chainlink, both | **Both** (TWAP + fallback) |

### 8.2 Security Decisions (Pending)

| ID | Decision | Options | Recommendation |
|----|----------|---------|----------------|
| SD-1 | Key management | HSM, KMS, software | **AWS KMS** (Phase 1), HSM (Phase 3+) |
| SD-2 | Revocation model | On-chain, off-chain | **Hybrid** (fast off-chain, eventual on-chain) |
| SD-3 | Verifier quorum | 2-of-3, 3-of-5 | **2-of-3** (cost/latency) |
| SD-4 | Trust bootstrapping | Pre-shared, TOFU | **Pre-shared** for enterprise |
| SD-5 | Data availability store | S3/GCS, IPFS/Arweave | **Hybrid** (object store + optional IPFS) |
| SD-6 | Verifier task assignment | Onchain claim, offchain claim | **Onchain claim** (objective liveness) |

### 8.3 Operational Decisions (Pending)

| ID | Decision | Options | Recommendation |
|----|----------|---------|----------------|
| OD-1 | Batch interval | 1/5/10 min | **5 min** (cost/latency balance) |
| OD-2 | Anchoring order | Rekor→EAS, EAS→Rekor | **Rekor first** (cheaper, faster) |
| OD-3 | Cost allocation | Flat rate, per-attestation | **Per-attestation with batching** |
| OD-4 | Buyback execution | Offchain bot, onchain CPI | **Offchain v1**, onchain v2 |
| OD-5 | LP incentives | Offchain tracking, onchain | **Offchain v1**, onchain v2 |

---

## 9. Aegis Swarm Marketplace

**Goal:** a unified marketplace where builders lease fab/toolchains, verifiers lease verification capacity, and incident responders exchange security findings securely.

### 9.1 Roles

- **Requester**: pays for builds or verification tasks.
- **Builder**: runs fab/toolchains and delivers artifacts.
- **Verifier**: attests to receipt validity and policy compliance.
- **Reporter**: submits security findings/incident bundles.
- **Responder**: consumes incident intel and provides remediation.

### 9.2 Onchain Objects (SVM)

**OfferAccount**
- `offer_id` (PDA)
- `owner` (wallet)
- `offer_type` (builder | verifier | responder)
- `capabilities_hash` (sha256 of offer details)
- `price_model` (fixed | per_minute | per_artifact)
- `min_stake` (AEGIS)
- `sla` (latency_seconds, max_runtime_seconds)
- `policy_hashes_allowed`
- `status` (active | paused | retired)

**TaskAccount (Execution Lease)**
- `task_id`, `offer_id`, `requester`
- `manifest_hash`, `policy_hash`, `bundle_requirements_hash`
- `deadline_ts`, `status`
- `escrow_mint` (USDC), `escrow_amount`
- `receipt_hash` (after completion)
- `verifier_quorum` (k-of-n)

**AttestationAccount**
- `receipt_id`, `verifier`, `verdict`
- `signature`, `proof_pointer`
- `timestamp`

**VerifierStakeAccount**
- `verifier`, `staked_amount`, `status`

**IncidentReportAccount**
- `incident_id`, `reporter`
- `ioc_hashes` (array of hashes)
- `severity`, `category`, `policy_hash`
- `bundle_hash`, `bundle_uri`
- `bounty` (USDC), `status`

### 9.3 Offchain Objects

- **ProofBundle**: signed package of receipt + artifacts + ledger roots.
- **IncidentBundle**: encrypted forensics package (logs, PCAPs, screenshots).
- **CapabilityProfile**: human-readable offer details (S3/IPFS, hash anchored).

### 9.4 Task State Machines

**Execution Lease**
```
OPEN -> CLAIMED -> RUNNING -> COMPLETED -> VERIFIED -> SETTLED
          \-> EXPIRED (missed deadline) -> CANCELLED
```

**Verifier Task**
```
OPEN -> CLAIMED -> ATTESTED -> FINALIZED
          \-> EXPIRED -> SLASHED/JAIL (objective)
```

**Incident Report**
```
REPORTED -> TRIAGED -> VERIFIED -> RESOLVED -> PAID
```

### 9.5 Builder Lease Flow

1. Builder registers `OfferAccount` with policy constraints and SLA.
2. Requester creates `TaskAccount` + escrow in USDC.
3. Builder claims and executes in Cyntra/Aegis.
4. Kernel writes RunReceipt + ProofBundle.
5. `AegisRegistry.post_receipt()` anchors receipt hash and bundle pointer.
6. Verifiers attest (`k-of-n`).
7. Task finalized, escrow releases to builder + verifiers.

### 9.6 Verifier Lease Flow

1. Verifier stakes AEGIS (AegisStaking).
2. Verifier posts Offer with capacity and price.
3. FeeMarket assigns/claims verification tasks.
4. Verifier submits attestation with proof pointer.
5. Quorum finalizes, payout released.

**Objective slashing**
- Double-sign on same `receipt_id`.
- Invalid signature / malformed attestation.
- Missed onchain deadline after claim.

### 9.7 Incident Sharing Flow (Secure Intel)

1. Reporter uploads encrypted IncidentBundle to DA store.
2. Onchain IncidentReport stores hashes + metadata + bounty.
3. Credentialed responders retrieve bundle via VC/SAS gating.
4. Verifiers attest classification.
5. Bounty paid to reporter; responders may receive additional rewards.

**Incident types**
- data exfil
- policy violation
- malicious patch
- supply-chain compromise
- model/agent jailbreak attempt

### 9.8 Encryption + Access Control

**Bundle encryption**
- Data key (symmetric) encrypts bundle.
- Data key encrypted per recipient (wallet or VC public key).
- Envelope stored with bundle metadata.

**Access policy**
- SAS credential or allowlist gates.
- Optional stake requirement to request access.
- Audit trail of decrypt grants.

### 9.9 Economics

- **USDC** for bounties, leases, and payouts.
- **AEGIS** for staking, governance, and slashing.
- **LP incentives** for AEGIS/USDC liquidity (Orca Whirlpool).

**Rewards split (default)**
- 70% builder
- 20% verifiers
- 10% treasury

### 9.10 API Surface (Offchain)

**Orderbook**
```
POST /api/market/offers
GET  /api/market/offers?type=builder
```

**Task lifecycle**
```
POST /api/market/tasks
POST /api/market/tasks/{id}/claim
POST /api/market/tasks/{id}/complete
```

**Incident intel**
```
POST /api/market/incidents
GET  /api/market/incidents/{id}
POST /api/market/incidents/{id}/verify
```

### 9.11 Required Guarantees

- Proof bundles are available for the retention window.
- Verifier tasks have objective deadlines.
- Receipts are anchored before payouts.
- Incident bundles are encrypted and access audited.

### 9.12 Anchor-Style Account Models (SVM)

```rust
// OfferAccount
struct OfferAccount {
  offer_id: Pubkey,
  owner: Pubkey,
  offer_type: u8, // 0=builder,1=verifier,2=responder
  capabilities_hash: [u8; 32],
  price_model: u8, // 0=fixed,1=per_minute,2=per_artifact
  price: u64, // USDC minor units
  min_stake: u64, // AEGIS minor units
  sla_latency_seconds: u64,
  max_runtime_seconds: u64,
  policy_hashes_allowed: Vec<[u8; 32]>,
  status: u8, // 0=active,1=paused,2=retired
}

// TaskAccount
struct TaskAccount {
  task_id: Pubkey,
  offer_id: Pubkey,
  requester: Pubkey,
  manifest_hash: [u8; 32],
  policy_hash: [u8; 32],
  bundle_requirements_hash: [u8; 32],
  deadline_ts: i64,
  status: u8, // 0=open,1=claimed,2=running,3=completed,4=verified,5=settled
  escrow_mint: Pubkey, // USDC
  escrow_amount: u64,
  receipt_hash: [u8; 32], // set on completion
  verifier_quorum: u8,
}

// AttestationAccount
struct AttestationAccount {
  receipt_id: Pubkey,
  verifier: Pubkey,
  verdict: u8, // 0=reject,1=approve
  signature: Vec<u8>,
  proof_pointer: String,
  timestamp: i64,
}

// VerifierStakeAccount
struct VerifierStakeAccount {
  verifier: Pubkey,
  staked_amount: u64,
  status: u8, // 0=active,1=jailed,2=unbonding
  unbond_end_ts: i64,
}

// IncidentReportAccount
struct IncidentReportAccount {
  incident_id: Pubkey,
  reporter: Pubkey,
  ioc_hashes: Vec<[u8; 32]>,
  severity: u8,
  category: u8,
  policy_hash: [u8; 32],
  bundle_hash: [u8; 32],
  bundle_uri: String,
  bounty: u64, // USDC
  status: u8, // 0=reported,1=triaged,2=verified,3=resolved,4=paid
}
```

### 9.13 Instruction Set (Minimal MVP)

**Offers**
- `offer_create(offer_type, price_model, price, sla, policy_hashes)`
- `offer_update(offer_id, status, price, sla)`
- `offer_retire(offer_id)`

**Tasks**
- `task_create(offer_id, manifest_hash, policy_hash, deadline, escrow)`
- `task_claim(task_id)`
- `task_complete(task_id, receipt_hash)`
- `task_finalize(task_id, quorum)`

**Attestations**
- `attest_submit(receipt_id, verdict, signature, proof_pointer)`
- `attest_revoke(receipt_id)` (optional, if fraud proven)

**Staking**
- `stake(amount)`
- `begin_unbond(amount)`
- `finalize_unbond()`
- `slash_double_sign(verifier, proof)`
- `jail_for_liveness(verifier, task_id)`

**Incidents**
- `incident_report(ioc_hashes, bundle_hash, bundle_uri, bounty)`
- `incident_verify(incident_id, verdict)`
- `incident_finalize(incident_id)`

### 9.14 Offchain API (Marketplace + Intel)

**Orderbook**
```
POST /api/market/offers
GET  /api/market/offers?type=builder
GET  /api/market/offers/{offer_id}
```

**Execution tasks**
```
POST /api/market/tasks
POST /api/market/tasks/{id}/claim
POST /api/market/tasks/{id}/complete
GET  /api/market/tasks/{id}
```

**Verifier queue**
```
GET  /api/market/verifier/tasks?status=open
POST /api/market/verifier/tasks/{id}/attest
```

**Incident intel**
```
POST /api/market/incidents
GET  /api/market/incidents/{id}
POST /api/market/incidents/{id}/verify
POST /api/market/incidents/{id}/decrypt-grant
```

### 9.15 Encryption Envelope Format (Incident Bundles)

```json
{
  "version": "1.0.0",
  "bundle_hash": "0x...",
  "cipher": "xchacha20poly1305",
  "nonce": "base64",
  "sealed_keys": [
    {
      "recipient": "wallet:solana:...pubkey",
      "alg": "x25519-xchacha20poly1305",
      "encrypted_key": "base64",
      "nonce": "base64",
      "ephemeral_pubkey": "base64"
    }
  ],
  "metadata": {
    "report_id": "incident-123",
    "policy_hash": "0x...",
    "created_at": "2026-01-12T00:00:00Z"
  }
}
```

### 9.16 Lease Taxonomy (What Can Be Rented)

**Agent lease**
- A named agent or swarm profile executes tasks under the requester policy.
- Settlement based on RunReceipt + gates + verifier quorum.

**Fab factory lease**
- Pipeline-as-a-service: inputs provided, outputs produced, quality enforced.
- Settlement based on artifact hash + gate thresholds.

**Verifier lease**
- Verification capacity offered as a service (attestation + policy compliance).
- Settlement based on objective attestation and SLA.

**Execution capacity lease**
- CPU/GPU minutes, sandbox time, or cleanroom environments.
- Settlement based on runtime usage + optional success bonus.

**Strategy lease (alpha)**
- Encoded exploration or optimization strategy (risk profile + toolchain prefs).
- Settlement based on outcomes and proof of execution.

### 9.17 Lease Contract (Offchain Canonical Object)

Lease contracts are offchain but hash-anchored. They bind economics to policy.

```
lease_id
lease_type (agent | factory | verifier | capacity | strategy)
offer_id (onchain OfferAccount)
requester_id (wallet or DID)
manifest_ref (hash or pointer)
policy_envelope (SecurityPolicy hash + overrides)
sla (max_runtime, latency, retries)
pricing (model, rate, success_bonus, caps)
settlement (trigger, escrow_mint, escrow_amount)
proof_requirements (receipt, bundle, attestations, claims)
dispute_policy (quorum, arbitration_window)
```

**Guarantees**
- Every lease has a verifiable policy envelope.
- Every settlement rule references objective signals.
- Every dispute path ends at a signed quorum.

### 9.18 Settlement Triggers (Objective First)

**Primary triggers**
- artifact hash match (exact deliverable)
- gate pass threshold (quality)
- verifier quorum signature (policy compliance)

**Optional triggers**
- buyer acceptance (low-trust venue only)
- time-based completion (capacity leases)

**Refund / penalty triggers**
- policy violation event + containment action
- missed deadline after claim
- double-sign attestation (slashing path)

### 9.19 Pricing Models (Market-Maker Friendly)

- **Fixed per job**: stable, easy to quote.
- **Per-minute**: compute capacity or sandbox rental.
- **Per-artifact**: factories producing batches.
- **Success bonus**: base fee + upside when gates pass.
- **Subscription**: retainer for priority access and throughput.
- **Auction**: high-rep verifiers and scarce pipelines.

**Market maker quoting**
- Listing includes bid/ask pricing for raw vs verified assets.
- Spread funds pipeline refinement and verification costs.

### 9.20 Trust Tiers (Venues)

**Bronze**
- Minimal staking.
- Buyer acceptance allowed.

**Silver**
- Gate pass required.
- Signed receipts required.

**Gold**
- Quorum of independent verifiers.
- Escrow strict, slashing enabled.

**Black**
- Strong identity (DID/VC).
- Cleanroom execution only.
- Restricted toolchains and egress.

Each tier enforces a minimum policy envelope and audit depth.

### 9.21 Realm Funds and Strategy Leasing

**Realm Fund**
- Portfolio of pipelines, agents, and strategies.
- PnL from leasing, asset production, and market making.

**Strategy listing**
- `strategy_id`, risk profile, objective function, toolchain preferences.
- Bound to Aegis policy constraints and verifier requirements.

**Alpha leasing**
- Requesters rent a strategy for a defined budget and timeframe.
- Results are auditable via receipts and gate outputs.

### 9.22 Economic Sinks (Avoid Inflation)

- Compute credits burned on execution.
- Listing fees scaled by tier.
- Verification fees burned or redistributed.
- Insurance pools with lockups.
- Realm expansion costs and seasonal entry fees.

### 9.23 In-World Presentation (Optional but Sticky)

- Factory kiosks expose listings and live job status.
- Trading desks visualize market maker inventory and spreads.
- Gate dashboards show pass/fail in-world (visual QA as neon signals).

### 9.24 MVP Rollout Plan (Lease Economy)

**Phase L0: Listings + Escrow**
- Offer listings (factory + agent).
- Task creation + escrow + RunReceipt delivery.

**Phase L1: Verified Settlement**
- Gate-based settlement + verifier quorum.
- Attestation registry anchoring.

**Phase L2: Capacity and Verifier Leasing**
- Capacity leases with SLA + usage metering.
- Verifier offers and automated assignment.

**Phase L3: Strategy Leasing + Market Makers**
- Strategy listings + outcome-based pricing.
- Bid/ask quoting for raw vs verified assets.

**Phase L4: Realm Funds**
- Portfolio dashboards and capital allocation.
- Tiered venues and compliance constraints.

### 9.25 Open Questions for Iteration

- Minimum objective evidence for disputes across venues.
- Best unit of pricing for strategy leasing (success vs usage).
- How to score reputation across heterogeneous services.
- Whether to keep certain listings offchain until maturity.

---

## Appendix

### A. Existing Codebase Assets

| Component | Location | Status |
|-----------|----------|--------|
| Aegis Engine | `kernel/src/cyntra/aegis/engine.py` | Implemented (4 guards) |
| Ledger Events | `kernel/src/cyntra/ledger/events.py` | 34 event types |
| RunReceipt | `kernel/src/cyntra/membrane/receipt.py` | v1, needs extension |
| SecurityPolicy | `kernel/src/cyntra/manifests/schema.py` | In manifests |
| Proof Schema | `kernel/schemas/proof.schema.json` | Validated |

### B. New Modules to Create

```
kernel/src/cyntra/trust/
  __init__.py
  registry.py        # AttestationRegistry interface
  rekor.py           # Sigstore Rekor client
  eas.py             # Ethereum Attestation Service client
  merkle.py          # Event Merkle tree
  intoto.py          # in-toto statement wrapper
  spiffe.py          # SPIFFE identity integration
  tuf.py             # TUF policy client
```

### C. Smart Contracts to Deploy

```
contracts/
  CyntraSchemas.sol      # EAS schema registration
  CyntraCCIPSender.sol   # Cross-chain sender
  CyntraCCIPReceiver.sol # Cross-chain receiver
  CyntraUpkeep.sol       # Chainlink Automation
  CyntraVerifier.sol     # Optional: Chainlink Functions consumer
```

### D. Solana Programs to Deploy

```
infra/solana/programs/
  aegis_registry/        # RunReceipt commitments + attestations
  aegis_staking/         # Stake/unbond/slash/jail
  aegis_fee_market/      # Tasks + payouts
  aegis_lp_incentives/   # Optional LP rewards
```

### E. External Documentation

- [Chainlink CCIP](https://docs.chain.link/ccip)
- [Chainlink Functions](https://docs.chain.link/chainlink-functions)
- [Chainlink Automation](https://docs.chain.link/chainlink-automation)
- [DECO](https://www.deco.works/)
- [Sigstore Rekor](https://docs.sigstore.dev/logging/overview/)
- [SCITT (IETF)](https://datatracker.ietf.org/group/scitt/about/)
- [in-toto](https://in-toto.io/)
- [EAS](https://attest.org/)
- [OpenAttestation](https://openattestation.com/)
- [SPIFFE/SPIRE](https://spiffe.io/docs/latest/spiffe-about/overview/)
- [TUF](https://theupdateframework.io/)
- [TLSNotary](https://tlsnotary.org/)
- [zkPass](https://docs.zkpass.org/)
- [Reclaim Protocol](https://docs.reclaimprotocol.org/)
- [Lit Protocol](https://developer.litprotocol.com/)
- [EigenLayer AVS](https://docs.eigenlayer.xyz/)
- [Orca Whirlpools](https://dev.orca.so/)
- [Solana Attestation Service](https://solana.com/news/solana-attestation-service)
- [Pyth Price Feeds](https://docs.pyth.network/)
- [Chainlink Data Feeds (Solana)](https://docs.chain.link/data-feeds/solana)

---

## Changelog

| Version | Date | Changes |
|---------|------|---------|
| 1.5.0-draft | 2026-01-12 | Expanded marketplace spec with leasing taxonomy, trust tiers, strategy leasing, and MVP plan |
| 1.4.0-draft | 2026-01-12 | Added Anchor-style account models, instruction set, and encryption envelope |
| 1.3.0-draft | 2026-01-12 | Added Aegis Swarm Marketplace spec |
| 1.2.0-draft | 2026-01-12 | Added Solana settlement, data availability, and Orca liquidity plan |
| 1.1.0-draft | 2026-01-12 | Added Section 3: Implementation Language Architecture (Rust + PyO3 decision) |
| 1.0.0-draft | 2026-01-12 | Initial research synthesis |

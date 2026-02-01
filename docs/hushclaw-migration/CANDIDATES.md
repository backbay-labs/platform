# CANDIDATES.md - Security-Relevant Code Candidates

## Summary

Total candidates identified: **48 modules/packages** across 3 languages.

---

## Rust Crates (crates/)

### 1. aegis-daemon
**Path:** `crates/aegis-daemon/`
**Description:** Main security daemon with policy enforcement, guards, attestation, and telemetry.
**Why Relevant:** Core runtime security enforcement for agent execution.
**Entrypoints:** `src/main.rs`, `src/lib.rs`
**Modules:**
- `guards/` - Policy enforcement (forbidden_path, egress_allowlist, mcp_tool, secret_leak, patch_integrity)
- `attestation.rs` - System/TPM attestation
- `policy.rs` - Policy evaluation
- `run_policy.rs` - Per-run policy
- `enforcement.rs` - Enforcement actions
- `ledger.rs` - Audit ledger
- `telemetry/` - cgroup, auditd integration
- `tripwire.rs` - Honeytoken detection
- `incident.rs` - Incident handling
- `consensus.rs` - Multi-node consensus
- `witness.rs` - Witness protocol
- `satellite.rs` - Satellite orchestration
- `proxy.rs` - Network proxy

**LOC:** ~3,500
**Dependencies:** tokio, reqwest, serde, sha2, chrono, uuid, tracing

---

### 2. aegis-shell
**Path:** `crates/aegis-shell/`
**Description:** Secure execution environments for AI agents with IRM (Inline Reference Monitors).
**Why Relevant:** Runtime sandboxing and policy interception.
**Entrypoints:** `src/main.rs`, `src/lib.rs`
**Modules:**
- `runner/` - WasmRunner, MicroVmRunner, LocalRunner
- `irm/` - Inline Reference Monitors (fs, net, exec)
- `adapter/` - Agent adapters (Claude, Codex)
- `proxy/` - Network proxy (standalone, daemon modes)
- `workspace/` - Workspace isolation
- `config.rs` - Policy configuration
- `report.rs` - Execution reports

**LOC:** ~2,800
**Dependencies:** tokio, wasmtime (optional), serde

---

### 3. aegis-proxy-core
**Path:** `crates/aegis-proxy-core/`
**Description:** Shared proxy utilities for network enforcement.
**Why Relevant:** DNS interception, SNI extraction, domain matching.
**Entrypoints:** `src/lib.rs`
**Modules:**
- `dns.rs` - DNS query parsing, NXDOMAIN generation
- `sni.rs` - TLS SNI extraction
- `policy.rs` - Domain/IP matching
- `log.rs` - Connection logging

**LOC:** ~600
**Dependencies:** minimal (serde, tokio)

---

### 4. cyntra-trust
**Path:** `crates/cyntra-trust/`
**Description:** Core cryptographic primitives for attestation system.
**Why Relevant:** Signing, hashing, Merkle trees, receipts, multi-chain attestation.
**Entrypoints:** `src/lib.rs`
**Modules:**
- `signing.rs` - Ed25519 keypair, signature
- `hashing.rs` - SHA-256, Keccak-256
- `merkle.rs` - Merkle tree construction
- `ct_merkle.rs` - Certificate Transparency Merkle
- `receipt.rs` - RunReceipt, SignedRunReceipt
- `attestation.rs` - AttestationRef, RekorRef, EasRef, SolanaRef
- `canonical_json.rs` - Deterministic JSON serialization
- `rekor.rs` (feature: client) - Rekor transparency log

**LOC:** ~1,800
**Dependencies:** ed25519-dalek, sha2, tiny-keccak, serde

---

### 5. cyntra-trust-wasm
**Path:** `crates/cyntra-trust-wasm/`
**Description:** WASM compilation of cyntra-trust for browser verification.
**Why Relevant:** Enables trustless client-side verification.
**Entrypoints:** `src/lib.rs`
**LOC:** ~400
**Dependencies:** wasm-bindgen, cyntra-trust

---

### 6. aegisnet
**Path:** `crates/aegisnet/`
**Description:** Verification market protocol (Plane B).
**Why Relevant:** Distributed verification, checkpointing, witness network.
**Entrypoints:** `src/bin/aegisctl.rs`, `src/bin/verifier.rs`, `src/bin/witness.rs`
**Modules:**
- `trust.rs` - Trust primitives
- `checkpoint.rs` - State checkpointing
- `spine.rs` - Coordination layer
- `kernel_loader.rs` - Kernel loading

**LOC:** ~1,200
**Dependencies:** tokio, nats

---

### 7. workcell-os
**Path:** `crates/workcell-os/`
**Description:** Isolated sandbox OS for agent execution.
**Why Relevant:** Deep sandboxing, frame streaming, telemetry bridge.
**Entrypoints:** `src/main.rs`, `src/lib.rs`
**Modules:**
- `guard.rs` - Guard enforcement
- `protocol.rs` - Sandbox protocol
- `aegis_emitter.rs` - Aegis event emission
- `telemetry_bridge.rs` - Telemetry forwarding
- `frame_streamer.rs` - Video streaming
- `config.rs` - Sandbox config

**LOC:** ~1,500
**Dependencies:** tokio, serde

---

### 8. aegis-kernel-loader
**Path:** `crates/aegis-kernel-loader/`
**Description:** Kernel loading for sandboxes.
**Why Relevant:** Secure kernel initialization.
**LOC:** ~300

---

### 9. aegis-microvm-supervisor
**Path:** `crates/aegis-microvm-supervisor/`
**Description:** MicroVM supervision.
**Why Relevant:** VM-level isolation.
**LOC:** ~500

---

### 10. aegis-agent
**Path:** `crates/aegis-agent/`
**Description:** Aegis agent runtime.
**Why Relevant:** Agent-side security integration.
**LOC:** ~400

---

## Python Modules (kernel/src/cyntra/trust/)

### 11. aegis/
**Path:** `kernel/src/cyntra/trust/aegis/`
**Description:** Aegis security system (Python implementation).
**Why Relevant:** Guard evaluation, detection engine, state management.
**Files:**
- `engine.py` - Main engine
- `guards/base.py` - Guard interface
- `guards/mcp_tool_guard.py` - MCP tool filtering
- `guards/secret_leak_guard.py` - Secret detection
- `guards/forbidden_path_guard.py` - Path blocking
- `guards/egress_guard.py` - Egress control
- `detections.py` - Detection rules
- `schemas.py` - Schema definitions
- `state.py` - Run state management
- `client.py` - Aegis daemon client

**LOC:** ~1,200

---

### 12. primitives/
**Path:** `kernel/src/cyntra/trust/primitives/`
**Description:** Core cryptographic primitives (Python).
**Why Relevant:** Merkle, envelope encryption, verifier, bundle.
**Files:**
- `merkle.py` - MerkleTree, EventMerkleTree
- `envelope.py` - Encryption envelope (X25519, AES-256-GCM)
- `verifier.py` - Signature verification
- `bundle.py` - ProofBundleManifest
- `availability.py` - Data availability store
- `pipeline.py` - Artifact finalization
- `canonical_json.py` - Deterministic JSON
- `registry.py` - AttestationRegistry
- `spiffe.py` - SPIFFE identity
- `defense_pack.py` - Defense pack

**LOC:** ~1,500

---

### 13. attestation/
**Path:** `kernel/src/cyntra/trust/attestation/`
**Description:** Multi-chain attestation.
**Why Relevant:** Rekor, EAS integration.
**Files:**
- `rekor.py` - Rekor transparency log
- `eas.py` - Ethereum Attestation Service
- `pipeline.py` - Attestation pipeline
- `schemas.py` - Attestation schemas

**LOC:** ~800

---

### 14. shields/
**Path:** `kernel/src/cyntra/trust/shields/`
**Description:** Security shields with exporters.
**Why Relevant:** Runtime monitoring, alert export.
**Files:**
- `base.py` - Shield interface
- `manager.py` - Shield orchestration
- `registry.py` - Shield registry
- `aegis_shield.py` - Aegis integration
- `file_exporter.py` - File export
- `webhook_exporter.py` - Webhook export
- `otel_exporter.py` - OpenTelemetry export
- `models.py` - Alert models
- `defaults.py` - Default shields
- `ingest/file_alert_ingest.py` - Alert ingestion

**LOC:** ~900

---

### 15. protocol/
**Path:** `kernel/src/cyntra/trust/protocol/`
**Description:** Verification market task protocol.
**Why Relevant:** Task verification, challenges, QC.
**Files:**
- `task_protocol.py` - Task submission/verification
- `challenges.py` - Challenge protocol
- `work_products.py` - Work product validation
- `qc.py` - Quality control
- `cli.py` - Protocol CLI

**LOC:** ~1,100

---

### 16. governance/
**Path:** `kernel/src/cyntra/trust/governance/`
**Description:** Governance and audit.
**Why Relevant:** Audit trails, incident handling.
**Files:**
- `audit.py` - Audit logging
- `config.py` - Governance config
- `incidents.py` - Incident management

**LOC:** ~600

---

### 17. underwriting/
**Path:** `kernel/src/cyntra/trust/underwriting/`
**Description:** Risk underwriting.
**Why Relevant:** Collateral, tranches, risk products.
**Files:**
- `collateral.py` - Collateral management
- `products.py` - Risk products
- `tranches.py` - Tranche structure

**LOC:** ~700

---

### 18. economics/
**Path:** `kernel/src/cyntra/trust/economics/`
**Description:** Economic primitives.
**Why Relevant:** Loss curves, pricing models.
**Files:**
- `loss_curves.py` - Loss estimation
- `pricing.py` - Risk pricing

**LOC:** ~400

---

### 19. settlement/
**Path:** `kernel/src/cyntra/trust/settlement/`
**Description:** Settlement layer.
**Why Relevant:** Solana settlement, court, treasury.
**Files:**
- `solana.py` - Solana integration
- `court.py` - Dispute resolution
- `treasury.py` - Treasury management
- `anchor_client.py` - Anchor program client
- `oracle.py` - Price oracles
- `orca.py` - Orca DEX
- `sas.py` - Simple Attestation Service
- `tasks.py` - Settlement tasks

**LOC:** ~1,000

---

### 20. availability/
**Path:** `kernel/src/cyntra/trust/availability/`
**Description:** Data availability layer.
**Why Relevant:** Bundle availability checks.
**Files:**
- `checker.py` - Availability checker
- `obligation.py` - DA obligations

**LOC:** ~400

---

### 21. ledger/
**Path:** `kernel/src/cyntra/trust/ledger/`
**Description:** Audit ledger.
**Why Relevant:** Event logging, tamper-evident storage.
**Files:**
- `writer.py` - Ledger writer
- `events.py` - Ledger events

**LOC:** ~500

---

### 22. membrane/
**Path:** `kernel/src/cyntra/trust/membrane/`
**Description:** Boundary protection.
**Why Relevant:** Receipt handling, membrane client.
**Files:**
- `receipt.py` - Receipt generation
- `client.py` - Membrane service client
- `config.py` - Config

**LOC:** ~400

---

### 23. network/
**Path:** `kernel/src/cyntra/trust/network/`
**Description:** P2P network protocols.
**Why Relevant:** Gossip, libp2p, node discovery.
**Files:**
- `gossip.py` - Gossip protocol
- `node.py` - Network node
- `libp2p_host.py` - libp2p integration
- `schemas.py` - Network schemas
- `protocols/trails.py` - Trail sync
- `store/peers.py` - Peer store
- `store/trails.py` - Trail store

**LOC:** ~800

---

### 24. federation/
**Path:** `kernel/src/cyntra/trust/federation/`
**Description:** Multi-party trust federation.
**Why Relevant:** Cross-chain anchors, CCIP.
**Files:**
- `anchors.py` - Trust anchors
- `ccip.py` - CCIP integration

**LOC:** ~400

---

### 25. spine/
**Path:** `kernel/src/cyntra/trust/spine/`
**Description:** Spine coordination layer.
**Why Relevant:** Gateway, capabilities, rate limiting.
**Files:**
- `crypto.py` - Crypto utilities
- `capabilities.py` - Capability tokens
- `framing.py` - Message framing
- `ratelimit.py` - Rate limiting
- `dedupe.py` - Deduplication
- `audit.py` - Audit logging
- `schemas.py` - Spine schemas
- `gateway/` - Multi-transport gateway
- `store/` - Envelope storage
- `reticulum/` - Reticulum mesh

**LOC:** ~1,400

---

## TypeScript Packages

### 26. @cyntra/verify
**Path:** `packages/verify/`
**Description:** Browser-side WASM verification.
**Why Relevant:** Trustless client verification of receipts.
**Exports:**
- `verifyReceipt()` - Verify signed receipt
- `verifyMerkleProof()` - Merkle proof verification
- `sha256()`, `keccak256()` - Hash functions
- `verifySignature()` - Ed25519 verification
- `fetchAndVerifyChain()` - Multi-chain attestation fetch

**Dependencies:** @solana/web3.js, viem
**LOC:** ~700

---

### 27. @glia/membrane
**Path:** `packages/membrane/`
**Description:** Web3 integration layer.
**Why Relevant:** IPFS upload, EAS attestation, SIWE auth.
**Exports:**
- `uploadFile()`, `uploadDirectory()` - IPFS via w3up
- `createAttestation()`, `verifyAttestation()` - EAS
- `signMessage()`, `verifySignedMessage()` - Wallet signing
- `canonicalize()`, `hashObject()` - Canonical hashing

**Dependencies:** @ethereum-attestation-service/eas-sdk, @web3-storage/w3up-client, viem, siwe, ethers
**LOC:** ~1,200

---

### 28. bb-ui/speakeasy
**Path:** `packages/bb-ui/src/speakeasy/`
**Description:** Gesture-based authentication ritual.
**Why Relevant:** Auth gating, capability tokens, panic gesture.
**Exports:**
- `SpeakeasyAuth` - Auth service
- `fingerprintGestureSequence()` - Gesture fingerprinting
- `createCapabilityToken()`, `verifyCapabilityToken()` - Capability tokens
- `createEncryptedSpeakeasyStorage()` - AES-256-GCM encrypted storage
- `DoormanStateMachine` - Auth state machine
- `isPanicGesture()` - Panic detection

**LOC:** ~2,000

---

## Policy & Configuration

### 29. .aegis/default-policy.yaml
**Path:** `.aegis/default-policy.yaml`
**Description:** Default security policy for agent execution.
**Why Relevant:** Reference policy with egress, filesystem, execution rules.
**Content:** ~190 lines defining allowlists, denylists, limits

---

### 30. Quality Gates
**Path:** `kernel/src/cyntra/core/gates/`
**Description:** Quality gate infrastructure.
**Why Relevant:** Code verification gates.
**Files:**
- `registry.py` - Gate registry
- `preflight.py` - Preflight checks
- `canary.py` - Canary tests
- `integration.py` - Integration tests
- `results.py` - Gate results

**LOC:** ~600

---

## Desktop Integration

### 31. Tauri Aegis Module
**Path:** `apps/origin/client/desktop/src-tauri/src/aegis/`
**Description:** Desktop app Aegis integration.
**Why Relevant:** Local security enforcement, permission UI.
**Files:**
- `mod.rs` - Module root
- `shell.rs` - Shell integration
- `permissions.rs` - Permission management
- `config.rs` - Config management
- `verifier.rs` - Local verification
- `local.rs` - Local enforcement
- `types.rs` - Type definitions

**LOC:** ~800

---

### 32. Workcell OS Verification
**Path:** `apps/origin/client/desktop/src-tauri/src/workcell_os/`
**Description:** Workcell verification in desktop.
**Why Relevant:** Desktop-side workcell security.
**Files:**
- `verify.rs` - Verification logic
- `types.rs` - Type definitions

**LOC:** ~400

---

## Benchmarks & Test Corpora

### 33. aegis-net-v1 benchmark
**Path:** `benchmarks/aegis-net-v1/`
**Description:** V1 benchmark corpus generation.
**Why Relevant:** Reference corpus for verification testing.

---

### 34. aegis-net-v2 benchmark
**Path:** `kernel/benchmarks/aegis-net-v2/`
**Description:** V2 benchmark with data pipeline, ML, contract audit.
**Why Relevant:** Comprehensive verification benchmarks.

---

## Summary Statistics

| Category | Modules | Est. LOC |
|----------|---------|----------|
| Rust Security Crates | 10 | ~12,500 |
| Python Trust Layer | 15 | ~11,100 |
| TypeScript Packages | 3 | ~3,900 |
| Config/Policy | 2 | ~800 |
| Desktop Integration | 2 | ~1,200 |
| **Total** | **32** | **~29,500** |

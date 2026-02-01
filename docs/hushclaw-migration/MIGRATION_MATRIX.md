# MIGRATION_MATRIX.md - Migration Classification

## Classification Key

| Decision | Meaning |
|----------|---------|
| **MIGRATE AS-IS** | Cleanly portable, minimal changes |
| **MIGRATE WITH REFACTOR** | Portable after extracting Glia-specific logic |
| **REWRITE IN HUSHCLAW** | Concept valuable, implementation too coupled |
| **DO NOT MIGRATE** | Too coupled, proprietary, or out of scope |

## Effort Key

| Effort | Meaning |
|--------|---------|
| S | 1-2 days |
| M | 3-5 days |
| L | 1-2 weeks |
| XL | 2-4 weeks |

---

## Rust Crates

| Module | Decision | Effort | Security Value | Rationale |
|--------|----------|--------|----------------|-----------|
| **cyntra-trust** | MIGRATE AS-IS | S | HIGH | Pure crypto primitives with zero Glia deps. Perfect OSS candidate. |
| **cyntra-trust-wasm** | MIGRATE AS-IS | S | HIGH | WASM wrapper for cyntra-trust. Rename to hush-wasm. |
| **aegis-proxy-core** | MIGRATE AS-IS | S | HIGH | Clean proxy utilities (DNS, SNI, policy matching). No Glia deps. |
| **aegis-shell** | MIGRATE WITH REFACTOR | M | HIGH | Core IRM/runner logic excellent. Remove Claude/Codex adapter specifics. |
| **aegis-daemon guards/** | MIGRATE AS-IS | M | HIGH | Guard implementations (forbidden_path, egress, secret_leak, patch) are generic. |
| **aegis-daemon attestation** | MIGRATE WITH REFACTOR | M | MEDIUM | TPM/NixOS attestation useful but has Linux-specific paths. |
| **aegis-daemon ledger** | MIGRATE WITH REFACTOR | S | MEDIUM | Audit ledger concept good. Abstract storage backend. |
| **aegis-daemon policy** | MIGRATE AS-IS | S | HIGH | Policy evaluation is generic YAML-based. |
| **aegis-daemon telemetry** | MIGRATE WITH REFACTOR | M | MEDIUM | cgroup/auditd integration Linux-specific. Abstract interfaces. |
| **aegis-daemon consensus** | DO NOT MIGRATE | - | LOW | Multi-node consensus too coupled to Cyntra's distributed model. |
| **aegis-daemon satellite** | DO NOT MIGRATE | - | LOW | Satellite orchestration Glia-specific. |
| **workcell-os** | REWRITE IN HUSHCLAW | L | MEDIUM | Good concepts but tightly coupled to Glia infra. Rewrite sandbox spec. |
| **aegisnet** | DO NOT MIGRATE | - | LOW | Verification market protocol is Aegis Net specific. |
| **aegis-kernel-loader** | DO NOT MIGRATE | - | LOW | Too infrastructure-specific. |
| **aegis-microvm-supervisor** | DO NOT MIGRATE | - | LOW | VM supervision too specialized. |

---

## Python Trust Layer

| Module | Decision | Effort | Security Value | Rationale |
|--------|----------|--------|----------------|-----------|
| **aegis/guards/** | MIGRATE AS-IS | S | HIGH | Guard implementations are generic and well-tested. |
| **aegis/engine.py** | MIGRATE WITH REFACTOR | S | HIGH | Engine orchestration. Remove Cyntra state deps. |
| **aegis/detections.py** | MIGRATE AS-IS | S | HIGH | Detection rules are generic pattern matching. |
| **primitives/merkle.py** | MIGRATE AS-IS | S | HIGH | Pure Merkle tree implementation. |
| **primitives/envelope.py** | MIGRATE AS-IS | S | HIGH | X25519/AES envelope encryption. Clean crypto. |
| **primitives/verifier.py** | MIGRATE AS-IS | S | HIGH | Signature verification. |
| **primitives/canonical_json.py** | MIGRATE AS-IS | S | HIGH | Deterministic JSON. Essential for signing. |
| **primitives/bundle.py** | MIGRATE WITH REFACTOR | S | MEDIUM | Bundle manifest. Abstract storage. |
| **attestation/rekor.py** | MIGRATE AS-IS | S | HIGH | Rekor client is standard Sigstore integration. |
| **attestation/eas.py** | MIGRATE AS-IS | S | HIGH | EAS client is standard Ethereum integration. |
| **shields/** | MIGRATE WITH REFACTOR | M | MEDIUM | Shield framework good. Remove Glia exporters, keep interfaces. |
| **ledger/** | MIGRATE WITH REFACTOR | S | MEDIUM | Audit ledger. Abstract storage backend. |
| **governance/** | MIGRATE WITH REFACTOR | M | MEDIUM | Audit/incident concepts. Remove Cyntra-specific config. |
| **protocol/** | DO NOT MIGRATE | - | LOW | Task protocol too Aegis Net specific. |
| **underwriting/** | DO NOT MIGRATE | - | LOW | Risk underwriting too Aegis Net specific. |
| **economics/** | DO NOT MIGRATE | - | LOW | Loss curves too Aegis Net specific. |
| **settlement/** | DO NOT MIGRATE | - | LOW | Solana settlement too Glia-specific. |
| **network/** | DO NOT MIGRATE | - | LOW | P2P gossip too infrastructure-specific. |
| **federation/** | DO NOT MIGRATE | - | LOW | Cross-chain federation too protocol-specific. |
| **spine/** | DO NOT MIGRATE | - | LOW | Coordination layer too Glia-specific. |
| **availability/** | DO NOT MIGRATE | - | LOW | DA layer too protocol-specific. |
| **membrane/** | MIGRATE WITH REFACTOR | M | MEDIUM | Receipt handling useful. Remove Cyntra service deps. |

---

## TypeScript Packages

| Module | Decision | Effort | Security Value | Rationale |
|--------|----------|--------|----------------|-----------|
| **@cyntra/verify** | MIGRATE AS-IS | S | HIGH | Pure WASM verification. Rename to @hushclaw/verify. |
| **@glia/membrane** | MIGRATE WITH REFACTOR | M | MEDIUM | IPFS/EAS/SIWE useful. Remove Glia-specific schemas. |
| **bb-ui/speakeasy** | DO NOT MIGRATE | - | LOW | Too UI-specific, depends on bb-ui. Gesture auth concept could inspire. |

---

## Configuration

| Module | Decision | Effort | Security Value | Rationale |
|--------|----------|--------|----------------|-----------|
| **default-policy.yaml** | MIGRATE AS-IS | S | HIGH | Reference policy is excellent template. |
| **policy schema** | MIGRATE AS-IS | S | HIGH | YAML policy schema is generic. |

---

## Desktop Integration

| Module | Decision | Effort | Security Value | Rationale |
|--------|----------|--------|----------------|-----------|
| **Tauri aegis/** | REWRITE IN HUSHCLAW | L | MEDIUM | Concepts good but coupled to Origin desktop. |
| **workcell_os verify** | MIGRATE WITH REFACTOR | S | MEDIUM | Verification logic portable. |

---

## Migration Summary

### Phase 1: Core Engine (MVP)
**MIGRATE AS-IS:**
- cyntra-trust → hush-core (Rust)
- cyntra-trust-wasm → hush-wasm (Rust)
- aegis-proxy-core → hushclaw-proxy (Rust)
- aegis/guards/* → hushclaw guards (Python + Rust)
- primitives/merkle,envelope,verifier,canonical_json → hush primitives (Python)
- attestation/rekor,eas → hush attestation (Python)
- @cyntra/verify → @hushclaw/verify (TypeScript)
- default-policy.yaml → hushclaw policy template

**Estimated Effort:** 2-3 weeks

### Phase 2: Runtime
**MIGRATE WITH REFACTOR:**
- aegis-shell → hushclaw runtime (Rust)
- aegis-daemon guards,policy → hushd enforcement (Rust)
- aegis/engine → hush engine (Python)
- shields framework → hush shields (Python)
- @glia/membrane → @hushclaw/membrane (TypeScript)

**Estimated Effort:** 3-4 weeks

### Phase 3: Full Stack
**REWRITE IN HUSHCLAW:**
- Sandbox specification (inspired by workcell-os)
- Desktop integration SDK

**Estimated Effort:** 4-6 weeks

---

## Dependency Analysis

### External Dependencies to Keep

**Rust:**
- ed25519-dalek (signing)
- sha2, tiny-keccak (hashing)
- serde, serde_json (serialization)
- tokio (async runtime)
- wasmtime (optional: WASM sandbox)
- wasm-bindgen (WASM bindings)
- tracing (logging)

**Python:**
- pynacl (crypto)
- httpx (HTTP client)
- pydantic (validation)
- structlog (logging)

**TypeScript:**
- viem (Ethereum)
- @solana/web3.js (Solana)
- @ethereum-attestation-service/eas-sdk (EAS)

### Dependencies to Remove (Glia-specific)
- Cyntra kernel imports
- Origin desktop imports
- Backbay/BayChat imports
- Beads work graph
- Sleeptime/dynamics
- AI behavior crates

---

## License Considerations

**Clean to OSS (MIT/Apache-2.0):**
- All crypto primitives (original code)
- Guard implementations (original code)
- Policy engine (original code)
- Attestation clients (standard integrations)

**Needs Review:**
- TPM attestation code (may reference Intel docs)
- WASM bindings (wasm-bindgen Apache-2.0)

**Third-Party Licenses:**
- ed25519-dalek: MIT/Apache-2.0
- sha2: MIT/Apache-2.0
- tiny-keccak: MIT
- pynacl: Apache-2.0
- All dependencies are OSS-compatible

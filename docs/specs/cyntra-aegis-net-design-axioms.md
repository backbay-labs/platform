# Cyntra Aegis Net Design Axioms v1

**Status:** Draft RFC  
**Version:** 0.1.0  
**Date:** 2026-01-13  
**Audience:** Aegis OS / Aegis Net contributors, security architects, networking + platform engineers

**Related (normative details live here):**
- `docs/specs/cyntra-aegis-kernel-enforcement.md` (Layer 0 enforcement + update safety doctrine)
- `docs/specs/cyntra-aegis-local-vault.md` (single-host microVM vault: immutable bases + ephemeral overlays)
- `docs/specs/cyntra-aegis-spine.md` (multi-plane spine: envelopes/facts, checkpoints, gateways, NATS authz)
- `docs/specs/cyntra-aegis-trust-infrastructure.md` (attestations, receipts, transparency/anchoring options)
- `docs/specs/cyntra-canonical-json.md` (CCJ v1 = RFC 8785 / JCS; cross-language hashing exactness)

---

## 0. Executive Summary

Aegis Net is a **global security mesh** that supports, simultaneously:
- a **permissionless public truth layer** (anyone can run a node),
- **private / institutional enclaves** (cyber guild / military / critical infrastructure), and
- **regional high-throughput sheriff clusters** (defensive swarms + orchestration),
without turning the OS into a panopticon or a single catastrophic failure point.

This document defines **axioms**: design invariants that MUST hold even as implementation details evolve.

---

## 1. Threat Model (What We Assume and Defend Against)

### 1.1 Adversaries

- **Agent swarms:** cheap parallel recon/exploit/lateral movement/exfil; spam/disinfo on public surfaces.
- **Supply-chain pressure:** malicious updates, coerced vendors, poisoned policy/rules.
- **Local compromise:** untrusted workloads, insider threat, privilege escalation attempts.
- **Network adversary:** MITM, eclipse attacks, Sybil flooding on the public plane.
- **Authority overreach:** “sheriffs” abusing power without accountability.

### 1.2 Security objectives

- Stop or contain compromise **fast** at the endpoint (local-first).
- Prevent Aegis OS from becoming a universal **pre/post-encryption tap** (“panopticon avoidance”).
- Provide **verifiable** public claims (commitments + witnesses) without leaking private data.
- Bound blast radius: failures degrade locally; no fleet-wide bricking from data/config alone.

### 1.3 Non-goals

- “Unkillable” persistence against a device owner/admin/root.
- A single global government of truth.
- Shipping plaintext user data / bulk telemetry to the public plane by default.

---

## 2. Definitions (Shared Language)

Key terms used across specs:

- **Aegis OS:** endpoint host OS enforcing policy at kernel/workcell boundaries.
- **Workcell:** disposable microVM sandbox for dynamic/untrusted execution.
- **SED (Sealed Execution Domain):** app class where plaintext capture is structurally blocked by policy/OS design.
- **Capability:** signed, time-bounded permission granting narrow access to a resource/tool.
- **Sheriff cluster:** regional defensive swarm running orchestration + vault + sequencer/control-plane.
- **Public truth mesh:** permissionless network carrying minimal signed facts/commitments (Plane A).
- **Enclave:** private institutional network (e.g., WireGuard) with stricter governance (Plane C).
- **Spine:** identity + secure transport + routing/gossip + append-only “truth log” of signed facts.
- **Transparency log:** append-only log of commitments + checkpoints, witnessed by multiple parties.
- **Vault:** content-addressed artifact/evidence store (3FS in cluster; local CoW store on a single host).

Normative language (**MUST**, **SHOULD**, **MAY**) follows RFC 2119.

---

## 3. The Axioms

Each axiom defines:
- **Invariant:** what MUST be true
- **Enforcement:** where/how it is enforced (endpoint, sheriff plane, public plane)
- **Tests & Metrics:** how we continuously validate it

### Axiom 1 — No ambient authority

**Invariant**
- Every access to **file / network / exec / secrets / sensors / UI capture** MUST require an explicit **capability**.
- Capabilities MUST be scoped, time-bounded, and auditable.

**Enforcement**
- Tool mediation is a capability firewall (see `mcp_tool.rs` references in enforcement specs).
- Endpoint policy default-denies sensitive syscalls/resources; grants are explicit.

**Tests & Metrics**
- “Ambient authority budget”: count of resources reachable by an agent without a capability → MUST be ~0.
- Capability scope size and TTL distributions; deny rates.

### Axiom 2 — Sealed domains preserve end-to-end privacy

**Invariant**
- For SED apps, the platform MUST structurally prevent agents from accessing plaintext via:
  screen capture, global input taps, accessibility automation, debugging/ptrace, or process memory reads.
- Data MUST only leave SED via explicit, trusted UI disclosure (structured export).

**Enforcement**
- OS policy defines SED classification + kernel-enforced restrictions (see `docs/specs/cyntra-aegis-kernel-enforcement.md`).
- Consent UI path is OS-rendered and unspoofable by workcells/agents.

**Tests & Metrics**
- “Plaintext channels from SED to agents”: MUST be 0 except explicit share APIs.
- Automated red-team harness: attempt scrape/keylog/ptrace/clipboard exfil; expect deny + audit.

### Axiom 3 — Compartmentalization by default

**Invariant**
- Untrusted/dynamic code MUST run in workcells with:
  separate mount + net namespace, default-deny egress, short-lived credentials, minimal shared volumes.

**Enforcement**
- Firecracker workcells from immutable bases + disposable overlays (see `docs/specs/cyntra-aegis-local-vault.md`).
- Per-task capabilities; credentials revocable and scoped.

**Tests & Metrics**
- Workcell escape tests: compromised workcell cannot read host secrets or other workcell state.
- MTTR for reset: destroy + reprovision time.

### Axiom 4 — Fail closed, recover fast (apoptosis > persistence)

**Invariant**
- On integrity uncertainty (policy/verification/attestation failures), the system MUST fail closed:
  deny sensitive actions, kill/quarantine the workcell, rotate/revoke creds, rollback if required.

**Enforcement**
- Containment ladder state machine in policy/enforcement layer.
- Attestation gates secret release and privileged network actions.

**Tests & Metrics**
- TTC (time-to-contain): detection → enforcement.
- “Autoimmune score”: false-positive induced outages; must trend down.
- Rollback success rate + time.

### Axiom 5 — Local-first enforcement, global-later coordination (subsidiarity)

**Invariant**
- Endpoint enforcement MUST NOT depend on network connectivity.
- The public plane MUST remain low bandwidth: minimal truth + revocations + checkpoints; bulk stays regional/private.

**Enforcement**
- Layer 0 enforcement is always-on locally.
- Regional plane correlates and orchestrates; public plane carries commitments and revocations (see `docs/specs/cyntra-aegis-spine.md`).

**Tests & Metrics**
- % incidents contained without external dependency.
- Propagation latency (regional vs public) for revocations and policy commitments.

### Axiom 6 — Public truth is commitments + witnesses, not raw telemetry

**Invariant**
- Public disclosures MUST be privacy-preserving by default:
  commitments (hashes), revocations, and witnessed checkpoints; not plaintext user data or raw telemetry.
- Published commitments MUST be verifiable: stable canonical encoding + signature verification.

**Enforcement**
- Canonicalization MUST use CCJ v1 (RFC 8785 / JCS): `docs/specs/cyntra-canonical-json.md`.
- Checkpointing MUST use append-only Merkle commitments + witness co-signatures: `docs/specs/cyntra-aegis-spine.md`.

**Tests & Metrics**
- Bandwidth per public incident commitment.
- “No PII” audits on public facts (schema + redaction checks).
- Witness quorum validity for checkpoints.

### Axiom 7 — Authorities are constrained by transparency

**Invariant**
- Any sheriff action that affects others (revocation, policy push, quarantine) MUST:
  appear in an append-only transparency log, be attributable to keys, and be witness-checkpointed.
- Clients MUST be able to choose trust bundles; trust is plural and opt-in.

**Enforcement**
- Sheriff checkpoints are published externally; witnesses co-sign checkpoints.
- Revocations expire unless renewed with continued accountability.

**Tests & Metrics**
- % impactful actions present in transparency log + checkpointed.
- Witness disagreement/contestation rate.

### Axiom 8 — Internal control planes require strict ordering

**Invariant**
- Within a region/enclave, control-plane decisions MUST have a single ordered history:
  policy versions, capability issuance, revocations/quarantines, membership changes.

**Enforcement**
- A replicated sequencer (crash-fault consensus: VR/Raft-style) produces ordered decisions; publishes signed checkpoints.

**Tests & Metrics**
- Commit latency and leader failover time.
- Divergence tests under fault injection and partition.

### Axiom 9 — Updates are treated as untrusted input (anti-brick doctrine)

**Invariant**
- Kernel-resident enforcement MUST remain tiny and non-parsing; policy/data updates MUST be bounded and validated.
- Updates MUST be staged (canary), haltable, and rollbackable.

**Enforcement**
- Policy compiler emits bounded kernel-native forms (AppArmor/seccomp/nftables); rich policy never enters the kernel hot path.
- Generation rollback + “boot good” gating.

**Tests & Metrics**
- Canary ring containment (bad update affects only canary ring).
- Rollback time; fleet impact radius.

### Axiom 10 — Rate limits and budgets are first-class (kinetics control)

**Invariant**
- Tool calls, egress, policy changes, and public publication MUST be budgeted:
  token buckets, cooldowns, burst caps; emergency mode requires stricter authority.

**Enforcement**
- Budgeting in tool mediation and egress layers.
- Publication rate limits at plane bridges; dedupe by content hash.

**Tests & Metrics**
- Attack simulation: time-to-exhaust budgets vs legitimate workload SLO impact.
- Blocked spam rate on the public plane.

### Axiom 11 — Graph-minimization of privilege (no god nodes)

**Invariant**
- No single identity may have edges to “everything.”
- Sensitive boundaries MUST be guarded by explicit gateways and enforced cut-sets.

**Enforcement**
- Policy compilation produces an interaction graph; CI rejects policies that create high-degree nodes or remove required cut-sets.

**Tests & Metrics**
- Maximum node degree and cut-set coverage.
- Attack-path simulations: compromise must cross monitored chokepoints.

### Axiom 12 — Vaults are content-addressed; access is capability-gated

**Invariant**
- Artifacts and evidence MUST be content-addressed by hash.
- Fetch MUST require attested identity + capability token + audit logging.
- The public plane MUST carry pointers and proofs, not mounts.

**Enforcement**
- Regional vault (3FS/object store) behind hash gateway.
- Local vault uses immutable bases + ephemeral overlays; exports are bundles addressed by content hash.

**Tests & Metrics**
- Unauthorized fetch attempts blocked and logged.
- Integrity checks: hash verification and signature checks.

---

## 4. Architecture Mapping (Where Axioms Live in Code/Services)

### 4.1 Endpoint (Aegis OS + `aegis-daemon`)

- Kernel boundary enforcement + SED rules (see KLE spec)
- `policy.rs`: containment ladder, capability checks
- `attestation.rs`: integrity gate for secrets/network/tools
- `ledger.rs`: signed commitments, local append-only audit
- `microvm.rs`: workcell isolation, immutable bases + disposable overlays
- `mcp_tool.rs`: tool firewall + budgets

### 4.2 Sheriff cluster (regional plane)

- NATS backbone for high-throughput orchestration + replay
- Vault (3FS) + hash gateway
- Sequencer (VR/Raft-style) for ordered control-plane decisions
- Bridge: NATS ⇄ public plane publisher with filtering/verifying/rate limiting + audit

### 4.3 Public truth plane

- PubSub topics limited to commitments/keys/checkpoints.
- Witness nodes co-sign checkpoints; clients verify inclusion/consistency proofs.

### 4.4 Private enclaves

- WireGuard overlay + sheriff stack.
- Controlled publication of commitments to the public plane (selective disclosure).

---

## 5. “Aegis Net Invariants” Test Suite (Continuous Validation)

Recommended continuous checks (implementation can vary; invariants must hold):

1. **SED non-leak:** no plaintext channels exist except explicit share.
2. **Workcell escape:** compromised workcell cannot access host secrets or peer workcells.
3. **Egress containment:** default-deny holds; allowlists are enforced.
4. **Capability enforcement:** tool calls without caps always fail; caps are minimal and expire.
5. **Update safety:** canary rollout gates + rollback triggers work under fault injection.
6. **Transparency:** impactful actions appear in logs + witness checkpoints.
7. **Sybil pressure:** public spam attempts don’t degrade correctness; rate limits hold.
8. **Graph constraints:** no policy introduces god-mode nodes or removes cut-sets.

---

## 6. Implementation Phases (Practical Path)

### Phase 1 — Endpoint truths
- Capability tool firewall + budgets
- Workcells + default-deny egress
- Local ledger commitments
- Initial SED enforcement for “sensitive apps”

### Phase 2 — Regional sheriffs
- NATS backbone + replay
- Sequencer for ordered control plane
- Vault gateway by hash (3FS optional early)

### Phase 3 — Public truth mesh
- PubSub + transparency log + witness checkpoints
- Trust bundles + client validation tools

### Phase 4 — Governance hardening
- Multi-witness requirements for global-impact actions
- Contestation and audit interfaces
- Strong privacy-preserving incident commitments (selective disclosure)


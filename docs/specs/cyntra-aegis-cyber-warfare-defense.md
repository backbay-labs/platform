# Aegis OS Cyber-Warfare Defense Spec (Agent Swarm Era)

Status: Draft (design + implementation roadmap)  
Scope: Aegis OS (NixOS-based) as a defensive execution platform for Cyntra + agentic workloads  
Related:
- `docs/specs/cyntra-aegis-edr.md` (EDR model + in-process guard design)
- `docs/specs/cyntra-aegis-kernel-enforcement.md` (kernel-level enforcement details)
- `docs/specs/cyntra-aegis-ghidra-pentest-tooling.md` (range tooling design + safe isolation)
- `docs/specs/cyntra-aegis-resilience-gym.md` (safe emergent resilience training + benchmarks)
- `docs/specs/cyntra-aegis-trust-infrastructure.md` (receipts/attestation economy, longer-horizon trust model)

## 0) Executive summary

“Agent swarms” change the economics of attack: reconnaissance, exploitation, lateral movement, and “try 10,000 variants” become cheap and fast.

An OS that holds up under this pressure must:

1. Make **every step expensive** (shrink decision surface; remove ambient authority).
2. **Contain damage by default** (kernel-boundary enforcement + disposable workcells).
3. **Respond automatically in seconds** (containment ladder; revocation; quarantine).
4. Avoid “defense becomes the biggest risk” (staged rollouts, health gates, rollback, last-known-good).

Core principle: **kernel-level enforcement is necessary, but custom ring‑0 logic is optional**. We prefer upstream primitives (LSM/AppArmor, seccomp, cgroups, nftables) and keep all rich parsing/interpretation in user space (`aegis-daemon`).

## 1) Threat model (agent swarms + “living off the land”)

### 1.1 What we defend against

- Untrusted autonomous workloads (agents) attempting:
  - data exfiltration
  - secret theft and reuse
  - persistence and lateral movement
  - bypassing user-space instrumentation
  - “variant search” bypass attempts (many small mutations)
- Targeted tampering:
  - local privilege escalation attempts
  - disabling logging/controls
  - supply-chain and update pipeline compromise
- Operator error:
  - policy mistakes
  - unsafe updates (“content/config” that bricks machines)

### 1.2 What we do NOT promise

- Protecting against a fully privileged host administrator (root) intent on bypassing controls.
- Stealth/tamper-proofing the platform against the owner (we want **tamper evidence** and **policy governance**, not hiding).
 - Eliminating exploitable bugs across the public internet or third-party software stacks.

### 1.4 Macro Problem Stance (Industrialized Exploit Generation)

We cannot “solve” the ecosystem-wide macro problem where attackers can buy tokens
and generate exploits at scale. That requires upstream shifts (memory safety,
rapid patching, secure-by-default deployments) well beyond any single platform.

What we **can** do inside Cyntra/Aegis:
- **Harden our execution surfaces** (Aegis OS + workcells) to remove ambient authority.
- **Run continuous verifier loops** (ranges/raids) against our own stacks and curated targets.
- **Propagate incident + policy state quickly** (Spine + revocations + ledger events).
- **Validate patches fast** with deterministic gates and rapid rollback/LKG safety.
- **Package defenses** (Detector/Defense packs) with receipts so improvements travel.

This is the actionable response to an industrialized offensive loop: make every step
expensive, contain by default, and turn defense into a verifiable, repeatable pipeline.

### 1.3 “Living off the land” in this spec

“Living off the land” (abusing legitimate tools/binaries) is treated purely as an attacker technique.

Defense stance:
- remove/gate ambient tools from the host
- run risky tooling only inside disposable workcells
- make disabling controls a logged, attributable admin action

## 2) Design principles (make swarm steps expensive)

### 2.1 Shrink the decision surface

Agent swarms thrive on:
- many ambient tools (shells, interpreters, package managers, compilers)
- broad egress
- mutable hosts (easy persistence)
- weak identity boundaries (“everything is just a process”)

Aegis OS must be:
- immutable by default
- minimal (few primitives)
- identity-first (every action attributable to a workload identity)
- kernel-boundary enforced (cannot be bypassed from user space)
- safe to update (control-plane updates must not brick the fleet)

### 2.2 Put complexity in the restartable layer

Kernel-path logic must be:
- tiny
- total (no “edge case => crash”)
- bounded (fixed limits; reject oversized inputs)
- non-parsing (no complex interpreters for dynamic “content”)

Everything else goes to user space:
- policy compilation
- proxy parsing (DNS/SNI/HTTP Host)
- detection heuristics
- reporting
- update fetching/rollouts

This is not theoretical. A widely-discussed 2024 kernel-path outage (triggered by a rapid-response “content/config” update rather than a new driver binary) demonstrates the failure mode: **data interpreted in a privileged path can brick machines at scale**. Aegis OS must assume policy/content is untrusted input and design for last-known-good + rollback by default.

### 2.3 Containment-first UX

Default operating mode assumes workloads are untrusted:
- no direct internet
- limited filesystem writes
- no ambient secrets
- no privileged syscalls/capabilities

Escalation is explicit (“break glass”), reversible, and logged.

## 3) System architecture (host + workcells + control plane)

### 3.1 Components (logical)

**Host (Aegis OS)**
- Immutable base system (Nix store + generation rollbacks)
- Minimal tool surface
- Strong firewall + kernel hardening
- Local append-only ledger storage

**Workcells (execution sandboxes)**
- Preferred: Firecracker microVM per run/step
- Alternate: systemd scopes with AppArmor/seccomp/cgroups when microVM isn’t available

**Control plane**
- `aegis-daemon` (user space): policy compiler, proxy, telemetry ingest, ledger, response orchestration
- `aegis-kernel-loader` (privileged, tiny): applies compiled artifacts that require elevated privileges (AppArmor load/attach, nftables, optional eBPF)
- `cyntra-kernel` (scheduler): decides manifests + policy; triggers runs; consumes attestation/ledger roots

### 3.2 Repo grounding (what exists today)

- Aegis daemon + guards + ledger: `crates/aegis-daemon/*`
- Aegis OS modules (hardening, daemon service, ranges): `aegis-nix/modules/*`
- MicroVM scaffolding (feature-gated in daemon; Nix microVM templates exist):
  - `crates/aegis-daemon/src/microvm.rs` (feature `firecracker`)
  - `aegis-nix/modules/ranges/default.nix` (templates mention `aegis-agent`, not yet implemented)
- Egress proxy prototype exists but is not wired into daemon lifecycle: `crates/aegis-daemon/src/proxy.rs`
- Python in-process Aegis engine exists for best-effort enforcement outside Aegis OS: `kernel/src/cyntra/aegis/*`

## 4) Identity model (the foundation of microsegmentation)

Swarm defense fails without strong identity: you must be able to say “which workload did this?”

### 4.1 Identity types

1. **Node identity** (host):
   - hardware identity (TPM-backed where available)
   - OS generation identity (NixOS closure hash / signed build ID)
   - Aegis runtime version identity (`aegis-daemon` build ID)
2. **Workload identity** (run/step/workcell):
   - `run_id`, `step_id`, `workcell_id` (and optional “service identity”)
   - bound to cgroup/scope for host-mode runs
   - bound to microVM interface/vsock for microVM runs
3. **Tool identity**:
   - mediated tool endpoints (MCP tools, internal “tool firewall” APIs)
4. **Policy identity**:
   - policy hash/version that produced compiled enforcement artifacts

### 4.2 Attribution mechanism (normative)

**Host-mode runs**
- Every run executes inside a dedicated systemd scope/cgroup named by `run_id`.
- Telemetry ingestion maps PID → cgroup → `run_id`.

**MicroVM runs**
- Every microVM receives unique:
  - interface identity (tap MAC/IP) and/or
  - vsock CID
- Proxy/telemetry maps src identity → `run_id`.

## 5) Provable state: immutability + measured boot + attestation gating

### 5.1 Immutable root and drift resistance

Baseline: NixOS-style immutability:
- system binaries live in the Nix store
- OS updates are generation-based; rollbacks are cheap
- host is designed to be “boring” and hard to mutate

### 5.2 Measured boot + remote attestation (v2 target, v1 scaffold)

Important correction: today’s `crates/aegis-daemon/src/attestation.rs` is primarily environment fingerprinting (kernel version, NixOS hashes) and **is not** TPM-based measured boot attestation.

This spec targets a staged approach:

**v1 (scaffold)**
- Include NixOS system hash + flake.lock hash (when available) in `SystemAttestation`.
- Sign run receipts with daemon identity (software keys) for integrity within the trust domain.

**v2 (measured boot)**
- Adopt Unified Kernel Images (UKI) and TPM measurements.
- Collect TPM quotes covering:
  - boot chain measurements
  - OS generation identity
  - (optional) policy identity
- Remote verifier releases credentials/network access only if attestation matches an approved allowlist.

### 5.3 Attestation-gated secrets and network

Design intent:
- secrets are issued JIT, short-lived, scoped
- secrets are released only to attested nodes/workcells
- network access can be conditional on attestation (e.g., mTLS cert issuance gated)

This is where “cyber warfare” posture becomes real:
- persistence and stealth become difficult because credentials and connectivity depend on continuous integrity.

## 6) Policy model: rich → compiled → enforced (avoid fleet-killers)

### 6.1 Source policy schema

Canonical policy is `SecurityPolicy` in:
- `kernel/src/cyntra/manifests/schema.py`

### 6.2 Compiled artifacts (normative)

The kernel must never parse rich policy directly.

`aegis-daemon` compiles rich policy into bounded enforcement artifacts:

- AppArmor profiles (files/exec confinement)
- systemd sandbox properties (seccomp, namespaces, cgroup settings)
- nftables rulesets (force proxy routing; microVM network containment)
- proxy policy configuration (domain allow/deny; per-run mapping)

### 6.3 Last-known-good (LKG) semantics

Treat policy/content updates as untrusted input:
- validate producer-side + consumer-side
- compile deterministically
- apply atomically
- if anything fails, keep LKG active and emit an auditable “policy_rejected” event

This is the primary mechanism to avoid “one bad update bricks the fleet.”

## 7) Kernel-boundary enforcement (no rich parsing in kernel)

This section summarizes the enforcement stance; details live in:
- `docs/specs/cyntra-aegis-kernel-enforcement.md`

### 7.1 Filesystem

Primary: AppArmor/LSM + mount namespace hygiene.
- deny writes outside allowed roots
- deny reads/writes to forbidden paths
- keep host immutable; write only to dedicated state dirs

### 7.2 Process execution + syscalls

Primary: systemd sandboxing + seccomp + capability bounding.
- `NoNewPrivileges=yes`
- strict capability set (drop everything not explicitly needed)
- syscall filtering (systemd `SystemCallFilter=…`)

Command pattern deny-lists (`deny_exec_patterns`) remain a user-space guardrail; kernel enforcement should focus on privilege and syscall boundaries rather than brittle argv inspection.

### 7.3 Network egress (two-tier)

Tier 1 (kernel-level): force traffic through a local proxy; deny direct internet.
- systemd `IPAddressDeny/Allow` (host-mode runs)
- nftables on microVM interfaces (microVM runs)

Tier 2 (user-space parsing): domain allow/deny via egress proxy:
- DNS allow/deny
- TLS SNI and HTTP Host extraction
- policy-bound to workload identity

Rationale: domain enforcement requires parsing; parsing belongs in user space.

### 7.4 Optional: eBPF telemetry/enforcement upgrades

eBPF can provide high-fidelity telemetry and (in some setups) LSM enforcement, but it must be treated as “kernel-domain” risk:
- only load pinned, versioned programs shipped with the OS generation
- treat BPF “policy/content” like code: staged rollout + rollback

## 8) Ambient tool abuse (make “free shells” go away)

### 8.1 Host is not a dev machine

Production Aegis OS stance:
- no compilers
- no package managers
- no general-purpose interpreters (python/node/ruby) unless explicitly required for host services
- minimal shells and userland utilities

### 8.2 Workcells are where tools live

Tools required for agent work (interpreters, build tooling, scanners) live in:
- ephemeral workcells (microVM images)
- with per-task egress and per-task credentials

Break-glass debugging:
- explicit operator action
- logged and attested
- time-limited

## 9) “Tool firewall”: mediated tool endpoints

Tool mediation is central for agentic systems:

1. Agents should not have raw access to:
   - network
   - filesystem
   - process execution
   - secrets
2. They should have access only through mediated endpoints that enforce:
   - allowlists + capability tokens
   - rate limits
   - audit logging
   - redaction rules

Repo grounding:
- MCP tool gating exists: `crates/aegis-daemon/src/guards/mcp_tool.rs`
- Cyntra also has an MCP guard: `kernel/src/cyntra/aegis/guards/mcp_tool_guard.py`

Important limitation: tool firewalls do not help if the workload has an unrestricted shell + ambient binaries. That’s why we pair tool mediation with:
- minimal host tool surface
- microVM workcells
- kernel-enforced egress containment

## 10) Secrets in swarm warfare: seal + minimize lifetime + tripwires

### 10.1 JIT, scoped, short-lived secrets

Requirements:
- mint secrets just in time
- scope to workload identity
- short TTL
- revoke on suspicion
- never persist secrets to disk

### 10.2 Attestation-gated release

Secrets are released only when:
- node identity attests to an approved OS generation
- workload identity is within policy

### 10.3 Canary secrets / honeytokens

Design pattern:
- issue canary secrets alongside real secrets in certain risk modes
- touching/exfiltrating canaries triggers immediate containment (quarantine + revocation)

## 11) Telemetry: high-signal + tamper-evident

### 11.1 What to collect (security-relevant)

- identity-bound exec events (who ran what, under which policy identity)
- denied actions (file/network/exec)
- privilege boundary crossings
- policy/config changes
- integrity/attestation failures
- outbound connection attempts (especially denied)

### 11.2 Tamper evidence

Local append-only ledger provides resilience and forensic continuity:
- `crates/aegis-daemon/src/ledger.rs`

However, current ledger uses MD5 and a simplified root. Before treating the ledger root as a security commitment for receipts (`crates/cyntra-trust/src/receipt.rs`), upgrade to a modern cryptographic hash (SHA-256 or BLAKE3) and a deterministic root algorithm.

### 11.3 Remote replication

To prevent local erasure:
- stream signed batches to a remote collector
- detect truncation (sequence numbers, periodic checkpoints)

## 12) Automated containment ladder (response must beat swarms)

Containment must be safe, reversible, and fast.

Recommended ladder (in increasing severity):

1. Kill and replace the workcell (microVM) or kill the run scope (host-mode).
2. Revoke that workload’s secrets/tokens.
3. Tighten egress for the workload identity (deny additional destinations).
4. Freeze writes / switch workload to read-only safe mode (if supported).
5. Quarantine the node from the mesh (deny inbound/outbound except control plane).
6. Force rollback to last-known-good OS generation if integrity fails.

Design requirements:
- actions are idempotent (safe to retry)
- actions are logged with timestamps and policy identity
- actions are auditable and attributable

## 13) Update safety (avionics-grade)

This is a core “cyber warfare” requirement: never let the defense platform become the biggest risk.

### 13.1 Separate update domains

- OS generation updates (kernel/systemd/AppArmor/eBPF programs): slow, staged, rollbackable.
- Policy/content updates: fast, but treated as untrusted, bounded, LKG-protected.

### 13.2 Rollout rings + auto-halt

Support:
- canary rings (1% → 5% → 25% → 100%)
- health gates:
  - boot success
  - daemon watchdog success
  - crash rates
  - policy compilation reject rates
  - proxy error budget
- instant pause capability

### 13.3 Boot-loop-safe rollback

Required:
- generation-based boot entries
- “mark boot good” only after uptime + checks
- automatic rollback on repeated boot failure

## 14) Implementation plan (phased, grounded in repo)

### 14.0 How this maps to current Aegis modules

This is the “war-grade” upgrade path for what exists today:

- Filesystem: `crates/aegis-daemon/src/guards/forbidden_path.rs`
  - becomes AppArmor/LSM + mount namespace enforcement; user-space checks remain guardrails.
- Egress: `crates/aegis-daemon/src/guards/egress_allowlist.rs` + `crates/aegis-daemon/src/proxy.rs`
  - kernel-level enforcement forces proxy routing; domain decisions happen in the proxy (user space) and are identity-bound.
- Patch safety: `crates/aegis-daemon/src/guards/patch_integrity.rs`
  - remains a preflight/verification guard; it gates privilege escalation paths (secrets/network) rather than being “just a report”.
- Secrets/DLP: `crates/aegis-daemon/src/guards/secret_leak.rs`
  - stays user space; triggers the containment ladder and canary responses.
- Tool firewall: `crates/aegis-daemon/src/guards/mcp_tool.rs`
  - becomes capability-based mediation for tool APIs; paired with minimal host tool surface + microVM default.
- Workcell isolation: `crates/aegis-daemon/src/microvm.rs`
  - becomes first-class and default for risky/dynamic workloads (once the Firecracker feature is enabled and integrated).
- Ledger/receipts: `crates/aegis-daemon/src/ledger.rs`
  - upgraded to modern cryptographic hashing and remote replication for tamper-evident telemetry.
- Attestation: `crates/aegis-daemon/src/attestation.rs`
  - v1: environment fingerprinting + NixOS hashes; v2: TPM measured boot and remote attestation gating.

### Phase A — Make daemon authoritative on Aegis OS

- Add per-run policy store + compilation + LKG to `aegis-daemon`.
- Add RPC to create runs and apply compiled artifacts.
- Introduce `aegis-kernel-loader` (tiny privileged service) to apply kernel artifacts.

### Phase B — Make egress real (force proxy)

- Wire `EgressProxy` lifecycle and per-run identity mapping.
- Enforce “only proxy” routing via systemd/nftables.

### Phase C — Make workcells default

- Enable Firecracker feature in packaging and integrate `MicrovmManager`.
- Implement guest `aegis-agent` and vsock control channel.
- Make Cyntra default to microVM execution for risky workloads.

### Phase D — Attestation-gated secret release (v2)

- Integrate TPM measured boot / quotes.
- Implement secret broker that releases tokens only to attested identities.

### Phase E — Cryptographic ledger + remote replication

- Upgrade ledger hash/root.
- Implement signed batches and remote streaming.

## 15) Definition of done (war-grade)

You are “close” when all are true:

- A compromised workload cannot reach the internet beyond explicit policy.
- A compromised workload cannot read secrets without proving integrity + identity.
- Persistence on the host is hard (immutable host; limited write paths; drift detectable).
- Disabling or weakening defenses is logged remotely and triggers containment.
- A bad policy/update cannot brick the fleet (rings + health gates + rollback + LKG).

## 16) Open questions

- What is the canonical default policy envelope for Aegis OS (repo defaults diverge today)?
- Which telemetry source becomes the default: auditd vs eBPF tracepoints?
- What is the chosen remote attestation stack (TPM quotes, SPIFFE/SPIRE, custom)?
- What is the operational model for “break glass” (human workflows, approvals, time limits)?

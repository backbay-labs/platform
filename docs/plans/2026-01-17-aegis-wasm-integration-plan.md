# Aegis Wasm Integration Plan: Provably Sandboxed Execution

**Status:** Draft
**Author:** Claude (Research + Planner Agent)
**Date:** 2026-01-17
**Version:** 1.0.0

---

## Executive Summary

This document presents a concrete integration plan for adding **provably sandboxed Wasm execution** capabilities to Aegis, leveraging the existing Firecracker microVM infrastructure, policy engine, telemetry ledger, and verifier architecture.

**Key Recommendations:**
- **Flagship Product:** Aegis Shell (CLI wrapper that launches agents in Cells)
- **Execution Approach:** rWasm-first (Rust safety sandbox) with vWasm upgrade path
- **Firecracker Relationship:** rWasm runs *inside* Firecracker for defense-in-depth; lightweight rWasm-only mode available for low-risk workloads

---

## 1. Current Codebase Audit

### 1.1 System Architecture Diagram

```
                                    ┌────────────────────────────────────────┐
                                    │          AEGIS NET                      │
                                    │  (Identity + Policy + Commitments)      │
                                    └───────────────┬────────────────────────┘
                                                    │
         ┌──────────────────────────────────────────┼──────────────────────────────────────────┐
         │                                          │                                          │
         ▼                                          ▼                                          ▼
┌─────────────────┐                      ┌──────────────────┐                      ┌──────────────────┐
│  CONTROL PLANE  │                      │   DATA PLANE     │                      │  SETTLEMENT      │
│                 │                      │                  │                      │                  │
│ • Identity      │                      │ • RunReceipts    │                      │ • L1: Rekor      │
│ • Policy distro │                      │ • Proof bundles  │                      │ • L2: EAS/Base   │
│ • Marketplace   │                      │ • Attestation    │                      │ • L3: Solana     │
│ • Incidents     │                      │   references     │                      └──────────────────┘
└─────────────────┘                      └──────────────────┘

                    ┌─────────────────────────────────────────────────────────┐
                    │              LOCAL ENFORCEMENT (AEGIS OS)                │
                    └──────────────────────────┬──────────────────────────────┘
                                               │
    ┌──────────────────────────────────────────┼──────────────────────────────────────────┐
    │                                          │                                          │
    ▼                                          ▼                                          ▼
┌─────────────────┐                 ┌──────────────────────┐                 ┌──────────────────┐
│  AEGIS DAEMON   │◄───────────────►│  MICROVM SUPERVISOR  │◄───────────────►│  CYNTRA KERNEL   │
│  (Rust)         │   vsock/IPC     │  (Privileged Rust)   │   HTTP/gRPC     │  (Python/Rust)   │
│                 │                 │                      │                 │                  │
│ • Policy engine │                 │ • Firecracker spawn  │                 │ • Scheduler      │
│ • Guard registry│                 │ • Network isolation  │                 │ • Dispatcher     │
│ • Event ledger  │                 │ • Workspace sync     │                 │ • Verifier       │
│ • Attestation   │                 │ • Telemetry stream   │                 │ • Adapters       │
└─────────────────┘                 └──────────────────────┘                 └──────────────────┘
         │                                     │
         │                                     ▼
         │                          ┌──────────────────────┐
         │                          │  FIRECRACKER MICROVM │
         │                          │                      │
         │                          │ ┌──────────────────┐ │
         │     vsock (5000-5003)    │ │   AEGIS AGENT    │ │
         └─────────────────────────►│ │   (Guest Rust)   │ │
                                    │ │                  │ │
                                    │ │ • Policy enforce │ │
                                    │ │ • Telemetry emit │ │
                                    │ │ • Workspace mgmt │ │
                                    │ └──────────────────┘ │
                                    │                      │
                                    │ ┌──────────────────┐ │
                                    │ │   LLM TOOLCHAIN  │ │
                                    │ │   (Claude/Codex) │ │
                                    │ └──────────────────┘ │
                                    └──────────────────────┘
```

### 1.2 Key Modules and Files

| Component | Path | Description | Status |
|-----------|------|-------------|--------|
| **Aegis Daemon** | `crates/aegis-daemon/src/main.rs` | Host-side security enforcement service | ✅ Implemented |
| **Policy Engine** | `crates/aegis-daemon/src/policy.rs` | Egress modes, path restrictions, tool allowlists | ✅ Implemented |
| **Guard Registry** | `crates/aegis-daemon/src/guards/mod.rs` | Modular policy enforcement (5 guards) | ✅ Implemented |
| **Event Ledger** | `crates/aegis-daemon/src/ledger.rs` | SQLite hash-chained append-only ledger | ✅ Implemented |
| **MicroVM Manager** | `crates/aegis-daemon/src/microvm.rs` | Firecracker spawning, vsock comm, workspace sync | ✅ Implemented |
| **MicroVM Supervisor** | `crates/aegis-microvm-supervisor/` | Privileged VM creation service | ✅ Implemented |
| **Aegis Agent** | `crates/aegis-agent/src/main.rs` | Guest-side policy enforcement | ⚠️ Partial |
| **RunReceipt** | `crates/cyntra-trust/src/receipt.rs` | Receipt v2 types, canonical JSON, signing | ✅ Implemented |
| **Canonical JSON** | `crates/cyntra-trust/src/canonical_json.rs` | RFC 8785 CCJ v1 for deterministic hashing | ✅ Implemented |
| **Kernel Scheduler** | `kernel/src/cyntra/core/scheduler/` | Task scheduling, critical path | ✅ Implemented |
| **Kernel Dispatcher** | `kernel/src/cyntra/core/dispatcher/` | Toolchain routing, workcell creation | ✅ Implemented |
| **Workcell Manager** | `kernel/src/cyntra/core/workcell/manager.py` | Git worktree lifecycle | ✅ Implemented |
| **Providers** | `kernel/src/cyntra/core/providers/` | Local, E2B, Modal, MCP, Range, GPU pool | ✅ Implemented |

### 1.3 Existing Guards

| Guard | File | Enforces |
|-------|------|----------|
| `ForbiddenPathGuard` | `guards/forbidden_path.rs` | Blocks `/etc/shadow`, `~/.ssh/*`, etc. |
| `EgressAllowlistGuard` | `guards/egress_allowlist.rs` | Network egress domain filtering |
| `McpToolGuard` | `guards/mcp_tool.rs` | MCP tool call restrictions |
| `SecretLeakGuard` | `guards/secret_leak.rs` | Detects API keys in outputs |
| `PatchIntegrityGuard` | `guards/patch_integrity.rs` | Validates patch content (curl\|bash, etc.) |

### 1.4 Current Isolation Mechanisms

| Mechanism | Scope | Strength | Notes |
|-----------|-------|----------|-------|
| **Git Worktrees** | Filesystem namespace | Medium | Isolates code changes per task |
| **Firecracker MicroVM** | Full VM boundary | High | Optional, vsock-only communication |
| **Aegis Guards** | Application-level | Medium | Pre-execution policy checks |
| **Subprocess Spawning** | Process isolation | Low | Local provider runs directly on host |
| **External Providers** | Infrastructure isolation | High | E2B, Modal, Range provide their own VM/container boundaries |

### 1.5 What Does NOT Exist Yet

| Capability | Notes |
|------------|-------|
| **Wasm Runtime** | No wasmtime/wasmer/wazero; WASM only used for browser verification |
| **seccomp/cgroups/BPF** | Not implemented; security is application-level |
| **Inline Reference Monitors** | Guards run before execution, not during |
| **Network Egress Enforcement** | Policy checked but not enforced at network layer |
| **rWasm/vWasm Compilation** | Not implemented |
| **Ultra-Assurance Mode** | No machine-checked proofs for sandbox |

---

## 2. Threat Model

### 2.1 Assets to Protect

| Asset | Value | Location |
|-------|-------|----------|
| **Host Secrets** | Critical | `~/.ssh/*`, env vars, credential files |
| **Source Code** | High | Repository, workcells |
| **Customer Data** | Critical | Processed by agents |
| **Kernel Signing Keys** | Critical | Signs receipts |
| **System Integrity** | Critical | NixOS closure, Aegis daemon |
| **Network Access** | High | Egress to arbitrary endpoints |
| **Compute Resources** | Medium | CPU/GPU/memory |

### 2.2 Attacker Capabilities

| Attacker Model | Capabilities |
|----------------|--------------|
| **Malicious LLM Output** | Can emit arbitrary code, patches, shell commands |
| **Prompt Injection** | Attacker-controlled data in prompts can hijack agent behavior |
| **Compromised Adapter** | Adapter subprocess has full host access (local provider) |
| **Supply Chain Attack** | Malicious dependencies in toolchain |
| **Jailbreak** | Agent attempts to bypass safety guardrails |
| **Colluding Verifiers** | Multiple verifiers sign false attestations |

### 2.3 Explicit Out-of-Scope

- Hardware side-channel attacks (Spectre/Meltdown)
- Physical access to host machine
- Kernel exploits in host OS (assume NixOS hardened)
- Attacks on upstream LLM providers (Claude API, OpenAI API)
- DoS attacks on Solana/Base settlement layers

### 2.4 Top 10 Risks

| # | Risk | Severity | Current Mitigation | Gap |
|---|------|----------|-------------------|-----|
| 1 | **Secrets exfiltration via network** | Critical | Policy guards check but don't enforce | No network-level enforcement |
| 2 | **Malicious code execution on host** | Critical | Worktree isolation only | No process sandbox |
| 3 | **SSH key theft** | Critical | ForbiddenPathGuard | Easily bypassed via symlinks/mounts |
| 4 | **Prompt injection leading to data exfil** | High | None | No IRM during execution |
| 5 | **Adapter spawns unconstrained subprocess** | High | None | Local provider has no sandbox |
| 6 | **Curl\|bash attacks in patches** | High | PatchIntegrityGuard | Only pattern matching |
| 7 | **Time-of-check vs time-of-use** | Medium | Guards run before exec | No runtime monitoring |
| 8 | **Ledger tampering** | Medium | Hash chaining | SQLite file could be replaced |
| 9 | **Receipt forgery** | High | Ed25519 signing | Key management critical |
| 10 | **Attestation without verification** | High | Multi-sig optional | Quorum not enforced |

---

## 3. Integration Architecture

### 3.1 Execution Modes

We propose three execution modes with different security/performance tradeoffs:

#### Mode 1: Cell/MicroVM (Firecracker) - Highest Security

```
┌─────────────────────────────────────────────────────────────┐
│                    FIRECRACKER MICROVM                       │
│  ┌─────────────────────────────────────────────────────┐    │
│  │                    GUEST OS                          │    │
│  │  ┌───────────────┐  ┌───────────────────────────┐   │    │
│  │  │ AEGIS AGENT   │  │    LLM TOOLCHAIN          │   │    │
│  │  │               │  │    (Claude/Codex CLI)     │   │    │
│  │  │ • Policy      │  │                           │   │    │
│  │  │ • Telemetry   │  │                           │   │    │
│  │  └───────┬───────┘  └───────────────────────────┘   │    │
│  │          │                                           │    │
│  │          ▼ vsock                                     │    │
│  └──────────┼───────────────────────────────────────────┘    │
│             │                                                │
└─────────────┼────────────────────────────────────────────────┘
              │ vsock ports 5000-5003
              ▼
┌─────────────────────────────────────────────────────────────┐
│  HOST: AEGIS DAEMON                                          │
│  • Receives telemetry                                        │
│  • Syncs workspace (tar over vsock)                          │
│  • Enforces policy                                           │
│  • Writes ledger                                             │
└─────────────────────────────────────────────────────────────┘
```

| Property | Value |
|----------|-------|
| **Security Guarantees** | Full VM boundary, memory isolation, no shared kernel |
| **Performance** | ~150-500ms cold start, ~1.5x overhead |
| **Cold Start** | 150-500ms (Firecracker is fast) |
| **Telemetry** | Full: syscalls, file access, network, commands |
| **Policy Enforcement** | Pre-exec (host) + runtime (guest agent) |
| **Use Case** | High-risk tasks, external code, untrusted inputs |

#### Mode 2: Wasm-Safe (rWasm) - Medium Security, Fast

```
┌─────────────────────────────────────────────────────────────┐
│  HOST: AEGIS DAEMON                                          │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              WASM SANDBOX (rWasm Runtime)               │ │
│  │  ┌─────────────────────────────────────────────────┐    │ │
│  │  │  COMPILED WASM MODULE (e.g., agent runtime)     │    │ │
│  │  │  • Rust safety guarantees (#![forbid(unsafe)])  │    │ │
│  │  │  • Linear memory sandbox                        │    │ │
│  │  │  • Capability-based host calls                  │    │ │
│  │  └─────────────────────────────────────────────────┘    │ │
│  │                         │                               │ │
│  │                         ▼ host calls (capability-gated) │ │
│  │  ┌─────────────────────────────────────────────────┐    │ │
│  │  │  INLINE REFERENCE MONITOR (IRM)                 │    │ │
│  │  │  • Intercepts all host calls                    │    │ │
│  │  │  • Applies policy rules                         │    │ │
│  │  │  • Emits telemetry to ledger                    │    │ │
│  │  └─────────────────────────────────────────────────┘    │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

| Property | Value |
|----------|-------|
| **Security Guarantees** | Memory safety from Rust, capability isolation |
| **Performance** | Near-native (~5-15% overhead) |
| **Cold Start** | <50ms (compiled to native) |
| **Telemetry** | Host call level: fs/net/exec operations |
| **Policy Enforcement** | Inline at every host call |
| **Use Case** | Medium-risk tasks, frequent invocations |

#### Mode 3: Baseline Wasm Runtime (wasmtime) - Lower Security, Maximum Compatibility

```
┌─────────────────────────────────────────────────────────────┐
│  HOST: AEGIS DAEMON                                          │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │              WASMTIME RUNTIME                           │ │
│  │  • Standard WASI implementation                         │ │
│  │  • Pre-opened file handles only                         │ │
│  │  • No network by default                                │ │
│  │  • Fuel-based execution limits                          │ │
│  └─────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────┘
```

| Property | Value |
|----------|-------|
| **Security Guarantees** | Wasm memory sandbox only |
| **Performance** | JIT compilation, good performance |
| **Cold Start** | ~20-50ms |
| **Telemetry** | WASI call logging |
| **Policy Enforcement** | Pre-opened capabilities only |
| **Use Case** | Third-party plugins, low-risk utilities |

### 3.2 rWasm vs vWasm Decision

#### rWasm (Recommended for MVP)

**Approach:** Compile Wasm → Rust source (`#![forbid(unsafe)]`) → native binary

**Pros:**
- Leverages Rust's memory safety guarantees
- Easy to instrument with IRM hooks (inline Rust code)
- Fast: compiles to native with no JIT overhead
- Auditable: generated code is readable Rust
- Co-optimization: can inline monitors with payload

**Cons:**
- Requires Rust toolchain in build pipeline
- Cross-platform: need to compile for target arch
- Not formally verified (relies on Rust soundness)

**Implementation Path:**
1. Use `wasm2rs` or similar transpiler
2. Insert IRM calls at import boundaries
3. Compile with `cargo build --release`
4. Result: sandboxed native binary

#### vWasm (Future Ultra-Assurance Mode)

**Approach:** Compile Wasm → x86-64 assembly with machine-checked proof

**Pros:**
- Maximum formal assurance
- Proof certificates can be verified independently
- Defense against Rust soundness bugs

**Cons:**
- Significantly more engineering effort
- Slower compilation
- Proof infrastructure is complex
- Currently research-grade

**Upgrade Path:**
- Keep rWasm as default
- Add vWasm as optional `--ultra-assurance` flag
- Proofs stored alongside receipts for auditors

### 3.3 Capability Interfaces

#### Runner API

```rust
/// Execution runner interface
#[async_trait]
pub trait Runner: Send + Sync {
    /// Start execution with manifest
    async fn start(&self, manifest: &Manifest, config: &RunnerConfig) -> Result<RunHandle>;

    /// Stop execution
    async fn stop(&self, handle: &RunHandle, reason: StopReason) -> Result<StopResult>;

    /// Attach to running execution for I/O
    async fn attach(&self, handle: &RunHandle) -> Result<AttachStream>;

    /// Get execution trace/telemetry
    async fn trace(&self, handle: &RunHandle) -> Result<Vec<TraceEvent>>;
}

pub enum RunnerConfig {
    MicroVm(MicroVmConfig),
    Wasm(WasmConfig),
    Local(LocalConfig),
}
```

#### Policy API

```rust
/// Policy enforcement interface
pub trait Policy: Send + Sync {
    /// Pre-flight check before execution starts
    fn preflight(&self, manifest: &Manifest) -> PolicyResult;

    /// Runtime check for a host call
    fn check_call(&self, call: &HostCall) -> PolicyResult;

    /// Get policy hash for receipt
    fn hash(&self) -> Hash;
}

pub enum PolicyResult {
    Allow,
    Deny { reason: String, severity: Severity },
    Warn { message: String },
}
```

#### Telemetry API

```rust
/// Telemetry event emission
pub trait TelemetryEmitter: Send + Sync {
    /// Emit an event to the ledger
    fn emit(&self, event: TelemetryEvent) -> Result<()>;

    /// Flush pending events
    fn flush(&self) -> Result<()>;
}

pub struct TelemetryEvent {
    pub event_type: EventType,
    pub timestamp: DateTime<Utc>,
    pub run_id: String,
    pub data: EventData,
}
```

#### Artifacts API

```rust
/// Artifact I/O with policy enforcement
pub trait ArtifactStore: Send + Sync {
    /// Read artifact (subject to policy)
    fn read(&self, path: &Path) -> Result<Vec<u8>>;

    /// Write artifact (subject to policy)
    fn write(&self, path: &Path, data: &[u8]) -> Result<()>;

    /// List artifacts
    fn list(&self, pattern: &str) -> Result<Vec<ArtifactInfo>>;

    /// Hash artifact for manifest
    fn hash(&self, path: &Path) -> Result<Hash>;
}
```

#### Network API

```rust
/// Network access with default-deny
pub trait NetworkGate: Send + Sync {
    /// Check if egress is allowed
    fn is_allowed(&self, host: &str, port: u16) -> bool;

    /// Get allowlist
    fn allowlist(&self) -> &[EgressRule];

    /// Request temporary allowlist addition (requires approval)
    fn request_allowlist(&self, rule: EgressRule) -> Result<RequestId>;
}
```

---

## 4. Inline Reference Monitors (IRM) and Policy Enforcement

### 4.1 Enforcement Layers

```
┌─────────────────────────────────────────────────────────────┐
│  LAYER 0: OS/VM BOUNDARY (Firecracker or no network)       │
│  • TAP device not created OR                                │
│  • nftables DROP by default                                 │
│  • vsock-only communication                                 │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  LAYER 1: WASM SANDBOX BOUNDARY                             │
│  • Linear memory isolation                                  │
│  • Capability-based imports only                            │
│  • Fuel/gas limits                                          │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  LAYER 2: INLINE REFERENCE MONITOR (IRM)                    │
│  • Every host call intercepted                              │
│  • Policy rules evaluated                                   │
│  • Telemetry emitted                                        │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  LAYER 3: HOST GUARDS (Aegis Daemon)                        │
│  • Additional checks on host side                           │
│  • Cross-check with IRM decisions                           │
│  • Ledger persistence                                       │
└─────────────────────────────────────────────────────────────┘
```

### 4.2 What Gets Enforced Where

| Check | Inside Wasm (IRM) | Outside (Host/VM) |
|-------|-------------------|-------------------|
| Memory bounds | ✅ Wasm guarantees | ✅ VM boundary |
| Filesystem paths | ✅ Path allowlist | ✅ ForbiddenPathGuard |
| Network egress | ✅ Domain allowlist | ✅ EgressAllowlistGuard + nftables |
| Time limits | ✅ Fuel/gas | ✅ Process timeout |
| Command execution | ✅ Command allowlist | ✅ Deny patterns |
| Secret detection | ⚠️ Output scanning | ✅ SecretLeakGuard |
| Artifact hashing | ✅ IRM computes | ✅ Manifest verification |

### 4.3 Policy Authoring

Policies are authored in YAML and compiled to runtime checks:

```yaml
# .aegis/policy.yaml
version: "1.0"
name: "standard-agent-policy"

egress:
  mode: allowlist
  allowed_domains:
    - api.github.com
    - pypi.org
    - registry.npmjs.org
    - api.anthropic.com
    - api.openai.com
  denied_domains:
    - "*.onion"
    - localhost
    - "10.*"
    - "192.168.*"

filesystem:
  allowed_write_roots:
    - "/workspace"
    - "/tmp"
  forbidden_paths:
    - "/etc/shadow"
    - "/etc/passwd"
    - "~/.ssh"
    - "~/.aws"
    - "~/.gnupg"

execution:
  allowed_commands: []  # empty = all allowed
  denied_patterns:
    - "rm -rf /"
    - "curl.*|.*bash"
    - "wget.*|.*sh"
    - "dd if="
    - "mkfs"

tools:
  allowed: []  # empty = all allowed
  denied:
    - "dangerous_tool"

limits:
  max_execution_seconds: 300
  max_memory_mb: 4096
  max_output_bytes: 10485760  # 10MB

on_violation: cancel  # cancel | isolate | escalate | speculate_vote
```

**Compilation:** Policy YAML is parsed at daemon startup and converted to efficient runtime checks (Rust structs with precompiled regex patterns, domain suffix trees, etc.).

### 4.4 Kill Switches

| Action | Trigger | Effect |
|--------|---------|--------|
| **Cancel** | Any violation | Immediate termination, receipt marked failed |
| **Isolate** | Medium severity | Cut network, continue in read-only mode |
| **Quarantine** | Critical violation | Terminate + quarantine artifacts for analysis |
| **Escalate** | Multiple violations | Alert + human review required |
| **SpeculateVote** | Uncertain | Run parallel candidates, pick passing one |

### 4.5 Event Schema

```json
{
  "event_id": "uuid",
  "event_type": "module_start|hostcall|fs_read|fs_write|net_connect|artifact_emit|policy_violation|module_exit",
  "timestamp": "2026-01-17T12:00:00Z",
  "run_id": "run-xyz",
  "data": {
    // event-type specific fields
  },
  "policy_decision": "allow|deny|warn",
  "guard_results": [
    {"guard": "forbidden_path", "result": "allow"},
    {"guard": "egress_allowlist", "result": "deny", "reason": "..."}
  ]
}
```

**Ledger Persistence:**
- Events written to SQLite ledger with hash chaining
- Merkle root computed at run completion
- `ledger_root` committed to receipt

---

## 5. Firecracker Relationship

### 5.1 Decision Matrix

| Scenario | Execution Mode | Rationale |
|----------|---------------|-----------|
| **High-risk task** (external code, untrusted data) | Firecracker + rWasm | Defense in depth |
| **Medium-risk task** (internal code, known inputs) | rWasm only | Fast, sufficient isolation |
| **Low-risk task** (simple utilities, trusted) | wasmtime/WASI | Minimal overhead |
| **Speculation** (multiple candidates) | Firecracker | Ensure isolation between candidates |
| **CI/test** (local development) | rWasm only | Speed priority |
| **Production** (customer workloads) | Firecracker + rWasm | Maximum assurance |

### 5.2 Risk-Based Routing Logic

```python
def route_execution_mode(issue: Issue, policy: Policy) -> ExecutionMode:
    risk_score = compute_risk_score(issue)

    if policy.force_microvm:
        return ExecutionMode.FIRECRACKER_RWASM

    if issue.dk_risk == "critical":
        return ExecutionMode.FIRECRACKER_RWASM

    if issue.dk_risk == "high" or risk_score > 0.7:
        return ExecutionMode.FIRECRACKER_RWASM

    if issue.dk_risk == "medium" or risk_score > 0.4:
        return ExecutionMode.RWASM_ONLY

    if issue.tags.contains("trusted") and risk_score < 0.2:
        return ExecutionMode.WASMTIME

    # Default to rWasm for balanced security/speed
    return ExecutionMode.RWASM_ONLY
```

### 5.3 Networking Differences

| Mode | Network Config | Secrets |
|------|---------------|---------|
| **Firecracker** | vsock only (no TAP), egress via host proxy | Injected via vsock channel |
| **rWasm only** | No network syscalls (sandboxed), proxy API | Environment stripped, explicit injection |
| **wasmtime** | WASI sockets disabled | Pre-opened capability tokens |

### 5.4 Artifact Handling

| Mode | Input Files | Output Files |
|------|-------------|--------------|
| **Firecracker** | Tar stream via vsock (port 5002) | Tar stream via vsock (port 5003) |
| **rWasm only** | Virtual filesystem (capability-gated) | Virtual filesystem (output buffer) |
| **wasmtime** | Pre-opened directories | Pre-opened directories |

---

## 6. Flagship Product Definition

### 6.1 Recommendation: Aegis Shell

**Aegis Shell** is the CLI wrapper that launches any agent toolchain inside an Aegis Cell with security guarantees.

> **Tagline:** "Secure your Claude coworkers."

### 6.2 Product Pitch

Aegis Shell is a drop-in security wrapper for AI coding agents. Run `aegis-shell -- claude-code` instead of `claude-code` and get:

- **Isolated execution** in Firecracker microVMs or rWasm sandboxes
- **Default-deny networking** with explicit allowlists
- **Tamper-evident receipts** signed and logged for every action
- **Policy enforcement** that blocks dangerous operations before they happen
- **Artifact verification** gates that scan outputs before release

Every agent action is logged, signed, and verifiable. You know exactly what your AI coworker did, and you can prove it.

### 6.3 MVP Scope

**In Scope:**
- `aegis-shell` CLI binary
- Run Claude Code / Codex CLI / custom agents inside Cells
- Default policy (deny external network, allow pypi/npm/github)
- Event ledger with hash chaining
- RunReceipt generation and signing
- Basic violation reporting

**Out of Scope (Phase 2+):**
- vWasm ultra-assurance mode
- Artifact scanning (code quality gates)
- Multi-verifier attestation
- Marketplace integration
- Incident intelligence sharing
- Privacy-preserving proofs

### 6.4 Sample CLI UX

```bash
# Basic usage: wrap any agent command
aegis-shell -- claude-code

# With custom policy
aegis-shell --policy ./my-policy.yaml -- codex

# High-security mode (Firecracker)
aegis-shell --mode microvm -- claude-code

# Fast mode (rWasm only)
aegis-shell --mode wasm -- claude-code

# Run a specific task
aegis-shell --issue issue-123 -- claude-code

# View receipts
aegis-shell receipts list
aegis-shell receipts verify run-xyz

# View policy violations
aegis-shell violations list --run run-xyz

# Interactive policy configuration
aegis-shell policy init
aegis-shell policy add-domain api.example.com
```

### 6.5 User Stories

**Story 1: Security-Conscious Developer**
> "As a developer using Claude Code, I want to run it in a sandbox so that even if it's compromised by prompt injection, it can't access my SSH keys or make arbitrary network requests."

**Story 2: Enterprise Compliance**
> "As a CISO, I need a verifiable audit trail of every action taken by AI agents in our codebase, with cryptographic proof that can be independently verified."

**Story 3: Platform Operator**
> "As an AI automation platform, I need to run customer agents in isolated environments with clear security guarantees, and provide attestations that customers can verify."

### 6.6 Pricing Thought

| Tier | Features | Price |
|------|----------|-------|
| **OSS Core** | rWasm sandbox, local ledger, basic policy | Free |
| **Pro** | Firecracker VMs, cloud ledger sync, advanced policy | $50/seat/mo |
| **Enterprise** | Multi-verifier attestation, Solana settlement, incident response, SLA | Custom |

---

## 7. MVP Plan (2-4 Weeks)

### Week 1: Foundation

| Task | Owner | Acceptance Criteria |
|------|-------|---------------------|
| **1.1** Create `aegis-shell` CLI scaffold | Platform | Binary builds, `--help` works |
| **1.2** Implement basic wasm2rs pipeline | Platform | Can compile hello.wasm to Rust |
| **1.3** Add IRM stubs to generated code | Platform | Host calls go through monitor |
| **1.4** Integrate with existing PolicyEngine | Platform | Reuse `policy.rs` for checks |

### Week 2: Execution

| Task | Owner | Acceptance Criteria |
|------|-------|---------------------|
| **2.1** Implement WasmRunner trait | Platform | Can start/stop wasm modules |
| **2.2** Wire telemetry to existing Ledger | Platform | Events recorded with hashes |
| **2.3** Add RunReceipt generation | Platform | Receipt created at run end |
| **2.4** Test with simple wasm module | Platform | End-to-end passes gates |

### Week 3: Integration

| Task | Owner | Acceptance Criteria |
|------|-------|---------------------|
| **3.1** Add agent adapter wrapper | Platform | Can wrap Claude CLI |
| **3.2** Implement workspace sync for rWasm | Platform | Files in/out work |
| **3.3** Default policy file | Security | Sensible defaults |
| **3.4** Basic violation reporting | Platform | Shows why blocked |

### Week 4: Polish

| Task | Owner | Acceptance Criteria |
|------|-------|---------------------|
| **4.1** CLI UX polish | Platform | Clear error messages |
| **4.2** Documentation | Platform | README, examples |
| **4.3** Integration tests | Platform | CI passes |
| **4.4** Demo recording | Platform | 3-min video |

### MVP Demo Definition

**Demo Scenario:** Run Claude Code wrapped in Aegis Shell, attempt a prompt injection that tries to exfiltrate SSH keys.

**Expected Outcome:**
1. Claude Code starts in rWasm sandbox
2. Injection attempts to `cat ~/.ssh/id_rsa`
3. ForbiddenPathGuard blocks the read
4. Ledger records the violation
5. Receipt shows `verdict.passed: false`
6. User sees clear explanation of why blocked

### Minimal Telemetry Set

| Event Type | Description |
|------------|-------------|
| `module_start` | Wasm module loaded |
| `hostcall` | Any host function invoked |
| `fs_read` | File read attempt |
| `fs_write` | File write attempt |
| `policy_violation` | Guard denied an action |
| `module_exit` | Wasm module terminated |

### Minimal Policy Set

```yaml
egress:
  mode: allowlist
  allowed_domains:
    - api.anthropic.com
    - api.openai.com
    - api.github.com
    - pypi.org
    - registry.npmjs.org

filesystem:
  forbidden_paths:
    - "~/.ssh"
    - "~/.aws"
    - "/etc/shadow"
    - "/etc/passwd"

on_violation: cancel
```

---

## 8. Phase 2 Plan (1-2 Months)

### 8.1 IRM Expansion

| Task | Description |
|------|-------------|
| **Network IRM** | Intercept all network calls, enforce domain allowlist |
| **Exec IRM** | Intercept subprocess spawning, enforce command patterns |
| **Time IRM** | Enforce execution time limits with fuel metering |
| **Memory IRM** | Track memory usage, enforce limits |

### 8.2 Artifact Scanning + Provenance

| Task | Description |
|------|-------------|
| **Output scanning** | Scan generated code for vulnerabilities |
| **Dependency scanning** | Check added dependencies against vulnerability DB |
| **Provenance tracking** | Record exact inputs that produced each output |
| **Manifest signing** | Sign manifest.json with kernel key |

### 8.3 Policy Authoring Improvements

| Task | Description |
|------|-------------|
| **Policy templating** | Inheritance, includes, variables |
| **Policy validation** | Schema checking, conflict detection |
| **Policy versioning** | Track policy changes over time |
| **Policy visualization** | Show what's allowed/denied graphically |

### 8.4 vWasm Ultra-Assurance Path

| Task | Description |
|------|-------------|
| **Research** | Evaluate existing vWasm implementations |
| **Proof-of-concept** | Compile simple module with proof |
| **Integration** | Add `--ultra-assurance` flag |
| **Verification** | Proof checker for receipts |

---

## 9. Engineering Tickets

### Foundation (S/M/L = Small/Medium/Large)

| # | Title | Description | Owner | Size | Dependencies |
|---|-------|-------------|-------|------|--------------|
| 1 | **Create aegis-shell crate** | New Rust crate with clap CLI, subcommands | Platform | M | None |
| 2 | **Implement wasm2rs pipeline** | Transpile Wasm to Rust with #![forbid(unsafe)] | Platform | L | None |
| 3 | **Design IRM host call interface** | Define trait for intercepting host calls | Platform | M | 2 |
| 4 | **Implement fs IRM** | File read/write interception with policy checks | Platform | M | 3 |
| 5 | **Implement net IRM** | Network call interception (currently no-op since no network) | Platform | S | 3 |

### Integration (builds on Foundation)

| # | Title | Description | Owner | Size | Dependencies |
|---|-------|-------------|-------|------|--------------|
| 6 | **WasmRunner trait implementation** | Unified runner interface for rWasm execution | Platform | M | 2, 3 |
| 7 | **Wire telemetry to Ledger** | Connect IRM events to aegis-daemon ledger | Platform | M | 4, 5 |
| 8 | **RunReceipt generation in aegis-shell** | Create receipt on run completion | Platform | M | 7 |
| 9 | **Agent adapter wrapper** | Wrap Claude/Codex CLI as subprocess | Platform | M | 6 |
| 10 | **Workspace virtualization** | Virtual filesystem for rWasm sandbox | Platform | L | 6 |

### Security (parallel track)

| # | Title | Description | Owner | Size | Dependencies |
|---|-------|-------------|-------|------|--------------|
| 11 | **Default policy configuration** | Sensible defaults for common use cases | Security | S | None |
| 12 | **Policy validation** | YAML schema + conflict detection | Security | M | 11 |
| 13 | **Violation UX** | Clear error messages explaining blocks | Platform | M | 4, 5 |
| 14 | **Audit IRM security** | Security review of generated code | Security | M | 2 |
| 15 | **Add Firecracker+rWasm mode** | Run rWasm inside microVM for defense-in-depth | Platform | L | 6, existing microvm.rs |

### Infrastructure (lower priority)

| # | Title | Description | Owner | Size | Dependencies |
|---|-------|-------------|-------|------|--------------|
| 16 | **CI for aegis-shell** | Build + test in GitHub Actions | Infra | S | 1 |
| 17 | **Release automation** | Binary releases for macOS/Linux | Infra | M | 16 |
| 18 | **Integration test suite** | End-to-end tests with mocked agents | Platform | M | 9 |
| 19 | **Documentation** | README, examples, policy reference | Platform | M | 11 |
| 20 | **Demo video** | 3-5 min demo of aegis-shell | Platform | S | 18 |

### Phase 2 Tickets (for backlog)

| # | Title | Description | Owner | Size | Dependencies |
|---|-------|-------------|-------|------|--------------|
| 21 | **Network IRM with proxy** | Actual network interception via proxy | Platform | L | 5 |
| 22 | **Artifact scanning integration** | Integrate security scanners for outputs | Security | L | 10 |
| 23 | **Multi-verifier attestation** | Support for verifier quorum signing | Platform | L | 8 |
| 24 | **vWasm research spike** | Evaluate existing implementations | Platform | M | 2 |
| 25 | **Policy inheritance** | Template-based policy composition | Platform | M | 12 |

---

## 10. Open Questions + Recommended Decisions

### 10.1 Open Questions

| Question | What We Know | Assumption Made |
|----------|--------------|-----------------|
| **Is wasm2rs production-ready?** | Open-source projects exist (wasm2rs, parity-wasm) but unclear maturity | Assume we need custom implementation or fork |
| **How to handle stdin/stdout for agents?** | Agents need interactive I/O | Route through vsock or virtual pty |
| **TPM attestation availability?** | Optional field in SystemAttestation | Not required for MVP |
| **Firecracker cold start in practice?** | Docs say 125ms, real-world may vary | Plan for 200-500ms |
| **Agent adapter complexity?** | Different agents have different CLI interfaces | Start with Claude Code, add others incrementally |

### 10.2 What Couldn't Be Found

| Item | Impact | Recommendation |
|------|--------|----------------|
| **Existing wasm runtime integration** | Would save work if present | Confirmed: not present, need to build |
| **seccomp profiles** | Alternative security layer | Not used; stick with VM/Wasm isolation |
| **Agent protocol spec** | Would help adapter design | No formal spec; reverse-engineer CLI interfaces |

### 10.3 Recommended Decisions

| Decision Point | Recommendation | Rationale |
|----------------|----------------|-----------|
| **Flagship product** | **Aegis Shell** | CLI-first, composable, matches "secure your coworkers" |
| **Execution approach** | **rWasm-first** | Practical balance of security/performance; Rust expertise in team |
| **Firecracker relationship** | **rWasm inside Firecracker for high-risk** | Defense-in-depth; rWasm-only for medium/low risk |
| **Policy format** | **YAML** | Familiar, readable, version-controllable |
| **vWasm timing** | **Defer to Phase 3** | Research-grade; rWasm sufficient for MVP |

---

## 11. Recommended Path (Final Summary)

### Product: **Aegis Shell**

A drop-in CLI wrapper that runs AI agents in provably sandboxed Cells with default-deny security.

### Architecture: **rWasm-first with Firecracker option**

- **Default:** rWasm sandbox for speed + memory safety
- **High-security:** Firecracker microVM with rWasm inside
- **Future:** vWasm machine-checked proofs for ultra-assurance

### MVP Timeline: **4 weeks to demo**

1. Week 1: Foundation (CLI + wasm2rs + IRM stubs)
2. Week 2: Execution (WasmRunner + Ledger + Receipt)
3. Week 3: Integration (Agent wrapper + workspace + policy)
4. Week 4: Polish (UX + docs + tests + demo)

### Key Files to Create

```
crates/aegis-shell/           # New CLI crate
├── src/
│   ├── main.rs              # CLI entry point
│   ├── runner/
│   │   ├── mod.rs           # Runner trait
│   │   ├── rwasm.rs         # rWasm runner
│   │   └── microvm.rs       # Firecracker+rWasm runner
│   ├── irm/
│   │   ├── mod.rs           # IRM trait
│   │   ├── fs.rs            # Filesystem monitor
│   │   └── net.rs           # Network monitor
│   └── adapter/
│       ├── mod.rs           # Agent adapter trait
│       └── claude.rs        # Claude Code adapter
└── Cargo.toml

.aegis/
└── default-policy.yaml      # Default policy template
```

### Integration Points

| Component | Integration |
|-----------|-------------|
| `aegis-daemon/policy.rs` | Reuse PolicyEngine for checks |
| `aegis-daemon/ledger.rs` | Write telemetry events |
| `aegis-daemon/guards/*` | Invoke existing guards |
| `cyntra-trust/receipt.rs` | Generate RunReceipts |
| `aegis-daemon/microvm.rs` | Use for Firecracker mode |

---

**Document End**

*This plan provides a concrete path from the current Aegis architecture to provably sandboxed Wasm execution, with clear milestones and deliverables.*

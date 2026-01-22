# Cyntra Aegis OS: Kernel-Level Enforcement (KLE) v1

Status: Draft implementation + design spec  
Audience: Aegis OS / Cyntra kernel / aegis-daemon contributors  
Related:
- `docs/specs/cyntra-aegis-net-design-axioms.md` (top-level invariants: no ambient authority, sealed domains, anti-brick doctrine)
- `docs/specs/cyntra-aegis-cyber-warfare-defense.md` (threat model + platform blueprint)
- `docs/specs/cyntra-aegis-ghidra-pentest-tooling.md` (range tooling and capability boundaries)
- `docs/specs/cyntra-aegis-local-vault.md` (single-host microVM image layering: shared base + CoW overlays)

## 0) Why this exists (and why it’s scary)

Kernel-level enforcement gives you “can’t bypass from user space” control, but it also multiplies blast radius. The CrowdStrike July 2024 Windows incident (a content/config update triggering a kernel-path failure) is the canonical reminder: **data can brick machines just like code** if the kernel path trusts it.

This spec’s core thesis:

1. **Do kernel-level enforcement**, but only via **upstream, well-audited kernel frameworks** (LSM/AppArmor, seccomp, cgroups, nftables, optional eBPF).
2. Keep kernel-resident logic **tiny, total, bounded, and non-parsing**.
3. Put everything complex (decoding, heuristics, detection, updates, reporting) in **user space**, in `aegis-daemon`.
4. Treat **policy/content** as **untrusted input**; apply **fleet-grade safety rails** (staged rollout, auto-halt, rollback, last-known-good).

This aligns with the repo’s current Aegis direction:

- In-process guards: `kernel/src/cyntra/aegis/*`
- User-space daemon and ledger: `crates/aegis-daemon/*`
- OS hardening and microVM infra: `aegis-nix/*`

## 1) Goals / Non-goals

### Goals

1. **Kernel-level containment** for Cyntra executions on Aegis OS:
   - File write boundaries (allowed roots + forbidden paths)
   - Network egress boundaries (deny-all / allowlist / open; domain allowlist via proxy)
   - Process execution boundaries (deny patterns, unsafe binaries, privilege-limiting)
2. **Low blast radius** by construction:
   - No bespoke kernel driver parsing rich “content” formats
   - Runtime policy updates do not require changing ring-0 code
3. **Deterministic, auditable telemetry**:
   - Append-only ledger with integrity root
   - Run attribution that can’t be forged by the workload
4. **Provider-agnostic** integration:
   - Local provider on Aegis OS
   - MicroVM workcells (Firecracker)
   - Future: other sandboxes (E2B/Modal) with best-effort

### Non-goals (v1)

- “Full EDR” for the entire host (all user sessions and system services).
- A stealth/tamper-proof agent against **root** on the host.
- In-kernel “deep packet inspection” (SNI/HTTP parsing in kernel).
- ML/anomaly detection in the hot path.

## 2) Threat model and assumptions

### Threats we target

- Untrusted workloads (LLM agent toolchains) attempting:
  - Secret exfiltration
  - Unauthorized filesystem writes
  - Running dangerous commands (destructive or persistence)
  - Bypassing user-space instrumentation
- Operator mistakes:
  - Bad policy updates
  - Bad content/signature pipeline
  - Misconfiguration of allowlists/deny rules

### Assumptions

- The Aegis OS base image (kernel + `aegis-daemon`) is trusted at boot.
- Workloads run as unprivileged users; they do not have CAP_SYS_ADMIN/CAP_BPF/etc.
- Admins can disable controls; the system focuses on **tamper-evidence**, not stealth.

## 3) Current state (repo grounding)

### What exists today

- **Python in-process enforcement** (best-effort; provider-emitted events only):
  - Engine: `kernel/src/cyntra/aegis/engine.py`
  - Guards: `kernel/src/cyntra/aegis/guards/*`
  - Shield adapter: `kernel/src/cyntra/shields/aegis_shield.py`
- **User-space daemon** with policy checks + SQLite ledger:
  - RPC server: `crates/aegis-daemon/src/server.rs`
  - Guards + policy: `crates/aegis-daemon/src/guards/*`, `crates/aegis-daemon/src/policy.rs`
  - Ledger: `crates/aegis-daemon/src/ledger.rs`
  - System attestation: `crates/aegis-daemon/src/attestation.rs`
- **Aegis OS hardening** (AppArmor, auditd, sysctls, firewall):
  - `aegis-nix/modules/hardening/default.nix`
- **MicroVM scaffolding** (Nix module + optional daemon feature):
  - NixOS microVM templates: `aegis-nix/modules/ranges/default.nix`
  - Firecracker manager (feature-gated): `crates/aegis-daemon/src/microvm.rs`
- **Egress proxy** (wired into daemon lifecycle; per-run mapping + fail-closed; records deny decisions into the ledger):
  - `crates/aegis-daemon/src/proxy.rs`

### Key gaps this spec fills

- Enforcement is currently **not kernel-level** for most relevant actions (child processes, arbitrary file writes, outbound connects).
- There is no **run-attribution primitive** in the OS/kernel path (everything is “best effort” from provider code).
- MicroVM execution and egress proxy are present but **not integrated** (and microVM is currently not built/enabled).

## 4) Architecture overview

### Layered enforcement strategy

We implement kernel-level enforcement using a layered strategy with strict roles:

1. **Kernel frameworks (host)**: provide the enforcement primitive.
2. **Tiny policy adapter**: compiles policy into bounded kernel-consumable form.
3. **User-space daemon (`aegis-daemon`)**: policy management, telemetry aggregation, ledger, response orchestration.
4. **Workcell isolation**: prefer Firecracker microVMs to reduce host blast radius.

### Dataflow (high level)

```
           ┌──────────────────────────────────────────────────────┐
           │ Cyntra Kernel (scheduler/dispatcher/verifier)         │
           └───────────────┬──────────────────────────────────────┘
                           │ start_run(run_id, policy, provider)
                           ▼
           ┌──────────────────────────────────────────────────────┐
           │ aegis-daemon (user space)                              │
           │ - policy compiler + LKG                                │
           │ - run sandbox orchestration (systemd scope or microVM) │
           │ - egress proxy (domain allowlist)                      │
           │ - telemetry ingest (auditd/eBPF/proxy/agent)           │
           │ - ledger + root + attestation                          │
           └───────────────┬──────────────────────────────────────┘
                           │ applies kernel frameworks
                           ▼
           ┌──────────────────────────────────────────────────────┐
           │ Host kernel enforcement (NO rich parsing):             │
           │ - AppArmor/LSM for file/exec confinement               │
           │ - seccomp via systemd SystemCallFilter                 │
           │ - cgroup network filters (systemd IPAddressAllow/Deny) │
           │ - nftables to force microVM egress via proxy           │
           └───────────────┬──────────────────────────────────────┘
                           │ isolates + runs
                           ▼
           ┌──────────────────────────────────────────────────────┐
           │ Workload execution                                     │
           │ - Local: systemd scope + AppArmor profile              │
           │ - Preferred: Firecracker microVM workcell              │
           └──────────────────────────────────────────────────────┘
```

## 5) Kernel-level primitives (what we use, and why)

### 5.1 Filesystem enforcement

**Primary primitive (host): AppArmor (LSM)**  
Rationale: forbidden-path / allowed-root policies are fundamentally path-based in the Cyntra `SecurityPolicy`. AppArmor is purpose-built for this in kernel space and handles the subtle cases better than “string prefix checks” in user space.

Rules:
- Deny writes outside `allowed_write_roots`.
- Deny any access to `forbidden_paths` (read + write).
- Mount the run workspace and toolchain dependencies in a controlled way.

**Implementation approach (v1)**
- Generate per-run AppArmor profiles from compiled policy.
- Load/attach via systemd (`AppArmorProfile=`) or `aa-exec` for local runs.
- Keep profiles small and template-driven.

### 5.2 Process / syscall enforcement

**Primary primitive: seccomp via systemd** (`SystemCallFilter=`, `SystemCallArchitectures=`, `RestrictAddressFamilies=`, `NoNewPrivileges=`, capability bounding)

Rationale: seccomp is kernel-level containment with a mature implementation; systemd gives us a stable interface and avoids writing kernel code.

Policy mapping (examples):
- `deny_exec_patterns`: in v1 this remains user-space “preflight deny” (see §8), because kernel argv matching is error-prone and often incomplete. We instead rely on:
  - reducing the available binaries in the execution environment
  - seccomp restricting risky syscalls
  - AppArmor restricting `ix`/`px` exec transitions where needed

### 5.3 Network enforcement

**Two-tier model (required for safety)**

1. **Kernel-level “force traffic through proxy”** (no domain parsing in kernel):
   - Local runs: use systemd `IPAddressAllow=` / `IPAddressDeny=` to limit direct connects to:
     - loopback
     - the Aegis egress proxy IP/port (host-local)
     - explicit CIDRs if policy allows
   - MicroVM runs: nftables/firewall rules restrict the microVM interface so it can only reach:
     - Aegis proxy and DNS proxy
2. **User-space domain allowlist**:
   - `crates/aegis-daemon/src/proxy.rs` enforces `allowed_domains` / `deny_domains` on DNS + TLS SNI + HTTP Host.
   - This is restartable, testable, and updatable without kernel blast radius.

Rationale: domain enforcement requires parsing. Parsing belongs in user space.

### 5.4 Telemetry

**v1 telemetry sources**
- `auditd` (host): exec/open/connect signals with kernel provenance.
- Aegis egress proxy logs (host): domain decisions.
- Provider-reported events (Cyntra ledger): “best effort” correlation.

**v2 optional telemetry**
- eBPF tracepoints for richer and cheaper signals, still avoiding rich parsing.

## 6) Policy model and compilation

### 6.1 Source-of-truth policy

The canonical policy schema is `SecurityPolicy` in:

- `kernel/src/cyntra/manifests/schema.py`

This is the per-run policy attached to toolchain manifests.

### 6.2 Compiled policy forms

We define a compilation boundary:

- **Input**: `SecurityPolicy` (rich, user-oriented)
- **Output**: bounded “compiled artifacts” per enforcement primitive:
  - `apparmor_profile` (text, template-expanded)
  - `systemd_unit_overrides` (a stable set of sandbox properties)
  - `nftables_ruleset` (for microVM interface + proxy forcing)
  - `proxy_policy` (domain allowlist/deny rules, per-run mapping)

The rule is: **the kernel never sees the rich schema**; it only sees kernel-native config (AppArmor/seccomp/cgroup filters/nftables) produced by a bounded compiler.

### 6.3 Policy validation requirements

Treat policy inputs as untrusted:

- Strict JSON schema validation (size bounds, types, max list lengths).
- Normalize/deny ambiguous patterns:
  - Paths are normalized (no `..`, no NUL, no weird separators).
  - Domains must be ASCII/punycode-normalized and lowercase.
- Compilation is total:
  - Unknown fields ignored or rejected (versioned).
  - Invalid policies do not crash services; they are rejected and do not apply.

## 7) Run attribution (the critical missing primitive)

Kernel enforcement only helps if we can attribute events to a run reliably.

### v1 attribution mechanism (host)

- Every Cyntra run executes inside a dedicated **systemd scope** / **cgroup** named by `run_id`.
- Telemetry sources (auditd/eBPF/proxy) map PID → cgroup → run_id.

### v1 attribution mechanism (microVM)

- Each microVM gets a distinct:
  - tap interface MAC/IP, and/or
  - vsock CID
- The proxy maps `source_ip`/`vsock` → `run_id`.

## 8) `aegis-daemon` responsibilities (authoritative control plane)

`aegis-daemon` becomes the authoritative enforcement control plane on Aegis OS:

1. Store and validate policy (per-run + defaults).
2. Create a run sandbox:
   - Local: launch via systemd scope with sandboxing + AppArmor profile.
   - MicroVM: spawn Firecracker VM with constrained networking and a guest agent.
3. Operate the egress proxy and enforce per-run policy.
4. Ingest telemetry and write it to:
   - Aegis ledger (SQLite, integrity root)
   - Cyntra ledger (via Cyntra kernel integration)
5. Provide response actions:
   - cancel: kill scope/VM
   - isolate: drop network (nftables/cgroup), freeze scope
   - revoke: revoke secrets (Cyntra integration)
   - escalate/speculate_vote: signal Cyntra router

### 8.1 Privilege separation (required)

To keep blast radius low and avoid “daemon needs CAP_SYS_ADMIN”:

- **`aegis-daemon` (unprivileged)**: policy compilation, proxy, telemetry ingestion, ledger, RPC.
- **`aegis-kernel-loader` (privileged, tiny)**: applies kernel primitives that require elevated privileges:
  - load/attach AppArmor profiles (if not delegated to systemd)
  - install nftables rules for microVM interfaces
  - (optional) load pinned eBPF programs / maps

The loader should:
- accept only bounded, versioned “compiled artifacts”
- verify the caller identity (peer credentials + optional Ed25519-signed RPC)
- be restartable and idempotent
- never parse rich policies

On NixOS/Aegis OS, the loader is part of the OS generation and updates only with the OS.

## 9) RPC API (proposed additions)

Today the daemon exposes (examples): `aegis.check_execution`, `aegis.record_event`, `aegis.start_run`, `aegis.complete_run` in `crates/aegis-daemon/src/server.rs`.

To support kernel-level enforcement with per-run policy, we add:

### 9.1 Run lifecycle and policy

- `aegis.create_run`
  - input: `run_id`, `policy`, `provider_mode`, `workdir`, `toolchain`, `requested_capabilities`
  - output: `run_handle` describing how to execute (systemd scope command or microVM handle)
- `aegis.set_run_policy`
  - input: `run_id`, `policy`, `policy_version`
  - semantics: validate + compile; apply atomically; keep last-known-good
- `aegis.get_run_policy`
- `aegis.close_run` (supersedes/aliases `complete_run`)

### 9.2 Containment actions

- `aegis.cancel_run`
- `aegis.isolate_run`
- `aegis.revoke_run_secrets`

### 9.3 Telemetry + health

- `aegis.ingest_kernel_events` (optional; if not direct ingestion)
- `aegis.stats` (crash counters, blocked egress counts, policy rejects)

### 9.4 RPC schema notes (normative)

- All RPC inputs are size-bounded (e.g., max policy JSON size; max list lengths).
- All RPC methods are versioned either by:
  - `params.schema_version`, or
  - method versioning (`aegis.create_run.v1`), if we want explicit evolution.
- Unknown fields are rejected by default for security-sensitive payloads (policies, compiled artifacts).

## 10) Integration points in Cyntra (proposed)

### 10.1 Local provider: execute via `aegis-daemon` (Aegis OS only)

Modify local execution so that the actual toolchain command runs in a systemd scope with daemon-provided sandbox parameters.

Target code: `kernel/src/cyntra/providers/local/provider.py`

High-level change:
- Instead of directly calling `asyncio.create_subprocess_exec/shell`, call:
  1) `aegis.create_run(run_id, policy, …)` to get execution handle
  2) execute via `systemd-run` / `systemd-run --scope` with:
     - `AppArmorProfile=...`
     - `IPAddressDeny/Allow` per policy
     - `NoNewPrivileges=yes`, `CapabilityBoundingSet=`, `SystemCallFilter=...`
- Keep user-space preflight checks as additional guardrails, but not authoritative.

### 10.2 Shield model: daemon becomes authoritative for Aegis OS

Today, Aegis checks exist in two places:
- Python engine: `kernel/src/cyntra/aegis/engine.py`
- Rust daemon: `crates/aegis-daemon/*`

On Aegis OS we should consolidate:
- Shield becomes a thin adapter that queries `aegis-daemon` for violations and actions.
- Python guards remain for non-Aegis environments, but are explicitly “best effort”.

## 11) Update safety rails (avoid “brick the world”)

### 11.1 Treat policy/content as untrusted input

- “Fail sanely” is a reliability best practice: validate configuration, and on bad input continue operating in the previous state while alerting. Aegis applies the same rule to policy/content updates.

- Schema validate and size-bound twice:
  - at producer (Cyntra kernel)
  - at consumer (`aegis-daemon`)
- Compilation is deterministic and total.
- Unknown schema versions: reject and keep last-known-good.

### 11.1.1 Last-known-good (LKG) rules (normative)

For every run, the system maintains:

- `policy_requested`: the policy Cyntra asked for
- `policy_compiled`: the bounded compiled artifacts
- `policy_active`: the policy currently enforced by kernel primitives

Rules:

1. `policy_active` updates only after compilation + validation succeeds.
2. If compilation fails, `policy_active` remains unchanged.
3. If compilation succeeds but kernel-application fails, `policy_active` remains unchanged and the run is blocked (strict mode) or downgraded (per config).

### 11.2 Separation of update domains

To keep blast radius low:

- **Kernel primitives** (kernel, AppArmor, systemd, nftables) update only via **NixOS generation updates**.
- **Policies** update at runtime, but only in bounded forms and with atomic rollback.
- If we later add custom eBPF programs, they must be treated as “kernel-domain” updates: update only with OS generation + canaries.

### 11.3 Staged rollout + auto-halt

Even for policy updates:

- Canary rings (1% → 5% → 25% → 100%)
- Automated halting triggers:
  - daemon crash loops
  - spike in policy compilation rejects
  - spike in denied-but-expected traffic (proxy error budget)

### 11.4 Rollback that works in boot loops

Design requirement:

- Keep at least N previous NixOS generations available.
- Mark “boot good” only after:
  - `aegis-daemon` healthy
  - proxy healthy (if enabled)
  - (optional) microVM subsystem healthy
  - minimum uptime threshold
- If boot fails repeatedly, automatically roll back to last-known-good generation.

Implementation detail is OS/bootloader-specific; Aegis OS should adopt a boot counting/rollback mechanism compatible with its chosen bootloader (systemd documents a concrete “automatic boot assessment” flow for `systemd-boot`).

## References (selected)

- Google SRE Book (best practice “Fail Sanely”): https://sre.google/sre-book/service-best-practices/
- Google SRE Workbook (canarying releases): https://sre.google/workbook/canarying-releases/
- systemd Automatic Boot Assessment (boot counting + rollback): https://systemd.io/AUTOMATIC_BOOT_ASSESSMENT/
- Firecracker overview (microVM isolation baseline): https://firecracker-microvm.github.io/

## 12) Failure modes and “fail safe” behavior

### 12.1 Policy invalid / cannot compile

Required behavior:
- Reject new policy.
- Keep last-known-good policy active.
- Emit an attested violation/alert event (“policy_rejected”) into the ledger.

### 12.2 `aegis-daemon` crash or restart

Required behavior:
- systemd restarts the service.
- Kernel primitives (AppArmor/seccomp/cgroup filters/nftables) remain enforced.
- New runs block until daemon is healthy (depending on configured strictness).

### 12.3 Proxy failure

Default stance:
- **Fail closed** for network egress (deny), because open egress is the most damaging failure.

## 12.4 Integrity primitives (ledger + receipts)

The daemon’s ledger is the substrate for RunReceipts (`crates/cyntra-trust/src/receipt.rs` expects cryptographic hashes).

Requirements:

- Use a modern cryptographic hash for:
  - event hash chaining
  - ledger root
  - compiled policy artifact digests
- Produce a deterministic ledger root computation (Merkle or ordered hash chain).

Note: `crates/aegis-daemon/src/ledger.rs` currently uses MD5 and a simplified “merkle root”. Upgrading to SHA-256 or BLAKE3 is strongly recommended before treating the root as a security commitment.

## 13) Implementation roadmap (phased)

### Phase 0 — Policy + per-run API foundation

1. Add per-run policy support in daemon:
   - storage, validation, compilation outputs, LKG behavior
2. Add new RPC methods (`create_run`, `set_run_policy`, `cancel_run`, …)
3. Add a stable internal “compiled policy” representation and versioning

Deliverable: daemon can accept a run policy and report its compiled artifacts without executing anything.

### Phase 1 — Egress proxy + forced proxy routing

1. Wire `EgressProxy` lifecycle into daemon startup (`crates/aegis-daemon/src/proxy.rs`).
2. Implement per-run mapping (source IP/vsock → run_id).
3. Add nftables/systemd network restrictions so workloads can only reach the proxy.

Deliverable: domain allowlist is enforced even if workloads bypass user-space instrumentation.

### Phase 2 — Local provider kernel-level sandboxing (systemd + AppArmor)

1. Local provider runs workloads under systemd scopes with sandboxing.
2. Generate and attach AppArmor profiles per run.
3. Add auditd ingestion and cgroup-based run attribution.

Deliverable: forbidden writes and direct egress are blocked in kernel for local runs.

### Phase 3 — MicroVM workcells (preferred execution mode)

1. Enable/build the Firecracker feature in Aegis OS packaging:
   - `aegis-nix/packages/aegis-daemon/default.nix` enables `firecracker`
2. Integrate `MicrovmManager` into daemon lifecycle (`crates/aegis-daemon/src/microvm.rs`).
3. Implement a guest-side `aegis-agent` that:
   - receives policy
   - emits telemetry to host via vsock
   - provides a simple command runner interface
4. Implement Aegis Local Vault (ALV) to provision microVM roots efficiently:
   - shared, signed base image
   - per-run copy-on-write overlays
   - fast reset by deleting overlays
   - v1 baseline: Firecracker-only + ephemeral overlays
   - see `docs/specs/cyntra-aegis-local-vault.md`

Deliverable: most workloads run in microVMs with enforced host egress control and guest telemetry.

### Phase 4 — Optional: eBPF telemetry/enforcement upgrades

Add eBPF tracepoints (and optionally BPF-LSM) for:
- lower overhead exec/open/connect telemetry
- finer-grained network controls

Deliverable: higher fidelity telemetry with minimal kernel logic, still no rich parsing in kernel.

## 14) Testing strategy

### Unit tests

- Policy validation and compilation (path/domain normalization).
- Proxy parsing and allow/deny behavior (DNS, TLS SNI, HTTP Host).
- Ledger integrity root verification.

### Integration tests (NixOS VM)

- Local run:
  - attempt write outside allowed root → blocked
  - attempt read/write forbidden path → blocked
  - attempt connect to non-allowlisted domain → blocked
- MicroVM run:
  - verify microVM cannot reach internet except via proxy
  - verify proxy enforces allowlist per run

### Safety tests

- Corrupt policy blob → daemon rejects and keeps LKG.
- Crash proxy process → egress fails closed.
- Crash daemon → enforcement persists, daemon restarts.

## 15) Open questions

1. What is the canonical *default* policy for Aegis OS:
   - repo defaults diverge today (`SecurityPolicy` defaults vs `PolicyConfig::default`)?
2. How do we want to represent/compile `deny_exec_patterns` for kernel-level enforcement (if ever)?
3. Do we want to ingest auditd on the host, or prefer eBPF tracepoints as the default telemetry source?
4. How should `aegis-daemon` and Cyntra kernel coordinate containment actions (authoritative source, retries, idempotency)?

## Appendix A: Concrete systemd sandbox mapping (v1)

This appendix is illustrative; the exact properties must match the systemd version shipped in Aegis OS.

### A.1 Baseline hardening for all runs

- `NoNewPrivileges=yes`
- `PrivateTmp=yes`
- `PrivateDevices=yes` (if compatible with tooling)
- `ProtectSystem=strict`
- `ProtectHome=true` (or tighter, depending on workspace mount strategy)
- `ProtectKernelTunables=true`
- `ProtectKernelModules=true` (note: this may block eBPF loaders; keep loaders separate)
- `ProtectControlGroups=true`
- `LockPersonality=true`
- `RestrictSUIDSGID=true`
- `RestrictRealtime=true`
- `MemoryDenyWriteExecute=true` (note: may break JITs)
- `SystemCallArchitectures=native`
- `SystemCallFilter=@system-service ~@privileged ~@resources` (tighten per toolchain)
- `RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6` (tighten if possible)

### A.2 Network mapping

Policy `egress_mode` maps to:

- `deny_all`:
  - `IPAddressDeny=any`
  - (optional) `RestrictAddressFamilies=AF_UNIX`
- `allowlist`:
  - `IPAddressDeny=any`
  - `IPAddressAllow=127.0.0.1/8`
  - `IPAddressAllow=<aegis-proxy-ip>/32`
  - `IPAddressAllow=<explicit CIDRs from policy.allowed_ip_cidrs>`
- `open`:
  - no IPAddress rules (still consider egress proxying for telemetry and future tightening)

## Appendix B: Example local-run execution handle

When Cyntra asks to run a command locally, `aegis.create_run` returns something like:

```json
{
  "run_id": "run_123",
  "mode": "systemd_scope",
  "scope_name": "aegis-run-run_123.scope",
  "env": {
    "CYNTRA_RUN_ID": "run_123",
    "CYNTRA_RUN_DIR": "/var/lib/cyntra/runs/run_123"
  },
  "exec": {
    "argv": ["systemd-run", "--scope", "--unit=aegis-run-run_123", "--property=NoNewPrivileges=yes", "--", "/path/to/toolchain"]
  }
}
```

The provider then executes the returned `argv` instead of launching the toolchain directly.

## Appendix C: Policy store layout (host)

Recommended host filesystem layout:

```
/var/lib/aegis/
  ledger/                  # SQLite DB + integrity metadata
  policy/
    lkg.json                # last-known-good source policy (per scope: global/per-run)
    lkg.compiled/           # last-known-good compiled artifacts
    runs/<run_id>/
      policy.json
      policy.compiled/
      apply.log
  proxy/
    blocked.jsonl
    metrics.json
```

Constraints:
- `policy.compiled/` must contain only bounded artifacts produced by the compiler.
- Updates to `lkg.*` are atomic (write new → fsync → rename).

## Appendix D: NixOS module changes (Aegis OS)

The Aegis OS Nix module already sets up:
- `/run/aegis` socket directory
- daemon service user/group and hardening
- a Cyntra kernel service that depends on `aegis-daemon`

Changes required by this spec:

1. Fix service readiness semantics if `Type=notify` is retained (daemon must sd_notify), or switch to `Type=simple`.
2. Add a privileged `aegis-kernel-loader` service (root or minimal caps).
3. Enable optional daemon features needed for microVM/proxy:
   - e.g. build with `firecracker` feature and add runtime deps
4. Add firewall/nftables integration to:
   - force microVM egress through the proxy
   - prevent bypass via direct NAT routes

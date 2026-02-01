# Aegis OS: MicroVM-First Workcells (v1 Build Plan)

**Document Type:** Implementation Plan  
**Status:** Draft  
**Timeline:** 4–8 weeks (v1)  
**Last Updated:** 2026-01-13

---

## Executive Summary

“Agent swarms” make reconnaissance, exploitation, and lateral movement cheap. Aegis OS should make every step expensive by default via **containment (microVMs)**, **identity-bound policy**, and **fast automated recovery**—without introducing a “one bad update bricks the fleet” failure mode.

This plan targets a **microVM-first v1** where Cyntra run steps execute inside **ephemeral Firecracker microVM workcells** with:

- a **tiny host-side control plane** (`aegis-daemon`, unprivileged)
- a **tiny privileged primitive loader** (`aegis-kernel-loader`, bounded RPC)
- a **guest agent** (`aegis-agent`) over **Firecracker vsock**
- enforced **default-deny egress** via a local proxy + host firewall rules
- **verifiable, tamper-evident telemetry** (ledger + optional replication)

---

## v1 Goals (Definition of Done)

### Containment + Execution
- **Every Cyntra step executes inside a per-run microVM** (or a per-step microVM if finer isolation is needed).
- Host remains stable if the guest crashes (restart/replace workcell, keep kernel alive).

### Connectivity (Safe-by-default)
- **Default deny egress** from microVMs.
- If egress is enabled, it is **forced through Aegis proxy** (DNS + HTTP/HTTPS mediation).

### Telemetry + Proof
- Guest emits **high-signal telemetry** (command start/stop + denials) to host.
- Host records **append-only, hash-chained ledger events** and can export “proof bundles” for dissemination.

### Update Safety
- “Policy/content” updates are treated as **untrusted input**: bounded parsing, versioned schemas, last-known-good fallback.
- Rollout is canary/ring-based with pause/rollback triggers (v1 can be manual gates; automation can follow).

---

## Non-Goals (v1)

- Stealth/persistence techniques (“living off the land”, covert survival).
- Full kernel EDR parity (deep syscall-level telemetry + complex kernel parsing).
- Multi-tenant microVM scheduling at high density (optimize after correctness).

---

## Architecture (v1)

### Components

**Host (Aegis OS)**
- `aegis-daemon` (unprivileged): policy compilation (LKG), run lifecycle, proxy, ledger, orchestration.
- `aegis-kernel-loader` (privileged, tiny): applies bounded kernel primitives (AppArmor, nftables, systemd scope properties).
- Firecracker + microVM supervisor (TBD in v1; see Milestones): spawns microVMs, manages vsock and optional TAP.

**Guest (per workcell microVM)**
- `aegis-agent`: listens on vsock port `5000` for commands; emits telemetry to host port `5001`.

**Control/UX**
- Cyntra kernel: requests `ExecutionMode::MicroVm` for runs when microVM-first is enabled; ingests receipts/proofs.
- Tournament/range environment: a “red-team lab” where new defenses/heuristics are validated before dissemination.

### Host↔Guest Communication (Firecracker vsock)
Firecracker maps guest vsock ports to AF_UNIX sockets on host:
- Host-initiated: connect to `uds_path`, send `CONNECT <port>\n`, read `OK <assigned>\n`.
- Guest-initiated: guest connect to `HOST_CID:PORT` → host must listen on `uds_path_<port>`.

This has to be implemented exactly to avoid “it works on paper” microVM comms.

### Workspace Sync (v1 Fallback)
To avoid mounting/loop devices in the privileged supervisor, v1 uses **vsock streaming tar**:

- **Sync-in:** agent connects to host port `5002` and pulls a tar stream into `/workspace`.
- **Sync-out:** agent connects to host port `5003` and pushes a tar stream back to the host workdir.

This provides deterministic, per-run workspace snapshots with a small amount of code and no extra kernel privileges.

---

## Current Code Status (What Exists + Gaps)

### Implemented / Corrected (now)
- MicroVM supervisor boundary (`aegis-microvm-supervisor`) keeps `aegis-daemon` unprivileged.
- Firecracker vsock handshake and guest→host telemetry socket convention implemented in `crates/aegis-daemon/src/microvm.rs`.
- Workspace sync-in/out implemented via vsock tar streaming (`5002`/`5003`) between `aegis-daemon` and `aegis-agent`.
- `aegis-microvm-exec` now forwards most environment variables into the guest by default (with a denylist for host-path vars).
- Guest telemetry is normalized into ledger events (command start/complete + policy violations).
- Proxy now respects `config.proxy.upstream_dns` (was hardcoded).
- Policy compilation now treats proxy IP as **IP-only** (no `host:port` in `IPAddressAllow`/nftables).
- `aegis-kernel-loader` scope naming aligns with `aegis-run-<run_id>.scope`.
- Added `aegis.microvm_execute` RPC + `aegis-microvm-exec` CLI wrapper for “exec_prefix”-style execution.

### Known Gaps (v1 work)
- **Egress enforcement:** supervisor currently does not configure NIC/TAP; proxy forcing + nftables/NAT wiring is still needed for policy-enforced networking.
- **Network forcing:** host-side NAT/redirect rules must force microVM egress through the proxy (and be policy-aware).

---

## v1 Milestones

### Milestone 0 — Build + Packaging Readiness
**Objective:** “microVM-first” can be built and deployed reproducibly.

**Tasks**
- Enable Firecracker support in Aegis packaging (daemon feature flags and runtime deps).
- Ensure `aegis-daemon`, `aegis-microvm-exec`, and `aegis-agent` ship together.
- Provide v1 guest artifacts (kernel + rootfs) or integrate with the existing `microvm.nix` templates.

**Acceptance Criteria**
- Aegis OS build produces a bootable system where the microVM runtime components exist and can start.

---

### Milestone 1 — MicroVM Supervisor (Privilege Boundary)
**Objective:** keep `aegis-daemon` unprivileged; isolate required privileges.

**Design Choice (recommended)**
- Introduce an `aegis-microvm-supervisor` service responsible for:
  - starting/stopping Firecracker
  - managing vsock UDS paths
  - optional network setup (TAP/bridge attach)
- Keep its API narrow + versioned (spawn, stop, health, list).
- Continue using `aegis-kernel-loader` for kernel primitives (AppArmor/nftables) or consolidate only if boundaries remain strict.

**Acceptance Criteria**
- Aegis can spawn a microVM without weakening the daemon’s systemd sandbox.

---

### Milestone 2 — Host↔Guest Exec Channel (vsock)
**Objective:** reliable remote execution with bounded IO and timeouts.

**Tasks**
- Ensure agent protocol handshake is versioned (exact match in v1).
- Enforce per-command runtime + output size limits.
- Connect `aegis.microvm_execute` → `aegis-agent Execute` end-to-end.

**Acceptance Criteria**
- `aegis-microvm-exec --run-id <id> -- echo hello` returns `hello` with correct exit code.

---

### Milestone 3 — Telemetry Ingestion → Ledger
**Objective:** telemetry is high-signal, tamper-evident, and attributable.

**Tasks**
- Ingest guest telemetry (via `uds_path_5001`) and normalize into ledger `ExecutionEvent`s.
- Attribute telemetry to `run_id` and/or `microvm_id` deterministically.
- Stream (optional) to replicator endpoint; ensure truncation/tamper detection remains intact.

**Acceptance Criteria**
- A run produces ledger events for command start/completion and policy violations.

---

### Milestone 4 — Workspace Injection + Artifact Return
**Objective:** microVM runs on an isolated workspace snapshot.

**Options**
- **Preferred (Linux/NixOS):** virtiofs (or a microvm.nix shared dir) with a read-only base + writable overlay per run.
- **Fallback:** rsync/tar workspace into guest before execution; tar outputs back (slower but simpler).

**Acceptance Criteria**
- A Cyntra workcell step can run `pytest`/`cargo test` in the guest and return artifacts to the host run directory.

---

### Milestone 5 — Egress Enforcement (Proxy + Host Firewall)
**Objective:** microVMs cannot bypass policy by direct connections.

**Tasks**
- Default deny egress from microVM interfaces.
- Force DNS/HTTP(S) through proxy (DNAT/redirect) and enforce allowlists in proxy.
- Add staged rollout + kill switch: if proxy unhealthy, block network runs (fail-closed).

**Acceptance Criteria**
- Attempted direct egress is blocked; allowed domains succeed only via proxy.

---

## Cyntra Integration Plan (MicroVM-First Switch)

1. Add a “microVM-first” config switch in Cyntra kernel (per project / per toolchain / per tournament).
2. When enabled:
   - `aegis.create_run(..., mode=microvm, ...)`
   - execute via `exec_prefix` (now `aegis-microvm-exec ... -- <cmd>`) or via direct RPC for tighter coupling.
3. Use tournament/range as the canary environment:
   - verify: boot success, agent health, crash rates, performance deltas, proof quality
   - disseminate: promote approved policy/tooling updates to AegisNet rings

---

## Risks & Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| Privilege creep in daemon | High | keep microVM spawn in separate supervisor with a tiny RPC surface |
| Bad “content/policy” crashes enforcement | High | bounded parsing, schema versioning, LKG fallback, deny-by-default |
| Workspace sharing breaks determinism | Medium | immutable base + overlay, hash manifests, reproducible build steps |
| Proxy becomes single point of failure | High | fail-closed for network runs + health checks + rollback |

---

## Immediate Next Actions (Engineering Queue)

1. Implement microVM egress enforcement (TAP + nftables + proxy forcing).
2. Add workspace sync optimizations (virtiofs or delta sync) once correctness is proven.
3. Add rollout safety rails (canary rings + auto-pause on boot/crash spikes).

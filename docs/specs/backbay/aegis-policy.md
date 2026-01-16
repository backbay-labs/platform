# Backbay Aegis Policy + Event Model (Runtime Enforcement)

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** Aegis OS implementers, kernel integrators, security reviewers

**Related:**
- Philosophy: `docs/philosophy/05-security-architecture.md`
- Aegis OS code: `crates/aegis-daemon/`
- Aegis client (Python): `kernel/src/cyntra/trust/aegis/client.py`
- MCP integration (policy checks on tool/file/command): `kernel/src/cyntra/infra/mcp/server.py`
- Marketplace surface (incidents/tasks): `docs/specs/openapi/aegis-marketplace.yaml`

---

## 0. Purpose

Aegis is the runtime substrate that makes autonomous production safe:

- **Policy-mediated execution:** every action is checked against a policy in context.
- **Containment by default:** isolation boundaries prevent escape.
- **Tamper-evident logging:** events are recorded in an append-only ledger.

This document defines:
1. the security policy model (what can be allowed/denied),
2. the event model (what is logged and checked),
3. the enforcement semantics (how guards evaluate and what happens on violations).

---

## 1. Concepts

- **Run**: a bounded execution episode (identified by `run_id`).
- **Event**: a structured record of an attempted or completed action.
- **Guard**: a modular policy checker that returns allow/deny/warn for an event.
- **Violation action**: the configured response when a guard denies (cancel/isolate/revoke/escalate).

---

## 2. Policy Model (v0)

### 2.1 Canonical policy fields

The policy model is intentionally small and composable (deny-by-default).

**Network**
- `egress_mode`: `deny_all | allowlist | open`
- `allowed_domains[]`: domain suffix allowlist
- `deny_domains[]`: explicit deny list (takes precedence)
- `allowed_ip_cidrs[]`: optional CIDR allowlist

**Filesystem**
- `allowed_write_roots[]`: write is allowed only under these roots
- `forbidden_paths[]`: deny reads/writes to sensitive paths (substring/prefix match)

**Execution**
- `allow_tools[]`: optional allowlist of tool names (empty = allow all)
- `deny_exec_patterns[]`: substring matches that trigger denial

**Response**
- `on_violation`: `cancel | isolate | revoke | escalate | speculate_vote`

**Repo alignment:**
- Rust policy config: `crates/aegis-daemon/src/config.rs` (`PolicyConfig`)
- Kernel manifest security hints: `kernel/schemas/manifest.schema.json` (`security`)

### 2.2 Policy evaluation rules (MUST)

1. `deny_domains` MUST take precedence over `allowed_domains`.
2. If `egress_mode=deny_all`, all egress is denied (regardless of allowlists).
3. If `allow_tools` is non-empty, any tool not in the list MUST be denied.
4. `forbidden_paths` checks MUST apply to both reads and writes.

---

## 3. Event Model

Events are the unit of policy checking and ledger recording.

### 3.1 Required event envelope fields (MUST)

Every event MUST include:
- `event_id` (string): unique ID (UUID recommended)
- `event_type` (enum/string)
- `timestamp` (RFC3339)
- `run_id` (string, optional for global/system events)
- `data` (object): event-specific payload

**Repo alignment:**
- Rust event types: `crates/aegis-daemon/src/guards/mod.rs` (`ExecutionEvent`, `EventType`, `EventData`)
- Python client mirrors these: `kernel/src/cyntra/trust/aegis/client.py`

### 3.2 Core event types (v0)

These are the minimum required to support “verified autonomy”:

- `file_read` / `file_write`
  - `{ path, content_hash? }`
- `command_exec`
  - `{ command, args[], working_dir?, phase?, exit_code?, duration_ms?, violation?, pattern? }`
- `network_egress`
  - `{ host, port, protocol? }`
- `tool_call`
  - `{ tool_name, parameters{} }`
- `secret_access`
  - `{ secret_name, scope }`
- `patch_apply`
  - `{ file_path, patch_content, patch_hash? }`

Additional security pipeline events MAY exist (incidents, tripwire access, satellite reports) but are out of scope for v0 policy enforcement.

---

## 4. Enforcement Semantics

### 4.1 Two-phase handling

Implementations SHOULD support:

1. **Pre-check** (before executing an action)
   - evaluate guards against the *attempted* event
   - deny early if policy would be violated

2. **Record** (after action attempt and/or completion)
   - append event to ledger
   - append guard results and violations

**Repo alignment:**
- JSON-RPC surface: `crates/aegis-daemon/src/server.rs`
  - `aegis.check_execution` (pre-check)
  - `aegis.record_event` (record + guard evaluation + violation recording)

### 4.2 Violation actions (MUST)

When a guard returns `deny`, Aegis MUST surface:
- `allowed=false`
- `violation_action` (configured)
- guard name, severity, and reason

The caller (kernel/workcell runtime) MUST treat a deny as authoritative.

---

## 5. Determinism + Verifiability Requirements

For proofs/receipts to be reproducible and portable:

1. Event payloads SHOULD avoid host-unique absolute paths (or segregate them into non-attested metadata).
2. Event IDs SHOULD be UUIDs, but any randomness MUST NOT leak into receipt commitments unless explicitly intended.
3. Policies MUST be versioned and hashable (policy hash is a first-class receipt provenance field).

---

## 6. Open Questions (Tracked)

- How to represent intent (“why” an action is requested) in a way that is both auditable and not prompt-injectable.
- How to encode capability tokens (short-lived grants) and bind them to policy hashes.
- Which event subsets should be merklized into a `ledger_root` for inclusion in `RunReceipt`.


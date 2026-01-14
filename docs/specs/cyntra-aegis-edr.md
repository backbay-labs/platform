# Cyntra Aegis EDR Spec

Status: Draft execution spec

## Summary

Aegis is Cyntra's execution detection and response (EDR) layer. It instruments every execution cell, normalizes telemetry into the ledger and a derived state graph, applies deterministic guards, and performs immediate response actions (cancel, isolate, revoke, escalate, reroute). Aegis is provider-agnostic and designed to work across Local workcells, E2B sandboxes, Modal containers, and MCP tool servers.

Kernel-level enforcement details for Aegis OS are specified separately in:
- `docs/specs/cyntra-aegis-kernel-enforcement.md`
Broader “agent swarm / cyber-warfare” defensive posture for Aegis OS is specified in:
- `docs/specs/cyntra-aegis-cyber-warfare-defense.md`
Resilience training and benchmark suite design (defensive-only, no persistence incentives) is specified in:
- `docs/specs/cyntra-aegis-resilience-gym.md`
Top-level Aegis Net invariants (capability gating, transparency, no panopticon) are specified in:
- `docs/specs/cyntra-aegis-net-design-axioms.md`

## Goals

- Provide a unified, security-relevant event stream across all providers.
- Enforce explicit security policies at runtime, not just post-run.
- Provide deterministic, auditable response actions and provenance for every violation.
- Preserve Cyntra's local-first architecture (file-based artifacts, JSONL logs).

## Non-goals

- Full syscall-level tracing on day one.
- ML-based anomaly detection in the hot path.
- Zero-knowledge proofs for every low-level event.

## Architecture Overview

Execution cells emit events -> Ledger -> Aegis engine -> Response actions.

```
[Provider instrumentation] -> [LedgerEvent stream] -> [Aegis Engine]
                                          |               |
                                          |               +-> Response actions
                                          +-> Persistent audit logs
```

### Core components

- LedgerEvent: normalized, cross-provider event schema.
- AegisEngine: in-process guard evaluation and response orchestration.
- SecurityPolicy: manifest-level policy describing allowed behaviors.
- ExecutionCapabilities: provider-declared security capabilities.
- ResponseHandlers: provider-specific containment and remediation hooks.

## Data Model

### SecurityPolicy (manifest-level)

```
SecurityPolicy:
  egress_mode: deny_all | allowlist | open
  allowed_domains: [string]
  allowed_ip_cidrs: [string]
  deny_domains: [string]

  allowed_write_roots: [string]
  forbidden_paths: [string]

  deny_exec_patterns: [string]
  allow_tools: [string]

  secret_scopes: {secret_name: {scope data}}
  redact_in_logs: bool

  on_violation: cancel | isolate | revoke | escalate | speculate_vote
```

### ExecutionCapabilities (security flags)

```
ExecutionCapabilities:
  process_telemetry: bool
  file_telemetry: bool
  network_telemetry: bool
  network_policy: bool
  secrets_redaction: bool
  forensics_snapshot: bool
  attestation: bool
```

### LedgerEvent security types

- PROCESS_START, PROCESS_EXIT
- NET_CONNECT, DNS_QUERY
- SECRET_INJECTED, SECRET_EXPOSED
- POLICY_VIOLATION
- CONTAINMENT_ACTION
- FORENSICS_BUNDLE_WRITTEN

### Aegis state and violations

- RunState: derived entities (process tree, file lineage, outbound destinations).
- Violation: guard_id, severity, reason, event snapshot, response action.

## Aegis Engine

### Responsibilities

- Subscribe to execution events in-process.
- Maintain a minimal state model for each run.
- Evaluate deterministic guards on each event.
- Trigger response actions immediately when a violation is detected.
- Emit POLICY_VIOLATION and CONTAINMENT_ACTION events to the ledger.

### Guard set (MVP)

- ForbiddenPathGuard
  - Reject file writes outside allowed_write_roots or matching forbidden_paths.

- EgressAllowlistGuard
  - Reject NET_CONNECT or DNS_QUERY outside allowed domains/cidrs.

- MCPToolGuard
  - Reject MCP tool invocations not in allow_tools.

- SecretLeakGuard
  - Detect secret values or secret-like patterns in output streams.

- PatchIntegrityGuard (post-run gate)
  - If patch touches high-risk surfaces, force speculate_vote or human review.

## Integration Points

### Providers

- Local: emit BASH_COMMAND, FILE_WRITE, PROCESS_START/EXIT; enforce deny_exec_patterns locally.
- E2B: emit BASH_COMMAND, FILE_WRITE, NET_CONNECT via proxy if available.
- Modal: emit command + container logs; use proxy for NET_CONNECT where possible.
- MCP: emit MCP_TOOL_INVOKED events; enforce allow_tools before tool call.

### Kernel

- Manifest builder attaches SecurityPolicy to manifests.
- Verifier adds a post-run security gate (patch integrity guard).
- Router can require security capability flags for high-risk tasks.

### Mission Control

- Display Aegis violations and containment actions per run.
- Provide per-run forensics bundle download links.

## Response Actions

- cancel: stop the current execution
- isolate: disable network or quarantine sandbox
- revoke: revoke secrets and prevent further injection
- escalate: mark run as escalated; require manual review
- speculate_vote: reroute to speculate+vote

Provider support is declared via ExecutionCapabilities. Response actions are only attempted when the provider supports them.

## Forensics and Attestation

- Proofs attach manifest hash, policy hash, and provider metadata.
- Forensics bundles are archived under .cyntra/runs/<run_id>/forensics/.
- Attestation can start with signed hashes; ZK proofs are optional later.

## Phased Rollout

### Phase 0: Foundations (this start)

- Add SecurityPolicy to ToolchainManifest.
- Add security flags to ExecutionCapabilities.
- Expand LedgerEvent types.
- Implement AegisEngine scaffolding and guard interfaces.

### Phase 1: MVP Enforcement

- Enforce ForbiddenPathGuard and MCPToolGuard at runtime.
- Emit POLICY_VIOLATION and CONTAINMENT_ACTION events.
- Add post-run PatchIntegrityGuard in Verifier.

### Phase 2: Provider Instrumentation

- NET_CONNECT and DNS_QUERY telemetry for E2B/Modal (proxy-based).
- Secret leak detection for tool outputs and logs.
- Forensics snapshots for E2B/Modal.

### Phase 3: Attestation and Federation

- Signed provenance for policy + run artifacts.
- Optional privacy-preserving sharing of hashed indicators.

## Testing and Validation

- Unit tests for SecurityPolicy serialization and validation.
- Guard tests for violation detection and response selection.
- Provider tests for Aegis event emission.
- Integration test: run a manifest that violates forbidden_paths and ensure cancellation.

## Migration and Compatibility

- Manifest v1 remains supported; SecurityPolicy is additive.
- Providers without security capabilities still run; policy enforcement is best-effort.

## Open Questions

- Where to store policy defaults: kernel config vs per-issue overrides.
- How to represent per-secret scopes in a provider-agnostic way.
- How to harden allowlist resolution for DNS vs IP destinations.

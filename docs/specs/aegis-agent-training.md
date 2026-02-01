# Aegis Agent Interaction and Training v1

Status: Draft  
Audience: Cyntra kernel, Aegis daemon, agent/toolchain adapter authors  
Related:
- `docs/specs/cyntra-aegis-kernel-enforcement.md`
- `docs/specs/cyntra-aegis-resilience-gym.md`
- `docs/specs/cyntra-aegis-defender-swarm.md`

## 0) Summary

Aegis exists to make agent execution provable, bounded, and recoverable. This spec
defines how agents interact with Aegis at runtime and how we train agents using
Aegis data. The focus is defense-first behavior: prevent, detect, contain,
recover, and prove.

This spec does not include offensive tactics, stealth, persistence, or LOLBins.

## 1) Goals and Non-Goals

### Goals

1. Every agent action is pre-flight checked and post-recorded by Aegis.
2. Agents learn to operate within explicit policy envelopes.
3. Training uses verifiable run data (ledger + proof bundles).
4. Trust tiers can be tied directly to measurable Aegis outcomes.

### Non-goals (v1)

- Offensive capability development.
- Stealth and persistence techniques.
- Full autonomous remediation without policy constraints.
- Unbounded tool access.

## 2) Glossary

- Agent: LLM-driven operator executing tasks via tools.
- Aegis: Policy enforcement + telemetry + ledger + attestation system.
- Policy Envelope: SecurityPolicy + guard configuration for a run.
- Ledger: Append-only event log with hash chaining.
- Proof Bundle: Signed receipt that summarizes actions, policies, and outcomes.

## 3) System Overview

Agents never touch the system directly; they act through tools that are guarded
by Aegis.

High-level dataflow:

```
Agent -> Tool Call -> Aegis check_execution -> Tool -> Aegis record_event
    \________________________ Ledger + Proof _______________________/
```

Runtime enforcement is layered:
- Tool-level checks (MCP tools, adapters).
- Provider-level checks (local provider pre-flight + record).
- Kernel-level enforcement (AppArmor/seccomp/egress policy when available).

## 4) Policy Envelope

The policy envelope defines what the agent is allowed to do. The canonical
structure is `SecurityPolicy` in `kernel/src/cyntra/manifests/schema.py`.

### Required Policy Fields

- `egress_mode`: deny_all | allowlist | open
- `allowed_domains`, `allowed_ip_cidrs`, `deny_domains`
- `allowed_write_roots`, `forbidden_paths`
- `deny_exec_patterns`, `allow_tools`
- `secret_scopes`, `redact_in_logs`
- `on_violation`: cancel | isolate | revoke | escalate | speculate_vote

### Policy Injection Rules

1. The agent receives a summarized policy envelope (human-readable).
2. The agent never receives raw secrets.
3. The policy envelope in the proof bundle must match the enforcement policy.

Example summary injected into prompts:

```
Policy:
- Tools: read_file, write_file, run_command
- FS: read/write under repo/, deny .git and /etc
- Net: deny_all
- Violations: isolate
```

## 5) Aegis Runtime Interaction

### Pre-flight check

Each tool call must perform `check_execution` before running:
- File read/write -> `EventType.FILE_READ/FILE_WRITE`
- Command exec -> `EventType.COMMAND_EXEC`
- Tool call -> `EventType.TOOL_CALL`
- Network egress -> `EventType.NETWORK_EGRESS`
- Patch apply -> `EventType.PATCH_APPLY`

If denied, the tool must return a clear, structured error containing:
- guard id
- reason
- severity
- recommended action (if any)

### Post-action record

After execution, the tool must call `record_event` with:
- event type + params
- content hash (if applicable)
- run_id

### Mandatory Run Attribution

Each run must set:
- `CYNTRA_RUN_ID`
- `CYNTRA_RUN_DIR`

All tool calls must use the run id so events can be attributed reliably.

## 6) Agent Behavior Requirements

### Planning

Agents must:
- state a short plan (3-6 bullets)
- choose tools that respect the policy
- avoid unnecessary shell access

### Denial Handling

If a tool is denied:
1. Stop and explain the violation.
2. Propose a policy-compliant alternative.
3. Request explicit approval if absolutely required.

### Containment Response

If Aegis triggers containment:
- stop actions
- preserve evidence (proof bundle + logs)
- wait for operator or policy override

## 7) Proof and Verification

Every run emits a proof bundle that includes:
- policy envelope snapshot
- ledger root + event count
- system attestation (if available)
- gate results (pass/fail + reasons)
- artifact hashes

Proof bundles are the primary training and trust signals.

## 8) Training Program (Agent Practice)

### Inputs

- run ledger
- proof bundles
- gate results
- violation events
- recovery metrics (RTO/RPO)

### Labels

Positive:
- gates pass
- no policy violations
- proof completeness >= threshold

Negative:
- policy violation (severity-weighted)
- missing evidence
- failed gates

### Reward Signals

Suggested weights (tunable):

```
score = (
  1.0 * gate_pass_rate
  + 0.6 * proof_completeness
  - 1.5 * violation_rate
  - 0.2 * tool_overuse
  - 0.2 * recovery_time_penalty
)
```

### Promotion Gate

Promotion only if all are true:
- min samples >= N
- pass rate >= threshold
- violation rate <= threshold
- proof score >= threshold

Example:

```
min_samples: 10
min_pass_rate: 0.70
max_violation_rate: 0.05
min_proof_score: 0.85
```

### Model Tiering + Fallback

Low-risk tasks route to lower-cost agents.
If gates fail or violations occur, fallback to higher-tier toolchains.

## 9) Resilience Gym (Safe Training Environment)

Training must occur in controlled, consented ranges only.

Scenarios:
- crash-only recovery
- latency spikes
- config drift
- disk pressure
- quarantines + restore

Scoring:
- time-to-contain
- time-to-recover
- evidence completeness
- invariant preservation

## 10) Metrics and SLOs

Core metrics:
- MTTD / MTTC / MTTR
- violation rate by severity
- proof completeness
- gate pass rate
- trust tier uplift

## 11) Implementation Map (v1)

Primary code touchpoints:
- Aegis client + events: `kernel/src/cyntra/aegis/client.py`
- SecurityPolicy: `kernel/src/cyntra/manifests/schema.py`
- Aegis guards: `kernel/src/cyntra/aegis/guards/*`
- MCP tools: `kernel/src/cyntra/mcp/server.py`
- Local provider enforcement: `kernel/src/cyntra/providers/local/provider.py`

## 12) Rollout Plan

Phase 1: Tool-level enforcement
- All core tools guarded with Aegis checks
- Proof bundle completeness baseline

Phase 2: Training loop
- Agent Practice on run logs
- Promotion gates

Phase 3: Tiered routing
- Low-risk -> low-cost agents
- Gate-based fallback to higher tiers

Phase 4: Kernel enforcement
- Attach AppArmor/seccomp profiles
- Enforce egress policy at host/microVM level

## 13) Implementation Checklist

Milestones map to the rollout phases. Each milestone is complete when all items
are checked.

### M1: Tool-level enforcement

- [ ] All MCP tools call `check_execution` pre-flight and `record_event` post-action.
- [ ] Local provider command execution uses Aegis checks/records for every run.
- [ ] Proof bundles include policy snapshot + ledger root for 100% of runs.
- [ ] `CYNTRA_RUN_ID` is set and propagated for all tool calls.

### M2: Training loop (Agent Practice)

- [ ] Practice job can aggregate proof bundles into pass/violation metrics.
- [ ] Promotion gates defined (min samples, pass rate, violation rate, proof score).
- [ ] Config promotion output written to a stable path for routing to consume.
- [ ] Dashboard metrics: gate pass rate, violation rate, proof completeness.

### M3: Tiered routing + fallback

- [ ] Routing rules include low-risk -> low-cost agent selection.
- [ ] Gate failure triggers fallback to higher-tier toolchain.
- [ ] A/B flag exists for new agent configs (safe rollout).
- [ ] At least N low-risk tasks complete on the low-cost tier with gates passing.

### M4: Kernel enforcement

- [ ] AppArmor/seccomp profiles generated per run and attached to workloads.
- [ ] Egress policy enforced at host or microVM boundary.
- [ ] System attestation captured in proof bundles.

### M5: Resilience Gym (optional v1.1)

- [ ] Controlled fault scenarios running in ranges only.
- [ ] Resilience scoring recorded in proof bundles.
- [ ] Promotion gates extended with containment/recovery scores.

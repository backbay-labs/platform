# Cyntra Roadmap — Phase 1: Measurement + Invariants + Decision Records

> **Make kernel decisions auditable and regression-testable (no “learning” yet)**

Canonical plan: `kernel/docs/architecture/three-phase-roadmap.md` (Phase 1).

## Command

```
/cyntra-roadmap-phase1
```

## Goal

Ship Phase 1 so that all later work (budgeted speculation, stability tuning, learned policies) has:

- a shared objective definition,
- hard invariants,
- structured decision logs,
- offline replay/regression checks,
- and feature flags for safe rollout.

## Workstreams (parallelize)

### 1A — Objective + invariants spec

Deliverables:

- A single “objective function” spec that can be computed from logs:
  - progress/value terms (done/unblock/phase progress)
  - cost terms (tokens/time/$)
  - quality terms (gate pass set)
- A single “hard invariants” list:
  - forbidden paths/security constraints
  - required gates for risk classes

Notes:

- Don’t overfit to one domain; keep core objective domain-agnostic, with optional domain hooks.
- Start simple; the key is consistency + measurability.

### 1B — AttemptDecisionRecord logging (dispatch-level)

Implement an append-only record per attempt:

- context features (issue metadata, graph context, selected toolchain/run_mode)
- action (speculate? parallelism? sampling knobs? memory profile?)
- outcome (verification summary, diff stats, status)
- cost (tokens/time)

Requirements:

- stable schema/version string
- include config/toolchain version info (non-stationarity tracking)
- deterministic ordering/tie-break fields where needed

### 1C — StepDecisionRecord logging (HSM/cycle-level)

Implement a record per HSM step (or at minimum per cycle boundary):

- discrete state (task/phase/cycle)
- signal vector (`PolicySignals` + relevant `StateContext`)
- chosen decision + confidence
- resulting transition + progress delta

### 1D — Offline replay + canary regression harness

Deliverables:

- A script/tool that:
  - reads decision logs
  - recomputes objective
  - checks invariants
  - produces a regression report for a fixed canary set

Minimum canary set:

- “security-ish” issue
- “flaky-test-ish” issue
- “large refactor-ish” issue

### 1E — Feature flags (“off/log/enforce”)

Add config toggles for:

- decision logging destinations (on/off)
- budgeted speculation (Phase 2)
- learned scoring (Phase 3)
- learned HSM guard tuning (Phase 3)

## Definition of Done (Phase 1)

- Every dispatch attempt writes an AttemptDecisionRecord.
- Every cycle/HSM step (or boundary) writes a StepDecisionRecord.
- Offline replay can compute objective and invariant violations from logs.
- Policy changes are behind flags with safe default = off.

## Verification Commands

```bash
mise run test
mise run kernel-py
```

If you touch gate logic or verifier:

```bash
cd kernel && pytest -q
```


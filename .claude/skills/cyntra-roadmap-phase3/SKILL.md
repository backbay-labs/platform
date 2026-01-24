# Cyntra Roadmap — Phase 3: Constrained Learning (Scoring + HSM Guard Tuning)

> **Use logs to improve decisions safely (log → enforce), under hard constraints**

Canonical plan: `kernel/docs/architecture/three-phase-roadmap.md` (Phase 3).
Learning spec: `kernel/docs/architecture/hsm-policy-learning.md`.

## Command

```
/cyntra-roadmap-phase3
```

## Goal

Introduce learning in the safest possible form:

- learned *scorers* first (predict success/progress/cost),
- constrained decision selection (safe action set + abstention),
- incremental enforcement behind flags,
- continuous offline replay + online canary rollout.

## Workstreams (parallelize)

### 3A — Trainable scoring datasets from Phase 1 logs

Build pipelines that transform decision logs into datasets:

- features at decision time
- action taken
- outcomes (success/progress deltas, invariant violations)
- costs (tokens/time)

Hard requirement:

- include model/toolchain/config hashes to handle non-stationarity.

### 3B — Learned scoring models (advisory first)

Start with models that estimate:

- `P(success | context, action)`
- `E(cost | context, action)`
- `E(progress_delta | context, action)`

Deploy in **log mode** first:

- compute “what would you do?” vs actual
- report objective deltas offline

### 3C — Integrate learned scoring into decisions (safe enforcement)

Add a constrained selector:

- compute scores per decision
- filter by safe decision set (risk/constraints/budgets)
- abstain to heuristics if uncertain (confidence/margin thresholds)

Enforce behind config flags:

- `learned_scoring_mode: off|log|enforce`
- `learned_hsm_mode: off|log|enforce`

### 3D — Canary + A/B rollout + auto rollback

Implement:

- canary issue suite per domain/risk class
- offline replay gates for any model/policy update
- online rollout with automatic rollback if invariants or tail-risk regress

## Definition of Done (Phase 3)

- Learned scoring runs in log mode with clear reporting and no behavior change.
- Safe enforcement can be enabled and falls back when uncertain.
- A/B or canary rollout demonstrates objective improvement without increasing invariant violations or cost tails.

## Verification Commands

```bash
mise run test
mise run kernel-py
```

For stability checks:

- run canary scenarios repeatedly and compare invariant/metric deltas
- ensure policy flags default to `off`


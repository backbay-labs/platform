# Cyntra Roadmap — Phase 2: Budgeted Speculation + Stability Guardrails

> **Reduce wasted spend, improve robustness, and avoid control-loop thrash (still no learning)**

Canonical plan: `kernel/docs/architecture/three-phase-roadmap.md` (Phase 2).
Budgeted speculation spec: `kernel/docs/architecture/speculation-budgeting.md`.
Stability spec: `kernel/docs/architecture/closed-loop-stability.md`.

## Command

```
/cyntra-roadmap-phase2
```

## Goal

Upgrade “speculate+vote” into budgeted search and harden closed-loop stability so Phase 3 learning has a stable substrate.

## Workstreams (parallelize)

### 2A — Multi-stage speculation (probe → full)

Implement:

- Probe stage (cheap):
  - short timeouts / reduced budgets
  - run a probe gate set (or strong hard-reject heuristics)
- Survivor selection:
  - conservative elimination (successive halving style)
  - deterministic tie-breaks
- Full stage:
  - run full required gates for the issue
- Early accept:
  - stop once a fully passing candidate exists (configurable)

### 2B — Correlation device (intentional diversity + replay)

Add manifest fields for speculative candidates:

- `swarm_seed`
- `swarm_role` (e.g., minimal-diff, tests-first, aggressive-fix, refactor-safe)

Ensure:

- roles create *meaningful* diversity (not just different toolchains)
- seed makes behavior replayable and debuggable

### 2C — Stability guardrails (hysteresis, smoothing, rate limits)

For each controller that adjusts knobs (temperature/parallelism/priority):

- add hysteresis (enter/exit thresholds)
- smooth noisy signals (EMA / min samples)
- rate-limit adjustments (bounded delta per cycle/time)
- log “knob decisions” with reason codes and raw vs smoothed signal values

### 2D — Metrics and dashboards (observability for control)

Add (at least in logs):

- temperature/top_p over time by domain/tag bucket
- speculate parallelism over time
- regime transitions (balanced/trap/chaos) counts
- escalation rates and reasons
- cost tail metrics (p95/p99 tokens/time)

## Definition of Done (Phase 2)

- Budgeted speculation is available behind a flag and can run probe→full deterministically.
- “Correlation device” fields exist and are propagated to toolchains.
- Control-loop guardrails prevent flapping and runaway exploration.
- Observability includes enough metrics to detect oscillation and regressions.

## Verification Commands

```bash
mise run test
mise run kernel-py
```

If you modify scheduling/routing:

```bash
python -m cyntra.cli run --once --dry-run
```


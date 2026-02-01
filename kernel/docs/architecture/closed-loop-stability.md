# Closed-Loop Stability (Draft): Avoiding Oscillation and Feedback Pathologies

This document is a practical control-systems pass over Cyntra’s “closed-loop” architecture (scheduler + routing + HSM + Ralph + memory + dynamics).

It complements `decision-theoretic-framing.md` (Hole F: feedback loops) by proposing stability principles and concrete guardrails.

## 0) Why stability matters here

Cyntra increasingly adapts behavior based on:

- historical success/failure statistics,
- trap warnings and dynamics reports,
- learned patterns and priority weights,
- resource and rate-limit constraints.

When multiple controllers all adjust knobs based on each other’s outputs, you can get:

- oscillation (thrash between regimes),
- positive feedback (runaway speculation/cost),
- brittle behavior under dataset shift,
- and “self-fulfilling traps” (a state is labeled bad, then never revisited, so never disproven).

## 1) Identify the controllers and their time scales

### 1.1 Exploration controller (fast loop)

File: `kernel/src/cyntra/core/control/exploration_controller.py`

Inputs:

- action-rate proxy from `dynamics_report.json`

Outputs:

- temperature/top_p (sampling)
- speculate parallelism adjustment
- priority rank adjustment

Risk:

- changes are applied per issue and can swing quickly if the action-rate estimate is noisy.

### 1.2 Scheduler adjustments (medium loop)

Files:

- `kernel/src/cyntra/core/scheduler/scheduler.py`
- `SchedulingSignalsBuilder` refreshes patterns/weights every ~60s

Inputs:

- trap state ids (`TransitionDB.trap_warnings`)
- anti/success patterns (`learned_context_dir`)
- priority weights (`priority_weights.json`)

Outputs:

- ready-set ordering,
- run-mode selection and planned parallelism,
- admission/skip reasons.

Risk:

- frequent reweighting can cause “priority thrash” and starvation if signals are unstable.

### 1.3 HSM policy (intra-issue loop)

Files:

- `kernel/src/cyntra/core/topology/hsm_engine.py`
- `kernel/src/cyntra/core/topology/hsm_policy.py`

Inputs:

- `PolicySignals` (progress, gates, failures, trap probability, memory patterns)

Outputs:

- retry/speculate/escalate/abort decisions.

Risk:

- if guard thresholds are too reactive, the system can oscillate between retry and escalate without accumulating useful new information.

### 1.4 Ralph + circuit breaker (safety loop)

Docs:

- `kernel/docs/RALPH_FULL_SCALE_ARCHITECTURE.md`

Inputs:

- response analyzer signals,
- trap warnings and anti-patterns,
- repeated failure patterns.

Outputs:

- early exit, abort, escalation, or rate limiting.

Risk:

- circuit breakers can become overly conservative if “trap” signals are noisy or self-reinforcing.

### 1.5 Sleeptime (slow loop)

Docs:

- `kernel/docs/memory-system.md`
- `kernel/docs/RALPH_FULL_SCALE_ARCHITECTURE.md`

Inputs:

- run history and telemetry

Outputs:

- updated priority weights and pattern files,
- consolidated memory blocks.

Risk:

- if sleeptime outputs change too frequently, they can destabilize fast loops.

## 2) Stability design principles (apply everywhere)

### 2.1 Separate time scales

Avoid fast loops reacting directly to slow-loop outputs and vice versa.

Example:

- only update `priority_weights.json` at coarse intervals (per N cycles or per day),
- keep exploration controller fast but bounded, using smoothed estimates.

### 2.2 Hysteresis (enter/exit thresholds)

Use separate thresholds to enter vs exit a regime.

If you have:

- “trap mode” when action rate is below `low`
- “chaos mode” when action rate above `high`

then define:

- enter trap if `rate < low_enter`, exit trap only if `rate > low_exit` where `low_exit > low_enter`
- similarly for chaos

This prevents rapid flipping around thresholds.

### 2.3 Saturation and rate limiting of control changes

Bound outputs (already partially done) and also bound **how fast** they can change:

- temperature changes at most once per M minutes per domain,
- parallelism changes at most by ±1 per K cycles,
- don’t re-order the entire graph on every minor signal update.

### 2.4 Robust estimation: smooth noisy signals

Most signals are aggregates (action-rate, success-rate). Use:

- exponential moving averages,
- minimum sample counts before acting,
- confidence intervals / uncertainty estimates where possible.

### 2.5 “Safe default” fallback

If signals are missing/invalid (parsing failures, DB errors), fall back to deterministic baselines:

- heuristic scheduling,
- default sampling settings,
- no speculation unless explicitly requested.

## 3) Concrete failure modes to watch for

### 3.1 Positive feedback loop: trap → more exploration → more failures → stronger trap

When “trap” detection increases temperature and parallelism, variance increases.

If the task is actually *hard but solvable*, you may see:

- more retries,
- more partial solutions,
- rising costs,
- and the trap label becomes stronger even though exploration is helping.

Mitigation:

- add a notion of “productive exploration” (progress deltas),
- only increase exploration when stagnation is high *and* progress deltas are ~0.

### 3.2 Self-fulfilling trap labels

If labeling a state as trap causes it to be avoided, it never gets new evidence.

Mitigation:

- expire trap warnings,
- sample “trap-labeled” states occasionally (exploration budget),
- store evidence strength and revisit probability.

### 3.3 Priority thrash and starvation

If the scheduler constantly reorders work based on small weight changes, long tasks can starve.

Mitigation:

- enforce starvation prevention strongly (aging),
- rate-limit priority weight reloads,
- freeze ordering within a cycle.

### 3.4 Oscillation between retry and escalate

If “consecutive failures” triggers escalation too quickly, you lose the chance to learn.

If it triggers too slowly, you waste budget.

Mitigation:

- require “new information” before retry (different toolchain, different strategy, new memory block),
- treat retries as “actions” that must meaningfully differ.

## 4) Metrics and dashboards to add (stability instrumentation)

To debug control issues, you need to observe the control signals themselves:

- temperature/top_p over time (per domain/tag bucket),
- speculate parallelism over time,
- mode transitions counts (balanced/trap/chaos),
- trap warning counts and expirations,
- escalation rate and reasons,
- cost distribution tails (p95/p99).

Additionally, log:

- “why did we change the knob?” (reason codes),
- the raw signal value and smoothed value.

## 5) Deployment checklist for any new controller

1. **Bound outputs**: hard min/max + rate limits.
2. **Add hysteresis**: prevent flapping around thresholds.
3. **Log decision records**: include signal values and reasons.
4. **Offline replay**: verify invariants on canary scenarios.
5. **Feature flag**: off/log/enforce rollout.
6. **Auto rollback**: if forbidden path rate, escalation rate, or cost tail exceeds thresholds.


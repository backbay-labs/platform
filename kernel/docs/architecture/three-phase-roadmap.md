# Cyntra Roadmap: 3 More Analysis Loops → 3-Phase Plan

This is the **wrap-up synthesis** of the decision-theoretic framing and the follow-on deep-dive docs:

- `decision-theoretic-framing.md`
- `kernel-mdp-spec.md`
- `speculation-budgeting.md`
- `hsm-policy-learning.md`
- `closed-loop-stability.md`

It adds **three additional analysis loops** (6–8) and collapses everything into a single **3-phase implementation plan**.

---

## Analysis Loop 6 — Define the objective + invariants (stop “implicit reward”)

### What we learned from the earlier loops

The kernel is already optimizing a de-facto reward signal (throughput, quality gates, cost, safety) but it is:

- implicit,
- inconsistent across subsystems,
- and difficult to compare across time/toolchains/domains.

Without an explicit objective and invariants, “learning” and even heuristic tuning will drift into Goodhart-like behavior.

### Hole to poke

If we only optimize for “gates passed” and “diff size”, Cyntra can:

- become overly conservative (low throughput),
- ship changes that pass gates but miss user intent,
- or optimize for easy proxies rather than long-horizon value.

### Evolve the concept

1. **Write down the kernel’s objective function** as a composition of:
   - progress/value (issue completion, critical-path unblocking),
   - cost (tokens/time/$),
   - quality (gate pass set),
   - safety/risk (forbidden paths, security flags).
2. **Treat some constraints as hard invariants**, not scalar penalties:
   - forbidden path modifications,
   - security gate failures on critical-tagged issues,
   - unsafe tool usage policies.
3. **Make “progress” measurable** beyond “done/not done”:
   - phase completion deltas,
   - gate set improvements,
   - reduced failure surface (fewer blocking failures),
   - reduced diff churn (stability).

Deliverable: a single objective + invariant spec that every controller can log against.

---

## Analysis Loop 7 — Instrumentation first: decision records + offline replay

### What we learned from the earlier loops

Everything we want to improve (budgeted speculation, learned HSM guards, stability) is blocked on **data**:

- we need structured “decision records” (context → action → outcome → cost),
- we need a stable schema,
- we need offline replay to avoid expensive trial-and-error and to prevent regressions.

### Hole to poke

Without decision logging:

- we can’t do credible counterfactual evaluation,
- we can’t separate “policy change helped” from “models got better”,
- we can’t detect destabilizing feedback loops early.

### Evolve the concept

1. Add **AttemptDecisionRecord** logging for every dispatch attempt (including speculate stages).
2. Add **StepDecisionRecord** logging for HSM/cycle decisions (or at minimum per-cycle boundary).
3. Build **offline replay tooling** that:
   - recomputes the objective from logs,
   - checks invariants,
   - produces regression reports on a fixed canary set.
4. Add **policy feature flags** (`off/log/enforce`) everywhere a controller can change behavior.

This loop is the highest leverage because it makes every later policy change cheap and safe to evaluate.

---

## Analysis Loop 8 — Autonomy ladder: budgeted search → constrained learning

### What we learned from the earlier loops

“Learning” should not mean handing the kernel full authority. The safe path is:

1. Improve search/resource allocation (budgeted speculation).
2. Improve stability guardrails (hysteresis, smoothing, rate limits).
3. Introduce learned scoring/guard tuning under constraints (log → enforce).

### Hole to poke

If we jump directly to learned policies:

- dataset shift will break us,
- reward misspecification will create silent failures,
- and feedback loops become harder to debug.

### Evolve the concept

1. Upgrade speculate+vote into **budgeted search** with conservative elimination rules.
2. Add a **correlation device** (roles/seeds) so parallel candidates are intentionally diverse and replayable.
3. Introduce **learned scoring** (predict success/progress/cost) as an advisor:
   - never overriding hard invariants,
   - abstaining when uncertain,
   - gradually enabling enforcement behind flags.

---

## 3-Phase Plan (Implementation Roadmap)

Each phase is designed to be independently useful and safe to ship.

### Phase 1 — Measurement + invariants (make decisions auditable)

**Goal**: make kernel behavior measurable, comparable, and regression-testable.

Deliverables:

- Objective + invariant spec (shared across scheduler/dispatcher/verifier/HSM/Ralph).
- Decision logging:
  - AttemptDecisionRecord for dispatch attempts.
  - StepDecisionRecord (or cycle-level fallback) for HSM decisions.
- Offline replay + canary suite (policy regression checks).
- Feature flags for controller behaviors (off/log/enforce).

Exit criteria:

- Every attempt and cycle decision produces structured records.
- A replay job can detect invariant violations and cost regressions on canary issues.

Primary touchpoints:

- `kernel/src/cyntra/core/runner/runner.py`
- `kernel/src/cyntra/core/scheduler/scheduler.py`
- `kernel/src/cyntra/core/dispatcher/dispatcher.py`
- `kernel/src/cyntra/core/verifier/verifier.py`
- `kernel/src/cyntra/core/topology/*`

### Phase 2 — Budgeted speculation + stability guardrails (reduce waste, avoid thrash)

**Goal**: improve efficiency and robustness without “learning”.

Deliverables:

- Multi-stage speculate execution (probe → full), with:
  - hard rejects,
  - conservative halving,
  - early accept on fully passing candidate.
- Correlation device for swarm candidates:
  - `swarm_role`, `swarm_seed` in manifest,
  - role-driven strategy diversity.
- Stability guardrails:
  - hysteresis for regime switches,
  - smoothed signals and minimum sample thresholds,
  - rate limits on knob changes (temperature/parallelism).

Exit criteria:

- Same or better success rate with lower p50/p95 cost per successful issue.
- No increase in invariant violations; reduced oscillation metrics (mode flips, parallelism thrash).

Primary touchpoints:

- `kernel/src/cyntra/core/dispatcher/dispatcher.py`
- `kernel/src/cyntra/core/verifier/verifier.py`
- `kernel/src/cyntra/core/control/exploration_controller.py`
- `kernel/src/cyntra/core/scheduler/scheduler.py`

### Phase 3 — Constrained learning (learned scoring + HSM guard tuning)

**Goal**: use accumulated logs to improve decision quality under hard constraints.

Deliverables:

- Learned advisory models (log mode):
  - `P(success|context,action)`, `E(cost|context,action)`, `E(progress|...)`
- Safe enforcement:
  - only act when confidence is high,
  - abstain/fallback to heuristics otherwise,
  - preserve HSM validity constraints.
- Continuous evaluation loop:
  - offline replay gates for any policy/model update,
  - online canary rollout with auto rollback.

Exit criteria:

- Statistically significant improvement in objective on stratified A/B (or at least consistent gains on canaries) without tail-risk regressions.
- Stable operation under drift (toolchain/model changes) measured by monitoring dashboards.

Primary touchpoints:

- `kernel/src/cyntra/core/topology/hsm_policy.py`
- `kernel/src/cyntra/core/topology/cycle.py`
- `kernel/src/cyntra/core/topology/hsm_dynamics.py`
- `kernel/src/cyntra/cognition/planner/*` (optional integration)


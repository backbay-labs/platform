# Kernel MDP/POMDP Spec (Draft)

This document turns Cyntra’s “closed-loop orchestration” into an explicit decision problem specification. The goal is **not** academic purity; it’s to make:

- objectives measurable,
- policies comparable,
- logs usable for offline evaluation,
- and controller upgrades safer.

This is a follow-on deep dive to `decision-theoretic-framing.md`.

## 0) Scope and constraints

- Cyntra is **centralized** (kernel chooses actions) with partially observed, non-stationary dynamics (LLM behavior, repo drift).
- We should expect a **POMDP** in the strict sense; we’ll still define MDP-style state features because they’re practical.
- We want **hierarchical** specs aligned with existing architecture:
  - scheduling (graph-level),
  - routing/speculation (issue attempt-level),
  - cycle/HSM control (intra-issue loop control).

## 1) Decision problems already present in the code

### 1.1 Scheduling (graph-level)

Current representation:

- Signals snapshot: `SchedulingSignals` in `kernel/src/cyntra/core/scheduler/scheduler.py`
- Plan output: `SchedulePlan` / `IssuePlan` in `kernel/src/cyntra/core/scheduler/scheduler.py`

Implicit decision:

- Choose a set of ready issues and allocate limited capacity (workcell slots + token budget).

This is a **structured optimization** problem (factored by issues + deps), not a clean single-agent MDP action.

### 1.2 Dispatch routing + speculation (issue attempt-level)

Current representation:

- Dispatch: `Dispatcher.dispatch()` / `dispatch_speculate` logic in `kernel/src/cyntra/core/dispatcher/dispatcher.py`
- Verification and winner selection: `kernel/src/cyntra/core/verifier/verifier.py`

Implicit decisions:

- toolchain selection,
- whether to speculate,
- parallelism for speculation,
- sampling knobs (temperature/top_p) via `ExplorationController` in `kernel/src/cyntra/core/control/exploration_controller.py`

This portion can be modeled well as a **contextual bandit** or small MDP.

### 1.3 Cycle/HSM control (intra-issue)

Current representation:

- HSM execution: `kernel/src/cyntra/core/topology/hsm_engine.py`
- Policy → transitions: `kernel/src/cyntra/core/topology/hsm_policy.py`
- Cycle policy signals: `PolicySignals` in `kernel/src/cyntra/core/topology/cycle.py`

Implicit decision:

- given current phase/cycle state and signals, choose a decision (continue/retry/speculate/escalate/abort/pivot) subject to transition validity.

This is closest to an FSC/HSM policy and is a natural target for “learnable guards”.

## 2) A workable hierarchy of MDPs

### 2.1 MDP-A: Routing/speculation as a contextual bandit (recommended starting point)

**Unit of decision**: one dispatch attempt for a single issue (or one speculative batch).

**State features** `x` (context):

- Issue metadata:
  - `dk_priority`, `dk_risk`, `dk_size`, `dk_attempts`, `dk_max_attempts`
  - tag features (bag-of-tags or curated tag groups)
- Graph context:
  - `is_on_critical_path`
  - `num_blockers`, `num_dependents`
- Learned/dynamics signals (runner-built):
  - `priority_rank` and suggested `speculate_parallelism` from `SchedulingSignalsBuilder`
  - trap indicators relevant to this issue type / recent state ids (if available)
  - toolchain success priors by domain/tag (from memory/sleeptime outputs)
- Budget context:
  - remaining workcell slots and token budget in this cycle

**Actions** `a`:

- `run_mode`: `single` vs `speculate`
- `toolchain` (single mode)
- `candidate_toolchains` and `parallelism` (speculate mode)
- optional: sampling knobs (`temperature`, `top_p`) and “memory injection profile”

**Outcome** `y`:

- verification summary (gates passed/failed, forbidden path violations),
- diff stats,
- status transition (`ready→running→review→done` etc),
- costs (tokens, time).

**Reward** `r` (scalarized; choose a baseline):

- Large positive for making the issue `done` and/or unblocking critical path.
- Smaller positive for measurable progress (gate set improved, phase advanced).
- Penalty for cost: tokens/time, plus quadratic penalty for extreme diff sizes.
- Large negative for hard violations: forbidden paths/security.
- Penalty for retries and escalations (regret).

This can be trained as:

- supervised learning to predict `P(success|x,a)` and `E(cost|x,a)`,
- or bandit-style policy improvement using logged data.

### 2.2 MDP-B: Cycle/HSM decision model (recommended second)

**Unit of decision**: one HSM step (or one cycle boundary) for a single issue execution.

**State** `s_t`:

- discrete HSM state triple: `(task_state, phase_state, cycle_state)`
- continuous features from `StateContext`:
  - `phase_progress`, `consecutive_failures`, `cycles_without_progress`, `tokens_used`, `time_elapsed_ms`, etc.
- `PolicySignals`:
  - `state_potential`, `trap_probability`, `entropy_production`, memory pattern hits, etc.

**Actions** `a_t`:

- `CycleDecision`: CONTINUE, RETRY, SPECULATE, ESCALATE, ABORT, PIVOT, COMPLETE (where valid).

**Transition**:

- induced by environment + downstream toolchain behavior (the hard part).

**Reward**:

- shaped reward for progress (e.g., phase completion delta),
- terminal reward for success/failure,
- cost penalty per step.

This becomes the basis for “learned guards” while keeping the HSM representation stable.

### 2.3 MDP-C: Scheduling as constrained optimization (don’t force into an MDP)

Scheduling actions are combinatorial (“pick this set of issues and allocate parallelism”), and the graph is factored.

Better spec:

- maximize `Σ_i U(i)` with constraints on `max_concurrent_workcells`, token budgets, and per-toolchain limits.
- define `U(i)` using the bandit/HSM models above.

You can still learn `U(i)` (estimated value of dispatching issue `i` now) without learning the full scheduling policy end-to-end.

## 3) Required logging: “decision records”

To make any of this work, every controller decision must be logged with enough context to do offline evaluation.

### 3.1 AttemptDecisionRecord (issue attempt-level)

Proposed JSONL record (append-only), one per attempt:

```json
{
  "schema": "cyntra.decision.attempt.v1",
  "timestamp": "2026-01-24T12:34:56Z",
  "run_id": "run-...",
  "issue_id": "42",
  "issue_tags": ["..."],
  "graph_features": {"is_critical_path": true, "num_blockers": 0},
  "signals": {
    "priority_rank": 0,
    "suggested_speculate_parallelism": 2,
    "trap_flags": []
  },
  "action": {
    "run_mode": "speculate",
    "toolchain": null,
    "candidate_toolchains": ["codex", "claude"],
    "parallelism": 2,
    "sampling": {"temperature": 0.2, "top_p": null},
    "memory_profile": "default"
  },
  "outcome": {
    "status": "success",
    "verification": {"all_passed": true, "blocking_failures": []},
    "diff_stats": {"files_changed": 3, "insertions": 127, "deletions": 12},
    "forbidden_path_violations": []
  },
  "cost": {"tokens": 47823, "duration_ms": 1316000}
}
```

### 3.2 StepDecisionRecord (HSM step-level)

If we want to learn HSM decisions, log one record per HSM step:

- current discrete state(s),
- signal vector,
- chosen decision,
- resulting transition and whether it advanced progress,
- incremental costs.

Do not try to infer this later from free-form logs.

## 4) Key pitfalls to avoid

1. **Selection bias**: successful runs are overrepresented if you only log “completed” attempts.
2. **Non-stationarity**: log model/toolchain versions and config hashes.
3. **State aliasing**: if two very different situations map to the same state features, learned values will be noisy.
4. **Reward hacking**: keep hard constraints explicit; don’t collapse everything into a single scalar too early.

## 5) Minimal path to implementation

1. Add attempt-level decision logging (JSONL).
2. Define the objective function (even if heuristic).
3. Run offline analysis: “which toolchains win under which contexts?”
4. Introduce a learned scorer in **log mode** (predict-only), then gated enforcement.


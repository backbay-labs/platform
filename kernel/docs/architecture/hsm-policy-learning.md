# Learnable HSM Policy (Draft): Guard Tuning + Safe Deployment

This document describes a concrete path to make Cyntra’s HSM/cycle decision policy **learnable**, while keeping the system safe, deterministic, and debuggable.

It builds on:

- `decision-theoretic-framing.md` (HSM ≈ FSC policy),
- `kernel-mdp-spec.md` (state/action/reward definitions),
- the existing HSM implementation:
  - `kernel/src/cyntra/core/topology/hsm_engine.py`
  - `kernel/src/cyntra/core/topology/hsm_policy.py`
  - `kernel/src/cyntra/core/topology/cycle.py`
  - `kernel/src/cyntra/core/topology/hsm_dynamics.py`

## 0) Current design (what we have)

### 0.1 The HSM is the policy representation

The HSM provides the **policy skeleton**:

- discrete states (task/phase/cycle),
- valid transitions,
- deterministic transition selection (priority order + guards),
- event emission for observability.

### 0.2 The CyclePolicy is the “brain”

`CyclePolicy.evaluate(...) -> PolicyAction` decides among:

- CONTINUE / RETRY / SPECULATE / ESCALATE / ABORT / PIVOT / COMPLETE

These are mapped into valid HSM transitions by `PolicyGuardAdapter` in `hsm_policy.py`.

Today, the default is heuristic (rules + thresholds). This is good for safety, but it is:

- hard to tune globally,
- often brittle across domains (code vs fab vs world),
- and leaves performance on the table as your dynamics/memory data grows.

## 1) What “learning” should mean here

We should avoid “end-to-end RL” early. The safe route is:

1. Keep the HSM structure fixed.
2. Learn **scores** or **thresholds** for decisions *within* that structure.
3. Deploy in modes: **off → log → enforce**.

This aligns with the existing idea in `PlannerConfig.mode` (off/log/enforce) and minimizes blast radius.

## 2) The decision interface to learn

### 2.1 Inputs (features)

The learnable policy should only use features that are already central and logged:

- Current HSM discrete state: `(task_state, phase_state, cycle_state)`
- `StateContext` continuous features (budget + progress + failures)
- `PolicySignals` (memory + dynamics + gate summaries)

These are already present or derivable at the point `CyclePolicy.evaluate` is called.

### 2.2 Outputs (actions)

The learned policy outputs either:

- a **distribution over decisions** (for calibration and abstention), or
- a **score/Q-value** per decision (then pick argmax within safe set).

Important: output decisions must still be filtered by “valid transitions” in the HSM to keep the system consistent.

## 3) Required logging for training

Learning quality is dominated by data quality. The minimal required record per evaluation:

- features at evaluation time,
- decision taken (and confidence),
- downstream outcome (success/progress/cost).

There are two levels of logging:

### 3.1 Step-level (best)

One record per HSM step:

- state `(task/phase/cycle)`,
- features (signals + context),
- decision,
- next state,
- delta progress,
- incremental cost.

This supports credit assignment and learning when to pivot/escalate.

### 3.2 Cycle-level (acceptable fallback)

One record per cycle attempt:

- phase name/index,
- before/after completion,
- which decision was taken at cycle boundaries,
- gates passed/failed,
- cost.

## 4) Modeling approaches (ordered by safety)

### 4.1 Predictive scoring (recommended first)

Train models to estimate:

- `P(success | state, decision)`
- `E(cost | state, decision)`
- `E(progress_delta | state, decision)`

Then choose the decision that maximizes:

`score = w1*P(success) + w2*E(progress) - w3*E(cost) - penalties(constraints)`

This keeps learning “advisory” and makes behavior explainable.

### 4.2 Behavior cloning / imitation of best runs

If you have enough historical “good” trajectories, train a classifier to mimic the decisions that occurred on those runs.

Risk: it bakes in old heuristics and selection bias, but it’s a cheap starting point.

### 4.3 Offline RL (defer until logs are excellent)

Offline RL can in principle learn better policies, but it’s brittle under:

- non-stationarity,
- state aliasing,
- reward misspecification,
- and dataset shift.

Do not start here unless you already have stable objective definitions and reliable OPE.

## 5) Safety constraints and abstention

The learned policy must be constrained. Examples:

- never skip required gates,
- never “COMPLETE” without verifier evidence,
- for `dk_risk in {high, critical}`: require higher confidence or enforce human escalation rules,
- on forbidden path signals: immediate abort/escalate.

### 5.1 Safe action set

At each state, define a safe subset of decisions:

- `safe_decisions(state, tags, budgets, failures) -> set[CycleDecision]`

Then pick the best decision *inside* that set.

### 5.2 Abstention

If the model is uncertain, fall back to heuristic policy.

Practical rule:

- if `max_prob < threshold` or `margin < margin_threshold`: abstain.

## 6) Deployment modes

Mirror the planner’s pattern:

- `off`: heuristic-only (baseline)
- `log`: compute predictions + log “what would you do?”, but do not act
- `enforce`: act when confidence and constraints allow; otherwise fall back

Always include:

- config hash and model version in logs,
- a kill switch to revert to heuristic immediately.

## 7) Evaluation plan

### 7.1 Offline

- replay logged episodes and compute objective (see `kernel-mdp-spec.md`)
- estimate counterfactuals conservatively (don’t overclaim)
- focus on “regression safety”: does the learned policy increase forbidden path events? escalation rates? failure loops?

### 7.2 Online canaries

- run on a curated canary set of issues per domain
- require invariants to hold (security, forbidden paths, max retries)
- use gradual rollout

## 8) Where learned policies typically fail (holes)

1. **Reward misspecification**: the model optimizes gate pass rate but reduces user value.
2. **Spurious correlations**: “high risk tags” correlate with “escalate” in dataset; model becomes overly timid.
3. **Non-stationarity**: model trained on old toolchains mispredicts after tool upgrades.
4. **State aliasing**: insufficient state features cause brittle decisions.

Mitigation: logging, monitoring, and conservative deployment matter more than model choice.


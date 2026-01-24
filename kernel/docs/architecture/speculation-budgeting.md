# Speculation Budgeting (Draft): From Best-of-N to Budgeted Search

This document proposes an evolution of Cyntra’s speculate+vote mode from “run N full candidates, then vote” to a **budgeted search** strategy that spends less on losers and more on likely winners.

It builds on:

- `speculate-vote.md` (current behavior and scoring),
- `decision-theoretic-framing.md` (bandit/search framing),
- `kernel-mdp-spec.md` (attempt-level decision logging).

## 0) Why change anything?

Current speculate+vote (conceptually) does:

1. Spawn N candidates with comparable budgets.
2. Wait for completion.
3. Disqualify failures.
4. Score and select.

This is simple, but expensive. For many tasks, you learn early that a candidate is doomed (type errors, lint failures, massive diff, wrong direction), yet you still pay for the full run.

## 1) Target behavior

Replace “equal budgets” with “progressive allocation”:

- **Early probe**: cheap signals to eliminate bad candidates quickly.
- **Focused spend**: allocate more time/tokens to the top candidates.
- **Fast accept**: if a candidate passes all required gates early, stop.

This is the same philosophy as successive halving / Hyperband, applied to workcells.

## 2) What counts as an “early signal”?

An early signal must be:

- cheap to compute,
- predictive of eventual success,
- and comparable across toolchains.

For code tasks, good early signals include:

- forbidden path modifications (instant reject),
- diff size estimates / file count,
- lint/typecheck pass (often faster than tests),
- targeted test subset pass (if configured),
- “reviewer hook” verdict (optional).

For asset/fab tasks, analogues include:

- schema validation,
- geometry budget checks,
- low-res quick render + coarse critic pass.

## 3) Proposed algorithm: Multi-stage speculate

### Stage definitions

Define 2–3 escalating stages. Example (code tasks):

1. **Probe** (fast):
   - short timeout (e.g., 5–10 min),
   - strict diff guardrails,
   - run only the fastest blocking gates (lint/typecheck), or a configured “probe gate set”.
2. **Full** (normal):
   - regular timeout,
   - full configured gates.

Optional:

3. **Repair** (conditional):
   - only for top candidate that narrowly failed on a known-fixable gate (e.g., lint),
   - budgeted single retry rather than full restart.

### Selection policy (successive halving)

Start with `N` candidates. After the probe stage:

- compute a probe score,
- keep top `K` (e.g., `K = ceil(N/2)`),
- terminate the rest,
- run the full stage only on survivors.

### Pseudocode

```python
def speculate_budgeted(issue, candidates, stages):
    alive = candidates
    for stage in stages:
        results = run_candidates(issue, alive, stage.budget, stage.gates)
        alive = [r for r in results if not r.hard_reject]
        if any(r.all_passed for r in results):
            return best_passing(results)
        alive = top_k(alive, k=stage.survivors(alive))
        terminate([r for r in results if r not in alive])
    return vote(alive)
```

## 4) Scoring: probe score vs final score

Avoid mixing “probe heuristics” with the final vote score; they serve different purposes.

### 4.1 Hard reject rules (probe and final)

Immediate reject if:

- forbidden path violation,
- diff exceeds max file/line limits (stage-specific),
- toolchain crashed / invalid proof,
- confidence below a hard minimum (only if confidence is calibrated per toolchain).

### 4.2 Probe score (cheap ranking)

Suggested probe score components:

- pass/fail of probe gate set (heavy weight),
- diff size penalty,
- “risk class” penalty,
- cheap static analysis signals (optional).

Probe score goal: identify obvious losers.

### 4.3 Final score (selection)

Keep the current vote score (verification, confidence, diff size, risk, review), but:

- ensure “verification” uses the full required gates for the issue,
- consider normalizing confidence per toolchain (or discounting it).

## 5) Integration points in the kernel

This document intentionally stays at the “architecture” level, but here are the concrete seams:

- **Scheduler** chooses whether to speculate and desired parallelism (`SchedulingSignalsBuilder` → `Scheduler`).
- **Dispatcher** spawns candidates and can enforce stage budgets (timeouts, token caps, “probe mode” manifest flags).
- **Verifier** already evaluates gate results; extend it to support “probe gate sets” and early termination semantics.
- **Runner** is the coordination point to:
  - run stage 1 for all candidates,
  - decide survivors,
  - then run stage 2 for survivors.

## 6) Safety and determinism

Budgeted search introduces more branching; keep it auditable:

- log stage decisions and survivor selection (append-only),
- deterministically select survivors given the same inputs (stable sorting + tie breaks),
- ensure candidate termination is graceful and produces an explainable outcome.

## 7) Where this can go wrong (holes)

1. **Over-pruning**: probe signal isn’t predictive for some tasks; you kill the winner early.
2. **Non-comparability**: probe gates behave differently across toolchains (tool output parsing differences, environment mismatch).
3. **Gaming the probe**: a candidate optimizes for probe gates (small diff, green lint) but fails real requirements.

Mitigations:

- keep probe stages conservative (only eliminate on strong evidence),
- allow “wildcard survival” occasionally for exploration,
- track false-negative rates per stage and tune thresholds.

## 8) Minimal rollout plan

1. Add a `probe` stage that only enforces **hard reject** rules (no elimination yet).
2. Add probe scoring in **log mode**; record who would have been eliminated.
3. Enable elimination for low-risk domains first.
4. Add multi-stage gating and early termination once logs show low false-negative rate.


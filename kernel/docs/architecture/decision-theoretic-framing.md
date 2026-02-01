# Decision-Theoretic Framing of Cyntra (Dec-POMDP / FSC / Macro-Actions)

This document is a **critique + evolution pass** on Cyntra’s kernel/orchestration design, using ideas from decision-theoretic planning and multi-agent RL (with a particular lens from Oliehoek & Amato’s *A Concise Introduction to Decentralized POMDPs*, 2016).

**Scope note**: This is written from repo context + general research knowledge (through mid‑2025). It does not include fresh web lookup, so treat “latest research” references as patterns/directions rather than an exhaustive survey of 2025–2026 publications.

It is **not** proposing “turn Cyntra into a Dec-POMDP solver”. It is using the formalism to:

- expose hidden assumptions,
- identify where the current abstractions leak,
- propose principled improvements to the closed-loop controller(s),
- suggest validation experiments that are feasible in this repo.

## Grounding: what Cyntra actually is today

At a high level, Cyntra is a **local-first orchestration system** for software work:

- A **global work graph** (Beads) is the canonical state.
- The **kernel** (scheduler → dispatcher → verifier → state updates) is the centralized controller.
- **Workcells** are sandboxes (git worktrees) that run toolchains (Codex/Claude/Crush/etc).
- Outputs are **Patch + Proof**; gates determine “valid progress”.
- Optional **speculate + vote** runs multiple candidates in parallel, then selects a winner.
- There is an explicit move toward a **closed-loop system**: dynamics + memory + Ralph (circuit breaker, exit detector, etc).

Key code touchpoints:

- Scheduling snapshot and decision: `kernel/src/cyntra/core/scheduler/scheduler.py`
- Dispatch + toolchain routing: `kernel/src/cyntra/core/dispatcher/dispatcher.py`
- Verification + candidate selection: `kernel/src/cyntra/core/verifier/verifier.py`
- Cycle-level closed-loop + HSM: `kernel/src/cyntra/core/topology/cycle_orchestrator.py`, `kernel/src/cyntra/core/topology/hsm_engine.py`, `kernel/src/cyntra/core/topology/hsm_policy.py`
- Dynamics logging + trap warnings: `kernel/src/cyntra/cognition/dynamics/transition_db.py`
- Exploration control (action-rate heuristic): `kernel/src/cyntra/core/control/exploration_controller.py`

## Loop 1 — A useful mapping (what corresponds to what?)

The Dec-POMDP family is useful mostly because it forces you to name:

- **state** (what the world “is”),
- **observations** (what you actually see),
- **actions** (what you can do),
- **reward/cost** (what “good” means),
- **policy representation** (how decisions are implemented),
- and which parts are **centralized vs decentralized**.

### Environment: what is “the world”?

In Cyntra, the “environment” is not a physical simulator. It’s a composite:

- the repo state (code + tests + gates),
- the Beads graph (`.beads/issues.jsonl` and deps),
- the toolchain(s) (LLM policy, tool availability, rate limits),
- the verifier (gates, constraints, forbidden paths),
- humans (occasionally) and upstream drift (LLM model updates, dependency updates).

This is already a red flag for classic assumptions: the environment is **non-stationary** and partially observed.

### State: what should a “Markov state” be?

Different layers use different state representations:

- Scheduling is graph-level + `SchedulingSignals` (controller rank, trap state ids, learned patterns).
- Cycle/HSM uses an explicit discrete state machine + some continuous features.
- Dynamics uses a T1 hashing scheme and a `TransitionDB`.

This is already a *hierarchical state representation* (good), but it is not yet a single coherent “state definition” with a stable reward model (problematic for learning).

### Observations: what are the kernel’s sensors?

The kernel observes (some subset of):

- gate results and diffs (from `PatchProof`),
- runtime telemetry and failure classifications,
- learned context files (`.cyntra/learned_context/*`),
- trap warnings (`trap_warnings` table) and transition stats.

Workcells observe local files, tool outputs, and any injected memory context.

### Actions: what are the control levers?

At minimum, Cyntra controls:

- which issue(s) to run now (scheduling),
- which toolchain to assign (routing),
- whether to speculate, and with what parallelism (resource allocation),
- how much context to inject (communication-like lever),
- when to stop/abort/escalate (Ralph / HSM policy).

The important thing is that these actions live at **different time scales**.

### Reward: what does “good” mean?

Today, Cyntra’s reward is mostly implicit:

- issue completion (done) is good,
- passing gates is good,
- too much diff/risk/forbidden paths is bad,
- time/tokens/cost are bad,
- repeated failures/traps are bad.

In decision-theory terms: Cyntra is *already* optimizing a reward under constraints, but the reward is not explicit enough to be learned robustly across tasks.

### Policy representation: where do FSCs show up?

Oliehoek & Amato emphasize that for infinite-horizon problems, **finite-state controllers (FSCs)** are a compact policy representation (internal nodes, action outputs, transitions conditioned on observations).

Cyntra’s **HSM** is very close to an FSC:

- internal states: task/phase/cycle discrete states,
- observations: policy signals (progress/failures/budget/gates),
- action selection: “continue/speculate/retry/escalate/abort” mapped into transitions,
- node transition logic: guard predicates evaluated in priority order.

That similarity is valuable because it suggests a concrete learning target:

- keep the HSM structure,
- learn/fit guard thresholds and priorities,
- learn value/potential estimates for states,
- learn when to use expensive actions (speculation, bigger context, stronger model).

## Loop 2 — Where the analogy breaks (holes to poke)

This is the most important part: if we push the Dec-POMDP analogy too hard, we can build the wrong thing.

### Hole A: Cyntra is mostly *centralized*, not decentralized

Dec-POMDPs are hard because each agent must act from local histories without a shared belief.

In Cyntra, the kernel is a **central controller** that sees global state and can coordinate. Workcells are closer to:

- parallel search rollouts,
- ensemble proposals,
- distributed sampling,

than to “agents executing a decentralized joint policy”.

So: treat Dec-POMDP concepts as a language for *partial observability and hierarchy*, but expect that **centralized** methods (POMDP/MDP, contextual bandits, CTDE) are often the right fit.

### Hole B: The “world” is non-stationary and partially observed

Classic planning assumes a stationary transition model `T(s'|s,a)`.

For Cyntra:

- model weights change,
- dependencies update,
- repo semantics drift,
- humans intervene,
- and “difficulty” is shaped by prompt quality and memory injection.

The best we can usually do is: learn local regularities and treat everything else as noise, while instrumenting drift explicitly.

### Hole C: State abstraction can destroy Markov-ness

T1 state hashing (and HSM snapshots) are necessarily lossy.

If the abstraction drops the variables that actually drive success (e.g., “which subsystem is touched”, “which gate failed for which reason”, “how large is the API surface”, “is this a flaky-test regime”), then learned transitions and values become unreliable.

This is a common failure mode in RL: the agent “learns” on an insufficient state and becomes brittle.

Concrete question to ask of every state representation:

- “Given this state, are the next-step probabilities approximately conditionally independent of the full history?”

If the answer is “no”, either enrich the state or treat the system as a POMDP and keep belief-like features.

### Hole D: Rewards are delayed, sparse, and gameable

Gates provide a crisp signal, but:

- passing gates is not always equal to “solved the intended problem”,
- smaller diffs can be “safe but incomplete”,
- “confidence” can be miscalibrated across toolchains.

If we learn from this naïvely, we risk:

- reward hacking (optimize what is measured),
- preference misalignment (user wanted something else),
- overly conservative policies (avoid risk at the cost of throughput).

This suggests explicitly modeling *multiple objectives*: quality, speed, cost, safety, and user value.

### Hole E: Speculate + vote is not “multi-agent cooperation”

Speculation is currently framed as “multiple candidates compete, then vote selects winner”.

That is closer to:

- best-of-N sampling,
- tournament selection (evolutionary computation),
- or bandit-based resource allocation,

than Dec-POMDP-style cooperative execution.

If we want the full power of “multi-agent”, we need *structured coordination*, not only competition (see Loop 3).

### Hole F: Closed-loop control can become unstable (feedback loops)

Cyntra has multiple feedback controllers operating at different time scales:

- Scheduling prioritization (`SchedulingSignalsBuilder` → `Scheduler`)
- Sampling/parallelism control (`ExplorationController`)
- HSM decision logic (guards + policy mapping)
- Circuit breaker / exit detectors (Ralph)
- Memory/sleeptime rebalancing (changes the input distribution next run)

This is powerful, but it creates classic control risks:

- **Positive feedback**: “trap detected” → raise temperature/parallelism → more variance → more failures → stronger trap signal.
- **Oscillation**: alternating “too conservative” vs “too chaotic” regimes cycle-to-cycle.
- **Self-fulfilling traps**: labeling a state as trap can reduce exploration of it, preventing recovery evidence.
- **Goodhart effects**: if we optimize for gate-passing or small diffs too aggressively, we can degrade real user value.

Practically: any policy that adjusts knobs based on learned statistics should be treated like a controller and tested for stability (bounded outputs, rate limits, hysteresis, and “safe mode” fallbacks).

## Loop 3 — Evolve the concept using research patterns (practical proposals)

Below are improvements that align with decision-theoretic / MARL intuitions, but are implementable incrementally.

### 1) Make the objective explicit (reward + constraints)

Define a **kernel objective function** at the right granularity (issue attempt / cycle / day).

At minimum, record and reason about:

- `reward_progress`: issue status advances, gates passed, critical path unblocked,
- `penalty_cost`: tokens, time, dollars,
- `penalty_risk`: forbidden path violations, large diffs, security flags,
- `penalty_regret`: retries, escalations, time spent in traps.

This does not require “RL”. It can start as a scoring function that every decision pipeline logs.

Why this matters:

- you can’t do robust offline evaluation without a stable reward definition,
- you can’t compare policies (or toolchains) without normalizing the objective.

### 2) Treat scheduling as a factored decision problem

The Beads dependency graph is a natural **factored structure**: issues are mostly independent except for dependency edges and shared resource budgets.

Research pattern: coordination graphs / factor graphs / DCOPs.

Practical Cyntra step:

- model scheduling as maximizing a sum of per-issue utilities subject to resource constraints,
- where utility depends on (priority, estimated size, success rate by toolchain, trap signals),
- and constraints are (workcell slots, token budget, rate limits).

This reframes scheduling from “sort and pack” into “optimize a structured objective” without requiring full-blown Dec-POMDP machinery.

### 3) Upgrade speculate+vote from “best-of-N” to “budgeted search”

Speculation currently allocates equal budget to each candidate.

Research pattern: successive halving / Hyperband, multi-armed bandits, best-first search.

Practical Cyntra step:

- run cheap early probes (short timeout, reduced context) to estimate promise,
- allocate more budget to the most promising candidate(s),
- terminate losers early once dominated.

The key is to define “early signal”:

- compilation/typecheck passes,
- partial gate pass set,
- diff size within bounds,
- reviewer hook verdict,
- HSM progress metrics.

This typically yields “same quality, less cost” or “higher quality, same cost”.

### 4) Add a “correlation device” for controlled diversity

In Dec-POMDPs, a correlation device provides shared randomness to coordinate otherwise independent controllers.

For Cyntra, the analogy is:

- you want candidates to be **intentionally diverse** (exploration) or **intentionally correlated** (debugging determinism).

Practical Cyntra step:

- put a `swarm_role` and `swarm_seed` into the manifest for speculative candidates,
- require toolchains to condition behavior on role (e.g., “minimal diff”, “test-first”, “aggressive refactor”, “surgical fix”),
- keep the seed stable to make behavior replayable.

This improves coverage and makes selection more meaningful than “random variance”.

### 5) Promote HSM guards into learnable parameters (FSC tuning)

If we accept the HSM as the policy representation, we can learn:

- guard thresholds (how many failures before escalate),
- guard ordering (which transitions should preempt others),
- state-dependent speculation triggers (when to speculate vs retry),
- state potentials (`V(state)`) to bias decisions.

Practical Cyntra step:

- ensure every HSM transition emits a structured record: `(state, signals, action, outcome, cost)`,
- fit a simple model (even logistic regression / gradient boosting) to predict which decision leads to success under budget,
- deploy in “log” mode first, then “enforce” with safety constraints (similar to `PlannerConfig.mode`).

This is essentially **centralized training, constrained execution**.

Implementation hint (low-risk):

- start with **behavior cloning** (“what did the best historical runs do in similar states?”),
- then add **counterfactual labels** where you can (e.g., “would speculating have helped here?”),
- only later consider heavier offline RL methods once the logging and reward definition are stable.

### 6) Treat memory injection as communication with cost

Memory injection is a powerful lever, but it’s easy to overuse and drown the agent in context.

Research pattern: communication with costs; information bottleneck.

Practical Cyntra step:

- record token cost of injected memory blocks,
- associate injection decisions with downstream success/failure,
- learn a gating policy: “which memory types are worth injecting in which HSM states?”

Even a heuristic like “inject failure modes only after first failure” often beats “always inject everything”.

### 7) Risk-sensitive objectives (don’t optimize mean only)

Kernel behavior is safety-critical for certain tags (security, migrations).

Research pattern: constrained RL / risk measures (e.g., CVaR-style thinking).

Practical Cyntra step:

- treat certain failures as *hard constraints* (forbidden paths, security gates),
- treat “expected reward” as secondary to constraint satisfaction on critical classes.

This aligns well with existing gate design: gates are already constraints; formalize them as such.

### 8) Sequence models for long-horizon credit assignment (when state is not Markov)

If you find that “a compact state vector” can’t capture what matters, you’re in POMDP territory.

Research pattern: treat the controller as acting on a **history embedding** (sequence model / transformer / RNN), rather than pretending the state is Markov.

Practical Cyntra step:

- log a compact event sequence per attempt (top‑k tool invocations, gate outcomes, error classes),
- train a small model to predict success and cost from that sequence,
- use the model as a *scoring function* for decisions (still under constraints), without giving it direct authority at first.

## Loop 4 — Validation plan (how to know we improved it?)

The hardest part of “learning” systems is evaluating changes without fooling yourself.

### Minimum viable evaluation harness

1. Define a compact per-attempt record:
   - state features (issue metadata, graph context, trap/memory signals),
   - action taken (toolchain, speculate parallelism, HSM decisions),
   - outcomes (gates, status, retries),
   - cost (tokens, time).
2. Log it for every attempt (append-only).
3. Replay policies offline and compute the explicit objective from Loop 3.

This enables:

- regression testing for policy changes,
- fast iteration without burning API calls,
- sanity checks for selection bias (e.g., “we only learned on easy tasks”).

### Safety regression tests (policy changes as “prod changes”)

Treat policy/controller updates like any other production change:

- define a small suite of “canary issues” (security-ish, flaky-test-ish, large refactor-ish),
- replay the new policy offline on these scenarios and ensure it does not violate invariants (e.g., forbidden path rates, escalation rates),
- deploy behind a feature flag with automatic rollback on invariant violations.

### A/B within the kernel

Once offline looks good:

- randomize between baseline and new policy on a subset of issues,
- stratify by domain/tags/risk,
- compare objective distributions and tail risk (how often did we escalate / break gates?).

## Loop 5 — Deep-dive doc set (drafted)

These follow-on docs expand the “what should we do next?” proposals into concrete specs:

1. [Kernel MDP/POMDP Spec](./kernel-mdp-spec.md) — explicit state/action/reward definitions + decision logging.
2. [Speculation Budgeting](./speculation-budgeting.md) — budgeted speculate+vote (probe → focus → select) rather than equal-budget best-of-N.
3. [Learnable HSM Policy](./hsm-policy-learning.md) — safe path to learned guard tuning with off/log/enforce rollout.
4. [Closed-Loop Stability](./closed-loop-stability.md) — control-system pitfalls (oscillation/positive feedback) and guardrails.
5. [3-Phase Roadmap](./three-phase-roadmap.md) — final synthesis into an implementable plan.

---

## Appendix: Quick glossary (Cyntra ↔ planning terms)

| Planning term | Cyntra analogue |
| --- | --- |
| State `s` | Beads graph + runtime signals + HSM snapshot |
| Observation `o` | gates/proofs/telemetry + learned patterns |
| Action `a` | schedule/route/speculate/inject/escalate decisions |
| Reward `r` | progress and quality minus cost/risk |
| Policy `π` | Scheduler + routing + HSM guard mapping |
| FSC node | HSM discrete state |
| Macro-action / option | a phase/cycle execution segment |
| Correlation device | shared seed/role across swarm candidates |

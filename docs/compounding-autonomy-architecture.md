# Compounding Autonomy Architecture

**Date:** 2026-02-07
**Status:** Design Proposal
**Author:** Architect Agent (Opus 4.6)
**Scope:** Cyntra Kernel --- beyond incremental improvement toward exponential capability growth

---

## Diagnosis: Why Current Learning Is Linear

After deep examination of every cognition subsystem (`cognition/evolve/`, `cognition/dynamics/`, `cognition/memory/`, `cognition/sleeptime/`, `cognition/planner/`, `cognition/topics/`, `core/topology/`), the following structural limitations prevent compounding:

### What Exists Today

| Layer | Mechanism | Limitation |
|---|---|---|
| **Sleeptime** | Distill patterns from run history, write markdown blocks | Flat text files. No structured causal models. Patterns are "X failed" not "X failed *because Y, and Y is an instance of class Z*." |
| **Dynamics** | Markov chain on T1 states, potential V(s), trap detection | Backward-looking only. Detects traps *after* falling in. Cannot predict novel traps from structural similarity. ~50 states is too coarse for meaningful dynamics. |
| **Evolution** | Mutate prompt genomes, Pareto select on fitness | Mutations are random perturbations from a small static pool. No mechanism to *synthesize novel instructions* from understanding what worked. Cross-domain transfer exists (`transfer.py`) but relies on hardcoded domain adaptations. |
| **Memory** | SQLite observations/summaries, membox topic segmentation, collective promotion | Linear accumulation. 500 observations is 500 observations, not a compressed world model. No abstraction hierarchy -- a pattern about "TypeScript refactors" cannot generalize to "type-system refactors" without explicit programming. |
| **Planner** | ONNX classifier, multi-head action prediction | Static model. Trained once, frozen. No online learning from its own predictions. No mechanism to fine-tune on accumulating outcome data. |
| **Topology** | HSM engine, templates, auto-generation from archives | Templates are phase-sequence patterns. Useful but shallow -- "research-implement-test" is not the same as understanding *when* research is needed and *what kind* of research. |
| **Cycle Policy** | Heuristic rules + learned adjustments from V(s) | The `LearnedCyclePolicy` is barely learned -- it checks potential and success rate, applies two override rules. It does not maintain a policy gradient or any form of credit assignment. |

### The Core Problem

Every subsystem learns *what happened* but none learn *why it happened*. The pattern distiller sees "Claude + TypeScript = 87% success" but never asks "is this because Claude has stronger type inference, or because TypeScript tasks tend to be simpler, or because the prompt genome for TypeScript includes better instructions?" Without causal attribution, the system cannot:

1. **Generalize**: Transfer a lesson from TypeScript to Rust type checking
2. **Compose**: Combine two independently-learned insights into a novel strategy
3. **Self-direct**: Identify what knowledge gaps are most valuable to fill
4. **Compound**: Each insight should make subsequent insights cheaper to discover

This is the difference between a filing cabinet and a brain.

---

## The Five Architectural Changes for True Compounding

Ordered by leverage (highest first), estimated complexity, and what compounds on what.

---

### 1. Causal Attribution Engine

**What it is:** A structured layer between raw run telemetry and the pattern store that answers *why* outcomes occurred, not just *what* outcomes occurred.

**Why it compounds:** Every subsequent pattern extracted carries a causal tag: "this succeeded because of [specific mechanism]." Causal tags enable generalization -- if the mechanism is "incremental verification after each edit," that generalizes to any language, any toolchain, any domain. Without this, the system accumulates anecdotes. With it, the system accumulates principles.

**How it works:**

```
Run Telemetry (tool calls, diffs, gate results, timing)
        |
   [ Causal Attributor ]
        |
   For each outcome (pass/fail), produce:
   1. Proximal cause: what directly triggered the outcome
      e.g., "test_auth_flow failed: missing mock for OAuth provider"
   2. Structural cause: what architectural/strategic decision led there
      e.g., "agent attempted full implementation before understanding the test structure"
   3. Mechanism tag: the transferable principle
      e.g., "UNDERSTAND_BEFORE_IMPLEMENT", "INCREMENTAL_VERIFY", "SCOPE_CONTROL"
   4. Confidence + evidence chain
```

The attributor uses the existing rollout data (tool call sequences, file diffs, gate results) and applies structured analysis. This is NOT an LLM call per run -- it is a deterministic pattern matcher on tool-call sequences and gate failure types, with an LLM pass for ambiguous cases.

**What it replaces/extends:**
- Current `pattern-distiller` skill produces flat frequency counts
- This produces attributed, tagged, hierarchical patterns
- The causal tags become the atoms of a transferable knowledge base

**Mechanism tags form a controlled vocabulary** that grows over time but stays manageably small (target: 50-200 tags). Tags have parent-child relationships forming a taxonomy:

```
VERIFICATION
  ├── INCREMENTAL_VERIFY    (verify after each step)
  ├── GATE_FIRST            (run gates before large changes)
  └── REGRESSION_CHECK      (re-run previously-passing tests)

SCOPE_CONTROL
  ├── UNDERSTAND_BEFORE_IMPLEMENT
  ├── MINIMAL_DIFF
  └── SINGLE_CONCERN_PER_COMMIT

TOOL_STRATEGY
  ├── SEARCH_BEFORE_EDIT
  ├── READ_BEFORE_WRITE
  └── TEST_NARROW_THEN_BROADEN
```

**Estimated complexity:** M (medium). The deterministic pattern matcher over tool-call sequences is straightforward. The mechanism taxonomy requires initial curation but then grows organically. LLM-based attribution for edge cases uses the existing adapter infrastructure.

**Compounding property:** Linear data input, sublinear effort to extract new principles. At run 100, most mechanisms are already discovered; new runs confirm and refine rather than discover. The attribution engine actually gets *faster and more accurate* with more data.

---

### 2. Generative Self-Tasking (Bead Synthesis)

**What it is:** The kernel generates its own work items. Not just executing human-authored beads, but identifying what work would most improve its own capability, generating beads for that work, and executing them.

**Why it compounds exponentially:** This is the single biggest lever. A system that can only execute assigned work improves linearly (each task makes the next task marginally easier). A system that can *choose* what to work on can identify and fill its own capability gaps, creating a virtuous cycle:

```
Identify gap  ->  Generate bead  ->  Execute  ->  Verify  ->  Absorb knowledge
      ^                                                              |
      +------  New capabilities reveal new, higher-value gaps  <-----+
```

This is the difference between a student who only does assigned homework and a student who identifies their own weaknesses and practices them.

**How it works:**

The system already has most of the pieces:
- `DomainProfileStore` tracks per-domain success rates
- `PatternTransferAnalyzer` identifies cross-domain gaps
- `TemplateGenerator` creates topologies from patterns
- The beads pipeline supports programmatic creation

What is missing is the **Gap Analyzer** -- a module that synthesizes signals from all learning subsystems into prioritized capability gaps:

```python
class GapAnalyzer:
    """
    Identifies and prioritizes the kernel's capability gaps.

    Signals:
    1. Low success rate on a (domain, issue_type) pair
       -> Generate practice beads for that combination
    2. Missing causal mechanisms for a failure mode
       -> Generate investigation beads to understand root cause
    3. High variance in a toolchain's performance
       -> Generate A/B comparison beads
    4. Cross-domain transfer opportunity
       -> Generate validation beads in target domain
    5. Evolution fitness plateau
       -> Generate diversity beads (novel task types)
    """
```

Gap types and their bead synthesis strategies:

| Gap Type | Signal | Synthesized Bead |
|---|---|---|
| **Skill gap** | Domain profile shows <50% success rate for (kernel, refactor) | "Refactor kernel module X using pattern Y" (practice bead) |
| **Understanding gap** | Causal attributor cannot explain repeated failure mode | "Investigate why gate Z fails on multi-file changes" (research bead) |
| **Transfer gap** | Pattern works in domain A but untested in domain B | "Apply pattern P to domain B task" (transfer validation bead) |
| **Toolchain gap** | High variance in codex performance on size-L tasks | "Run identical task on claude and codex, compare approaches" (A/B bead) |
| **Frontier gap** | Evolution Pareto frontier has region with no genomes | "Explore high-speed/low-cost operating point" (exploration bead) |
| **Infrastructure gap** | Gate flakiness detected | "Fix flaky gate G or add retry logic" (maintenance bead) |

Self-generated beads carry a `dk_source: "kernel"` tag so they are trackable and can be filtered separately from human-authored work.

**Safety mechanism:** Self-generated beads execute in normal workcells with normal gates and Ralph circuit breaker. A human-review gate can optionally be required for beads above a risk threshold. Self-generated beads should never modify the kernel's own core loop without human approval.

**Estimated complexity:** L (large). The gap analyzer is the hard part -- it requires principled aggregation across all learning signals. The bead synthesis itself is relatively mechanical once gaps are identified.

**Compounding property:** Quadratic. The gap analyzer gets better as the kernel accumulates more data about its own performance. Better gap analysis means better-targeted practice. Better practice means more data. The kernel converges on its frontier faster than any fixed schedule of human-assigned work could.

---

### 3. Compositional Knowledge Graph (Replacing Flat Memory)

**What it is:** Replace the current flat memory store (markdown blocks + SQLite observations) with a structured knowledge graph where nodes are attributed causal mechanisms and edges represent relationships (enables, conflicts-with, generalizes-to, instance-of).

**Why it compounds:** Flat memory scales linearly: 1000 patterns is still 1000 patterns to sift through. A knowledge graph scales superlinearly because every new node enriches the meaning of existing nodes through its relationships. Adding the node "INCREMENTAL_VERIFY works for Rust" also strengthens the node "INCREMENTAL_VERIFY" in general and weakens the node "Rust requires batch verification."

**How it works:**

The graph has four node types:

```
MECHANISM (causal principle, from attributor)
  Examples: INCREMENTAL_VERIFY, SEARCH_BEFORE_EDIT, SCOPE_CONTROL

OBSERVATION (specific run outcome)
  Examples: "Run #47: Claude succeeded on kernel refactor using INCREMENTAL_VERIFY"

CONTEXT (domain/toolchain/task-type qualifier)
  Examples: domain:kernel, toolchain:claude, size:L, risk:high

STRATEGY (composed plan from multiple mechanisms)
  Examples: "For L-size kernel refactors: SEARCH_BEFORE_EDIT -> UNDERSTAND_BEFORE_IMPLEMENT -> INCREMENTAL_VERIFY"
```

Edge types:

```
ENABLES:         SEARCH_BEFORE_EDIT -> UNDERSTAND_BEFORE_IMPLEMENT (prerequisite)
CONFLICTS_WITH:  MINIMAL_DIFF -> COMPREHENSIVE_REFACTOR (cannot both be goals)
GENERALIZES_TO:  "TypeScript type checking" -> "Static type checking"
INSTANCE_OF:     Observation #47 -> INCREMENTAL_VERIFY mechanism
EFFECTIVE_IN:    INCREMENTAL_VERIFY -> Context(domain:kernel, size:L)
PREFERRED_BY:    INCREMENTAL_VERIFY -> Context(toolchain:claude)
COMPOSES_INTO:   [SEARCH, UNDERSTAND, VERIFY] -> Strategy("safe_large_refactor")
```

**Query patterns that become possible:**

1. "What strategy should I use for a large kernel refactor with Claude?"
   -> Traverse: Context(kernel, L, claude) -> EFFECTIVE_IN edges -> MECHANISM nodes -> COMPOSES_INTO -> STRATEGY

2. "I failed at a Rust refactor. What might work differently?"
   -> Traverse: similar failed observations -> causal mechanisms -> conflicting/alternative mechanisms -> strategies using those alternatives

3. "What's the most valuable thing to learn next?"
   -> Find mechanisms with high connectivity but low confidence -> generate investigation beads (feeds into Change 2)

**Storage:** This can be implemented on top of the existing SQLite infrastructure. Nodes and edges in two tables, with FTS5 on node descriptions. The graph is small enough (hundreds to low thousands of nodes) that in-memory traversal is instant.

**Context injection from graph:** Instead of injecting flat bullet points, the context injector traverses the graph from the current task's context nodes and extracts the highest-confidence strategy subgraph. This produces a *coherent strategy* rather than a *list of unrelated tips*.

**Estimated complexity:** L (large). The graph schema and traversal are straightforward. The hard part is the knowledge extraction pipeline that creates nodes and edges from attributed observations. This builds directly on Change 1 (causal attribution).

**Compounding property:** Superlinear (network effects). Each new node makes all connected nodes more useful. The graph becomes a compressed world model of "how to build software" that transfers across any domain.

**Depends on:** Change 1 (Causal Attribution Engine) for the mechanism nodes.

---

### 4. Online Policy Learning (Replacing Static Heuristics)

**What it is:** Replace the `HeuristicCyclePolicy` and `LearnedCyclePolicy` with a genuine online policy learner that improves its decisions from every observed outcome. This is not full RL -- it is contextual bandit learning over the discrete action space defined by `CycleDecision`.

**Why it compounds:** The cycle policy makes 5-10 decisions per workcell (continue, speculate, escalate, retry, pivot). Currently these decisions are hard-coded heuristics with two learned overrides. A policy that learns from every decision-outcome pair gets better at *every* decision simultaneously. This compounds because better early decisions lead to shorter runs, which produce data faster, which improves the policy faster.

**How it works:**

The action space is already well-defined in `cycle.py`:

```python
class CycleDecision(Enum):
    CONTINUE = "continue"
    COMPLETE = "complete"
    ABORT = "abort"
    ESCALATE = "escalate"
    SPECULATE = "speculate"
    RETRY = "retry"
    PIVOT = "pivot"
```

The context vector is already well-defined in `PolicySignals`:
- state_potential, action_measure, trap_probability
- phase_completion, gates_pass_rate, consecutive_failures
- success_patterns, anti_patterns
- priority_boost, deadline_pressure

The missing piece is **credit assignment**: when a workcell succeeds or fails, which of the 5-10 cycle decisions along the way were responsible?

Approach: **Temporal difference learning on the policy signals**.

For each (signals, decision, outcome) triple, update a weight vector:

```
w[decision] += alpha * (reward - predicted_reward) * feature_vector(signals)
```

Where:
- `reward = 1.0` if the workcell ultimately succeeds, `0.0` if it fails, with discounting for later decisions
- `predicted_reward = sigmoid(w[decision] . feature_vector(signals))`
- `feature_vector` extracts the 10-15 float features from PolicySignals

This is a simple linear contextual bandit. It can be stored as a small numpy array (7 decisions x 15 features = 105 weights) serialized to `.cyntra/state/policy_weights.npy`.

**Why not deep RL?** The action space is tiny (7 decisions), the context space is low-dimensional (15 features), and we need to learn from tens of observations, not millions. A linear model is appropriate and interpretable.

**Integration:** The `LearnedCyclePolicy.evaluate()` method currently calls `base_policy.evaluate()` and applies two override rules. Replace with:

```python
def evaluate(self, topology, current_phase, signals, history) -> PolicyAction:
    features = self._extract_features(signals)
    scores = {d: self._predict_reward(d, features) for d in CycleDecision}
    # Apply safety constraints (never skip gates, never exceed budget)
    feasible = self._filter_feasible(scores, signals)
    decision = max(feasible, key=feasible.get)
    return self._build_action(decision, signals, history)

def update(self, action, outcome):
    features = self._extract_features(action.signals)
    reward = 1.0 if outcome.success else 0.0
    self._td_update(action.decision, features, reward)
    self._save_weights()
```

**Estimated complexity:** S-M (small to medium). The math is straightforward. The integration points already exist (CyclePolicy.evaluate/update). The main work is feature engineering and ensuring the update loop is wired into the runner.

**Compounding property:** Linear with diminishing marginal returns on the policy itself, but multiplicative on downstream outcomes. Better decisions -> shorter runs -> more data -> better decisions AND more throughput.

---

### 5. Speculation as Knowledge Synthesis (Not Just Selection)

**What it is:** Transform speculate+vote from "run N candidates, pick best result" into "run N candidates, synthesize what EACH learned into collective knowledge, then pick the best AND absorb the losers' insights."

**Why it compounds:** Currently, speculation wastes (N-1)/N of the total work. If 3 candidates run and 1 wins, the losing 2 candidates' approaches are discarded entirely. But those losing approaches often contain partial successes, novel tool-use patterns, or alternative framings that are genuinely valuable. Synthesizing across candidates extracts N units of knowledge from N candidates instead of 1.

**How it works:**

After speculation completes:

```
Current flow:
  Candidate A: passes gates    -> WINNER, merge patch
  Candidate B: fails gate X   -> DISCARD
  Candidate C: fails gate Y   -> DISCARD

Proposed flow:
  Candidate A: passes gates    -> WINNER, merge patch
  Candidate B: fails gate X   -> EXTRACT: what did B try? what partial progress?
  Candidate C: fails gate Y   -> EXTRACT: what did C try? what was novel?

  Cross-candidate synthesis:
  1. If B and C failed on different gates, the combined approach might pass all gates
     -> Log as: "COMPLEMENTARY_FAILURE" pattern, generate composite strategy bead
  2. If B used a novel tool sequence that A didn't, even though B failed overall
     -> Log as: "NOVEL_APPROACH" observation, feed to causal attributor
  3. If A and B both succeeded on subproblem X but C found a more elegant solution
     -> Log as: "ALTERNATIVE_SOLUTION" for subproblem X, enrich knowledge graph
```

The `Verifier` already has access to all candidates' `PatchProof` objects. The extension is a `SpeculationSynthesizer` that runs after winner selection:

```python
class SpeculationSynthesizer:
    def synthesize(
        self,
        winner: PatchProof,
        losers: list[PatchProof],
        gate_results: dict[str, GateResult],
    ) -> list[Observation]:
        """Extract knowledge from ALL candidates, not just the winner."""
```

**Estimated complexity:** M (medium). The PatchProof comparison is the main work -- diffing the diffs, comparing tool-call sequences, identifying complementary vs. redundant approaches.

**Compounding property:** Multiplicative on speculation runs. Every speculation run that previously produced 1 unit of knowledge now produces N units. The knowledge graph grows N times faster during speculation periods. Since speculation is triggered on high-risk/high-value tasks, this compounds exactly where it matters most.

**Depends on:** Change 1 (Causal Attribution) for structured observation extraction. Change 3 (Knowledge Graph) for storage.

---

## Execution Order

The five changes have clear dependencies:

```
Phase A (Foundation):
  [1] Causal Attribution Engine
      No dependencies. Operates on existing run telemetry.
      Provides mechanism tags for all downstream consumers.

Phase B (Memory):
  [3] Compositional Knowledge Graph
      Depends on [1] for mechanism nodes.
      Replaces flat memory store with structured graph.

Phase C (Intelligence, parallelizable):
  [4] Online Policy Learning
      Depends on accumulated data from [1].
      Independent of [3] -- uses feature vectors, not graph.

  [5] Speculation Synthesis
      Depends on [1] for attribution and [3] for storage.
      Only affects speculation mode -- no critical path impact.

Phase D (Self-Direction):
  [2] Generative Self-Tasking
      Depends on [1] (causal gaps), [3] (knowledge graph queries),
      and [4] (policy-informed gap prioritization).
      This is the capstone -- the system directing its own growth.
```

```
Timeline:
  [1] ------>
              [3] -------->
                            [2] ---------->
              [4] -------->
              [5] -------->
```

---

## Metrics for Compounding Autonomy

The key insight: **compounding means the second derivative is positive**. We do not just measure success rate; we measure the *rate of improvement* of success rate.

### Primary Metrics

| Metric | What It Measures | Target Signature |
|---|---|---|
| **Knowledge Efficiency** | New transferable mechanisms per N runs | Should *increase* over time (superlinear discovery as graph grows) |
| **First-Attempt Resolution Rate** | % of beads passing all gates on first workcell | Linear improvement (each run teaches something) |
| **Time-to-Competence** | Runs needed to reach 80% success rate in a *new* domain | Should *decrease* each time a new domain is added (transfer learning) |
| **Self-Task Value** | Success rate of self-generated beads vs human-authored | Parity or better indicates the gap analyzer works |
| **Knowledge Graph Density** | Edges / Nodes ratio in the compositional graph | Should increase (each new node connects to more existing nodes) |
| **Policy Regret** | Cumulative excess cost vs optimal hindsight decisions | Should decrease sublinearly (policy learns faster as it sees more states) |
| **Speculation Yield** | Knowledge observations extracted per speculation run | Should be ~N (number of candidates), not ~1 |

### Compound Growth Indicators

The following three ratios should all trend upward over time:

1. **Learning Rate**: `(mechanisms_discovered_in_last_50_runs) / (mechanisms_discovered_in_first_50_runs)`
   A ratio > 1.0 indicates the system is getting *better at learning*, not just accumulating more data.

2. **Transfer Rate**: `(cross_domain_patterns_applied) / (total_patterns_discovered)`
   Higher ratio means knowledge generalizes better, which is the hallmark of compounding.

3. **Self-Sufficiency Rate**: `(self_generated_beads_completed) / (total_beads_completed)`
   Rising ratio means the system is increasingly directing its own development.

---

## What "Alien Tech" Looks Like at Run 1000

At run 1 the kernel is a task executor. At run 1000 with these changes:

**The knowledge graph contains ~500 mechanism nodes, ~2000 observations, ~100 strategies, connected by ~5000 edges.** Querying "how should I approach a large cross-repo TypeScript refactor?" returns a coherent multi-phase strategy composed from dozens of individually-validated principles, adapted to the specific toolchain and risk level, with confidence intervals on each step.

**The gap analyzer has generated and completed ~200 self-directed beads**, systematically filling capability gaps that no human would have identified. It noticed that Codex struggles with Go interfaces, generated 5 practice beads, discovered that the issue was prompt-level (missing "use type assertions" instruction), evolved a Go-specific genome, and validated it -- all without human intervention.

**The online policy makes near-optimal cycle decisions** based on 1000+ observed (state, decision, outcome) triples. It has learned that for kernel-domain tasks, SPECULATE is better than RETRY after 2 failures, but for fab-domain tasks, ESCALATE to a stronger model is better. These nuances emerge from data, not from hand-tuned heuristics.

**Speculation runs extract 3x the knowledge** of the pre-synthesis system. A typical 3-candidate speculation produces the winning patch PLUS 2-4 novel mechanism observations, 1-2 alternative strategy fragments, and occasionally a composite strategy that outperforms any individual candidate.

**Each new cluster (Alexandria, Providence, Opus, etc.) reaches competence in ~20 runs instead of ~100** because the knowledge graph transfers principles from existing domains. Security principles from Providence transfer to Aegis. Knowledge management patterns from Alexandria transfer to Opus. The more domains the kernel masters, the faster it masters the next one.

This is what compounding looks like: **the cost of learning the N+1th thing decreases as a function of N**.

---

## What This Document Does NOT Propose

- **Full RL / deep learning within the kernel.** The action spaces are too small and data too scarce. Linear models and structured graphs are the right level of complexity.
- **Autonomous code modification of the kernel's own core loop.** Self-generated beads should not modify `scheduler/`, `dispatcher/`, `runner/`, or `verifier/` without human review. The self-improvement layer modifies *prompts, routing, and strategies*, not *infrastructure*.
- **Replacing human judgment.** The gap analyzer proposes beads; a human (or a high-risk gate) can veto them. The knowledge graph provides recommendations; the agent can override them. Compounding autonomy means the system gets better at *suggesting*, not that it operates without oversight.
- **Eliminating the existing subsystems.** Every proposed change extends or replaces an internal component while preserving the external interfaces. The sleeptime pipeline, dynamics DB, evolution loop, and cycle policy all continue to exist -- they gain new capabilities.

---

## Relationship to Existing Codebase

| Proposed Change | Extends | Replaces | New Files |
|---|---|---|---|
| Causal Attribution | `cognition/sleeptime/orchestrator.py` (new consolidation step) | Nothing (additive) | `cognition/attribution/` (engine, taxonomy, extractor) |
| Generative Self-Tasking | `core/state/` (bead creation), `cognition/strategy/profiles.py` (gap signals) | Nothing (additive) | `cognition/self_tasking/` (gap_analyzer, bead_synthesizer) |
| Knowledge Graph | `cognition/memory/database.py` (new schema), `cognition/sleeptime/context_injector.py` (graph-based injection) | `learned_context/*.md` flat files (migrated into graph) | `cognition/knowledge/` (graph, traversal, injection) |
| Online Policy Learning | `core/topology/cycle.py:LearnedCyclePolicy` (new implementation) | `HeuristicCyclePolicy` (kept as fallback) | `core/topology/policy_learner.py` |
| Speculation Synthesis | `core/verifier/` (post-selection step) | Nothing (additive) | `core/verifier/synthesis.py` |

Total estimated new code: ~2000-3000 lines across 8-12 new files, plus modifications to 5-6 existing files.

---

*The gap between a system that executes and a system that compounds is not more code or more data. It is the ability to understand WHY things work, to identify WHAT to learn next, and to direct its own growth. These five changes close that gap.*

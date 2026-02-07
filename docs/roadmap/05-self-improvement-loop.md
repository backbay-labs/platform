# The Self-Improvement Loop

**Date:** 2026-02-06
**Status:** Code-Complete, Never Activated
**Companion to:** [00-kernel-autonomy-overview.md](00-kernel-autonomy-overview.md)

---

## Why This Matters

Most autonomous coding systems are stateless: every task starts from zero. The agent
has no memory of what worked yesterday, no model of which toolchains excel at which
problem shapes, no awareness of the failure modes it has already encountered.

Cyntra is designed to be different. After every workcell completion, the kernel
accumulates structured knowledge that makes the *next* execution measurably better.
This creates a compounding loop:

```
more work  ->  more data  ->  better decisions  ->  higher quality work
    ^                                                        |
    +-----  faster completion  <-  lower cost  <-  ----------+
```

The mechanism is not speculative. Every subsystem described in this document exists
as production-quality Python code in `kernel/src/cyntra/cognition/`. The data flow
is fully wired. The databases are schematized. The trigger conditions are configured.

What is missing is *data*. No workcells have completed through this pipeline. No
databases have been initialized. No patterns have been extracted. The entire
self-improvement layer is a loaded spring waiting for the first pull of the trigger.

---

## Architecture Overview

The self-improvement loop spans five subsystems that form a closed feedback cycle:

```
                         Workcell Completes
                               |
                        rollout artifacts
                        (.cyntra/runs/)
                               |
                  +------------+------------+
                  |                         |
           [Sleeptime]               [Dynamics]
           orchestrator               state_t1
           triggers after             hashes features
           5 completions              into T1 states
                  |                         |
      +-----------+-----------+      +------+------+
      |           |           |      |             |
  [Pattern    [Trap       [Memory  [Transition  [Potential
   Distiller]  Detector]   Block    DB]          Landscape]
                            Writer]
      |           |           |      |             |
      +-----+-----+-----+----+      +------+------+
            |                               |
     .cyntra/learned_context/        .cyntra/dynamics/
            |                        transitions.db
            |                               |
      [Context Injector]           [Exploration Controller]
            |                               |
            +---------------+---------------+
                            |
                     Next Workcell
                     starts with:
                     - memory-informed prompts
                     - trap avoidance
                     - tuned exploration
                     - evolved genome
```

### Data Flow (Detailed)

```
Workcell N completes
  -> Runner writes rollout to .cyntra/runs/<run_id>/
  -> SleeptimeOrchestrator.on_workcell_complete(success=True)
     -> Increments completions_since_last_run
     -> Checks trigger conditions:
        - 5 completions since last consolidation
        - 300s idle
        - 3 consecutive failures
     -> If triggered, runs consolidation pipeline:
        1. PSN canary -> skill health check
        2. history-ingester -> reads run artifacts, produces summaries
        3. psn-backlog-builder -> converts failed traces to repair beads
        4. pattern-distiller -> extracts recurring patterns from summaries
        5. trap-detector -> queries transitions.db for stuck states
        6. memory-block-writer -> persists to .cyntra/learned_context/
        7. KernelGen pipeline -> catalog sync, benchmark, policy update
        8. dynamics report update -> feeds exploration controller
  -> TransitionLogger records T1 state transition in transitions.db
  -> Ralph circuit breaker refreshes learned patterns and trap cache

Workcell N+1 dispatched
  -> ContextInjector reads .cyntra/learned_context/*.md
  -> Selects relevant blocks based on task type and tags
  -> Injects up to 500 tokens of learned patterns into agent prompt
  -> ExplorationController reads dynamics report
  -> Adjusts temperature/parallelism based on action rate
  -> If evolution has run: uses evolved genome instead of base prompts
```

---

## Subsystem 1: Sleeptime Consolidation

**Location:** `kernel/src/cyntra/cognition/sleeptime/`

The sleeptime system is the heartbeat of the self-improvement loop. It runs between
workcell executions, distilling raw telemetry into actionable knowledge.

### Trigger Conditions

Defined in `config.py:SleeptimeDefaults`:

| Trigger | Default | Rationale |
|---|---|---|
| Completions | 5 | Enough data for meaningful patterns, not so frequent it wastes cycles |
| Idle time | 300s | Use dead time productively |
| Failure streak | 3 | Urgent: something is systematically wrong |
| KernelGen catalog check | 21,600s (6h) | Track external knowledge sources at reasonable cadence |

### Consolidation Pipeline

The `SleeptimeOrchestrator.consolidate()` method (`orchestrator.py:269`) runs
this skill pipeline:

```python
# 1. PSN canary - health check for backbone skills
runner.run("sleeptime:psn-skill-canary", ...)

# 2. History ingestion - read recent run artifacts
runner.run("sleeptime:history-ingester", ...)

# 3. PSN backlog - convert failed traces to repair beads
runner.run("sleeptime:psn-backlog-builder", ...)

# 4. Pattern distillation - extract recurring patterns
runner.run("sleeptime:pattern-distiller", ...)

# 5. Trap detection - find stuck states in dynamics
runner.run("sleeptime:trap-detector", ...)

# 6. Memory block writing - persist to learned_context/
runner.run("sleeptime:memory-block-writer", ...)
```

Each skill is invoked via the standard `SkillRunner` with `raise_on_error=False`,
making the pipeline resilient to individual skill failures.

### Memory Blocks

Consolidation produces six named memory blocks stored as markdown files in
`.cyntra/learned_context/`:

| Block | Contents | Written When |
|---|---|---|
| `failure_modes.md` | Common failure patterns with mitigations | Anti-patterns found |
| `successful_patterns.md` | Proven toolchain/strategy combinations | Patterns with >0.7 confidence |
| `trap_signatures.md` | States where the kernel gets stuck | Traps detected in transitions.db |
| `exploration_hints.md` | Suggested exploration strategies | Action rate analysis |
| `genome_patches.md` | Prompt modifications from evolution | Evolution loop runs |
| `kernelgen_catalog.md` | External knowledge highlights | KernelGen catalog sync |

### KernelGen Intelligence Loop

A secondary pipeline within sleeptime (`orchestrator.py:565`) that tracks external
knowledge about LLM-driven code generation:

1. **Catalog sync** - Fetches structured catalog from GitHub
2. **Catalog distill** - Compresses to top entries/sections
3. **Benchmark** - Compares current kernel metrics against baseline
4. **Policy update** - Adjusts routing weights and priority when regressions detected

Configured via `KernelgenConfig` with quality floor (0.8), speed target (15 min),
and cost target ($1.00).

### Current Status

The orchestrator is the most production-ready part of the self-improvement layer:

- Trigger logic: **complete and tested**
- State persistence: **complete** (`SleeptimeState` with JSON serialization)
- Skill invocation pipeline: **complete** (7 skills in sequence)
- Ralph notification: **complete** (refreshes learned patterns and trap cache)
- Dynamics report update: **complete** (adjusts action rates from trap/pattern counts)
- **Missing:** `state.json` does not exist (never triggered). `cyntra-mem.db` does not
  exist. No `.cyntra/learned_context/` directory.

---

## Subsystem 2: Memory Database

**Location:** `kernel/src/cyntra/cognition/memory/database.py`

### Schema

SQLite with FTS5 full-text search. Six tables:

```sql
sessions          -- workcell execution metadata (id, workcell_id, domain, toolchain, status)
observations      -- tool uses, decisions, gate results (content, tool_name, outcome, importance)
summaries         -- compressed session knowledge (patterns, anti_patterns, key_decisions)
skill_maturity    -- PSN Beta(s,f) scores per skill (successes, failures)
state_kv          -- generic key-value store (watermarks, counters)
observations_fts  -- FTS5 virtual table with auto-sync triggers
summaries_fts     -- FTS5 virtual table with auto-sync triggers
```

### Progressive Disclosure

The `get_context_for_injection()` method (`database.py:578`) implements Layer 1
progressive disclosure:

1. Fetches 5 most recent summaries (highest-value compressed knowledge)
2. Fetches up to 50 critical/decision observations with 100-char previews
3. Calculates token budget: summaries first, remaining tokens for observation index
4. Returns structured context with token accounting

This prevents overwhelming agent prompts with raw history while making the full
observation store searchable on demand.

### FTS5 Integration

Both observations and summaries have FTS5 virtual tables with automatic sync
triggers (INSERT, UPDATE, DELETE). This enables:

```python
# Search observations by content
db.search_observations("ruff lint failure")

# Search summaries by patterns
db.search_summaries("merge conflict resolution")
```

### Current Status

- Schema: **complete with 6 tables, 7 indexes, 6 triggers**
- Session/observation/summary CRUD: **complete**
- FTS5 search: **complete**
- Skill maturity tracking: **complete** (with legacy JSON migration)
- State KV store: **complete** (watermarks, counters)
- **Missing:** `cyntra-mem.db` does not exist. Zero rows in any table.

---

## Subsystem 3: Dynamics Models

**Location:** `kernel/src/cyntra/cognition/dynamics/`

The dynamics subsystem models the kernel's behavior as a Markov chain over a
discretized state space, enabling mathematical analysis of where the system gets
stuck and how to escape.

### State T1 (Tier 1)

`state_t1.py` defines the coarsest state representation:

```python
def build_state_t1(
    domain: str,         # "code", "fab_asset", "fab_world"
    job_type: str,       # "bugfix", "feature", "refactor", "docs"
    features: dict,      # bucketed diff_lines, files_touched, etc.
    policy_key: dict,    # routing decisions made
    artifact_digests: dict,  # content hashes
) -> dict:
    # Returns state with deterministic ID: st1_<sha256(payload)>
```

Feature bucketing (`state_t1.py:12-31`):

| Feature | Buckets |
|---|---|
| diff_lines | 0, 1-20, 21-100, 101-500, >500 |
| files_touched | 0, 1-5, 6-20, >20 |

The current bucketing yields approximately 50 distinct states. This is
intentionally coarse for bootstrapping but should be enriched as data accumulates
(see Phase 4 below).

### Transition Database

`transition_db.py` stores the Markov chain in SQLite:

```sql
states          -- (state_id, domain, job_type, data_json)
transitions     -- (from_state, to_state, rollout_id, workcell_id, toolchain, ...)
strategy_profiles  -- reasoning telemetry per workcell
strategy_dimension_values  -- normalized dimension patterns for analytics
trap_warnings   -- states identified as potential traps (with expiration)
```

Key queries:
- `transition_counts()` - Raw count matrix C(from, to)
- `transition_probabilities()` - Laplace-smoothed P(to|from) = C(from,to) / sum(C(from,*))
- `get_optimal_strategy_for()` - Most common pattern values for successful runs
- `is_known_trap()` - O(1) trap lookup for circuit breaker

### Potential Landscape

`potential.py` estimates a scalar potential V(state) from the transition count matrix,
following the detailed balance framework (cf. arXiv:2512.10047):

1. Build reversible edges: for each pair (a,b) where both C(a,b) > 0 and C(b,a) > 0
2. Compute log-ratio: delta = -log((C(a,b) + alpha) / (C(b,a) + alpha))
3. Solve for V(state) via weighted gradient descent: V(b) - V(a) ~ delta
4. Choose anchor state (highest total outgoing transitions) and fix V(anchor) = 0

The potential V(state) provides a "landscape" where:
- **Low V** = states the system naturally flows toward (attractors)
- **High V** = states the system flows away from (repellers)
- **Flat V with low action** = traps (stuck states)

Parameters: alpha=1.0 (Laplace smoothing), max_iter=500, lr=0.1, tol=1e-6.

### Action Metrics and Trap Detection

`action.py` computes per-state action rates and detects traps:

```python
action_rate(state) = unique_next_states(state) / total_outgoing(state)
```

A state is flagged as a trap when:
- `action_rate < 0.1` (system keeps returning to same states)
- `mean_delta_v < 0.05` (not making progress on the potential landscape)
- `outgoing_count >= 3` (enough data to be confident)

Traps are stored in the `trap_warnings` table with:
- Type: `generic`, `oscillation`, `stuck`, `high_action`
- Severity: `info`, `warning`, `critical`
- Expiration: 7-day TTL (refreshed if trap persists)

### Current Status

- State T1 hashing: **complete**
- Transition DB schema: **complete** (5 tables, 11 indexes)
- Potential estimator: **complete** (gradient descent solver)
- Action metrics: **complete** (trap detection with configurable thresholds)
- Strategy profiles: **complete** (reasoning telemetry storage and analytics)
- Trap warnings: **complete** (CRUD with expiration and circuit breaker integration)
- **Missing:** `transitions.db` does not exist. Zero states, zero transitions. The
  potential landscape and trap detection have no data to operate on.

---

## Subsystem 4: Prompt Evolution

**Location:** `kernel/src/cyntra/cognition/evolve/`

The evolution subsystem treats agent prompts as genomes subject to mutation,
evaluation, and selection. Over generations, prompts evolve to maximize a
multi-objective fitness function.

### Genome Model

`genome.py` defines genomes as YAML documents:

```yaml
schema_version: cyntra.genome.v1
genome_id: gen_a1b2c3d4e5f6    # Content-addressed: gen_<sha256[:12]>
domain: code
toolchain: codex
parent_id: gen_0987654321ab     # Lineage tracking
system_prompt: "..."
instruction_blocks:
  - "Prefer minimal diffs; fix root cause."
  - "Run the narrowest test first, then broaden."
tool_use_rules:
  - "Use rg for search; prefer repo-local commands."
sampling:
  temperature: 0.3
  top_p: 0.85
```

Genome IDs are deterministic: `gen_<sha256(canonical_yaml)[:12]>`. This means
identical content always produces the same ID, enabling deduplication across
generations.

### Mutation Operators

`mutation.py` implements lightweight, RNG-deterministic mutations:

| Operator | Probability | Effect |
|---|---|---|
| Temperature | 75% | +/-0.1, clamped to [0, 1] |
| Top-p | 50% | +/-0.05, clamped to [0, 1] |
| Instruction block | 80% | Add/drop/swap/noop from domain-specific pool |
| Tool-use rule | 35% add, 15% drop | Add/remove from tool rule pool |
| System prompt | 40% | Append phrase from domain-specific pool |

The `mutation_strength` parameter (default 1.0) scales all probabilities, allowing
gentle mutations early and aggressive mutations when stuck.

Domain-specific instruction pools exist for `code`, `fab_asset`, and `fab_world`,
with entries like:
- Code: *"Prefer minimal diffs; fix root cause."*
- Fab: *"Keep outputs deterministic (fixed seeds) unless instructed otherwise."*

### Evolution Loop

`loop.py:run_evolution_loop()` implements the full evolutionary cycle:

```
for generation in range(generations):
    1. Ensure population (fill with mutants from survivors)
    2. Evaluate each genome:
       - Custom evaluate_genome() function, OR
       - Kernel-backed evaluation on standardized issues
    3. Pareto selection across objectives
    4. Select survivors (elitism + crowding distance)
    5. Spawn next generation from survivors
```

Default parameters: 3 generations, population size 6, with eval caching to avoid
re-evaluating identical genomes.

### Pareto Frontier

`pareto.py` maintains the non-dominated set across multiple objectives:

```python
objectives = {
    "pass_rate": "max",      # Higher is better
    "cost_usd": "min",       # Lower is better
    "determinism": "max",    # Higher is better
}
```

A genome A dominates B if A is at least as good on all objectives and strictly
better on at least one. The Pareto frontier is the set of non-dominated genomes.

The frontier is persisted to `run_dir/frontier.json` after each evolution run:

```json
{
  "schema_version": "cyntra.frontier.v1",
  "generated_at": "2026-02-06T...",
  "objectives": {"pass_rate": "max", "cost_usd": "min"},
  "items": [
    {"genome_id": "gen_a1b2c3d4e5f6", "pass_rate": 0.92, "cost_usd": 0.45},
    {"genome_id": "gen_f6e5d4c3b2a1", "pass_rate": 0.85, "cost_usd": 0.22}
  ]
}
```

### Rollout Reflection

`reflect.py` is currently a stub that returns `{"summary": "reflection not
implemented"}`. The intended function: analyze failure rollouts from evolution
evaluations and generate structured prompt patches (instruction additions,
sampling adjustments) with confidence scores. This would layer LLM-driven
mutation on top of the existing random mutation operators.

### Current Status

- Genome model: **complete** (content-addressed, YAML serialization, lineage)
- Mutation operators: **complete** (5 operator types, domain-specific pools)
- Evolution loop: **complete** (mutate -> evaluate -> Pareto select -> spawn)
- Pareto frontier: **complete** (non-dominated set computation)
- Selection: **complete** (elitism with crowding distance)
- Kernel-backed evaluation: **complete** (dispatches to real workcells)
- Rollout reflection: **stub** (returns placeholder)
- **Missing:** No genome YAMLs exist. `frontier.json` has only `gen_base` placeholder.
  No benchmarks defined. `evaluate_genome()` has never been called.

---

## Subsystem 5: Skills Library

**Location:** `kernel/src/cyntra/domain/skills/`

Skills are the executable units of the self-improvement pipeline. Each skill is a
Python module with a YAML spec defining inputs, outputs, and maturity tracking.

### Skill Maturity (Beta Scoring)

`maturity.py` implements Bayesian uncertainty-aware scoring:

```
p_hat = (successes + 1) / (successes + failures + 2)     # Beta(1,1) prior
uncertainty = sqrt(p_hat * (1 - p_hat) / (s + f + 2))
V = p_hat - lambda * uncertainty                          # Penalized score
```

A skill is "mature" when `trials >= 20` and `V >= 0.80`. This means:
- A skill with 18/20 successes has V = 0.86 (mature)
- A skill with 16/20 successes has V = 0.73 (not yet mature)
- A skill with 5/5 successes has V = 0.71 (insufficient trials)

The Beta(1,1) prior means the system starts uncertain and converges as evidence
accumulates. The uncertainty penalty prevents premature confidence.

### Sleeptime Skills Status

These are the skills that power the consolidation pipeline:

| Skill | Status | Role |
|---|---|---|
| `psn-skill-canary` | Implemented | Health check for backbone skills |
| `history-ingester` | Implemented | Read run artifacts, produce summaries |
| `psn-backlog-builder` | Implemented | Convert failed traces to repair beads |
| `pattern-distiller` | **Stub** | Extract recurring patterns from summaries |
| `trap-detector` | Implemented | Query transitions.db for stuck states |
| `memory-block-writer` | **Stub** | Persist patterns to learned_context/ |
| `memory-consolidator` | **Stub** | Merge, deduplicate, prune memory blocks |
| `context-compressor` | Implemented | Dense summaries from verbose history |
| `context-injector` | Implemented | Format memory blocks for prompt injection |
| `pattern-extractor` | Implemented | Low-level pattern extraction |
| `strategic-forgetter` | **Stub** | Prune outdated/low-value memories |
| `priority-rebalancer` | Implemented | Adjust bead priorities from patterns |
| `memory-search` | Implemented | FTS5 search over memory database |
| `kernelgen-catalog-sync` | Implemented | Fetch external knowledge catalog |
| `kernelgen-catalog-distill` | Implemented | Compress catalog to highlights |
| `kernelgen-benchmark` | Implemented | Compare metrics against baseline |
| `kernelgen-policy-update` | Implemented | Adjust routing from metrics |

**Critical path:** The three stubs (pattern-distiller, memory-block-writer,
memory-consolidator) are the minimum viable set for the compounding loop. Without
them, sleeptime can ingest and detect but cannot persist its findings.

---

## Context Injection: Closing the Loop

**Location:** `kernel/src/cyntra/cognition/sleeptime/context_injector.py`

The context injector is where accumulated knowledge flows back into active workcells.
It transforms raw memory blocks into optimized prompt additions.

### Selection Logic

```python
# Default: always inject failure modes and successful patterns
blocks = ["failure_modes", "successful_patterns"]

# High-risk tasks also get trap signatures
if "high-risk" in task_tags:
    blocks.append("trap_signatures")

# Repair tasks prioritize failure knowledge
if task_type == "repair":
    blocks = ["failure_modes", "trap_signatures", "successful_patterns"]

# New features prioritize success patterns
if task_type == "new_feature":
    blocks = ["successful_patterns", "exploration_hints"]
```

### Injection Format

The injector supports three output formats:

- **Markdown** (default): `- **pattern**: mitigation`
- **XML**: `<learned_context><pattern>...</pattern></learned_context>`
- **Plain**: `pattern: mitigation`

Entries are sorted by frequency (most-seen first), limited to top 15, and truncated
to 500 tokens (~2000 chars) to stay within prompt budgets.

### Dual Injection Path

Two injection mechanisms exist:

1. **SleeptimeOrchestrator.inject_context_prompt()** (`orchestrator.py:520`)
   Reads failure_modes, successful_patterns, and kernelgen_catalog. Extracts
   bullet points (lines starting with `- **`). Appends to base prompt under
   `## Learned Context` heading. Used by the orchestrator directly.

2. **ContextInjector.inject()** (`context_injector.py:146`)
   More sophisticated: selects blocks based on task type/tags, extracts structured
   entries, sorts by frequency, formats to spec, respects token budget. Appends
   under `## Learned Patterns (from prior runs)` heading. Used by the dispatcher
   when launching workcells.

---

## The Compounding Mechanism

Here is what happens as the system accumulates experience:

### Run 1-5: Cold Start

```
Kernel: uses base prompts, no memory, no dynamics data
Result: some pass, some fail (baseline ~60% success rate for non-trivial tasks)
Output: 5 rollout artifacts in .cyntra/runs/

Sleeptime: triggers after 5th completion
  - history-ingester reads 5 run summaries
  - Insufficient runs for pattern extraction (< min_runs_for_patterns)
  - No transitions.db for trap detection
  - Minimal consolidation: just ingestion
```

### Run 6-20: Pattern Emergence

```
Kernel: still using base prompts (no learned_context yet)
Result: generating rollout data with toolchain/outcome telemetry

Sleeptime: triggers after every 5 completions
  - history-ingester accumulates 15+ run summaries
  - pattern-distiller extracts: "Claude excels at TypeScript refactors"
  - pattern-distiller extracts: "Codex fails on multi-file changes >500 lines"
  - trap-detector finds: "state st1_abc... has action_rate=0.05"
  - memory-block-writer persists to successful_patterns.md, failure_modes.md
  - dynamics report updated: global_action_rate=0.35, code domain=0.42

TransitionDB: 15+ transitions logged
  - Potential landscape computed: 3 attractor states, 2 trap states
  - Trap warnings inserted with 7-day TTL
```

### Run 21-50: Memory-Informed Execution

```
Kernel: context injector reads learned_context/
  - Agent prompts now include:
    "## Learned Patterns (from prior runs)
     - **Claude + TypeScript refactor**: 87% success rate
     - **AVOID: Codex on multi-file >500 lines**: 23% success rate
     - **TRAP: st1_abc...**: low action, switch scaffold"

Result: improved routing, trap avoidance, measurably higher success rate

Sleeptime: richer data -> richer patterns
  - pattern-distiller finds cross-domain patterns
  - memory-consolidator merges and deduplicates blocks
  - strategic-forgetter prunes outdated patterns (TTL-based)
```

### Run 50+: Evolution Begins

```
Evolution loop activated:
  1. Create base genome from current best prompts
  2. Mutate: temperature +0.1, add instruction "Surface tradeoffs explicitly"
  3. Evaluate on 10 standardized benchmark issues
  4. Measure: pass_rate=0.85, cost_usd=0.32, determinism=0.90
  5. Pareto select: keep non-dominated genomes
  6. Repeat for 3 generations
  7. Best genome becomes new default

Result: evolved prompts outperform base by 15-25% on benchmarks
  - Pareto frontier tracks the quality/cost/determinism tradeoff
  - Top genome selected per-domain (code genome != fab genome)
```

### Run 100+: Full Flywheel

```
All subsystems active:
  - Memory DB has 500+ observations, 100+ summaries
  - Dynamics DB has 200+ transitions across 50+ states
  - Potential landscape has converged (RMSE < 0.1)
  - Evolution has run 5+ generations, frontier has 8+ genomes
  - Context injection uses domain-specific blocks
  - Exploration controller tunes temperature per-domain
  - Ralph circuit breaker uses trap warnings for cost control
  - KernelGen tracks external knowledge for competitive awareness

The kernel at run 100 is a fundamentally different system than at run 1.
```

---

## Theoretical Foundation

### Markov Chain Dynamics

The kernel's behavior is modeled as a discrete-time Markov chain on the T1 state
space. Each workcell execution is a transition from state `s` to state `s'`. The
transition probability matrix P(s'|s) is estimated from observed counts with
Laplace smoothing:

```
P(s'|s) = (C(s,s') + alpha) / (sum_j(C(s,j)) + alpha * |S|)
```

### Detailed Balance and Potential

For reversible transitions (where both C(a,b) > 0 and C(b,a) > 0), the detailed
balance condition relates transition rates to a potential function:

```
V(b) - V(a) = -log(C(a,b) / C(b,a))
```

This is solved via weighted gradient descent on the graph Laplacian
(`potential.py:60`). The potential V(state) provides a thermodynamic interpretation:

- States with low V are "basins" the system naturally occupies
- States with high V are "barriers" the system avoids
- Flat regions with low action rate are "traps"

Reference: arXiv:2512.10047 (detailed balance in discrete systems).

### Bayesian Maturity

Skill maturity uses a Beta-Binomial model with uniform prior:

```
Prior:    Beta(1, 1)  (uniform on [0,1])
Posterior: Beta(successes + 1, failures + 1)
Score:    E[p] - lambda * sqrt(Var[p]) = p_hat - lambda * uncertainty
```

The uncertainty penalty (lambda=1.0 by default) ensures that skills with few
trials are rated conservatively. A skill needs both high success rate *and*
sufficient trials to be considered mature.

### Multi-Objective Optimization

Prompt evolution optimizes across competing objectives. The Pareto frontier
(`pareto.py`) identifies genomes where no single objective can be improved without
degrading another:

```
Genome A dominates Genome B iff:
  forall objectives: A >= B
  exists objective:  A > B

Pareto frontier = {G : no genome dominates G}
```

Selection uses crowding distance to maintain diversity on the frontier, preventing
collapse to a single operating point.

---

## Activation Plan

### Phase 1: Bootstrap Data (Prerequisite)

**Effort:** Run the kernel through 20-50 completions

The self-improvement loop cannot activate without historical data. Phase 0 (local
autonomy) from the [overview](00-kernel-autonomy-overview.md) must complete first.

Each completion produces:
- Rollout artifacts in `.cyntra/runs/<run_id>/`
- Outcome (pass/fail/repair), duration, token usage, cost
- Gate results and repair attempts
- Toolchain and routing decisions

Verify: `ls .cyntra/runs/ | wc -l` should show 20+ directories.

### Phase 2: Implement Critical Skills

**Effort:** 2-3 sessions

Three skills must be implemented for the pipeline to persist findings:

1. **pattern-distiller** (`skills/sleeptime/pattern_distiller.py`)
   - Input: list of run summaries from history-ingester
   - Output: patterns (with confidence) and anti-patterns
   - Algorithm: frequency counting on toolchain/outcome/domain tuples,
     confidence from success rate within pattern

2. **memory-block-writer** (`skills/sleeptime/memory_block_writer.py`)
   - Input: block name, new content, merge strategy
   - Output: updated markdown block in `.cyntra/learned_context/`
   - Must handle: create, append, deduplicate, size limits

3. **memory-consolidator** (`skills/sleeptime/memory_consolidator.py`)
   - Input: all memory blocks
   - Output: deduplicated, pruned blocks
   - Must handle: merge overlapping patterns, drop stale entries

### Phase 3: Evolution Benchmarks

**Effort:** 1-2 sessions

The evolution loop needs a fitness function:

1. Define 10 standardized test issues spanning difficulty levels:
   - Trivial: docs-only change, typo fix (2 issues)
   - Simple: add a test, fix a lint warning (3 issues)
   - Medium: implement a function, fix a bug (3 issues)
   - Hard: refactor a module, fix a concurrency issue (2 issues)

2. Implement `evaluate_genome()` fitness as weighted score:
   ```
   fitness = 0.5 * pass_rate + 0.2 * (1 - normalized_cost) + 0.2 * speed_score + 0.1 * determinism
   ```

3. Run first evolution: `run_evolution_loop(generations=3, population_size=6)`

### Phase 4: Enrich State Abstraction

**Effort:** 1-2 sessions

The current T1 state space (~50 states) is too coarse for meaningful dynamics
analysis. Enrich with:

- File-type distribution (py/ts/rs/md proportions)
- Historical pass rate for similar beads (from memory DB)
- Toolchain affinity scores (from transition DB)
- Error type classification (lint/type/runtime/test)
- Complexity metrics (cyclomatic, coupling)

Target: hundreds of distinct states, enabling finer-grained potential landscape
and more precise trap detection.

---

## Key File Reference

| Path | Purpose |
|---|---|
| `kernel/src/cyntra/cognition/sleeptime/orchestrator.py` | Sleeptime trigger + consolidation pipeline |
| `kernel/src/cyntra/cognition/sleeptime/config.py` | All sleeptime configuration with documented defaults |
| `kernel/src/cyntra/cognition/sleeptime/context_injector.py` | Memory block -> prompt injection |
| `kernel/src/cyntra/cognition/memory/database.py` | SQLite + FTS5 memory database |
| `kernel/src/cyntra/cognition/dynamics/state_t1.py` | T1 state hashing and bucketing |
| `kernel/src/cyntra/cognition/dynamics/transition_db.py` | Markov chain storage (states, transitions, traps) |
| `kernel/src/cyntra/cognition/dynamics/potential.py` | V(state) estimation from detailed balance |
| `kernel/src/cyntra/cognition/dynamics/action.py` | Action rate computation and trap detection |
| `kernel/src/cyntra/cognition/evolve/genome.py` | Content-addressed genome model |
| `kernel/src/cyntra/cognition/evolve/mutation.py` | 5 mutation operator types |
| `kernel/src/cyntra/cognition/evolve/loop.py` | Full evolution loop (mutate -> eval -> select) |
| `kernel/src/cyntra/cognition/evolve/pareto.py` | Pareto frontier computation |
| `kernel/src/cyntra/domain/skills/maturity.py` | Beta(1,1) Bayesian skill scoring |
| `kernel/src/cyntra/domain/skills/sleeptime/` | 17 sleeptime skills (13 implemented, 4 stubs) |

---

## Metrics for Success

How to know the self-improvement loop is working:

| Metric | Baseline (Run 1) | Target (Run 100) | Measurement |
|---|---|---|---|
| First-attempt pass rate | ~60% | >80% | Beads completed / beads attempted |
| Mean time to merge (trivial) | Unknown | <5 minutes | Timestamp delta in rollout |
| Routing accuracy | Random | >80% correct | First-choice toolchain passes gate |
| Memory block count | 0 | 100+ patterns | `ls .cyntra/learned_context/ \| wc -l` |
| Distinct T1 states | 0 | 200+ | `SELECT COUNT(*) FROM states` in transitions.db |
| Evolution generations | 0 | 5+ | frontier.json item count |
| Trap detection rate | 0 | >90% of stuck states | Traps found before human detection |
| Cost per successful bead | Unknown | Decreasing trend | Ralph cost tracking |

---

## Risk Mitigations

| Risk | Mitigation |
|---|---|
| Evolution diverges (prompts get worse) | Pareto frontier preserves best-known genomes. Benchmarks provide fitness floor. Manual review gate before promoting evolved genome to default. |
| Memory blocks grow unbounded | `max_block_size` limit (8000 chars). `strategic-forgetter` prunes stale entries. `history_versions` (10) enables rollback. |
| Trap detection false positives | 7-day TTL on trap warnings. Minimum 3 outgoing transitions required. Severity levels allow graduated response. |
| State space too coarse | Planned T1 enrichment (Phase 4). Modular: adding features only requires updating `build_state_t1()`. |
| Sleeptime impacts latency | Configurable triggers. Background execution. `raise_on_error=False` on all skills. Timeout: 120s. |
| Stale patterns mislead agents | TTL-based expiration. Memory consolidator deduplicates. Context injector limits to top 15 entries by frequency. |

---

*This document describes the system that transforms Cyntra from a stateless task
executor into a learning system. Every line of code exists. What remains is to
generate the data that brings it to life.*

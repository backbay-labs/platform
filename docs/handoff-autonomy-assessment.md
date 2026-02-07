# Handoff: Cyntra Kernel Autonomy Assessment

**Date:** 2026-02-07
**From:** Previous session (3 PRs merged today)
**To:** Next agent session

---

## What Just Happened

Over the last session we shipped 3 PRs that transformed the Cyntra kernel from an open-loop task executor into a closed-loop adaptive system with 5 compounding autonomy architectural changes. Here's the trajectory:

**PR #19** (merged) — Phases 0-3: Foundation + Feedback Loops
- 3 topology templates (research-implement, fix-verify, refactor-test)
- HSM-only execution (legacy mode deleted)
- SQLiteDynamicsDB wrapping TransitionDB for persistent state dynamics
- Learned context injection from `.cyntra/learned_context/` into dispatch prompts
- Trap-aware scheduling (filters trapped issues, not just deprioritizes)
- V(state) potential fitting in sleeptime, fed into HSM guards
- LearnedCyclePolicy with dynamics-informed decisions
- Full HSM speculation with parallel candidates
- Memory-aware retry guards
- Auto-generated topology templates from archives
- Prompt evolution integrated into kernel loop
- Cross-task domain strategy profiles

**PR #20** (merged) — Bug Fixes for Broken Feedback Loops
- Loop 3 (potentials): computed but never persisted → added `potentials` table + `set_potentials()`
- Loop 5 (strategy profiles): DomainProfileStore never instantiated → wired into Runner + Scheduler
- Memory hints never populated → parse learned_context/ markdown into StateContext
- Speculation winner selection: was lowest tokens, now highest gate pass rate

**PR #21** (merged) — 5 Architectural Changes + E2E Production Fixes
1. **Causal Attribution Engine** (`cognition/attribution/`): 32-tag mechanism taxonomy, 8 deterministic heuristic extractors, integrated into sleeptime consolidation
2. **Compositional Knowledge Graph** (`cognition/knowledge/`): SQLite-backed graph with 4 node types (MECHANISM, OBSERVATION, CONTEXT, STRATEGY), 7 edge types, traversal queries, graph-based context injection
3. **Online Policy Learning** (`core/topology/policy_learner.py`): 7x15 contextual bandit over CycleDecision, TD-style updates with temporal discounting, safety constraints, weights persisted to JSON
4. **Speculation Synthesis** (`core/verifier/synthesis.py`): cross-candidate knowledge extraction — complementary failures, novel approaches, alternative solutions
5. **Generative Self-Tasking** (`cognition/self_tasking/`): GapAnalyzer with 5 gap detectors, BeadSynthesizer generating `dk_source:"kernel"` beads, capped at 3/cycle

Plus 3 E2E merge pipeline bugs fixed (dirty repo stash, branch name mismatch, auto-commit uncommitted workcell changes).

---

## Current State

- **Kernel validated**: `cyntra status` loads all components. `cyntra run --dry-run` schedules 3 issues/cycle. `cyntra run --once` completed a real bead (Codex GPT-5.3, gates failed on pre-existing monorepo issues not kernel bugs).
- **All imports clean**, zero ruff errors on new files, 11 TransitionDB tables coexist without conflicts.
- **~15,000+ lines** of Python kernel code across scheduler, dispatcher, runner, verifier, adapters, gates, topology, dynamics, sleeptime, evolution, attribution, knowledge graph, policy learning, self-tasking.
- **Known issue**: Default quality gates run against entire monorepo. Pre-existing import errors in aegis/origin cause gate failures. Beads with `dk_quality_gates` overrides work around this. Need to scope default gates to `cd kernel && ...`.

---

## Your Mission

You are picking up where we left off. Your job is to be brutally honest about how close this is to truly compounding autonomy — the kind of system where each run makes the next run measurably better, where knowledge transfers across domains, where the system identifies and fills its own capability gaps.

### Phase 1: Deep Assessment (read code, not just descriptions)

1. **Trace the actual data flow.** Start from `cyntra run --once` and trace what happens at each stage. Don't trust the descriptions above — read the actual code. Key files:
   - `kernel/src/cyntra/core/runner/runner.py` — the main loop
   - `kernel/src/cyntra/core/topology/cycle_orchestrator.py` — HSM execution
   - `kernel/src/cyntra/core/topology/cycle.py` — policy decisions
   - `kernel/src/cyntra/cognition/sleeptime/orchestrator.py` — consolidation pipeline
   - `kernel/src/cyntra/cognition/attribution/engine.py` — causal attribution
   - `kernel/src/cyntra/cognition/knowledge/graph.py` — knowledge graph
   - `kernel/src/cyntra/core/topology/policy_learner.py` — online policy
   - `kernel/src/cyntra/core/verifier/synthesis.py` — speculation synthesis
   - `kernel/src/cyntra/cognition/self_tasking/gap_analyzer.py` — self-tasking

2. **Ask these questions for each subsystem:**
   - Is the data flow actually wired end-to-end, or are there dead ends?
   - Does the output of this subsystem actually influence decisions downstream?
   - If I deleted this subsystem, would the kernel behave any differently?
   - What's the cold-start story? (No data yet — does it degrade gracefully?)

3. **Audit the integration seams.** The architecture doc (`docs/compounding-autonomy-architecture.md`) describes 5 changes with dependencies between them. Are those dependencies actually wired? Does the knowledge graph consume causal attribution tags? Does the gap analyzer query the knowledge graph? Does speculation synthesis feed into the attribution pipeline?

### Phase 2: Honest Verdict

After reading the code, answer:

- **What actually compounds?** Which feedback loops are truly closed and would produce measurably better results on run N+1 vs run N?
- **What's theater?** Which subsystems look impressive in architecture docs but don't actually change kernel behavior yet?
- **What's the single biggest gap** between current state and a system that genuinely improves itself with every run?
- **How close are we to "alien tech"?** Be specific. What would it take to get there?

### Phase 3: Action Plan

Based on your assessment, propose the next concrete steps. Prioritize by leverage — what single change would have the biggest impact on actual compounding behavior? Consider:

- Wiring gaps (subsystems that exist but aren't connected)
- The gate scoping issue (gates too broad for the monorepo)
- Running the kernel on real beads and observing actual learning
- Missing tests / validation of the learning loops
- Anything else you discover

---

## Key Files Reference

```
kernel/src/cyntra/
  core/
    runner/runner.py              # Main kernel loop (~3000 lines)
    scheduler/scheduler.py        # Priority scheduling + trap filtering
    dispatcher/dispatcher.py      # Workcell creation + merge pipeline
    topology/
      cycle_orchestrator.py       # HSM execution + speculation
      cycle.py                    # Policy decisions (LearnedCyclePolicy)
      policy_learner.py           # NEW: contextual bandit
      hsm_engine.py               # State machine + guards
      hsm_dynamics.py             # SQLiteDynamicsDB + potential lookup
    verifier/synthesis.py         # NEW: speculation synthesis
    adapters/base.py              # Toolchain adapter ABC + auto-commit fix
  cognition/
    attribution/                  # NEW: causal attribution engine
    knowledge/                    # NEW: compositional knowledge graph
    self_tasking/                 # NEW: gap analyzer + bead synthesizer
    sleeptime/orchestrator.py     # Consolidation pipeline (attribution + evolution + self-tasking wired in)
    dynamics/transition_db.py     # SQLite DB (11 tables)
    strategy/profiles.py          # Domain strategy profiles

.cyntra/
  config.yaml                    # Kernel configuration
  topologies/                    # 3 topology templates
  state/                         # Policy weights, priority hints
  learned_context/               # Markdown memory blocks
  dynamics/cyntra.db             # TransitionDB (SQLite)

.beads/issues.jsonl              # Work graph (27 beads, 10 ready)
docs/compounding-autonomy-architecture.md  # Design doc for the 5 changes
```

Go deep. Be honest. The goal is alien tech — a system that compounds. Tell us how far we actually are and what to do next.

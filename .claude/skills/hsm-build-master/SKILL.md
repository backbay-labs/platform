---
name: hsm-build-master
description: Master orchestrator for building the HSM system. Use /hsm-build to start.
triggers:
  - "/hsm-build"
  - "build the hsm"
  - "build state machine orchestrator"
---

# HSM Build - Master Orchestrator

Build the Hierarchical State Machine orchestration system for Cyntra.

## Overview

This skill orchestrates the complete build of the HSM system across 6 phases:

| Phase | Name | Agents | Output |
|-------|------|--------|--------|
| 1 | Architecture Design | 3 | `docs/hsm-architecture.md` |
| 2 | Schema Definition | 2 | `hsm_schema.py` |
| 3 | Engine Implementation | 3 | `hsm_engine.py` |
| 4 | Policy Integration | 2 | `hsm_policy.py` |
| 5 | Dynamics Integration | 2 | `hsm_dynamics.py` |
| 6 | Orchestrator Refactor | 1 | `cycle_orchestrator.py` (updated) |

## Execution Protocol

**IMPORTANT:** Execute phases sequentially. Each phase depends on outputs from previous phases.

### Quick Start

To execute the full build:

```
/hsm-build
```

To execute a specific phase:

```
/hsm-phase-1  # Architecture Design
/hsm-phase-2  # Schema Definition
/hsm-phase-3  # Engine Implementation
/hsm-phase-4  # Policy Integration
/hsm-phase-5  # Dynamics Integration
/hsm-phase-6  # Orchestrator Refactor
```

### Phase Dependencies

```
Phase 1 (Architecture)
    │
    ▼
Phase 2 (Schema) ─────────────────┐
    │                             │
    ▼                             │
Phase 3 (Engine) ◄────────────────┤
    │                             │
    ▼                             │
Phase 4 (Policy) ◄────────────────┘
    │
    ▼
Phase 5 (Dynamics)
    │
    ▼
Phase 6 (Refactor)
```

## Full Build Execution

When `/hsm-build` is invoked, execute:

### Step 1: Check Prerequisites

```bash
# Ensure we're in the right directory
ls kernel/src/cyntra/core/topology/

# Check existing files
ls kernel/src/cyntra/core/topology/*.py
```

Verify these exist:
- `schema.py` - Base topology schema
- `cycle.py` - Cycle primitives (CycleContext, etc.)
- `cycle_orchestrator.py` - Current orchestrator

### Step 2: Execute Phase 1 - Architecture Design

Invoke: `/hsm-phase-1`

Wait for completion. Verify output:
- `docs/hsm-architecture.md` exists
- Contains state diagrams for all 3 levels
- Contains transition tables
- Contains integration points

### Step 3: Execute Phase 2 - Schema Definition

Invoke: `/hsm-phase-2`

Wait for completion. Verify output:
- `kernel/src/cyntra/core/topology/hsm_schema.py` exists
- All types compile without errors
- Types match architecture spec

### Step 4: Execute Phase 3 - Engine Implementation

Invoke: `/hsm-phase-3`

Wait for completion. Verify output:
- `kernel/src/cyntra/core/topology/hsm_engine.py` exists
- Base StateMachine class works
- HierarchicalStateMachine works
- Concrete machines (Task, Phase, Cycle) work

### Step 5: Execute Phase 4 - Policy Integration

Invoke: `/hsm-phase-4`

Wait for completion. Verify:
- `kernel/src/cyntra/core/topology/hsm_policy.py` exists
- PolicyGuardAdapter bridges policy → guards
- HSMPolicy wraps CyclePolicy correctly

### Step 6: Execute Phase 5 - Dynamics Integration

Invoke: `/hsm-phase-5`

Wait for completion. Verify:
- `kernel/src/cyntra/core/topology/hsm_dynamics.py` exists
- State hashing works
- Transition logging works

### Step 7: Execute Phase 6 - Orchestrator Refactor

Invoke: `/hsm-phase-6`

Wait for completion. Verify:
- `cycle_orchestrator.py` updated
- All existing tests pass
- New HSM tests pass

### Step 8: Final Verification

```bash
cd kernel && python -m pytest tests/unit/test_topology.py -v
cd kernel && python -m pytest tests/unit/test_hsm.py -v  # New tests
```

Report:
- Total files created/modified
- Total tests passing
- Any issues found

## State Machine Reference

The HSM has three levels:

### TaskStateMachine

```
States: IDLE, RUNNING, COMPLETE, ABORTED
Transitions:
  IDLE → RUNNING: start()
  RUNNING → COMPLETE: all_phases_done
  RUNNING → ABORTED: abort() or max_failures
```

### PhaseStateMachine

```
States: INIT, EXECUTE, EVALUATE, SYNTHESIZE, SPECULATE, ESCALATE, COMPLETE, FAILED
Transitions:
  INIT → EXECUTE: start_phase()
  EXECUTE → EVALUATE: cycle_complete
  EVALUATE → EXECUTE: retry (failures < threshold)
  EVALUATE → SPECULATE: retry with parallel (failures >= 2)
  EVALUATE → ESCALATE: failures >= 3
  EVALUATE → SYNTHESIZE: success
  SYNTHESIZE → COMPLETE: synthesis_done
  SPECULATE → EVALUATE: speculation_complete
  ESCALATE → EXECUTE: help_received
  * → FAILED: abort or timeout
```

### CycleStateMachine

```
States: PREPARE, RUN, ASSESS, DONE
Transitions:
  PREPARE → RUN: context_ready
  RUN → ASSESS: execution_complete
  ASSESS → DONE: always (terminal)
```

## Error Handling

If any phase fails:

1. **Check the error** - Read the output carefully
2. **Don't retry blindly** - Understand what went wrong
3. **Fix and continue** - Fix the issue, then continue from that phase
4. **Document** - Note what went wrong for learning

## Success Criteria

The build is complete when:

1. All 6 phases complete successfully
2. All tests pass (existing + new)
3. `CycleOrchestrator` can run in HSM mode
4. Transition logging produces data for dynamics
5. Documentation is complete

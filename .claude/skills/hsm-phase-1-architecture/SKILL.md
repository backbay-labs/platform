---
name: hsm-phase-1
description: Phase 1 - Design the HSM architecture. Creates docs/hsm-architecture.md
triggers:
  - "/hsm-phase-1"
  - "hsm architecture design"
---

# HSM Phase 1: Architecture Design

Design the complete Hierarchical State Machine architecture before writing code.

## Objective

Create `docs/hsm-architecture.md` containing:
1. State hierarchy (3 levels)
2. Transition tables
3. Integration points
4. ASCII state diagrams

## Execution

Launch **3 parallel agents** to design different aspects:

### Agent 1: State Hierarchy Designer

**Prompt:**
```
Design the STATE HIERARCHY for the HSM orchestrator.

Define three levels of state machines:

## Level 1: TaskStateMachine
The top-level machine tracking overall task execution.
- States: IDLE, RUNNING, COMPLETE, ABORTED
- Contains: List of PhaseStateMachines
- Continuous state: total_progress, total_tokens, total_time

## Level 2: PhaseStateMachine
Per-phase execution tracking.
- States: INIT, EXECUTE, EVALUATE, SYNTHESIZE, SPECULATE, ESCALATE, COMPLETE, FAILED
- Contains: CycleStateMachine instances
- Continuous state: phase_progress, cycle_count, consecutive_failures

## Level 3: CycleStateMachine
Per-cycle execution (single Claude invocation).
- States: PREPARE, RUN, ASSESS, DONE
- Contains: No children (leaf level)
- Continuous state: tokens_used, time_elapsed, gates_status

For each level, provide:
1. State enum definition (Python)
2. State descriptions (what each state means)
3. Entry actions (what happens when entering a state)
4. Exit actions (what happens when leaving a state)
5. Invariants (what must be true while in a state)

Output as markdown with Python code blocks.
```

### Agent 2: Transition System Designer

**Prompt:**
```
Design the TRANSITION SYSTEM for the HSM orchestrator.

## Transition Structure

Define the Transition dataclass:
```python
@dataclass
class Transition:
    from_state: State
    to_state: State
    name: str  # Human-readable name
    guard: Callable[[PolicySignals, StateContext], bool]
    action: Callable[[StateContext], None]
    priority: int = 0  # Higher = checked first
```

## Guard Types

Define standard guard functions:
1. Signal threshold guards (e.g., `failures >= 3`)
2. Timeout guards (e.g., `elapsed > max_time`)
3. Progress guards (e.g., `completion >= 1.0`)
4. External event guards (e.g., `abort_requested`)
5. Compound guards (AND/OR combinations)

## Transition Tables

Create complete transition tables for each state machine level:

### TaskStateMachine Transitions
| From | To | Guard | Action | Priority |
|------|-----|-------|--------|----------|
| ... | ... | ... | ... | ... |

### PhaseStateMachine Transitions
| From | To | Guard | Action | Priority |
|------|-----|-------|--------|----------|
| ... | ... | ... | ... | ... |

### CycleStateMachine Transitions
| From | To | Guard | Action | Priority |
|------|-----|-------|--------|----------|
| ... | ... | ... | ... | ... |

## Transition Selection Algorithm

Define how the state machine selects which transition to take:
1. Filter transitions by from_state == current_state
2. Evaluate guards in priority order
3. Take first transition where guard returns True
4. If no guard is true, stay in current state (or error?)

Output as markdown with transition tables and Python code.
```

### Agent 3: Integration Points Designer

**Prompt:**
```
Design the INTEGRATION POINTS for the HSM orchestrator.

## 1. Dynamics Layer Integration

How HSM connects to the dynamics layer:

### State Hashing
- T1 state hasher takes HSM state + context → state_id
- Hash includes: discrete states (all levels) + coarse continuous features
- Example: `task:RUNNING|phase:EVALUATE|cycle:DONE|progress:0.7|failures:2`

### Transition Logging
- Every transition logged to dynamics DB
- Schema: (timestamp, from_state_id, to_state_id, action, outcome, signals)
- Feeds transition probability estimator

### Value Function
- V(state) computed from dynamics potentials
- Informs guard evaluation (prefer transitions to high-V states)

## 2. Memory Layer Integration

### Pattern Injection
- On PREPARE state entry, query memory for relevant patterns
- Inject into StateContext for prompt generation

### Learning Feedback
- On COMPLETE/FAILED, extract patterns from execution trace
- Feed to memory consolidator

## 3. Topology System Integration

### How HSM Replaces CycleOrchestrator
- CycleOrchestrator wraps HierarchicalStateMachine
- execute() becomes: while not terminal_state: hsm.step()
- CycleContext generated from HSM state

### Backward Compatibility
- Config flag: use_hsm = True/False
- When False, use old loop-based logic
- When True, use HSM engine

## 4. Claude Adapter Integration

### Context Injection
- StateContext.to_prompt_section() generates cycle context
- Includes: current state path, phase progress, history
- Example output:
  ```
  ## Execution State
  Task: RUNNING (3/6 phases complete)
  Phase: EVALUATE (cycle 2, 1 failure)
  Objective: Retry with adjusted approach
  ```

## 5. Learning System Integration

### Policy as Guard Evaluator
- CyclePolicy.evaluate() becomes input to guard functions
- PolicyAction.decision maps to transition selection
- Confidence scores become transition priorities

### Transition Data for Learning
- Collect: (state, action, next_state, reward)
- Reward = f(success, tokens, time, quality)
- Feed to GEPA or similar for policy improvement

Output as markdown with integration diagrams (ASCII).
```

## Synthesis

After all 3 agents complete, merge into `docs/hsm-architecture.md`:

1. Read all three agent outputs
2. Create unified document structure:
   - Executive Summary
   - State Hierarchy (from Agent 1)
   - Transition System (from Agent 2)
   - Integration Points (from Agent 3)
   - Implementation Notes
3. Resolve any conflicts between agents
4. Add cross-references between sections
5. Write to `docs/hsm-architecture.md`

## Verification

After synthesis, verify:

1. **Completeness**: All three levels have state definitions and transitions
2. **Consistency**: States mentioned in transitions exist in hierarchy
3. **No Deadlocks**: Every non-terminal state has at least one outgoing transition
4. **Reachability**: Every state is reachable from IDLE/INIT
5. **Integration Coverage**: All five integration points are addressed

## Output

The phase is complete when `docs/hsm-architecture.md`:
- Exists and is valid markdown
- Contains state diagrams for all 3 levels
- Contains complete transition tables
- Contains integration point specifications
- Passes the verification checks above

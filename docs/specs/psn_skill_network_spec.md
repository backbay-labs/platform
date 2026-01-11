# PSN Skill Network Specification

**Version:** 1.0.1
**Date:** 2026-01-11
**Status:** DRAFT RFC (Implementation verified)
**Inspired by:** arXiv:2601.03509 (Programmatic Skill Networks)

---

## 1. Goals

1. **Skills as programs**: Represent skills with formal preconditions/postconditions and call edges
2. **Trace-driven repair**: Log invocation traces with pre/post state snapshots for localized debugging
3. **Maturity-aware routing**: Route issues to high-maturity skills for critical work, low-maturity for exploration
4. **Rollback validation**: Validate skill refactors with semantic equivalence tests
5. **Reuse-biased planning**: Prefer composing existing skills over writing new code

## Non-Goals

- Automatic skill discovery from code (manual registration required)
- Cross-repository skill sharing (single monorepo focus)
- Real-time skill execution monitoring (post-hoc trace analysis only)
- Replacing GOAP/HTN planners (augmenting, not replacing)

---

## 2. Definitions

### 2.1 SkillSpec Schema

Extends existing skill YAML format with formal preconditions, postconditions, and call edges:

```yaml
# PROPOSED extension to kernel/src/cyntra/skills/*/*.yaml
name: quality-gate-runner
version: 1.0.0
description: Orchestrate pytest/mypy/ruff/fab gates

# Existing fields (unchanged)
category: development
inputs: [...]
outputs: [...]
implementation:
  type: python
  path: quality-gate-runner.py

# PSN EXTENSIONS (new)
preconditions:
  # Symbolic predicates that must be true before invocation
  - predicate: "workcell.exists"
    args: ["$workcell_path"]
  - predicate: "workcell.has_manifest"
    args: ["$workcell_path"]
  - predicate: "gates.configured"
    args: ["$gates"]

postconditions:
  # Symbolic predicates guaranteed true after successful invocation
  - predicate: "gates.executed"
    args: ["$gates"]
  - predicate: "results.available"
    args: ["$workcell_path"]
  # Conditional postconditions
  - predicate: "gates.all_passed"
    args: []
    when: "$all_passed == true"

calls:
  # Other skills this skill may invoke (call edges)
  - skill_id: "development:explain-failure"
    condition: "$all_passed == false"
  - skill_id: "fab:asset-repair-playbook"
    condition: "$all_passed == false AND $job_type == 'fab'"

maturity:
  # Updated by kernel based on gate outcomes
  successes: 0
  failures: 0
  # Computed fields (not stored, derived)
  # p_hat = (s + 1) / (s + f + 2)  # Beta(1,1) prior
  # uncertainty = sqrt(p_hat * (1-p_hat) / (s + f + 2))
  # V = p_hat - lambda * uncertainty  # UCB-style score

lineage:
  created_from: null  # skill_id if refactored from another
  refactored_at: null  # timestamp
  parent_version: null
```

### 2.2 InvocationTrace Schema

Captures pre/post state snapshots and executed call stack:

```json
{
  "$schema": "cyntra.invocation-trace.v1",
  "trace_id": "tr_abc123",
  "skill_id": "development:quality-gate-runner",
  "skill_version": "1.0.0",
  "workcell_id": "wc_xyz789",
  "issue_id": "42",

  "pre_state": {
    "predicates": {
      "workcell.exists": true,
      "workcell.has_manifest": true,
      "gates.configured": true
    },
    "snapshot": {
      "workcell_path": "/path/to/workcell",
      "gates_count": 3,
      "files_modified": []
    }
  },

  "execution": {
    "started_at": "2026-01-11T10:00:00Z",
    "completed_at": "2026-01-11T10:00:45Z",
    "duration_ms": 45000,
    "call_stack": [
      {"skill_id": "development:quality-gate-runner", "started_at": "...", "completed_at": "..."},
      {"skill_id": "development:explain-failure", "started_at": "...", "completed_at": "...", "reason": "gate_failure"}
    ]
  },

  "post_state": {
    "predicates": {
      "gates.executed": true,
      "results.available": true,
      "gates.all_passed": false
    },
    "snapshot": {
      "results": {"test": {"passed": true}, "lint": {"passed": false}},
      "blocking_failures": ["lint"],
      "files_modified": ["src/foo.py"]
    }
  },

  "delta": {
    "predicates_changed": ["gates.executed", "results.available"],
    "files_added": [],
    "files_modified": ["src/foo.py"],
    "files_deleted": []
  },

  "gate_result": {
    "passed": false,
    "blocking_failures": ["lint"],
    "gate_scores": {"test": 1.0, "lint": 0.0}
  },

  "repair_attempts": 0
}
```

### 2.3 Maturity Score (Uncertainty-Aware)

Maturity uses a Beta posterior for uncertainty quantification:

```python
@dataclass
class SkillMaturity:
    """Uncertainty-aware maturity score for a skill."""

    successes: int = 0
    failures: int = 0

    # Prior parameters (Beta(1,1) = uniform prior)
    alpha_prior: float = 1.0
    beta_prior: float = 1.0

    # UCB-style exploration parameter
    lambda_ucb: float = 1.0

    @property
    def alpha(self) -> float:
        return self.alpha_prior + self.successes

    @property
    def beta(self) -> float:
        return self.beta_prior + self.failures

    @property
    def p_hat(self) -> float:
        """Posterior mean success rate."""
        return self.alpha / (self.alpha + self.beta)

    @property
    def uncertainty(self) -> float:
        """Posterior standard deviation."""
        n = self.alpha + self.beta
        return math.sqrt(self.p_hat * (1 - self.p_hat) / n)

    @property
    def V(self) -> float:
        """UCB-style value: optimistic under uncertainty for exploration."""
        return self.p_hat - self.lambda_ucb * self.uncertainty

    @property
    def is_mature(self) -> bool:
        """Skill is mature if uncertainty is low and success rate is high."""
        return self.uncertainty < 0.1 and self.p_hat > 0.7

    def update(self, success: bool) -> None:
        if success:
            self.successes += 1
        else:
            self.failures += 1
```

**Routing Behavior:**

| Issue Priority | Skill Maturity Threshold | Behavior |
|----------------|--------------------------|----------|
| P0 (critical) | `V >= 0.7` | Only use battle-tested skills |
| P1 (high) | `V >= 0.5` | Prefer mature, allow some uncertainty |
| P2 (medium) | `V >= 0.3` | Balance exploration/exploitation |
| P3 (low) | No threshold | Explore new/low-maturity skills |

---

## 3. Architecture

### 3.1 Where SkillSpecs Live

**PROPOSED**: Extend existing skill YAML files in place with PSN fields.

```
kernel/src/cyntra/skills/
├── development/
│   ├── quality-gate-runner.yaml      # Add preconditions/postconditions/calls/maturity
│   ├── quality-gate-runner.py
│   └── ...
├── fab/
│   ├── deterministic-world-builder.yaml
│   └── ...
└── registry.py                        # PROPOSED: SkillRegistry class
```

**Registry implementation:**

```python
# kernel/src/cyntra/skills/registry.py (PROPOSED)

class SkillRegistry:
    """Registry for SkillSpecs with call graph and maturity tracking."""

    def __init__(self, skills_root: Path, db_path: Path):
        self.skills_root = skills_root
        self.db = SkillMaturityDB(db_path)
        self._specs: dict[str, SkillSpec] = {}
        self._graph: nx.DiGraph = nx.DiGraph()  # Call graph
        self._load_all()

    def get(self, skill_id: str) -> SkillSpec | None:
        return self._specs.get(skill_id)

    def get_maturity(self, skill_id: str) -> SkillMaturity:
        return self.db.get_maturity(skill_id)

    def update_maturity(self, skill_id: str, success: bool) -> None:
        self.db.update_maturity(skill_id, success)

    def get_callable_from(self, skill_id: str) -> list[str]:
        """Get skills that can be called from this skill."""
        return list(self._graph.successors(skill_id))

    def find_satisfying_skills(self, predicates: list[str]) -> list[str]:
        """Find skills whose postconditions satisfy the given predicates."""
        return [
            sid for sid, spec in self._specs.items()
            if any(p.predicate in predicates for p in spec.postconditions)
        ]
```

### 3.2 Planning Integration

Reuse existing GOAP/HTN crates with skill-backed actions:

```
┌─────────────────────────────────────────────────────────────────┐
│                     Kernel Planner Integration                   │
│                kernel/src/cyntra/kernel/planner_integration.py  │
└──────────────────────────────────┬──────────────────────────────┘
                                   │
                   ┌───────────────┴───────────────┐
                   ▼                               ▼
        ┌─────────────────────┐         ┌─────────────────────┐
        │   SkillRegistry     │         │   crates/ai-goap    │
        │  preconditions →    │◄───────►│   A* planning with  │
        │  postconditions     │         │   skill-derived     │
        │  maturity scores    │         │   GoapActions       │
        └─────────────────────┘         └─────────────────────┘
```

**Skill → GOAP Action Mapping:**

```python
def skill_to_goap_action(spec: SkillSpec, maturity: SkillMaturity) -> GoapAction:
    """Convert SkillSpec to GOAP action for planning."""
    return GoapAction(
        name=spec.skill_id,
        preconditions={p.predicate: True for p in spec.preconditions},
        add_effects={p.predicate: True for p in spec.postconditions if not p.when},
        remove_effects={},
        cost=1.0 / (maturity.V + 0.1),  # Lower cost for higher maturity
    )
```

---

## 4. Execution Semantics

### 4.1 Skill Invocation Flow

```
Issue arrives
      │
      ▼
┌─────────────────────────────────────┐
│    Skill Selection (routing)        │
│  1. Match issue tags to skills      │
│  2. Filter by maturity threshold    │
│  3. Rank by V score                 │
└──────────────────────┬──────────────┘
                       │
                       ▼
┌─────────────────────────────────────┐
│    Pre-State Capture                │
│  1. Evaluate preconditions          │
│  2. Snapshot relevant state         │
│  3. Create InvocationTrace          │
└──────────────────────┬──────────────┘
                       │
                       ▼
┌─────────────────────────────────────┐
│    Skill Execution (in workcell)    │
│  1. Run skill implementation        │
│  2. Track nested skill calls        │
│  3. Capture tool usage telemetry    │
└──────────────────────┬──────────────┘
                       │
                       ▼
┌─────────────────────────────────────┐
│    Post-State Capture               │
│  1. Evaluate postconditions         │
│  2. Snapshot result state           │
│  3. Compute delta                   │
└──────────────────────┬──────────────┘
                       │
                       ▼
┌─────────────────────────────────────┐
│    Gate Verification                │
│  1. Run quality gates               │
│  2. Update skill maturity           │
│  3. Persist InvocationTrace         │
└─────────────────────────────────────┘
```

### 4.2 Deterministic Trace Recording

```python
class TraceRecorder:
    """Records InvocationTrace deterministically."""

    def __init__(self, workcell_path: Path, skill_registry: SkillRegistry):
        self.workcell_path = workcell_path
        self.registry = skill_registry
        self.call_stack: list[dict] = []
        self.current_trace: InvocationTrace | None = None

    def start_skill(self, skill_id: str, inputs: dict) -> None:
        """Start recording a skill invocation."""
        spec = self.registry.get(skill_id)

        pre_state = self._capture_state(spec.preconditions)

        self.current_trace = InvocationTrace(
            trace_id=generate_trace_id(),
            skill_id=skill_id,
            skill_version=spec.version,
            workcell_id=self.workcell_path.name,
            pre_state=pre_state,
            execution=ExecutionRecord(started_at=utc_now()),
        )

        self.call_stack.append({
            "skill_id": skill_id,
            "started_at": utc_now(),
        })

    def end_skill(self, outputs: dict, gate_result: dict) -> InvocationTrace:
        """Complete recording and return trace."""
        spec = self.registry.get(self.current_trace.skill_id)

        post_state = self._capture_state(spec.postconditions)
        delta = self._compute_delta(self.current_trace.pre_state, post_state)

        self.current_trace.post_state = post_state
        self.current_trace.delta = delta
        self.current_trace.gate_result = gate_result
        self.current_trace.execution.completed_at = utc_now()
        self.current_trace.execution.call_stack = self.call_stack.copy()

        # Update maturity
        self.registry.update_maturity(
            self.current_trace.skill_id,
            success=gate_result.get("passed", False)
        )

        return self.current_trace
```

---

## 5. REFLECT-Style Localized Repair

### 5.1 Fault Slice Definition

The **fault slice** is the minimal subgraph of the executed call stack that is likely responsible for a failure:

```python
def compute_fault_slice(trace: InvocationTrace) -> list[str]:
    """
    Identify the minimal skill subgraph responsible for failure.

    Algorithm:
    1. Walk the call stack from leaf to root
    2. For each skill, check if its postconditions failed
    3. The fault slice is the first skill(s) with failing postconditions
    """
    if trace.gate_result.get("passed", False):
        return []  # No fault

    fault_slice = []

    for call in reversed(trace.execution.call_stack):
        skill_id = call["skill_id"]
        spec = skill_registry.get(skill_id)

        # Check which postconditions failed
        for post in spec.postconditions:
            actual = trace.post_state.predicates.get(post.predicate)
            expected = True if not post.when else evaluate_condition(post.when, trace)
            if actual != expected:
                fault_slice.append(skill_id)
                break

    # Return unique skills in execution order
    seen = set()
    return [s for s in fault_slice if not (s in seen or seen.add(s))]
```

### 5.2 Repair Operator Interface

```python
@dataclass
class RepairOperator:
    """Interface for localized repair from fault slices."""

    skill_registry: SkillRegistry
    llm_adapter: ToolchainAdapter

    def generate_repair(self, trace: InvocationTrace) -> RepairProposal:
        """
        Generate repair proposal from failed trace.

        Inputs:
          - trace.pre_state: What we started with
          - trace.post_state: What we ended with (incorrect)
          - trace.delta: What changed
          - trace.gate_result: Which gates failed
          - fault_slice: Which skills are blamed

        Outputs:
          - RepairProposal with targeted patches
        """
        fault_slice = compute_fault_slice(trace)

        if not fault_slice:
            return RepairProposal(
                trace_id=trace.trace_id,
                action="none",
                reason="No fault slice identified",
            )

        # Build repair prompt
        prompt = self._build_repair_prompt(trace, fault_slice)

        # Generate repair via LLM
        repair_response = self.llm_adapter.generate(prompt)

        return RepairProposal(
            trace_id=trace.trace_id,
            action="patch",
            fault_slice=fault_slice,
            patches=repair_response.patches,
            rationale=repair_response.rationale,
        )

    def _build_repair_prompt(self, trace: InvocationTrace, fault_slice: list[str]) -> str:
        """Build targeted repair prompt focusing on fault slice."""
        return f"""
# Localized Repair Task

## Fault Slice
The following skills failed: {fault_slice}

## Pre-State
{json.dumps(trace.pre_state, indent=2)}

## Post-State (Incorrect)
{json.dumps(trace.post_state, indent=2)}

## Delta (What Changed)
{json.dumps(trace.delta, indent=2)}

## Gate Failures
{json.dumps(trace.gate_result, indent=2)}

## Task
Generate a minimal patch to fix the failing skills.
Focus ONLY on the fault slice: {fault_slice}
"""
```

### 5.3 Rollback Validation

After repair, validate that gates pass:

```python
def validate_repair(
    workcell_path: Path,
    repair_proposal: RepairProposal,
    original_trace: InvocationTrace,
) -> bool:
    """
    Validate repair by re-running gates.

    If gates fail, rollback and return False.
    """
    # Apply patches
    for patch in repair_proposal.patches:
        apply_patch(workcell_path, patch)

    # Re-run gates
    verifier = Verifier(config)
    result = verifier.verify_gates_only(workcell_path)

    if not result.all_passed:
        # Rollback
        for patch in reversed(repair_proposal.patches):
            revert_patch(workcell_path, patch)
        return False

    return True
```

---

## 6. Refactor Operator

### 6.1 Refactor Patterns

| Pattern | Description | Example |
|---------|-------------|---------|
| **Extract** | Split skill into smaller skills | `build-world` → `generate-terrain` + `place-props` + `bake-lighting` |
| **Merge** | Combine related skills | `run-pytest` + `run-mypy` → `run-code-gates` |
| **Generalize** | Add parameters to make reusable | `build-car` → `build-asset(category)` |
| **Specialize** | Create category-specific variant | `build-asset` → `build-vehicle` |

### 6.2 Refactor with Rollback

```python
@dataclass
class RefactorOperator:
    """Skill refactoring with semantic equivalence validation."""

    skill_registry: SkillRegistry
    test_inputs: list[dict]  # Known good inputs for testing

    def refactor_extract(
        self,
        source_skill_id: str,
        new_skill_specs: list[SkillSpec],
    ) -> RefactorResult:
        """
        Extract parts of a skill into new skills.

        Validation: Original skill behavior must be preserved.
        """
        source_spec = self.skill_registry.get(source_skill_id)

        # Run source skill on test inputs to get expected outputs
        expected_outputs = []
        for inputs in self.test_inputs:
            outputs = run_skill(source_skill_id, inputs)
            expected_outputs.append(outputs)

        # Register new skills
        for spec in new_skill_specs:
            self.skill_registry.register(spec)

        # Modify source skill to call new skills
        modified_source = self._create_orchestrator(source_spec, new_skill_specs)
        self.skill_registry.update(source_skill_id, modified_source)

        # Validate semantic equivalence
        for i, inputs in enumerate(self.test_inputs):
            actual_outputs = run_skill(source_skill_id, inputs)
            if not self._outputs_equivalent(expected_outputs[i], actual_outputs):
                # Rollback
                self.skill_registry.rollback(source_skill_id)
                for spec in new_skill_specs:
                    self.skill_registry.delete(spec.skill_id)
                return RefactorResult(success=False, reason="Semantic equivalence failed")

        return RefactorResult(
            success=True,
            new_skills=[s.skill_id for s in new_skill_specs],
            modified_skills=[source_skill_id],
        )
```

---

## 7. Storage

### 7.1 Skill Maturity Database

**File:** `.cyntra/skills/maturity.db` (SQLite)

```sql
CREATE TABLE skill_maturity (
    skill_id TEXT PRIMARY KEY,
    version TEXT NOT NULL,
    successes INTEGER DEFAULT 0,
    failures INTEGER DEFAULT 0,
    last_success_at TEXT,
    last_failure_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE invocation_traces (
    trace_id TEXT PRIMARY KEY,
    skill_id TEXT NOT NULL,
    workcell_id TEXT NOT NULL,
    issue_id TEXT,
    pre_state_json TEXT NOT NULL,
    post_state_json TEXT NOT NULL,
    delta_json TEXT NOT NULL,
    gate_passed BOOLEAN NOT NULL,
    duration_ms INTEGER,
    created_at TEXT NOT NULL,
    FOREIGN KEY (skill_id) REFERENCES skill_maturity(skill_id)
);

CREATE INDEX idx_traces_skill ON invocation_traces(skill_id);
CREATE INDEX idx_traces_gate ON invocation_traces(gate_passed);
CREATE INDEX idx_traces_workcell ON invocation_traces(workcell_id);
```

### 7.2 Integration with Existing Memory

Reuse `kernel/src/cyntra/memory/database.py` for trace storage:

```python
# Add to MemoryDB class
def store_invocation_trace(self, trace: InvocationTrace) -> None:
    """Store invocation trace for later analysis."""
    self.conn.execute("""
        INSERT INTO invocation_traces
        (trace_id, skill_id, workcell_id, issue_id, pre_state_json,
         post_state_json, delta_json, gate_passed, duration_ms, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        trace.trace_id,
        trace.skill_id,
        trace.workcell_id,
        trace.issue_id,
        json.dumps(trace.pre_state),
        json.dumps(trace.post_state),
        json.dumps(trace.delta),
        trace.gate_result.get("passed", False),
        trace.execution.duration_ms,
        trace.execution.started_at,
    ))
```

---

## 8. Gates

### 8.1 Skill Regression Gate

Runs after any skill modification:

```python
def skill_regression_gate(
    skill_id: str,
    test_inputs: list[dict],
    expected_outputs: list[dict],
) -> GateResult:
    """
    Validate skill still produces expected outputs.

    Run after any skill code or spec modification.
    """
    for i, inputs in enumerate(test_inputs):
        actual = run_skill(skill_id, inputs)
        if not outputs_match(expected_outputs[i], actual):
            return GateResult(
                passed=False,
                fail_code="SKILL_REGRESSION",
                message=f"Skill {skill_id} output changed for test case {i}",
                diff=compute_diff(expected_outputs[i], actual),
            )

    return GateResult(passed=True)
```

### 8.2 Refactor Equivalence Gate

Runs after skill refactoring:

```python
def refactor_equivalence_gate(
    refactor_result: RefactorResult,
    test_inputs: list[dict],
) -> GateResult:
    """
    Validate refactored skills produce same outputs as original.
    """
    if not refactor_result.success:
        return GateResult(passed=False, fail_code="REFACTOR_FAILED")

    for skill_id in refactor_result.modified_skills:
        regression_result = skill_regression_gate(
            skill_id,
            test_inputs,
            refactor_result.expected_outputs[skill_id],
        )
        if not regression_result.passed:
            return regression_result

    return GateResult(passed=True)
```

### 8.3 Maturity Lockdown Rules

```python
def maturity_lockdown_check(skill_id: str, proposed_change: str) -> bool:
    """
    Check if skill can be modified based on maturity.

    High-maturity skills require additional approval.
    """
    maturity = skill_registry.get_maturity(skill_id)

    if maturity.is_mature and maturity.successes > 100:
        # Battle-tested skill: require explicit approval
        logger.warning(
            f"Attempting to modify mature skill {skill_id} "
            f"(V={maturity.V:.2f}, successes={maturity.successes})"
        )
        return False  # Block by default

    return True
```

---

## 9. Migration Plan

### PR-1: SkillSpec Schema Extension (~200 lines)

**Files:**
- `kernel/schemas/cyntra/skill-spec.schema.json` (new)
- `kernel/src/cyntra/skills/spec.py` (new)

**Changes:**
- Define JSON Schema for extended SkillSpec
- Add `preconditions`, `postconditions`, `calls`, `maturity`, `lineage` fields
- Parser for existing YAML + new fields
- Validation against schema

### PR-2: InvocationTrace Schema + Recording (~250 lines)

**Files:**
- `kernel/schemas/cyntra/invocation-trace.schema.json` (new)
- `kernel/src/cyntra/skills/trace.py` (new)

**Changes:**
- Define InvocationTrace dataclass
- Implement TraceRecorder class
- Wire into workcell execution path
- Store traces to memory DB

### PR-3: SkillMaturity Tracking (~200 lines)

**Files:**
- `kernel/src/cyntra/skills/maturity.py` (new)
- `kernel/src/cyntra/skills/registry.py` (new)

**Changes:**
- Implement SkillMaturity with Beta posterior
- Implement SkillRegistry with call graph
- Wire maturity updates to Verifier
- Add maturity-based routing to Dispatcher

### PR-4: Localized Repair (~300 lines)

**Files:**
- `kernel/src/cyntra/skills/repair.py` (new)
- `kernel/src/cyntra/evolve/reflect.py` (replace stub)

**Changes:**
- Implement `compute_fault_slice()`
- Implement RepairOperator
- Replace reflect.py stub with real implementation
- Wire to kernel failure handling

### PR-5: Refactor Operator + Gates (~350 lines)

**Files:**
- `kernel/src/cyntra/skills/refactor.py` (new)
- `kernel/src/cyntra/gates/skill_gates.py` (new)

**Changes:**
- Implement RefactorOperator with rollback
- Implement skill_regression_gate
- Implement refactor_equivalence_gate
- Add maturity lockdown checks

---

## 10. Evidence Block

**Verification Date:** 2026-01-11

### Files Inspected

| File | Status | Notes |
|------|--------|-------|
| `kernel/src/cyntra/skills/development/*.yaml` | ✅ Verified | Current skill format: name, version, description, category, inputs, outputs, implementation |
| `kernel/src/cyntra/skills/fab/*.yaml` | ✅ Verified | Same format, no PSN extensions |
| `kernel/src/cyntra/evolve/reflect.py` | ✅ Verified | **Stub** - returns `{"summary": "reflection not implemented"}` |
| `kernel/src/cyntra/memory/database.py` | ✅ Verified | SQLite FTS5 exists |
| `crates/ai-goap/src/planner.rs` | ✅ Verified | GOAP planner exists |
| `crates/ai-htn/src/lib.rs` | ✅ Verified | HTN planner exists |

### Confirmed NOT FOUND (all proposed in this spec)

| Component | Proposed Location | Status |
|-----------|-------------------|--------|
| Skill preconditions/postconditions | skill YAMLs | ❌ Not implemented |
| Skill calls/edges field | skill YAMLs | ❌ Not implemented |
| SkillMaturity tracking | `skills/maturity.py` | ❌ Not implemented |
| SkillRegistry | `skills/registry.py` | ❌ Not implemented |
| InvocationTrace schema | `schemas/cyntra/invocation-trace.schema.json` | ❌ Not implemented |
| TraceRecorder | `skills/trace.py` | ❌ Not implemented |
| Fault slice computation | `skills/repair.py` | ❌ Not implemented |
| RepairOperator | `skills/repair.py` | ❌ Not implemented |
| RefactorOperator | `skills/refactor.py` | ❌ Not implemented |
| Skill regression gate | `gates/skill_gates.py` | ❌ Not implemented |

### Related Implementations That DO Exist

| Component | Location | Notes |
|-----------|----------|-------|
| Membox (Phase 1) | `kernel/src/cyntra/memory/membox/` | TopicLoom, TraceWeaver, MemboxStore implemented |
| GameWorld model | `kernel/src/cyntra/playtest/world_model/model.py` | PointWorld architecture |
| EpisodeTrace schema | `kernel/schemas/playtest/episode_trace.schema.json` | v1.0 schema |
| EpisodeTrace v0 writer | `kernel/src/cyntra/fab/playability_gate.py:524` | `_write_episode_trace_v0()` |

---

## 11. Open Questions

1. **Predicate language**: How expressive should precondition/postcondition predicates be?
2. **State capture**: What level of state granularity for pre/post snapshots?
3. **Maturity prior**: Is Beta(1,1) the right prior, or should we use informative priors?
4. **Lockdown threshold**: At what maturity level should skills require approval to modify?
5. **Cross-skill blame**: How to attribute failures when multiple skills collaborate?

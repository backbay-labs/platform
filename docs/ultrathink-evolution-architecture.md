# Ultrathink Evolution Architecture

## Overview

Ultrathink is Cyntra's self-improving AI system that evolves both **prompts** (genome evolution) and **skills** (PSN evolution) through systematic training on synthetic scenarios.

## Complete Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         CyntraBench Scenarios                               │
│         code/ | creative/ | fab/ | data/ (61+ scenarios)                    │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
                                   ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    CurriculumController                                     │
│    Track mastery → Select scenarios → Graduate/scaffold as needed           │
│    [kernel/src/cyntra/evolve/curriculum.py]                                 │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
                                   ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                      GEPA Evolution Loop                                    │
│    Spawn population → Run scenarios → Select (NSGA-II)                      │
│    [kernel/src/cyntra/bench/evolution_harness.py]                           │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
            ┌──────────────────────┼──────────────────────┐
            ▼                      ▼                      ▼
     ┌─────────────┐        ┌─────────────┐        ┌─────────────┐
     │ Telemetry   │        │ Invocation  │        │ Proof.json  │
     │ .jsonl      │        │ Traces      │        │ (verdicts)  │
     └──────┬──────┘        └──────┬──────┘        └──────┬──────┘
            │                      │                      │
            └──────────────────────┼──────────────────────┘
                                   ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                    TraceAnalyzer + FeedbackIntegrator                       │
│    Extract patterns → Identify failures → Generate suggestions              │
│    [kernel/src/cyntra/bench/trace_analyzer.py]                              │
│    [kernel/src/cyntra/bench/evolution_feedback.py]                          │
└──────────────────────────────────┬──────────────────────────────────────────┘
                                   │
         ┌─────────────────────────┼─────────────────────────┐
         ▼                         ▼                         ▼
┌─────────────────┐      ┌─────────────────┐      ┌─────────────────┐
│ Trace-Informed  │      │ Skill Evolution │      │ Cross-Domain    │
│ Mutation        │      │ (PSN)           │      │ Transfer        │
│                 │      │                 │      │                 │
│ Reinforce       │      │ Track maturity  │      │ Find patterns   │
│ successful      │      │ Generate repair │      │ common across   │
│ patterns        │      │ plans           │      │ domains         │
└─────────────────┘      └─────────────────┘      └─────────────────┘
         │                         │                         │
         └─────────────────────────┼─────────────────────────┘
                                   ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                      UltrathinkIntegration                                  │
│    Coordinate all components → Feed into next generation                    │
│    [kernel/src/cyntra/evolve/ultrathink_integration.py]                     │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Trace Capture

### 1. Telemetry (LLM Traces)
Location: `<workcell>/archives/<run>/telemetry.jsonl`

```json
{"type": "prompt_sent", "prompt": "...", "tokens": null}
{"type": "response_chunk", "content": "...", "role": "assistant"}
{"type": "tool_call", "tool_name": "Edit", "arguments": {...}}
{"type": "completed", "output_tokens": 1500, "duration_ms": 45000}
```

### 2. InvocationTrace (Skill Traces)
Location: `<workcell>/invocation_traces.jsonl`

```json
{
  "skill_id": "fab-gate-evaluator",
  "pre_state": {"files": [...], "hash": "abc123"},
  "post_state": {"files": [...], "hash": "def456"},
  "gate_result": {"passed": true, "score": 0.85},
  "duration_ms": 12000
}
```

### 3. Proof (Verdicts)
Location: `<workcell>/proof.json`

```json
{
  "verdict": {"passed": true, "score": 0.92},
  "gates": [
    {"name": "pytest", "passed": true},
    {"name": "mypy", "passed": true}
  ]
}
```

## Evolution Layers (All Implemented)

### Layer 1: Prompt Genome Evolution ✅

**Module:** `kernel/src/cyntra/evolve/mutation.py`

**Objectives:** pass_rate, cost_usd, tokens_per_task (NSGA-II Pareto)

**What Evolves:**
- System prompt structure
- Instruction blocks
- Tool usage guidance
- Sampling parameters (temperature, top_p)

### Layer 2: Trace-Informed Mutation ✅

**Module:** `kernel/src/cyntra/evolve/trace_informed_mutation.py`

Enhances base mutation using feedback from trace analysis:

```python
# Pattern reinforcement
PATTERN_TO_INSTRUCTIONS = {
    "explicit_planning": [
        "Always start with an explicit plan before implementing changes.",
        "Break down complex tasks into numbered steps before executing.",
    ],
    "runs_tests": [
        "Run tests after making changes to verify correctness.",
        "Use pytest for validation before completing the task.",
    ],
    "verification_step": [
        "Always verify your solution addresses the original requirements.",
    ],
}

# Failure correction
FAILURE_PATTERN_FIXES = {
    "tool_sequence:Edit->Edit->Edit": {
        "add_instructions": ["Make focused, single-purpose edits."],
    },
    "high_token_usage": {
        "add_instructions": ["Be concise and information-dense."],
        "modify_sampling": {"temperature": -0.1},
    },
}
```

### Layer 3: Skill Evolution (PSN) ✅

**Module:** `kernel/src/cyntra/evolve/skill_evolution.py`

Proactive skill improvement (beyond reactive repair):

```
Pipeline:
1. SkillPerformanceTracker → Compute metrics from invocation traces
2. SkillEvolutionPlanner → Generate improvement plans
3. SkillEvolutionExecutor → Apply patches or create issues

Improvement Types:
├── patch: Low-risk YAML modifications
├── rewrite: Major skill redesign (creates issue)
└── deprecate: Remove consistently failing skills
```

Key metrics tracked:
- Success rate per skill
- Error distribution (common failure modes)
- Performance trend (improving/declining/stable)
- Maturity score (0-1)

### Layer 4: Curriculum Learning ✅

**Module:** `kernel/src/cyntra/evolve/curriculum.py`

Dynamic scenario selection based on mastery:

```
Mastery Levels:
├── Mastered (>90% pass rate, 5+ attempts)
│   → frequency_weight = 0.2
│   → Graduate to harder variant
│
├── Learning (30-90% pass rate)
│   → frequency_weight = 1.0
│   → Continue in curriculum
│
├── Struggling (<30% pass rate)
│   → frequency_weight = 1.5
│   → Add scaffolding (up to 3 levels)
│   → Consider splitting into sub-scenarios
```

Selection strategies:
- `weighted`: Use frequency weights based on mastery
- `balanced`: Ensure all difficulty levels represented
- `struggling_focus`: 2x weight for struggling scenarios

### Layer 5: Cross-Domain Transfer ✅

**Module:** `kernel/src/cyntra/evolve/transfer.py`

Pattern sharing between domains:

```python
# Domain-specific adaptations
DOMAIN_ADAPTATIONS = {
    "code": {
        "verification": "Run tests to verify correctness",
        "planning": "Break down the implementation into discrete steps",
    },
    "fab": {
        "verification": "Render preview to verify visual correctness",
        "planning": "Plan the asset pipeline stages before generating",
    },
    "creative": {
        "verification": "Review output against acceptance criteria",
        "planning": "Outline creative approach before implementing",
    },
}

# Universal patterns (auto-transferred)
UNIVERSAL_PATTERNS = {
    "explicit_planning": "Always start with an explicit plan.",
    "structured_thinking": "Think step-by-step through complex problems.",
    "verification_step": "Verify work addresses original requirements.",
}
```

## Key Files

| File | Purpose | Status |
|------|---------|--------|
| `kernel/src/cyntra/bench/trace_analyzer.py` | Extract patterns from LLM traces | ✅ |
| `kernel/src/cyntra/bench/evolution_feedback.py` | Integrate trace analysis into evolution | ✅ |
| `kernel/src/cyntra/evolve/trace_informed_mutation.py` | Feedback-aware genome mutation | ✅ |
| `kernel/src/cyntra/evolve/skill_evolution.py` | PSN skill improvement pipeline | ✅ |
| `kernel/src/cyntra/evolve/curriculum.py` | Dynamic scenario selection | ✅ |
| `kernel/src/cyntra/evolve/transfer.py` | Cross-domain pattern transfer | ✅ |
| `kernel/src/cyntra/evolve/ultrathink_integration.py` | Wire everything together | ✅ |
| `kernel/src/cyntra/bench/evolution_harness.py` | Main evolution orchestrator | ✅ |

## Usage

### Basic Ultrathink Run

```bash
# Run evolution with defaults
python -m cyntra.cli bench ultrathink --generations 5 --population 8 --seed 42
```

### With Integration Hooks

```python
from cyntra.evolve.ultrathink_integration import (
    UltrathinkConfig,
    create_ultrathink_hooks,
)

config = UltrathinkConfig(
    enable_trace_feedback=True,
    enable_skill_evolution=True,
    enable_curriculum=True,
    enable_transfer=True,
    feedback_strength=0.8,
)

hooks = create_ultrathink_hooks(config, run_dir)

# In evolution loop:
hooks["on_generation_start"](generation)
# ... run scenarios ...
analysis = hooks["on_generation_end"](generation, results)
mutator = hooks["get_mutator"]()  # Feedback-aware mutator
scenarios = hooks["select_scenarios"](available, n)  # Curriculum selection
report = hooks["on_run_complete"]()
```

### Analyze Completed Run

```bash
# Full analysis
python -m cyntra.bench.evolution_feedback .cyntra/runs/ultrathink_XXXXX

# Curriculum report
python -m cyntra.evolve.curriculum --state .cyntra/curriculum_state.json --report

# Transfer analysis
python -m cyntra.evolve.transfer --state .cyntra/transfer_state.json --report

# Skill evolution (dry run)
python -m cyntra.evolve.skill_evolution --dry-run --max-plans 10
```

## Future Considerations

### 1. Self-Play / Adversarial Scenarios
- Generate scenarios targeting known weaknesses
- Co-evolve scenarios alongside genomes
- Use failing traces to create "hard" scenarios

### 2. Meta-Learning
- Track which mutation types improve performance
- Learn domain-specific mutation strategies
- Accumulate "evolution knowledge" across runs

### 3. Ensemble / Mixture of Experts
- Maintain diverse population (don't converge to single best)
- Route scenarios to best-matching genome
- Specialize genomes for different domains

### 4. Reward Shaping
- Add intermediate rewards for partial progress
- Reward efficient solutions (fewer tokens, faster)
- Penalize "thrashing" (repeated similar attempts)

## Configuration Reference

```python
@dataclass
class UltrathinkConfig:
    # Enable/disable features
    enable_trace_feedback: bool = True
    enable_skill_evolution: bool = True
    enable_curriculum: bool = True
    enable_transfer: bool = True

    # Feedback strength (0-1)
    feedback_strength: float = 0.8
    transfer_strength: float = 0.6

    # Skill evolution settings
    skill_evolution_interval: int = 2  # Every N generations
    skill_auto_apply: bool = False     # Auto-apply low-risk patches
    max_skill_plans: int = 5

    # Curriculum settings
    curriculum_strategy: str = "weighted"
    min_curriculum_data: int = 5

    # Transfer settings
    transfer_interval: int = 3
    max_patterns_to_transfer: int = 3

    # State persistence
    persist_state: bool = True
```

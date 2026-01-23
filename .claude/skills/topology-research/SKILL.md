---
name: topology-research
description: Launch topology-driven research workflow using the cyntra topology system. Use when user says "/topology-research {concept}" or "topology research on {topic}"
triggers:
  - "/topology-research"
  - "topology research on"
  - "use topology for"
---

# Topology-Driven Research Workflow

This skill uses the cyntra topology system to execute multi-phase research workflows.

## Overview

Instead of hardcoded phases, this skill:
1. Loads the `research-to-plan` topology template from `.cyntra/topologies/`
2. Plans the execution based on task characteristics
3. Executes each phase using the phased orchestrator pattern

## Execution Protocol

**IMPORTANT**: Execute all phases automatically. Do not stop for confirmation.

### Step 1: Extract Task Details

From the user's input, extract:
- **Concept**: Short identifier (e.g., "deinsure", "marketplace")
- **Description**: Full task description
- **Domain**: Industry/vertical (healthcare, fintech, etc.)
- **Tags**: Any relevant tags for routing

### Step 2: Load Topology Template

The topology is defined in `.cyntra/topologies/research-to-plan.yaml`:

```yaml
name: research-to-plan
phases:
  - foundational (6 parallel researchers)
  - implementation (6 parallel researchers)
  - documents (5 parallel writers)
  - master_plan (1 synthesizer)
```

Announce: "Loading topology template: research-to-plan"

### Step 3: Execute Phase 1 - Foundational Research

Launch **6 parallel web-researcher agents** from the topology template:

| Agent | Focus Area |
|-------|------------|
| 1 | Market landscape - existing solutions, market size, players |
| 2 | Regulatory/legal - licensing, compliance, jurisdictions |
| 3 | Technical standards - APIs, data formats, integration |
| 4 | Precedents - what worked, what failed, lessons |
| 5 | Competitive landscape - competitors, differentiation |
| 6 | Domain-specific - industry-specific considerations |

**All 6 agents MUST be launched in a SINGLE message with multiple Task tool calls.**

```javascript
// Topology phase config:
{
  name: "foundational",
  parallelism: { min: 4, default: 6, max: 8 },
  synthesis: "merge"
}
```

### Step 4: Synthesize Phase 1

As results arrive:
1. Extract key findings (3-5 bullets each)
2. Build context for Phase 2
3. Store as `{foundational_synthesis}` for next phase

Announce: "Phase 1 complete. Synthesizing for Phase 2..."

### Step 5: Execute Phase 2 - Implementation Research

Launch **6 parallel web-researcher agents**:

| Agent | Focus Area |
|-------|------------|
| 7 | Target market - segments, personas, pain points |
| 8 | Competitive analysis - business models, pricing, gaps |
| 9 | Pricing/economics - models, benchmarks, margins |
| 10 | GTM patterns - channels, sales motions, launch |
| 11 | Technical implementation - architecture, build vs buy |
| 12 | Domain implementation - industry-specific details |

**All 6 agents MUST be launched in a SINGLE message with multiple Task tool calls.**

Each agent receives `{foundational_synthesis}` as context.

### Step 6: Synthesize Phase 2

Same pattern - extract and build `{implementation_synthesis}`.

### Step 7: Execute Phase 3 - Document Synthesis

Launch **5 parallel writer agents**:

| Agent | Output File |
|-------|-------------|
| A | `docs/{concept}-business-plan.md` |
| B | `docs/specs/{concept}-technical-architecture.md` |
| C | `docs/{concept}-regulatory-strategy.md` |
| D | `docs/{concept}-gtm-playbook.md` |
| E | `docs/specs/{concept}-product-specs.md` |

**All 5 agents MUST be launched in a SINGLE message with multiple Task tool calls.**

```javascript
// Topology phase config:
{
  name: "documents",
  parallelism: { fixed: 5 },
  synthesis: "independent"  // Each produces separate output
}
```

### Step 8: Execute Phase 4 - Master Plan

Launch **1 synthesizer agent** (uses STRONG model tier):

- Reads all Phase 3 outputs
- Creates `docs/{concept}-master-implementation-plan.md`
- Includes document index with line references
- Defines 4 parallel workstreams per phase
- Sets validation gates between phases

```javascript
// Topology phase config:
{
  name: "master_plan",
  parallelism: { fixed: 1 },
  model_tier: "strong",
  synthesis: "merge"
}
```

### Step 9: Report Completion

```
## Topology Execution Complete

Template: research-to-plan
Phases completed: 4/4
Total agents used: 18

Documents created:
- docs/{concept}-business-plan.md
- docs/specs/{concept}-technical-architecture.md
- docs/{concept}-regulatory-strategy.md
- docs/{concept}-gtm-playbook.md
- docs/specs/{concept}-product-specs.md
- docs/{concept}-master-implementation-plan.md

Next steps: Review master implementation plan
```

---

## Topology Adjustments

The topology system automatically adjusts based on learned patterns:

| Signal | Adjustment |
|--------|------------|
| Trap state detected | +20% parallelism |
| Anti-pattern match | Use STRONG model tier |
| Success pattern match | Boost matching phases |
| High complexity | Increase phase timeouts |

These adjustments come from `SchedulingSignals` → `TopologyAdjustments`.

---

## Agent Prompt Template Reference

Each agent's prompt is defined in the topology YAML. Key variables:

- `{task_description}` - Full user input
- `{domain}` - Extracted domain
- `{concept}` - Short identifier
- `{foundational_synthesis}` - Phase 1 results (for Phase 2+)
- `{implementation_synthesis}` - Phase 2 results (for Phase 3+)
- `{documents_files}` - List of created docs (for Phase 4)

---

## Error Handling

- If an agent fails, continue with others (partial success OK)
- If a phase fails completely, note in master plan
- Never abort - complete what's possible
- Log failures for dynamics learning

---

## Programmatic Usage

For integration with kernel:

```python
from cyntra.core.topology import (
    TopologyPlanner,
    PhasedOrchestrator,
    PlanningContext,
)
from pathlib import Path

# Plan
planner = TopologyPlanner(templates_dir=Path(".cyntra/topologies"))
context = PlanningContext(domain="healthcare")
topology = planner.plan("Build a healthcare exchange", context)

# Execute
orchestrator = PhasedOrchestrator()
result = await orchestrator.execute(topology)

print(f"Success: {result.success}")
print(f"Files: {result.all_files_written}")
```

---

## Example

```
User: /topology-research Build a decentralized insurance exchange for healthcare

Claude: Loading topology template: research-to-plan

Phase 1: Foundational Research (6 agents)
[Launches 6 parallel Task agents for market, regulatory, technical, etc.]

Phase 1 Synthesis: [Summary of findings]

Phase 2: Implementation Research (6 agents)
[Launches 6 parallel Task agents with Phase 1 context]

Phase 2 Synthesis: [Summary of findings]

Phase 3: Document Synthesis (5 agents)
[Launches 5 parallel Task agents to write docs]

Phase 4: Master Plan (1 agent)
[Creates master implementation plan]

## Topology Execution Complete
Template: research-to-plan
Documents: 6 files created
```

Total runtime: 10-20 minutes

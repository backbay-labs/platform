---
name: deep-research
description: Launch autonomous deep research workflow. Use when user says "/deep-research {concept}" or "deep research on {topic}"
triggers:
  - "/deep-research"
  - "deep research on"
  - "research and plan"
---

# Deep Research Launcher

When this skill is invoked, execute the FULL workflow autonomously without asking for confirmation.

## Execution Protocol

**IMPORTANT**: Execute all phases automatically. Do not stop to ask questions. Do not wait for user confirmation between phases. Run to completion.

### Step 1: Extract Concept

From the user's input, extract:
- **Concept name**: Short identifier (e.g., "deinsure", "marketplace", "saas-tool")
- **Concept description**: What it is, what problem it solves
- **Domain**: Industry/vertical (healthcare, fintech, etc.)
- **Prior context**: Any pasted conversation or notes

### Step 2: Launch Research Batch 1 (Foundational)

Launch **6 parallel web-researcher agents** immediately:

```
Agent 1: "{domain} market landscape"
- Existing solutions, market size, key players, trends

Agent 2: "{domain} regulatory/legal"
- Licensing, compliance, jurisdictions, precedents

Agent 3: "{domain} technical standards"
- APIs, data formats, integration patterns, infrastructure

Agent 4: "{domain} precedents and case studies"
- What worked, what failed, lessons learned

Agent 5: "{domain} competitive landscape"
- Direct competitors, adjacent players, differentiation

Agent 6: "{domain} specific: {custom based on concept}"
- Domain-specific research (e.g., "claims data flow" for healthcare)
```

**All 6 agents MUST be launched in a SINGLE message with multiple Task tool calls.**

### Step 3: Synthesize Batch 1 Results

As each agent completes:
1. Extract key findings (3-5 bullet points)
2. Note specific data points (numbers, examples)
3. Identify gaps for Batch 2

Provide brief inline synthesis to user as results arrive.

### Step 4: Launch Research Batch 2 (Implementation)

Once Batch 1 is mostly complete, launch **6 more parallel agents**:

```
Agent 7: "Target market deep dive"
- Customer segments, personas, pain points, buying process

Agent 8: "Competitive analysis"
- Business models, pricing, strengths/weaknesses, gaps

Agent 9: "Pricing and unit economics"
- Pricing models, benchmarks, margin structures

Agent 10: "Go-to-market patterns"
- Channel strategies, sales motions, launch sequences

Agent 11: "Technical implementation"
- Architecture patterns, build vs buy, integration points

Agent 12: "{domain} specific implementation"
- Domain-specific implementation details
```

**All 6 agents MUST be launched in a SINGLE message with multiple Task tool calls.**

### Step 5: Synthesize Batch 2 Results

Same as Step 3 - extract and synthesize as results arrive.

### Step 6: Launch Document Synthesis

Once research is complete, launch **5 parallel synthesis agents**:

```
Agent A: Business Plan
- Output: docs/{concept}-business-plan.md

Agent B: Technical Architecture
- Output: docs/specs/{concept}-technical-architecture.md

Agent C: Regulatory Strategy
- Output: docs/{concept}-regulatory-strategy.md

Agent D: GTM Playbook
- Output: docs/{concept}-gtm-playbook.md

Agent E: Product/Module Specs
- Output: docs/specs/{concept}-product-specs.md
```

**All 5 agents MUST be launched in a SINGLE message with multiple Task tool calls.**

Each synthesis agent receives the full research summary and produces a complete markdown document.

### Step 7: Create Master Implementation Plan

After all synthesis docs are saved, create the master plan:

1. Read all synthesis docs to get line numbers for key sections
2. Create `docs/{concept}-master-implementation-plan.md` with:
   - Document index with line number references
   - 4 parallel workstreams per phase
   - Validation gates between phases
   - Testing requirements
   - Cross-reference index

### Step 8: Final Summary

Report to user:
- Total documents created
- Total lines of documentation
- Key findings summary
- Recommended next steps

---

## Autonomous Mode Rules

1. **Never ask for confirmation** - Execute each phase immediately
2. **Never stop between phases** - Continue to completion
3. **Parallelize maximally** - Always launch independent agents together
4. **Synthesize inline** - Don't wait for all results to provide updates
5. **Save all documents** - Every synthesis agent must save to a file
6. **Complete the master plan** - Always finish with implementation plan

## Error Handling

- If an agent fails, note it and continue with others
- If a document fails to save, retry once
- If research is insufficient, note gaps in master plan
- Never abort the workflow - complete what's possible

---

## Example Invocation

```
User: /deep-research Build a decentralized insurance exchange for healthcare
      that lets clinics offer warranties on procedures backed by capital pools

Claude: [Immediately launches 6 research agents in parallel]
        [Synthesizes as results arrive]
        [Launches 6 more research agents]
        [Synthesizes]
        [Launches 5 synthesis agents]
        [Creates master plan]
        [Reports completion]
```

Total expected runtime: 10-20 minutes depending on research depth.

---

## Topology System Integration

This workflow is now also defined as a **topology template** at `.cyntra/topologies/research-to-plan.yaml`.

The topology system provides:
- **Declarative definition**: YAML-based phase/agent configuration
- **Dynamic adjustments**: Parallelism/model tier based on learned patterns
- **Kernel integration**: Can be dispatched via cyntra kernel for beads

### Using the Topology Version

Use `/topology-research` instead of `/deep-research` to execute via the topology system:

```
/topology-research Build a decentralized insurance exchange
```

Or programmatically:

```python
from cyntra.core.topology import TopologyPlanner, PhasedOrchestrator
from pathlib import Path

planner = TopologyPlanner(templates_dir=Path(".cyntra/topologies"))
topology = planner.plan("Build a healthcare exchange")
result = await PhasedOrchestrator().execute(topology)
```

The topology version uses the same 4-phase structure but allows:
- Template reuse across different concepts
- Automatic adjustments from dynamics/memory signals
- Integration with kernel scheduling and dispatch

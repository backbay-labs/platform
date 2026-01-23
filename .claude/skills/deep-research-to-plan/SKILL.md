---
name: deep-research-to-plan
description: Multi-phase research workflow that parallelizes investigation, synthesizes findings, and produces implementation-ready plans
triggers:
  - "research and plan"
  - "deep dive on"
  - "investigate and formalize"
  - "research {topic} and create a plan"
---

# Deep Research to Plan Workflow

## Overview

A 4-phase workflow for taking a concept/idea and producing implementation-ready documentation through parallelized research and synthesis.

**Input**: Concept description, prior context, or problem statement
**Output**: Set of linked documents (business plan, technical spec, regulatory strategy, GTM, implementation plan)

---

## Phase 1: Research Scoping

### Trigger
User provides concept with request like:
- "Research this and formalize a plan"
- "Deep dive on {topic}"
- "Continue this research and create implementation docs"

### Actions

1. **Extract research dimensions** from the concept:
   ```
   For any business/product concept, identify:
   - Market/industry landscape
   - Regulatory/legal considerations
   - Technical feasibility
   - Competitive landscape
   - Go-to-market dynamics
   - Financial/pricing models
   - Implementation patterns
   ```

2. **Define research batch 1** (foundational knowledge):
   - 4-6 parallel research agents
   - Focus on "what exists" and "how things work"
   - Example topics: existing solutions, regulatory frameworks, technical standards, market data

3. **Define research batch 2** (implementation specifics):
   - 4-6 parallel research agents
   - Focus on "how to build" and "how to sell"
   - Example topics: target customers, pricing strategies, technical architecture, competitive positioning

---

## Phase 2: Parallel Research Execution

### Batch 1: Foundational Research

Launch 4-6 web-researcher agents **in parallel** with specific prompts:

```yaml
batch_1_agents:
  - name: "{domain}_landscape"
    prompt: "Research the {domain} landscape. Focus on: existing solutions, market size, key players, trends, what works/fails"

  - name: "{domain}_regulatory"
    prompt: "Research regulatory/legal considerations for {concept}. Focus on: licensing, compliance, jurisdictions, precedents"

  - name: "{domain}_technical_standards"
    prompt: "Research technical standards and infrastructure for {domain}. Focus on: APIs, data formats, integration patterns"

  - name: "{domain}_precedents"
    prompt: "Research precedents and case studies for {concept}. Focus on: what worked, what failed, lessons learned"
```

### Synthesis Checkpoint

As each agent completes:
1. Extract key findings into structured summary
2. Identify gaps requiring batch 2 research
3. Surface critical constraints or opportunities

### Batch 2: Implementation Research

Launch 4-6 additional agents **in parallel**:

```yaml
batch_2_agents:
  - name: "target_market"
    prompt: "Research target market for {concept}. Focus on: customer segments, decision makers, pain points, buying process"

  - name: "competitive_analysis"
    prompt: "Research competitors for {concept}. Focus on: business models, pricing, differentiation opportunities"

  - name: "pricing_economics"
    prompt: "Research pricing and unit economics for {concept}. Focus on: pricing models, benchmarks, margin structures"

  - name: "gtm_patterns"
    prompt: "Research go-to-market patterns for {concept}. Focus on: channel strategies, sales motions, bootstrap sequences"

  - name: "technical_implementation"
    prompt: "Research technical implementation patterns for {concept}. Focus on: architecture, integrations, build vs buy"
```

---

## Phase 3: Document Synthesis

### Launch Synthesis Agents

Once research is complete, launch **parallel synthesis agents** to produce documents:

```yaml
synthesis_agents:
  - name: "business_plan"
    prompt: |
      Create a comprehensive business plan for {concept} based on research:
      {summarized_findings}

      Include: Executive Summary, Problem/Solution, Market Opportunity,
      Product Architecture, GTM Strategy, Unit Economics, Regulatory Strategy,
      Competitive Positioning, Team Requirements, Funding & Milestones
    output: "docs/{concept}-business-plan.md"

  - name: "technical_architecture"
    prompt: |
      Create technical architecture document for {concept} based on research:
      {technical_findings}

      Include: System Overview, Data Integration, Core Engine Components,
      API Specifications, Security/Compliance, Infrastructure, Migration Path
    output: "docs/specs/{concept}-technical-architecture.md"

  - name: "regulatory_strategy"
    prompt: |
      Create regulatory strategy document for {concept} based on research:
      {regulatory_findings}

      Include: Landscape Overview, Structure Options, Recommended Approach,
      Compliance Requirements, Risk Mitigation, Timeline
    output: "docs/{concept}-regulatory-strategy.md"

  - name: "gtm_playbook"
    prompt: |
      Create go-to-market playbook for {concept} based on research:
      {market_findings}

      Include: ICP, Value Props, Sales Motion, Channel Strategy,
      Pricing, Launch Sequence, Success Metrics, Roadmap
    output: "docs/{concept}-gtm-playbook.md"

  - name: "product_specs"
    prompt: |
      Create detailed product specifications for {concept} based on research:
      {product_findings}

      Include: Feature specs, user flows, data schemas, integration points
    output: "docs/specs/{concept}-product-specs.md"
```

---

## Phase 4: Master Plan Assembly

### Create Implementation Plan

After synthesis docs are complete, create master implementation plan that:

1. **References other docs with line numbers** (not duplicate content)
2. **Defines parallel workstreams** for execution
3. **Establishes validation gates** between phases
4. **Maps dependencies** between tasks

### Master Plan Template

```markdown
# {Concept} Master Implementation Plan

## Document Index
| Doc | Path | Lines | Key Sections |
|-----|------|-------|--------------|
| Business Plan | docs/{concept}-business-plan.md | XXX | Section:Line |
| Technical Spec | docs/specs/{concept}-technical-architecture.md | XXX | Section:Line |
...

## Phase 0: Foundation (Weeks 1-12)

### Parallel Workstreams
- Workstream A: {domain_1}
- Workstream B: {domain_2}
- Workstream C: {domain_3}
- Workstream D: {domain_4}

### Validation Gate
```yaml
gate_0:
  required:
    - criterion_1: threshold
    - criterion_2: threshold
  blocking: true
```

## Phase 1: Pilot (Weeks 13-26)
...

## Testing & Validation Framework
| Type | Coverage | Frequency |
|------|----------|-----------|
| Unit | XX% | Per commit |
| Integration | Adapters | Daily |
| E2E | Scenarios | Weekly |
```

---

## Execution Commands

### Quick Start (Single Command)

```
/deep-research {concept_description}
```

### Step-by-Step

```
# Phase 1: Scope research
/research-scope {concept}

# Phase 2: Execute research batches
/research-batch-1 {concept}
/research-batch-2 {concept}

# Phase 3: Synthesize documents
/synthesize-docs {concept}

# Phase 4: Create master plan
/create-master-plan {concept}
```

---

## Agent Configuration

### Research Agents

```yaml
research_agent:
  type: web-researcher
  run_in_background: true
  parallel: true  # Launch multiple simultaneously

  prompt_template: |
    Research {topic} for {concept}. Focus on:
    {focus_areas}

    Return structured findings with:
    - Summary (2-3 sentences)
    - Key Findings (bullet points)
    - Data Points (specific numbers/examples)
    - Sources (URLs)
```

### Synthesis Agents

```yaml
synthesis_agent:
  type: general-purpose
  run_in_background: true
  parallel: true

  prompt_template: |
    Create {document_type} for {concept} based on this research:
    {research_summary}

    Structure:
    {document_structure}

    Output as markdown ready to save.
```

---

## Best Practices

### Parallelization

- Launch **all independent research agents simultaneously** in batch 1
- Wait for batch 1 completion before batch 2 (batch 2 may depend on findings)
- Launch **all synthesis agents simultaneously** (they're independent)
- Master plan waits for all synthesis docs

### Synthesis Quality

- **Summarize findings inline** as each research agent completes
- **Identify gaps** that need additional research
- **Cross-reference** findings between agents for consistency

### Document Linking

- Use **line number references** instead of duplicating content
- Create **document index** at top of master plan
- Use **consistent section naming** across docs

### Validation Gates

- Define **quantitative criteria** (can be auto-checked)
- Define **qualitative criteria** (require human review)
- Specify **blocking vs non-blocking** issues
- Identify **escalation path** for blockers

---

## Example Invocation

```
User: "Please continue this research I was doing with ChatGPT.
       Launch multiple subagent researchers.

       [Paste of prior conversation about DeInsure concept]"
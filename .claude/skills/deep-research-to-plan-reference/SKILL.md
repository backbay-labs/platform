---
name: deep-research-to-plan-reference
description: Quick reference for the deep research workflow
---

# Deep Research to Plan - Quick Reference

## The Pattern (What We Just Did)

```
INPUT                    PHASE 1                 PHASE 2                 PHASE 3                 PHASE 4
─────────────────────────────────────────────────────────────────────────────────────────────────────────────
                         FOUNDATIONAL            IMPLEMENTATION          DOCUMENT                MASTER
User provides            RESEARCH                RESEARCH                SYNTHESIS               PLAN
concept/context    →     (4-6 parallel)    →     (4-6 parallel)    →     (4-6 parallel)    →     (1 doc)
                         │                       │                       │                       │
                         ├─ Market landscape     ├─ Target customers     ├─ Business plan        ├─ References
                         ├─ Regulatory           ├─ Competitors          ├─ Tech architecture    ├─ Workstreams
                         ├─ Technical standards  ├─ Pricing models       ├─ Regulatory strategy  ├─ Gates
                         ├─ Precedents/cases     ├─ GTM patterns         ├─ GTM playbook         ├─ Testing
                         └─ [domain-specific]    └─ [domain-specific]    └─ Product specs        └─ Timeline
                                │                       │                       │
                                ▼                       ▼                       ▼
                         Synthesize inline       Synthesize inline       Save to docs/
                         as results arrive       as results arrive
```

## Exact Prompts Used

### Phase 1: Foundational Research (6 agents)

```python
batch_1 = [
    ("DeFi insurance protocols", """
        Research decentralized insurance protocols. Focus on:
        1. What worked/failed (Nexus Mutual, Cover Protocol)
        2. Pool mechanics (capital, premiums, claims)
        3. Governance and dispute resolution
        4. Lessons for healthcare application
    """),

    ("Parametric insurance models", """
        Research parametric/index-based insurance. Focus on:
        1. How automatic triggers work
        2. Oracle design for verification
        3. Basis risk management
        4. Healthcare applications
    """),

    ("Healthcare warranties and guarantees", """
        Research existing healthcare warranty models. Focus on:
        1. Geisinger ProvenCare and similar
        2. Warranty vs insurance legal distinction
        3. Bundled payment guarantees
        4. Pharma outcomes-based contracts
    """),

    ("Insurance regulatory pathways", """
        Research regulatory paths for insurance-like products. Focus on:
        1. Warranty vs insurance distinction
        2. Fronting carriers, captives, RRGs, MGAs
        3. ERISA preemption for employer plans
        4. State sandbox programs
    """),

    ("Insurance capital pool mechanics", """
        Research how insurance capital pools work. Focus on:
        1. Lloyd's syndicates, ILS
        2. Actuarial fundamentals
        3. Tranching and risk segmentation
        4. Pool performance metrics
    """),

    ("Healthcare marketplace exchanges", """
        Research healthcare marketplace patterns. Focus on:
        1. ACA and private exchanges
        2. Enrollment and binding mechanics
        3. EDI standards and claims integration
        4. UX patterns for plan selection
    """),
]
```

### Phase 2: Implementation Research (6 agents)

```python
batch_2 = [
    ("Self-funded employer market", """
        Research self-funded employers as target market. Focus on:
        1. Market size and decision makers
        2. Pain points and adoption thresholds
        3. Stop-loss market and TPAs
        4. Direct contracting examples (Walmart, Boeing)
    """),

    ("Healthcare data/claims flow", """
        Research healthcare data infrastructure. Focus on:
        1. EDI 837/835/270/271 transaction flows
        2. FHIR APIs and 2027 CMS mandates
        3. Clearinghouse integration
        4. What data can trigger settlements
    """),

    ("Healthcare coverage competitors", """
        Research competitive landscape. Focus on:
        1. Bundled payment companies (Carrum, Lantern)
        2. Value-based care platforms (Aledade, Cityblock)
        3. Failed experiments (Haven) and lessons
        4. Differentiation opportunities
    """),

    ("Coverage pricing without data", """
        Research pricing methodologies. Focus on:
        1. Actuarial methods for new products
        2. Published healthcare cost data
        3. Credibility theory and dynamic pricing
        4. Bundled payment pricing models
    """),

    ("Smart contract insurance patterns", """
        Research technical architecture patterns. Focus on:
        1. DeFi insurance contract patterns
        2. Oracle integration for healthcare
        3. Pool mechanics and settlement logic
        4. Privacy considerations (ZK, encryption)
    """),

    ("Two-sided marketplace bootstrap", """
        Research marketplace launch strategies. Focus on:
        1. Cold start solutions
        2. Supply vs demand first
        3. Insurance marketplace examples
        4. B2B2C vs B2C trade-offs
    """),
]
```

### Phase 3: Document Synthesis (5 agents)

```python
synthesis = [
    ("Business plan", """
        Create comprehensive business plan. Include:
        1. Executive Summary
        2. Problem & Solution
        3. Market Opportunity (TAM/SAM/SOM)
        4. Product Architecture
        5. Go-to-Market Strategy
        6. Business Model & Unit Economics
        7. Regulatory Strategy
        8. Competitive Positioning
        9. Team Requirements
        10. Funding & Milestones
    """),

    ("Technical architecture", """
        Create technical architecture doc. Include:
        1. System Overview & Data Flow
        2. Data Integration Layer (EDI + FHIR)
        3. Core Engine (Receipts, Settlement)
        4. Capital Pool Architecture
        5. API Specifications
        6. Security & HIPAA Compliance
        7. Infrastructure Requirements
        8. Migration Path
    """),

    ("Regulatory strategy", """
        Create regulatory strategy doc. Include:
        1. Landscape Overview
        2. Structure Options Analysis
        3. Recommended Structure
        4. ERISA Strategy
        5. State-by-State Considerations
        6. Compliance Requirements
        7. Risk Mitigation
        8. Timeline & Milestones
    """),

    ("GTM playbook", """
        Create go-to-market playbook. Include:
        1. Market Segmentation & ICP
        2. Value Proposition by Stakeholder
        3. First Wedge Strategy
        4. Sales Motion
        5. Channel Strategy
        6. Pricing Strategy
        7. Launch Sequence
        8. Success Metrics
        9. 18-Month Roadmap
    """),

    ("Product/coverage specs", """
        Create detailed product specs. Include:
        For each coverage module:
        - Target use case
        - Coverage terms & exclusions
        - Trigger definition (exact receipts)
        - Payout structure
        - Settlement mode & timeline
        - Premium calculation formula
        - Risk parameters
        - Sample pricing tiers
    """),
]
```

### Phase 4: Master Plan Assembly

```python
master_plan_structure = """
# {Concept} Master Implementation Plan

## Document Index
| Doc | Path | Lines | Key Sections |
|-----|------|-------|--------------|
(List all synthesis docs with line numbers for key sections)

## Phase 0: Foundation (Weeks 1-12)
### Parallel Workstreams
(4 workstreams running simultaneously)

### Validation Gate
(Criteria that must pass before Phase 1)

## Phase 1: Pilot (Weeks 13-26)
### Parallel Workstreams
### Validation Gate

## Phase 2: Scale (Weeks 27-52)
### Parallel Workstreams
### Validation Gate

## Phase 3: Expansion (Weeks 53-78)

## Testing & Validation Framework
(Unit, integration, E2E requirements)

## Cross-Reference Index
(Topic → Doc:LineNumber mappings)
"""
```

## Key Principles

### 1. Maximize Parallelism

```python
# GOOD: Launch all independent agents at once
results = await asyncio.gather(
    research_agent_1(),
    research_agent_2(),
    research_agent_3(),
    research_agent_4(),
)

# BAD: Sequential execution
result_1 = await research_agent_1()
result_2 = await research_agent_2()
```

### 2. Synthesize Inline

As each agent completes, immediately extract:
- Key findings (bullet points)
- Specific data points (numbers, examples)
- Implications for the concept

Don't wait for all agents - synthesize as they arrive.

### 3. Reference, Don't Duplicate

Master plan should link to docs, not copy content:

```markdown
# GOOD
See `docs/regulatory-strategy.md:54-110` for warranty vs insurance analysis

# BAD
[Copy of 50 lines from regulatory strategy doc]
```

### 4. Define Parallel Workstreams

Implementation should have 3-5 parallel tracks:
- Each track is **independent** (can progress without others)
- Each track has **clear deliverables**
- Tracks **converge at gates** for validation

### 5. Gate Before Proceeding

Each phase ends with validation:
```yaml
gate:
  required:
    - quantitative_metric: ">= threshold"
    - qualitative_check: "approved"
  blocking: true
  escalation: "role"
```

## Adapting to Other Domains

Replace domain-specific research topics:

| For Healthcare/Insurance | For SaaS Product | For Hardware Product |
|-------------------------|------------------|---------------------|
| Regulatory pathways | API/integration landscape | Manufacturing partners |
| Claims data flow | Data pipeline patterns | Supply chain logistics |
| Stop-loss/reinsurance | Pricing models (PLG, enterprise) | BOM and margin structure |
| Provider networks | Distribution channels | Retail/distribution |
| HIPAA compliance | SOC2/GDPR compliance | Safety certifications |

## Files Created

```
.claude/skills/
├── deep-research-to-plan.md           # Full workflow spec
└── deep-research-to-plan-reference.md # This quick reference

docs/
├── {concept}-business-plan.md
├── {concept}-regulatory-strategy.md
├── {concept}-gtm-playbook.md
├── {concept}-master-implementation-plan.md
└── specs/
    ├── {concept}-technical-architecture.md
    └── {concept}-product-specs.md
```

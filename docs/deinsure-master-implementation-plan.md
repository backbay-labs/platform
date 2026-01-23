# DeInsure Master Implementation Plan

> **Purpose**: Orchestrate parallel workstreams to build DeInsure MVP in 18 months
> **Execution Model**: Subagent parallel work with validation gates
> **Last Updated**: 2025-01-22

---

## Document Index

| Doc | Path | Lines | Key Sections |
|-----|------|-------|--------------|
| **Business Plan** | `docs/deinsure-business-plan.md` | 857 | Product Architecture (:200), GTM (:322), Unit Economics (:414) |
| **Regulatory Strategy** | `docs/deinsure-regulatory-strategy.md` | 473 | Structure Options (:54), ERISA Path (:178), Timeline (:370) |
| **Technical Architecture** | `docs/specs/deinsure-technical-architecture.md` | 1733 | Data Integration (:92), Receipts Engine (:307), Settlement (:820) |
| **Coverage Modules** | `docs/specs/deinsure-coverage-modules-v1.md` | 839 | RP-30 (:16), SCW-90 (:148), NSC-OOP (:302), OG-RP (:447), PFC-14 (:603) |

---

## Phase 0: Foundation (Weeks 1-12)

### Parallel Workstreams

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PHASE 0: FOUNDATION                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  WORKSTREAM A          WORKSTREAM B          WORKSTREAM C          WORKSTREAM D
│  Legal/Regulatory      Technical Core        Product/Design        Partnerships
│  ─────────────────    ─────────────────    ─────────────────    ─────────────────
│  │                    │                    │                    │
│  ├─ Legal entity      ├─ EDI integration   ├─ Module specs      ├─ Clinic outreach
│  │  formation         │  layer             │  validation        │  (10 targets)
│  │                    │                    │                    │
│  ├─ Warranty vs       ├─ FHIR adapter      ├─ UI/UX for         ├─ Broker intro
│  │  insurance memo    │  scaffolding       │  clinic portal     │  meetings (5)
│  │                    │                    │                    │
│  ├─ ERISA counsel     ├─ Receipt schema    ├─ Employer          ├─ TPA relationship
│  │  engagement        │  + storage         │  dashboard mock    │  scoping
│  │                    │                    │                    │
│  └─ State analysis    └─ Pool mechanics    └─ Pricing engine    └─ Stop-loss intro
│     (top 10 states)      prototype            prototype            meetings
│                                                                             │
│  ──────────────────────────────────────────────────────────────────────────│
│  GATE 0: Foundation Review (Week 12)                                        │
│  - [ ] Legal memo approved by counsel                                       │
│  - [ ] EDI 270/271 integration tested                                       │
│  - [ ] 2+ module specs signed off by clinical advisor                       │
│  - [ ] 3+ clinic LOIs signed                                                │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Workstream A: Legal/Regulatory

**Objective**: Establish compliant structure for warranty platform

**Reference**: `docs/deinsure-regulatory-strategy.md:54-177` (Structure Options)

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| Form Delaware LLC | Legal | Certificate of formation | Filed with state |
| Warranty vs insurance memo | External counsel | Legal opinion letter | Counsel sign-off |
| ERISA strategy brief | Benefits counsel | 10-page strategy doc | Review by employment lawyer |
| State-by-state matrix | Paralegal | Spreadsheet: 50 states | Spot-check 5 states |
| Utah sandbox application | Legal | Draft application | Ready to file |

**Validation Gate**:
```yaml
gate_0_legal:
  required:
    - legal_entity_formed: true
    - warranty_memo_signed: true
    - erisa_brief_complete: true
  blocking: true
  escalation: CEO
```

### Workstream B: Technical Core

**Objective**: Build data integration and receipts infrastructure

**Reference**: `docs/specs/deinsure-technical-architecture.md:92-456` (Data Integration + Receipts)

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| EDI 270/271 adapter | Backend eng | Working eligibility check | 100 test transactions |
| EDI 837 parser | Backend eng | Claims ingestion pipeline | Parse 1000 sample claims |
| Receipt schema v1 | Architect | TypeScript types + DB schema | Schema review |
| Receipt storage (Merkle) | Backend eng | Append-only receipt store | Integrity test |
| Pool mechanics prototype | Backend eng | Capital deposit/withdraw | Unit tests passing |

**Validation Gate**:
```yaml
gate_0_technical:
  required:
    - eligibility_check_latency_p99: < 5s
    - claims_parser_accuracy: > 99%
    - receipt_integrity_test: pass
    - pool_deposit_withdraw_test: pass
  blocking: true
  escalation: CTO
```

### Workstream C: Product/Design

**Objective**: Define and validate coverage modules with stakeholders

**Reference**: `docs/specs/deinsure-coverage-modules-v1.md:16-738` (All 5 Modules)

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| Module spec review | Product | Annotated specs with feedback | Clinical advisor sign-off |
| Pricing model validation | Actuary | Spreadsheet with sensitivity | Backtested on sample data |
| Clinic portal wireframes | Design | Figma mockups | 3 clinic interviews |
| Employer dashboard wireframes | Design | Figma mockups | 2 employer interviews |
| Pricing engine prototype | Product eng | Calculator with 3 modules | Matches manual calc |

**Validation Gate**:
```yaml
gate_0_product:
  required:
    - clinical_advisor_signoff: 2+ modules
    - pricing_model_reviewed: true
    - wireframes_validated: 3+ interviews
  blocking: true
  escalation: CPO
```

### Workstream D: Partnerships

**Objective**: Secure initial supply (clinics) and channel (brokers)

**Reference**: `docs/deinsure-business-plan.md:322-413` (GTM Strategy)

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| Clinic target list | BD | 50 clinics in 3 MSAs | Ranked by fit score |
| Clinic outreach | BD | 10 intro meetings | Meeting notes |
| Clinic LOIs | BD | 3+ signed LOIs | Legal review |
| Broker target list | BD | 20 regional brokers | Ranked by employer count |
| Broker intro meetings | BD | 5 meetings | Meeting notes |
| TPA relationship scoping | BD | 2 TPA conversations | Requirements doc |

**Validation Gate**:
```yaml
gate_0_partnerships:
  required:
    - clinic_lois_signed: >= 3
    - broker_meetings_held: >= 5
    - tpa_requirements_documented: true
  blocking: true
  escalation: CEO
```

---

## Phase 1: Pilot (Weeks 13-26)

### Parallel Workstreams

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PHASE 1: PILOT                                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  WORKSTREAM A          WORKSTREAM B          WORKSTREAM C          WORKSTREAM D
│  Compliance            Platform Build        Module Launch         Sales
│  ─────────────────    ─────────────────    ─────────────────    ─────────────────
│  │                    │                    │                    │
│  ├─ Clinic warranty   ├─ Settlement        ├─ PFC-14 live       ├─ Employer
│  │  contract template │  engine v1         │  (simplest)        │  pilot close
│  │                    │                    │                    │
│  ├─ Employer MSA      ├─ Clinic portal     ├─ NSC-OOP live      ├─ Broker
│  │  template          │  v1                │  (auto-settle)     │  partner sign
│  │                    │                    │                    │
│  ├─ HIPAA BAA         ├─ Employer          ├─ RP-30 beta        ├─ Claims data
│  │  execution         │  dashboard v1      │  (hybrid)          │  ingestion
│  │                    │                    │                    │
│  └─ Audit trail       └─ Capital pool      └─ Module            └─ First warranty
│     implementation       v1 (manual)          monitoring            issued
│                                                                             │
│  ──────────────────────────────────────────────────────────────────────────│
│  GATE 1: Pilot Validation (Week 26)                                         │
│  - [ ] 500+ warranty-covered procedures                                     │
│  - [ ] 10%+ documented savings                                              │
│  - [ ] 5 employer pilots active                                             │
│  - [ ] 0 compliance incidents                                               │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Workstream A: Compliance

**Reference**: `docs/deinsure-regulatory-strategy.md:281-339` (Compliance Requirements)

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| Clinic warranty contract | Legal | Template contract | Counsel approval |
| Employer MSA | Legal | Master services agreement | Counsel approval |
| HIPAA BAA | Legal | Business associate agreement | Compliance review |
| Audit trail system | Eng | Immutable event log | HIPAA audit checklist |
| Privacy impact assessment | Compliance | PIA document | DPO sign-off |

### Workstream B: Platform Build

**Reference**: `docs/specs/deinsure-technical-architecture.md:820-977` (Settlement Logic)

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| Settlement engine v1 | Backend | State machine implementation | Integration tests |
| Clinic portal v1 | Frontend | React app with auth | Usability test (3 clinics) |
| Employer dashboard v1 | Frontend | React app with metrics | Usability test (2 employers) |
| Capital pool v1 | Backend | Manual deposit/withdraw | Reconciliation test |
| Monitoring + alerting | DevOps | Grafana dashboards | Alert test |

### Workstream C: Module Launch

**Reference**: `docs/specs/deinsure-coverage-modules-v1.md:773-792` (Implementation Roadmap)

| Module | Week | Settlement Mode | Validation |
|--------|------|-----------------|------------|
| PFC-14 | 14-16 | Auto | 50 test claims processed |
| NSC-OOP | 17-19 | Auto | 25 test episodes tracked |
| RP-30 | 20-24 | Hybrid | 10 readmission triggers reviewed |

### Workstream D: Sales

**Reference**: `docs/deinsure-business-plan.md:322-413` (GTM Strategy)

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| Employer pilot pipeline | Sales | 15 qualified opportunities | CRM tracking |
| Employer pilot close | Sales | 5 signed pilot agreements | Contract execution |
| Broker partner agreement | BD | 3 certified partners | Partner portal access |
| Claims data ingestion | Ops | 12mo historical data per pilot | Data quality check |
| First warranty issued | Ops | Live warranty on production | End-to-end test |

---

## Phase 2: Scale (Weeks 27-52)

### Parallel Workstreams

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PHASE 2: SCALE                                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                             │
│  WORKSTREAM A          WORKSTREAM B          WORKSTREAM C          WORKSTREAM D
│  Automation            Platform Scale        Module Expansion      Growth
│  ─────────────────    ─────────────────    ─────────────────    ─────────────────
│  │                    │                    │                    │
│  ├─ Auto-adjudication ├─ Multi-tenant      ├─ SCW-90 launch     ├─ 50 clinics
│  │  engine            │  architecture      │  (complex)         │  onboarded
│  │                    │                    │                    │
│  ├─ ML trigger        ├─ API gateway       ├─ OG-RP launch      ├─ 25 employers
│  │  detection         │  + rate limiting   │  (outcomes)        │  converted
│  │                    │                    │                    │
│  ├─ Dynamic pricing   ├─ Capital pool      ├─ Bundle pricing    ├─ Broker scale
│  │  engine            │  automation        │  (discounts)       │  (20 partners)
│  │                    │                    │                    │
│  └─ FHIR integration  └─ Disaster          └─ Custom modules    └─ Series A
│     (2027 prep)          recovery             capability            close
│                                                                             │
│  ──────────────────────────────────────────────────────────────────────────│
│  GATE 2: Scale Validation (Week 52)                                         │
│  - [ ] $3M ARR                                                              │
│  - [ ] 75K covered lives                                                    │
│  - [ ] 15%+ average savings                                                 │
│  - [ ] NPS > 50 (employers)                                                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Phase 3: Expansion (Weeks 53-78)

### Focus Areas

| Area | Target | Reference |
|------|--------|-----------|
| Geographic expansion | 25 MSAs | `docs/deinsure-business-plan.md:322` |
| Clinic network | 200 clinics | `docs/deinsure-business-plan.md:322` |
| Employer customers | 100 employers | `docs/deinsure-business-plan.md:322` |
| Covered lives | 300K | `docs/deinsure-business-plan.md:322` |
| ARR | $15M | `docs/deinsure-business-plan.md:414` |

---

## Testing & Validation Framework

### Unit Testing Requirements

| Component | Coverage Target | Framework |
|-----------|-----------------|-----------|
| Settlement engine | 95% | pytest |
| Pricing engine | 90% | pytest |
| Receipt parser | 95% | pytest |
| API endpoints | 85% | pytest + httpx |
| React components | 80% | vitest + testing-library |

### Integration Testing

| Integration | Test Type | Frequency |
|-------------|-----------|-----------|
| EDI 270/271 (eligibility) | Mock + live sandbox | Daily CI |
| EDI 837 (claims) | Sample claim corpus | Daily CI |
| EDI 835 (remittance) | Historical data replay | Weekly |
| FHIR APIs | Mock server | Daily CI |
| Capital pool | Deposit/withdraw cycles | Daily CI |

### End-to-End Testing

| Scenario | Steps | Validation |
|----------|-------|------------|
| PFC-14 claim | Procedure → Follow-up → Trigger → Payout | Payout within 5 days |
| NSC-OOP breach | Charges → OOP tracking → Cap breach → Payout | Auto-payout within 72hrs |
| RP-30 readmission | Discharge → Readmit → Review → Payout | Payout within 7 days |

### Validation Gates

```yaml
# Gate criteria for each phase

gate_0_foundation:
  week: 12
  criteria:
    legal_entity_formed: required
    warranty_memo_approved: required
    edi_integration_tested: required
    clinic_lois: ">= 3"
    broker_meetings: ">= 5"
  blocking_issues:
    - legal_uncertainty
    - technical_blocker
    - no_clinic_interest

gate_1_pilot:
  week: 26
  criteria:
    warranties_issued: ">= 500"
    savings_documented: ">= 10%"
    employer_pilots: ">= 5"
    compliance_incidents: "== 0"
    settlement_sla_met: ">= 95%"
  blocking_issues:
    - compliance_violation
    - settlement_failure
    - negative_employer_feedback

gate_2_scale:
  week: 52
  criteria:
    arr: ">= $3M"
    covered_lives: ">= 75K"
    average_savings: ">= 15%"
    employer_nps: ">= 50"
    clinic_nps: ">= 45"
  blocking_issues:
    - unit_economics_negative
    - regulatory_challenge
    - churn_rate_high

gate_3_expansion:
  week: 78
  criteria:
    arr: ">= $15M"
    covered_lives: ">= 300K"
    clinics: ">= 200"
    employers: ">= 100"
    gross_margin: ">= 55%"
```

---

## Subagent Execution Model

### Parallel Work Dispatch

When implementing any phase, dispatch parallel subagents for independent workstreams:

```python
# Example: Phase 0 parallel dispatch
parallel_tasks = [
    Task(
        name="legal_entity_formation",
        workstream="A",
        dependencies=[],
        owner="legal_agent",
        deliverable="Delaware LLC certificate"
    ),
    Task(
        name="edi_integration",
        workstream="B",
        dependencies=[],
        owner="backend_agent",
        deliverable="270/271 adapter"
    ),
    Task(
        name="module_spec_review",
        workstream="C",
        dependencies=[],
        owner="product_agent",
        deliverable="Annotated specs"
    ),
    Task(
        name="clinic_outreach",
        workstream="D",
        dependencies=[],
        owner="bd_agent",
        deliverable="10 meeting notes"
    )
]

# Dispatch all 4 in parallel
results = await asyncio.gather(*[execute(t) for t in parallel_tasks])
```

### Sequential Dependencies

Some tasks require prior completion:

```
Workstream B (Technical):
  edi_integration → receipt_schema → settlement_engine
                                   ↘
                                    pool_mechanics

Workstream C (Product):
  module_spec_review → pricing_model → pricing_engine_prototype
                     ↘
                      wireframes → portal_mvp
```

### Gate Review Process

1. **Auto-check**: CI/CD validates quantitative criteria
2. **Manual review**: Leads validate qualitative criteria
3. **Escalation**: Blocking issues escalate to exec sponsor
4. **Proceed/Iterate**: Gate pass → next phase; Gate fail → remediation sprint

---

## Risk Register

| Risk | Probability | Impact | Mitigation | Reference |
|------|-------------|--------|------------|-----------|
| Regulatory challenge | Medium | High | Dual-track structure, sandbox | `regulatory-strategy.md:249` |
| Clinic adoption slow | Medium | High | Incentive structure, case studies | `business-plan.md:322` |
| Settlement accuracy | Low | Critical | Clinical review, ML validation | `technical-architecture.md:820` |
| Capital pool shortfall | Low | High | Conservative reserves, reinsurance | `technical-architecture.md:664` |
| Data integration failures | Medium | Medium | Multiple clearinghouse adapters | `technical-architecture.md:92` |

---

## Success Metrics Summary

| Phase | Timeline | Key Metrics |
|-------|----------|-------------|
| 0: Foundation | Weeks 1-12 | 3 clinic LOIs, 5 broker meetings, EDI tested |
| 1: Pilot | Weeks 13-26 | 500 warranties, 10% savings, 5 employers |
| 2: Scale | Weeks 27-52 | $3M ARR, 75K lives, 15% savings |
| 3: Expansion | Weeks 53-78 | $15M ARR, 300K lives, 200 clinics |

---

## Appendix: Document Cross-Reference

### By Topic

| Topic | Primary Doc | Line Numbers |
|-------|-------------|--------------|
| Warranty vs insurance | regulatory-strategy.md | :54-110 |
| ERISA preemption | regulatory-strategy.md | :178-219 |
| Product architecture | business-plan.md | :200-321 |
| Unit economics | business-plan.md | :414-533 |
| EDI integration | technical-architecture.md | :92-306 |
| Settlement logic | technical-architecture.md | :820-977 |
| Capital pools | technical-architecture.md | :664-819 |
| Module: RP-30 | coverage-modules-v1.md | :16-147 |
| Module: SCW-90 | coverage-modules-v1.md | :148-301 |
| Module: NSC-OOP | coverage-modules-v1.md | :302-446 |
| Module: OG-RP | coverage-modules-v1.md | :447-602 |
| Module: PFC-14 | coverage-modules-v1.md | :603-738 |

---

*Document Version: 1.0*
*Created: 2025-01-22*
*Next Review: Upon Phase 0 Gate completion*

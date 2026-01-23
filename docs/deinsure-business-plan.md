# DeInsure Business Plan

**A Coverage Exchange for Deployable Healthcare Systems**

*Draft v1.0 | January 2026*

---

## Table of Contents

1. [Executive Summary](#1-executive-summary)
2. [Problem & Solution](#2-problem--solution)
3. [Market Opportunity](#3-market-opportunity)
4. [Product Architecture](#4-product-architecture)
5. [Go-to-Market Strategy](#5-go-to-market-strategy)
6. [Business Model & Unit Economics](#6-business-model--unit-economics)
7. [Regulatory Strategy](#7-regulatory-strategy)
8. [Competitive Positioning](#8-competitive-positioning)
9. [Team Requirements](#9-team-requirements)
10. [Funding & Milestones](#10-funding--milestones)

---

## 1. Executive Summary

### The Opportunity

Healthcare is the only major industry where providers bear no financial accountability for outcomes. A surgeon can perform a procedure, collect payment, and face no consequences if complications arise days later. The patient pays again. The employer pays again. The system absorbs billions in preventable costs.

**DeInsure changes this.**

We are building the infrastructure that enables any clinic to offer warranties on their care programs, backed by transparent capital pools, with settlement triggered by verifiable care receipts. We call it a "coverage exchange for deployable healthcare systems."

### Why Now

Three forces are converging to make this possible:

1. **Self-funded employer desperation**: 67% of covered workers are in self-funded plans. 84% of employers cite rising costs as their biggest challenge. They will switch for 10-15% savings.

2. **Data infrastructure maturity**: 30B+ EDI transactions annually, 94% electronic eligibility verification, and the 2027 CMS mandate for FHIR APIs create the settlement infrastructure we need.

3. **Regulatory clarity**: The warranty vs. insurance distinction is well-established. Clinics warranting their own work is a warranty, not insurance. ERISA preemption means self-funded employer plans bypass state insurance regulation entirely.

### The Business

DeInsure operates as a three-sided marketplace:

- **Clinics** create warranty-backed care programs
- **Capital providers** underwrite risk pools
- **Employers/TPAs** purchase coverage for their populations

We capture 15-25% of the warranty premium as platform fees, targeting $50M ARR within 5 years.

### The Ask

We are raising a $4M seed round to build the core platform, secure regulatory positioning in Utah's sandbox, and launch with 3-5 clinic partners in orthopedic surgery—a vertical with proven warranty economics.

---

## 2. Problem & Solution

### The Problem: Healthcare's Accountability Vacuum

#### For Employers

Self-funded employers bear direct financial risk for their employees' healthcare costs. When care fails, they pay twice:

- **Initial procedure**: $30,000 knee replacement
- **Complication/readmission**: $15,200 average readmission cost
- **Lost productivity**: Unmeasured but substantial

With 84% of employers citing rising costs as their primary challenge, and the average self-funded employer spending $14,000+ per employee annually, the pain is acute and growing.

#### For Clinics

High-quality clinics have no way to differentiate themselves financially. A surgeon with a 2% complication rate competes on the same terms as one with a 12% complication rate. Quality is invisible to purchasers.

Result: Race to the bottom on price, not outcomes.

#### For Patients

Patients cannot evaluate quality before receiving care. When complications occur, they face:

- Additional procedures and recovery time
- Out-of-pocket costs (deductibles, coinsurance)
- Lost wages and quality of life

### The Solution: Warranty-Backed Care Programs

DeInsure enables clinics to attach financial warranties to their care programs. If specified adverse events occur within the warranty period, the warranty pays out—covering the cost of remediation, not the patient or employer.

**How it works:**

```
┌─────────────────────────────────────────────────────────────────┐
│                         DEINSURE PLATFORM                       │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   CLINIC                    CAPITAL POOL           EMPLOYER     │
│   ┌─────────┐               ┌─────────┐           ┌─────────┐  │
│   │ Creates │──Warranty────▶│ Backs   │◀─Premium──│ Purchases│  │
│   │ Program │   Terms       │ Risk    │           │ Coverage │  │
│   └─────────┘               └────┬────┘           └─────────┘  │
│                                  │                              │
│                                  ▼                              │
│                          ┌─────────────┐                        │
│                          │  SETTLEMENT │                        │
│                          │   ENGINE    │                        │
│                          └──────┬──────┘                        │
│                                 │                               │
│   ┌─────────────────────────────┼───────────────────────────┐  │
│   │           VERIFIABLE CARE RECEIPTS                       │  │
│   │  • Eligibility verification (1-20 sec)                   │  │
│   │  • Claims adjudication data                              │  │
│   │  • Pharmacy fills (real-time)                            │  │
│   │  • FHIR clinical events (2027+)                          │  │
│   └─────────────────────────────────────────────────────────┘  │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

**Example: Total Knee Replacement Warranty**

| Component | Details |
|-----------|---------|
| Procedure | Total knee arthroplasty |
| Warranty Period | 90 days |
| Covered Events | Surgical site infection, readmission, revision surgery |
| Warranty Premium | $2,400 (8% of procedure cost) |
| Expected Payout | $1,200 (50% loss ratio target) |
| Clinic Commitment | Best-practice protocols, outcome tracking |

If the patient develops an infection requiring readmission, the warranty pays the $15,200 readmission cost. The employer's total exposure is capped at the original procedure cost plus warranty premium.

### Value Proposition by Stakeholder

| Stakeholder | Current State | With DeInsure |
|-------------|---------------|---------------|
| **Employer** | Pays for failures twice, no visibility into quality | Capped downside, quality signal via warranty availability |
| **Clinic** | Competes on price, quality invisible | Premium pricing for warranted care, quality differentiation |
| **Capital Provider** | No access to healthcare warranty market | New asset class with quantifiable risk profiles |
| **Patient** | Bears complication costs, no recourse | Protected from financial impact of care failures |

---

## 3. Market Opportunity

### Primary Market: Self-Funded Employers

The self-funded employer market represents our primary beachhead:

| Metric | Value |
|--------|-------|
| Covered workers in self-funded plans | 67% of all covered workers |
| Number of self-funded employers | 35,000+ |
| Annual healthcare spend | $800B+ |
| Health Trust of America alone | $27B annual spend |
| Cost as primary employer concern | 84% cite as biggest challenge |

**Why self-funded employers are ideal customers:**

1. **Direct financial exposure**: They pay claims directly, so warranty savings hit their bottom line immediately
2. **Decision-making authority**: Single buyer can implement for entire population
3. **ERISA preemption**: Bypass state insurance regulation entirely
4. **Desperate for solutions**: 10-15% savings threshold makes adoption likely

### Addressable Market Sizing

**Total Addressable Market (TAM): $120B+**

The stop-loss insurance market alone is projected to grow from $26.9B (2024) to $113B by 2034. Procedure-level warranties represent a complementary but distinct market opportunity.

**Serviceable Addressable Market (SAM): $15B**

Focusing on warranty-amenable procedures (orthopedic surgery, bariatric surgery, cardiac procedures, maternity care) within self-funded employer populations.

**Serviceable Obtainable Market (SOM): $500M by Year 5**

Capturing 3-5% of the warranty-amenable procedure market within self-funded employer networks, assuming:
- 50 clinic partners
- 200 employer customers
- Average $2.5M annual warranty premium per employer relationship

### Market Dynamics Favoring Entry

**Cost Pressure Intensifying**

Employer healthcare costs have grown 47% over the past decade, consistently outpacing inflation and wage growth. The pressure creates urgency for novel solutions.

**Quality Measurement Maturing**

CMS quality reporting, HEDIS measures, and commercial outcomes databases have created the data foundation for risk-based warranties. Clinics increasingly know their outcomes.

**Value-Based Care Exhaustion**

A decade of value-based care experiments has produced mixed results. Employers are ready for simpler, more direct accountability mechanisms.

---

## 4. Product Architecture

### Platform Components

```
┌─────────────────────────────────────────────────────────────────┐
│                      DEINSURE PLATFORM                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐ │
│  │   WARRANTY      │  │    CAPITAL      │  │   SETTLEMENT    │ │
│  │   STUDIO        │  │    ENGINE       │  │   ORACLE        │ │
│  ├─────────────────┤  ├─────────────────┤  ├─────────────────┤ │
│  │ • Program       │  │ • Pool          │  │ • EDI ingestion │ │
│  │   templates     │  │   formation     │  │ • FHIR adapters │ │
│  │ • Trigger       │  │ • Risk          │  │ • Trigger       │ │
│  │   definitions   │  │   allocation    │  │   detection     │ │
│  │ • Pricing       │  │ • Reserve       │  │ • Claim         │ │
│  │   models        │  │   management    │  │   adjudication  │ │
│  │ • Compliance    │  │ • Payout        │  │ • Dispute       │ │
│  │   checks        │  │   execution     │  │   resolution    │ │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘ │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                    DATA INFRASTRUCTURE                       ││
│  ├─────────────────────────────────────────────────────────────┤│
│  │  • 30B+ EDI transactions/year connectivity                  ││
│  │  • 94% electronic eligibility verification                  ││
│  │  • Real-time pharmacy fill data                             ││
│  │  • Claims adjudication feeds                                ││
│  │  • FHIR API integration (2027 CMS mandate ready)            ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
│  ┌─────────────────────────────────────────────────────────────┐│
│  │                    API LAYER                                 ││
│  ├─────────────────────────────────────────────────────────────┤│
│  │  • Clinic integration APIs                                  ││
│  │  • TPA/Employer portal APIs                                 ││
│  │  • Capital provider dashboards                              ││
│  │  • Regulatory reporting endpoints                           ││
│  └─────────────────────────────────────────────────────────────┘│
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### Core Product: Warranty Studio

The Warranty Studio enables clinics to create, price, and manage warranty programs:

**Program Builder**
- Pre-built templates for common procedures (knee replacement, hip replacement, bariatric surgery)
- Configurable trigger definitions (readmission, complication codes, revision procedures)
- Warranty period settings (30, 60, 90, 180 days)
- Geographic and demographic eligibility rules

**Pricing Engine**
- Historical outcomes data integration
- Risk factor modeling
- Premium calculation: `P(trigger) × E[payout] × risk_load × expense_load`
- Real-time rate adjustments based on portfolio performance

**Compliance Module**
- State-by-state warranty requirements
- ERISA compliance documentation
- Audit trail and reporting

### Core Product: Capital Engine

The Capital Engine manages risk pools and capital allocation:

**Pool Formation**
- Capital provider onboarding
- Investment term structures (1-year, 3-year, 5-year)
- Return target setting
- Risk appetite parameters

**Risk Allocation**
- Portfolio diversification across procedures, clinics, geographies
- Reinsurance placement for tail risk
- Reserve calculation and monitoring
- Capital adequacy requirements

**Payout Execution**
- Automated claim processing
- Multi-signature approval for large payouts
- Treasury management
- Investor reporting

### Core Product: Settlement Oracle

The Settlement Oracle is the system's source of truth for warranty triggers:

**Data Ingestion**
- EDI 270/271 (eligibility verification): 1-20 second response
- EDI 837/835 (claims submission/remittance): batch and real-time
- NCPDP (pharmacy transactions): real-time
- FHIR R4 (clinical data): positioning for 2027 mandate

**Trigger Detection**
- Rule-based trigger identification
- ICD-10/CPT code matching
- Temporal logic (within warranty period)
- Confidence scoring

**Adjudication**
- Automated adjudication for clear triggers
- Human review queue for edge cases
- Appeal process management
- Final determination recording

### Technical Architecture Principles

1. **Deterministic Settlement**: Every warranty trigger must be verifiable against immutable data sources. No subjective determinations.

2. **Real-Time Capability**: While batch processing is acceptable for initial launch, the architecture must support real-time settlement as data infrastructure matures.

3. **Regulatory Flexibility**: The platform must operate under multiple regulatory frameworks (warranty, insurance, captive) without architectural changes.

4. **Audit Trail**: Complete audit trail for all warranty issuance, modification, trigger detection, and payout decisions.

---

## 5. Go-to-Market Strategy

### Phase 1: Orthopedic Surgery Beachhead (Months 1-18)

**Why Orthopedics First**

| Factor | Orthopedic Advantage |
|--------|---------------------|
| Warranty precedent | Geisinger ProvenCare proven model |
| Data availability | Well-coded procedures, clear complications |
| Employer interest | High-cost, high-variation procedures |
| Clinic motivation | Quality leaders want differentiation |
| Savings potential | 45% savings demonstrated (Carrum Health) |

**Target Procedures**
1. Total knee replacement ($30,000 avg, 5% complication rate)
2. Total hip replacement ($32,000 avg, 4% complication rate)
3. Spinal fusion ($80,000 avg, 8% complication rate)
4. Rotator cuff repair ($15,000 avg, 6% complication rate)

**Launch Partners**

*Clinic Partners (3-5)*
- Target: High-volume orthopedic practices with above-average outcomes
- Profile: 500+ procedures/year, documented quality metrics, EMR integration
- Value prop: Premium pricing (10-20% above market), marketing support, quality differentiation

*Employer Partners (5-10)*
- Target: Self-funded employers with 5,000+ covered lives
- Profile: Sophisticated benefits teams, history of innovation, cost pressure
- Value prop: Guaranteed savings (10-15% below traditional COE programs), outcome transparency

*Capital Partners (1-2)*
- Target: Healthcare-focused family offices or insurance-linked securities investors
- Profile: Long-term orientation, healthcare expertise, regulatory comfort
- Commitment: $10-20M initial pool capitalization

### Phase 2: Procedure Expansion (Months 18-36)

Expand warranty offerings to adjacent high-impact procedures:

**Bariatric Surgery**
- Market: 250,000+ procedures annually
- Warranty opportunity: 30-day complication coverage
- Expected premium: $3,000-5,000 per procedure

**Cardiac Procedures**
- Market: 500,000+ PCIs annually
- Warranty opportunity: 90-day readmission coverage
- Expected premium: $2,000-4,000 per procedure

**Maternity Care**
- Market: 3.6M births annually
- Warranty opportunity: Bundled delivery + 30-day complications
- Expected premium: $1,500-3,000 per delivery

### Phase 3: Platform Scale (Months 36-60)

**Clinic Network Effect**
- 50+ clinic partners across 5+ specialties
- National coverage footprint
- Standardized warranty products with clinic-specific pricing

**Employer Network Effect**
- 200+ employer customers
- TPA integration partnerships
- Direct-to-employer sales team

**Capital Market Maturity**
- Multiple capital provider partners
- Secondary market for warranty risk
- Reinsurance arrangements for scale

### Channel Strategy

**Direct Sales (Primary)**
- Dedicated sales team for enterprise employers
- Clinic partnership development team
- Target: 80% of Year 1-3 revenue

**TPA Partnerships (Secondary)**
- Integration with major TPAs (Alegeus, WEX, HealthEquity)
- White-label warranty products
- Target: 40% of Year 4-5 revenue

**Broker Distribution (Tertiary)**
- Benefits consultant relationships
- Broker commission structure
- Target: 20% of Year 5+ revenue

---

## 6. Business Model & Unit Economics

### Revenue Model

DeInsure generates revenue through three primary streams:

| Revenue Stream | Description | Target % of Revenue |
|----------------|-------------|---------------------|
| **Platform Fee** | 15-25% of warranty premium | 70% |
| **Data Services** | Outcomes analytics for clinics/employers | 15% |
| **Capital Management** | Asset management fee on capital pools | 15% |

### Unit Economics: Per Warranty

**Example: Total Knee Replacement Warranty**

```
Warranty Premium (Employer Pays)              $2,400 (8% of procedure cost)
├── Expected Loss (50% loss ratio)            $1,200
├── Clinic Risk Retention (10%)               $  240
├── Capital Provider Return (15%)             $  360
├── DeInsure Platform Fee (20%)               $  480
└── Reserve/Expenses (5%)                     $  120
```

**Key Metrics**

| Metric | Target |
|--------|--------|
| Loss Ratio | 50-60% |
| Expense Ratio | 15-20% |
| Combined Ratio | 65-80% |
| Platform Take Rate | 15-25% |
| Gross Margin | 70-80% |

### Unit Economics: Per Clinic Partner

**Year 1 Clinic Economics**

| Metric | Value |
|--------|-------|
| Procedures under warranty | 500 |
| Average warranty premium | $2,500 |
| Total premium volume | $1,250,000 |
| DeInsure platform fee (20%) | $250,000 |
| Clinic onboarding cost | $50,000 |
| Ongoing support cost | $25,000/year |
| **Year 1 Contribution Margin** | **$175,000** |
| **LTV (5-year, 15% growth)** | **$1,200,000** |
| **CAC** | **$75,000** |
| **LTV:CAC** | **16:1** |

### Unit Economics: Per Employer Customer

**Year 1 Employer Economics**

| Metric | Value |
|--------|-------|
| Covered lives | 10,000 |
| Warranty-eligible procedures | 200 |
| Average warranty premium | $2,500 |
| Total premium volume | $500,000 |
| DeInsure platform fee (20%) | $100,000 |
| Employer acquisition cost | $30,000 |
| Ongoing support cost | $15,000/year |
| **Year 1 Contribution Margin** | **$55,000** |
| **LTV (5-year, 10% growth)** | **$400,000** |
| **CAC** | **$45,000** |
| **LTV:CAC** | **9:1** |

### Five-Year Financial Projections

| Metric | Year 1 | Year 2 | Year 3 | Year 4 | Year 5 |
|--------|--------|--------|--------|--------|--------|
| Clinic Partners | 5 | 15 | 35 | 60 | 100 |
| Employer Customers | 10 | 40 | 100 | 200 | 350 |
| Warranties Issued | 2,500 | 15,000 | 50,000 | 125,000 | 275,000 |
| Gross Premium Volume | $6M | $38M | $125M | $312M | $688M |
| Platform Revenue | $1.2M | $7.5M | $25M | $62M | $138M |
| Data Services Revenue | $0.2M | $1M | $4M | $11M | $24M |
| Capital Mgmt Revenue | $0.1M | $0.5M | $2M | $6M | $13M |
| **Total Revenue** | **$1.5M** | **$9M** | **$31M** | **$79M** | **$175M** |
| Gross Margin | 65% | 70% | 75% | 78% | 80% |
| Operating Expenses | $4M | $8M | $18M | $35M | $60M |
| **EBITDA** | **($3M)** | **($2M)** | **$5M** | **$27M** | **$80M** |

### Pricing Strategy

**Day 1 Pricing Approach**

Given limited historical data, initial pricing will:

1. **Reverse-engineer from market**: Start with employer willingness-to-pay (10-15% of expected complication costs)
2. **Build in conservatism**: Target 40-50% loss ratio initially (room for error)
3. **Monitor conversion obsessively**: Price sensitivity testing via A/B offers
4. **Iterate quarterly**: Adjust pricing based on actual loss experience

**Published Benchmarks for Pricing**

| Event | Average Cost | Source |
|-------|--------------|--------|
| Hospital readmission (all-cause) | $15,200 | CMS |
| Surgical site infection | $20,000-45,000 | AHRQ |
| Post-surgical complication | $43,000-45,000 | Literature review |
| Revision surgery (orthopedic) | $35,000-50,000 | Procedure-specific |

**Premium Formula**

```
Premium = P(trigger) × E[payout] × risk_load × expense_load

Where:
- P(trigger) = Historical probability of warranty event
- E[payout] = Expected payout given trigger
- risk_load = 1.3-1.5 (uncertainty adjustment)
- expense_load = 1.2-1.3 (platform + admin costs)
```

---

## 7. Regulatory Strategy

### Core Legal Framework: Warranty vs. Insurance

The distinction between warranties and insurance is well-established in law:

| Warranty | Insurance |
|----------|-----------|
| Provider guarantees own work | Third party indemnifies against loss |
| Incidental to primary transaction | Primary transaction is risk transfer |
| Provider has control over outcome | Insurer has no control over loss |
| Not regulated as insurance | Regulated by state insurance departments |

**DeInsure's Position**: When a clinic warrants its own care outcomes, this is a warranty, not insurance. The clinic is guaranteeing its own work product, just as a car manufacturer warranties its vehicles.

### Regulatory Pathway by Product Type

**Clinic Self-Warranties (Primary Model)**

- **Regulatory status**: Warranty, not insurance
- **State regulation**: Product warranty laws apply (UCC, state consumer protection)
- **Key requirement**: Warranty must be tied to provider's own services
- **Implementation**: Clinic is warranty issuer; DeInsure provides infrastructure

**Employer-Sponsored Warranty Programs**

- **Regulatory status**: ERISA-governed benefit
- **State regulation**: Preempted by federal ERISA law
- **Key requirement**: Employer must be plan sponsor, not insurer
- **Implementation**: Employer purchases warranty coverage; clinic delivers

**Third-Party Coverage (If Needed)**

If business model requires third-party coverage (e.g., capital provider directly insuring employers):

- **Option 1: Fronting Carrier** - Partner with licensed insurer who "fronts" policies; DeInsure provides administration
- **Option 2: Vermont Captive** - Form Vermont captive insurance company (healthcare-friendly, established captive law)
- **Option 3: State Sandbox** - Utah Insurance Regulatory Sandbox (broadest scope, 2-year sandbox period)

### Sandbox Strategy

**Utah Insurance Regulatory Sandbox** (Primary)

- Broadest sandbox authority in the US
- 2-year initial period, extendable
- Allows testing of innovative insurance products without full licensure
- Healthcare products explicitly welcomed

**Application Timeline**
- Month 1-2: Application preparation
- Month 3: Submission and review
- Month 4-5: Approval process
- Month 6: Sandbox entry

**Vermont Healthcare Innovation** (Backup)

- Strongest captive insurance law in the US
- Healthcare innovation focus
- If full licensure needed, Vermont is fastest path

### Compliance Infrastructure

**Required Capabilities**

1. **State-by-state warranty compliance**: Track warranty disclosure requirements, dispute resolution procedures, reserve requirements
2. **ERISA compliance**: Plan document preparation, fiduciary responsibility documentation, disclosure requirements
3. **Data privacy**: HIPAA BAA execution, PHI handling procedures, breach notification protocols
4. **Anti-fraud**: Claims verification, provider credentialing, suspicious activity monitoring

**Regulatory Monitoring**

Dedicated regulatory affairs function to track:
- State insurance department guidance
- CMS policy changes
- ERISA enforcement trends
- Emerging warranty regulations

---

## 8. Competitive Positioning

### Competitive Landscape Analysis

| Competitor | Model | Strengths | Weaknesses | Our Advantage |
|------------|-------|-----------|------------|---------------|
| **Carrum Health** | COE network + bundled pricing | $55M funding, 45% savings proven, 30-day warranty | Closed network, limited warranties, employer-only | Open platform, any clinic, flexible warranty terms |
| **Geisinger ProvenCare** | Integrated system warranty | Pioneer model, 90-day warranty, 44% fewer readmissions | Single system, not scalable, not replicable | Infrastructure for ANY clinic to replicate |
| **Bundled Payment Programs** | CMS/commercial bundles | Wide adoption, established infrastructure | No true warranty, provider still paid for complications | True warranty with settlement triggers |
| **Specialty TPAs** | Claims management | Established relationships, operational scale | No warranty capability, point solution | Platform approach, warranty-native |
| **Traditional Insurance** | Risk transfer | Capital strength, regulatory status | Doesn't address care quality, adversarial to providers | Aligns provider and payer incentives |

### Competitive Moats

**Network Effects**

- More clinics → more employer options → more employers → more clinic demand
- Data accumulation improves pricing accuracy over time
- Capital efficiency improves with scale (diversification)

**Data Advantage**

- Proprietary outcomes database across warranty population
- Real-time settlement data creates pricing intelligence
- Clinic quality signals not available elsewhere

**Regulatory Positioning**

- First-mover in warranty infrastructure space
- Sandbox participation establishes regulatory relationships
- Compliance infrastructure creates barriers to entry

**Integration Depth**

- EMR integrations are sticky (12-18 month implementation)
- TPA integrations create switching costs
- Capital provider relationships have long commitment cycles

### Positioning Statement

*For self-funded employers and high-quality clinics, DeInsure is the coverage exchange that enables warranty-backed care programs. Unlike traditional insurance or bundled payment arrangements, DeInsure aligns provider and payer incentives through transparent, verifiable outcome guarantees.*

### Key Differentiators

| Dimension | Traditional | DeInsure |
|-----------|-------------|----------|
| **Who bears risk** | Employer/patient | Clinic + capital pool |
| **Quality signal** | Star ratings, hearsay | Warranty availability and pricing |
| **Settlement** | Claims adjudication (months) | Verifiable triggers (days) |
| **Provider relationship** | Adversarial | Aligned |
| **Scalability** | System-by-system | Platform for any clinic |

---

## 9. Team Requirements

### Leadership Team

**CEO / Co-Founder**
- Background: Healthcare technology executive, ideally with payer/provider experience
- Key skills: Vision, fundraising, regulatory navigation, partnership development
- Critical experience: Scaling healthcare company through Series B+

**CTO / Co-Founder**
- Background: Healthcare data infrastructure, ideally EDI/FHIR experience
- Key skills: System architecture, data engineering, security/compliance
- Critical experience: Building real-time data pipelines at scale

**Chief Actuarial Officer**
- Background: Health insurance actuary, FSA/MAAA credentials
- Key skills: Pricing model development, reserve calculation, risk management
- Critical experience: Novel product pricing, startup environment comfort

**Chief Legal & Regulatory Officer**
- Background: Healthcare regulatory attorney, insurance law expertise
- Key skills: Warranty/insurance law, ERISA, state regulatory relationships
- Critical experience: Sandbox applications, captive formation, compliance program building

**VP Sales**
- Background: Enterprise healthcare sales, employer benefits focus
- Key skills: Complex sale management, TPA relationships, consultant relationships
- Critical experience: $1M+ ACV sales, self-funded employer market

### Organizational Structure (Year 2)

```
                          ┌─────────┐
                          │   CEO   │
                          └────┬────┘
                               │
        ┌──────────┬──────────┼──────────┬──────────┐
        │          │          │          │          │
   ┌────▼────┐ ┌───▼───┐ ┌────▼────┐ ┌───▼───┐ ┌───▼───┐
   │   CTO   │ │  CAO  │ │  CLO    │ │  VP   │ │  VP   │
   │         │ │       │ │         │ │ Sales │ │ Ops   │
   └────┬────┘ └───┬───┘ └────┬────┘ └───┬───┘ └───┬───┘
        │          │          │          │          │
   ┌────┴────┐     │     ┌────┴────┐     │     ┌────┴────┐
   │ Eng (8) │     │     │ Legal   │     │     │ Support │
   │ Data(4) │     │     │ Reg (2) │     │     │ Impl (4)│
   │ Infra(2)│     │     │ Compl(1)│     │     │         │
   └─────────┘     │     └─────────┘     │     └─────────┘
                   │                     │
              ┌────┴────┐           ┌────┴────┐
              │Actuarial│           │ Sales(6)│
              │   (3)   │           │ CS (4)  │
              └─────────┘           └─────────┘
```

### Headcount Plan

| Function | Year 1 | Year 2 | Year 3 | Year 5 |
|----------|--------|--------|--------|--------|
| Executive | 4 | 5 | 6 | 8 |
| Engineering | 6 | 14 | 25 | 50 |
| Actuarial/Risk | 1 | 3 | 6 | 12 |
| Sales & CS | 3 | 10 | 20 | 40 |
| Operations | 2 | 5 | 12 | 25 |
| Legal/Regulatory | 2 | 3 | 5 | 10 |
| **Total** | **18** | **40** | **74** | **145** |

### Advisory Board (Target)

| Role | Profile |
|------|---------|
| Healthcare Regulatory | Former state insurance commissioner |
| Employer Benefits | CHRO of Fortune 500 company |
| Health System | CMO/COO of major health system |
| Insurance/Actuarial | Former Chief Actuary of health insurer |
| Healthcare Technology | Founder/CEO of successful health tech company |

---

## 10. Funding & Milestones

### Funding Requirement

**Seed Round: $4M**

| Use of Funds | Amount | Allocation |
|--------------|--------|------------|
| Product Development | $1.8M | 45% |
| Go-to-Market | $1.0M | 25% |
| Regulatory & Legal | $0.5M | 12.5% |
| Operations & G&A | $0.7M | 17.5% |

**Runway**: 18 months to Series A milestones

### Seed Milestones (Months 1-18)

| Milestone | Target Date | Success Criteria |
|-----------|-------------|------------------|
| Core Platform MVP | Month 6 | Warranty issuance, basic settlement |
| Utah Sandbox Approval | Month 6 | Regulatory sandbox entry |
| First Clinic Partner | Month 8 | Signed agreement, integration begun |
| First Warranty Issued | Month 10 | Live warranty on real procedure |
| First Employer Customer | Month 12 | Signed agreement, employees covered |
| 500 Warranties Issued | Month 15 | Demonstrable traction |
| $500K ARR | Month 18 | Revenue milestone |
| Series A Ready | Month 18 | Metrics, team, product market fit |

### Series A Milestones (Months 18-36)

| Milestone | Target Date | Success Criteria |
|-----------|-------------|------------------|
| Series A Close | Month 20 | $15M raised |
| 15 Clinic Partners | Month 24 | Network expansion |
| 40 Employer Customers | Month 24 | Demand validation |
| $5M ARR | Month 30 | Revenue scale |
| Second Specialty Launch | Month 30 | Bariatric or cardiac |
| Break-even (Unit) | Month 36 | Per-warranty profitability |

### Long-Term Vision

**Year 5 Targets**
- $175M revenue
- 100+ clinic partners
- 350+ employer customers
- 275,000 warranties issued annually
- National coverage footprint
- 5+ specialty verticals

**Exit Potential**

| Scenario | Valuation Basis | Multiple | Implied Value |
|----------|-----------------|----------|---------------|
| Strategic Acquisition (Payer) | Revenue | 8-12x | $1.4B - $2.1B |
| Strategic Acquisition (Health System) | Revenue | 6-10x | $1.0B - $1.7B |
| IPO | Revenue | 10-15x | $1.7B - $2.6B |

### Investment Thesis Summary

1. **Massive market**: Self-funded employers represent $800B+ annual spend with acute cost pressure
2. **Clear regulatory path**: Warranty model avoids insurance regulation; ERISA preemption enables scale
3. **Proven concept**: Geisinger, Carrum Health have demonstrated warranty economics work
4. **Infrastructure gap**: No platform enables any clinic to offer warranties—we fill that gap
5. **Network effects**: More clinics → more employers → more clinics creates defensible moat
6. **Aligned incentives**: Win-win-win for employers (savings), clinics (differentiation), patients (protection)

---

## Appendix A: Key Assumptions

| Assumption | Value | Sensitivity |
|------------|-------|-------------|
| Target loss ratio | 50% | +/- 10% = +/- $2M Year 5 EBITDA |
| Platform take rate | 20% | +/- 5% = +/- $17M Year 5 revenue |
| Clinic growth rate | 40% CAGR | +/- 10% = +/- $30M Year 5 revenue |
| Warranty attachment rate | 15% of eligible | +/- 5% = +/- $25M Year 5 revenue |
| Average warranty premium | $2,500 | +/- $500 = +/- $27M Year 5 revenue |

## Appendix B: Risk Factors

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Regulatory reclassification | Medium | High | Sandbox participation, fronting carrier backup |
| Loss ratio worse than expected | Medium | High | Conservative initial pricing, reinsurance |
| Clinic adoption slower than expected | Medium | Medium | Focus on quality differentiation value prop |
| Employer adoption slower than expected | Medium | Medium | Prove savings with early adopters |
| Competitive entry | High | Medium | Move fast, build network effects |
| Data infrastructure challenges | Medium | Medium | Multiple data source strategy, FHIR readiness |

## Appendix C: Glossary

| Term | Definition |
|------|------------|
| **Warranty** | Provider's guarantee of own work product, distinct from insurance |
| **Self-funded employer** | Employer that pays healthcare claims directly rather than through insurance |
| **ERISA** | Federal law governing employee benefits, preempts state insurance regulation for self-funded plans |
| **Stop-loss** | Insurance purchased by self-funded employers to cap catastrophic claims |
| **COE** | Center of Excellence - designated high-quality provider for specific procedures |
| **TPA** | Third Party Administrator - manages claims and benefits for self-funded employers |
| **EDI** | Electronic Data Interchange - standard format for healthcare transactions |
| **FHIR** | Fast Healthcare Interoperability Resources - modern API standard for health data |
| **Captive** | Insurance company owned by the entity it insures |
| **Fronting carrier** | Licensed insurer that issues policies on behalf of another entity |

---

*Document prepared for internal planning purposes. Projections are forward-looking and subject to significant uncertainty.*

**Contact**: [To be added]

**Version History**:
- v1.0 (January 2026): Initial draft based on research synthesis

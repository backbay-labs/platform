# DeInsure Regulatory Strategy Document

**Version:** 1.0
**Date:** January 2026
**Classification:** Confidential - Legal Strategy

---

## 1. Executive Summary

DeInsure operates as a coverage exchange enabling clinics to offer warranties on deployable care systems. This document outlines the regulatory strategy to structure these offerings in a manner that maximizes regulatory flexibility while providing meaningful coverage to end users.

**Core Strategic Recommendation:** Structure DeInsure as a **warranty administration platform** for clinic-provided warranties, with a parallel **ERISA-preempted self-funded employer pathway** for broader coverage models. This dual-track approach provides:

- **Immediate market entry** via warranty structure (no insurance licensing required)
- **Scalable enterprise path** via ERISA preemption for self-funded employer plans
- **Fallback optionality** through insurance sandbox participation if regulatory interpretation shifts

**Key Risk:** Third-party guarantee structures that cross the warranty-insurance line. Mitigation requires careful attention to the "principal object and purpose" test and structural safeguards.

---

## 2. Regulatory Landscape Overview

### 2.1 The Warranty-Insurance Distinction

The classification of coverage products hinges on the **"principal object and purpose" test**:

| Factor | Warranty | Insurance |
|--------|----------|-----------|
| **Risk Source** | Within warrantor's control | External perils |
| **Coverage Scope** | Defects in own product/service | Third-party risks |
| **Risk Bearer** | Provider of underlying goods/services | Third-party assuming transferred risk |
| **Regulatory Treatment** | Consumer protection laws | State insurance codes |

**Precedent Case:** Geisinger ProvenCare is universally recognized as a warranty structure because the hospital warrants the outcomes of its own surgical care—risk remains within the warrantor's sphere of control.

### 2.2 Jurisdictional Framework

| Level | Key Statutes | Relevance to DeInsure |
|-------|--------------|----------------------|
| **Federal** | ERISA Section 514(a), ACA, HIPAA | ERISA preemption opportunity; privacy compliance |
| **State** | Insurance codes, warranty statutes | Primary regulatory risk if classified as insurance |
| **CMS** | Interoperability mandates (2027) | Data exchange requirements for covered entities |

### 2.3 Market Context

- **67% of covered workers** are in self-funded employer plans (ERISA-preempted)
- **$19.6B fronting carrier market** if insurance licensing required
- **Insurance sandbox programs** available in 4+ states for regulatory experimentation

---

## 3. Structure Options Analysis

### 3.1 Option A: Pure Warranty Structure

**Description:** Clinics warrant the performance of their own deployed care systems. DeInsure acts as warranty administrator and exchange infrastructure.

| Aspect | Assessment |
|--------|------------|
| **Regulatory Risk** | Low - Stays clearly on warranty side |
| **Speed to Market** | Fast - No licensing required |
| **Coverage Flexibility** | Limited - Must tie to provider's own services |
| **Scalability** | Moderate - Each clinic is its own warrantor |

**Structural Requirements:**
- No separate add-on fee (coverage baked into product/service price)
- Coverage limits aligned with underlying product pricing
- Exclusions for fortuitous external events
- Marketing as incidental feature, not standalone product

### 3.2 Option B: Third-Party Coverage Platform

**Description:** DeInsure or partner entities guarantee outcomes of clinics' care systems.

| Aspect | Assessment |
|--------|------------|
| **Regulatory Risk** | High - Likely triggers insurance regulation |
| **Speed to Market** | Slow - Requires licensing pathway |
| **Coverage Flexibility** | High - Can cover broader risks |
| **Scalability** | High once licensed - Platform model |

**If Required, Licensing Pathways:**

| Path | Timeline | Capital | Pros | Cons |
|------|----------|---------|------|------|
| **Fronting Carrier** | 3-6 months | Low (carrier retains 5-15%) | Fastest to market | Ongoing carrier fees |
| **MGA** | 12-18 months | Moderate | More control | State-by-state licensing |
| **Captive** | 18-24 months | $250K+ | Full control | Slow, capital-intensive |
| **RRG** | 12-18 months | $750K+ | Single nationwide license | Liability coverage only |

### 3.3 Option C: ERISA Self-Funded Employer Pathway

**Description:** Employers self-fund coverage for their employees' use of deployed care systems. DeInsure provides plan administration, stop-loss coordination, and exchange infrastructure.

| Aspect | Assessment |
|--------|------------|
| **Regulatory Risk** | Low - ERISA Section 514(a) preempts state insurance laws |
| **Speed to Market** | Medium - Requires employer adoption |
| **Coverage Flexibility** | High - Maximum design flexibility |
| **Scalability** | High - 67% of covered workers in self-funded plans |

**Key Advantages:**
- Federal preemption of state insurance regulation
- Flexibility to design innovative coverage models
- Large addressable market (majority of employer-sponsored coverage)

---

## 4. Recommended Structure for DeInsure

### 4.1 Dual-Track Strategy

**Track 1: Clinic-Based Warranty Platform (Immediate)**

DeInsure operates as infrastructure enabling clinics to offer warranties on their own deployed care systems:

```
┌─────────────────────────────────────────────────────────────┐
│                     DeInsure Platform                       │
│         (Warranty Administration & Exchange Layer)          │
└─────────────────────────────────────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
┌───────────────┐   ┌───────────────┐   ┌───────────────┐
│   Clinic A    │   │   Clinic B    │   │   Clinic C    │
│ (Warrantor)   │   │ (Warrantor)   │   │ (Warrantor)   │
│               │   │               │   │               │
│ Warrants own  │   │ Warrants own  │   │ Warrants own  │
│ care systems  │   │ care systems  │   │ care systems  │
└───────────────┘   └───────────────┘   └───────────────┘
```

**Regulatory Treatment:** Consumer warranty law (not insurance regulation)

**Track 2: ERISA Self-Funded Employer Path (Growth)**

DeInsure provides plan administration for employers who self-fund coverage of deployed care system outcomes:

```
┌─────────────────────────────────────────────────────────────┐
│                      Employer Plan                          │
│              (Self-Funded, ERISA-Governed)                  │
└─────────────────────────────────────────────────────────────┘
                              │
                    ERISA Preemption
                    (State insurance
                     laws bypassed)
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                     DeInsure Platform                       │
│           (TPA / Plan Administrator / Exchange)             │
└─────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              ▼               ▼               ▼
        Stop-Loss       Network of       Claims
        Carrier         Clinics          Processing
```

**Regulatory Treatment:** ERISA (federal), not state insurance codes

### 4.2 What DeInsure Must NOT Do

To preserve warranty classification and avoid unauthorized insurance activity:

1. **Do not guarantee third-party provider outcomes** - Each clinic warrants only its own work
2. **Do not pool risk across clinics** at the platform level without proper structure
3. **Do not charge separate premiums** - Coverage must be bundled into service pricing
4. **Do not market as "insurance"** - Language matters for regulatory interpretation
5. **Do not cover external perils** - Only provider-controlled outcomes

---

## 5. ERISA Strategy (Self-Funded Employer Path)

### 5.1 ERISA Preemption Framework

**ERISA Section 514(a)** provides that ERISA "shall supersede any and all State laws insofar as they may now or hereafter relate to any employee benefit plan."

**Practical Effect:** Self-funded employer health plans are exempt from:
- State insurance reserve requirements
- State mandated benefit laws
- State premium taxes
- State insurance department oversight

### 5.2 Requirements for ERISA Protection

| Requirement | DeInsure Implementation |
|-------------|------------------------|
| **Bona fide employee benefit plan** | Employer establishes plan covering employees |
| **Employer sponsors plan** | DeInsure acts as TPA, not plan sponsor |
| **Plan funded by employer** | Employer assumes funding risk |
| **ERISA compliance** | Plan documents, SPD, Form 5500, fiduciary duties |

### 5.3 Stop-Loss Considerations

Self-funded plans typically purchase stop-loss insurance to limit employer risk:

- **Specific stop-loss:** Per-claimant limit
- **Aggregate stop-loss:** Total claims limit

DeInsure can facilitate stop-loss placement without becoming an insurer.

### 5.4 Target Market for ERISA Path

| Segment | Employees | Likelihood Self-Funded | Opportunity |
|---------|-----------|----------------------|-------------|
| Large Employers (1000+) | 35M+ | 80%+ | High |
| Mid-Market (100-999) | 25M+ | 50-60% | Medium-High |
| Small (under 100) | 40M+ | 15-25% | Lower |

**Initial Focus:** Large and mid-market employers with existing self-funded health plans who can add deployed care system coverage as a plan feature.

---

## 6. State-by-State Considerations

### 6.1 Priority States for Warranty Track

States with clearer warranty-insurance distinctions and healthcare innovation focus:

| State | Priority | Notes |
|-------|----------|-------|
| **Texas** | High | Large market, business-friendly |
| **Florida** | High | Large market, favorable precedent |
| **California** | Medium | Large market but complex regulation |
| **New York** | Medium | Large market, stricter interpretation |
| **Utah** | High | Sandbox available, innovation-friendly |
| **Vermont** | High | Healthcare sandbox, captive-friendly if needed |

### 6.2 States Requiring Additional Analysis

| State | Concern | Mitigation |
|-------|---------|------------|
| **New York** | Aggressive insurance regulation | Conservative structure, legal opinion |
| **California** | Broad interpretation of insurance | Careful documentation of warranty nature |
| **Massachusetts** | Healthcare regulation complexity | Counsel review before market entry |

### 6.3 ERISA Path: Nationwide Coverage

The ERISA self-funded employer path provides **nationwide coverage from Day 1** without state-by-state licensing, as federal law preempts state insurance regulation.

---

## 7. Sandbox Approach (If Needed)

### 7.1 When to Use Sandbox Path

Consider sandbox participation if:

1. Regulatory interpretation shifts unfavorably on warranty classification
2. DeInsure wants to test insurance-like features before full licensing
3. A specific state challenges the warranty structure

### 7.2 Sandbox Options Ranked

| State | Scope | Duration | Healthcare Fit | Recommendation |
|-------|-------|----------|----------------|----------------|
| **Vermont** | Healthcare focus | 12mo + 12mo | Excellent | Primary sandbox if needed |
| **Utah** | All industries | 24mo | Good | Broadest flexibility |
| **Kentucky** | InsurTech | 24mo | Moderate | Fallback option |
| **Louisiana** | Multiple industries | Up to 36mo | Moderate | New (July 2025), monitor |

### 7.3 Sandbox Application Strategy

**Vermont Sandbox Process:**
1. Preliminary consultation with DFR (Department of Financial Regulation)
2. Application demonstrating consumer protection measures
3. Defined testing parameters and success metrics
4. Quarterly reporting during sandbox period
5. Path to full authorization or graceful exit

**Estimated Timeline:** 3-6 months for application approval

---

## 8. Compliance Requirements

### 8.1 Warranty Track Compliance

| Requirement | Implementation |
|-------------|---------------|
| **State warranty laws** | Terms disclosure, warranty period limits |
| **Consumer protection** | Clear disclosures, fair claims process |
| **HIPAA** | BAA with clinics, PHI safeguards |
| **State consumer protection acts** | No deceptive practices, truth in advertising |

### 8.2 ERISA Track Compliance

| Requirement | Implementation |
|-------------|---------------|
| **Plan document** | ERISA-compliant plan terms |
| **Summary Plan Description (SPD)** | Plain-language participant disclosure |
| **Form 5500** | Annual reporting to DOL |
| **Fiduciary duties** | Prudent administration, loyalty |
| **Claims procedures** | ERISA-compliant claims and appeals |
| **HIPAA** | Privacy and security for PHI |

### 8.3 CMS Interoperability (2027)

If DeInsure handles data for covered entities:

- **FHIR API compliance** for data exchange
- **Patient access requirements** for health information
- **Payer-to-payer data exchange** if applicable

---

## 9. Risk Mitigation

### 9.1 Regulatory Classification Risk

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| State challenges warranty classification | Medium | High | Legal opinions, conservative structure, sandbox backup |
| ERISA preemption challenged | Low | High | Clear plan structure, employer sponsorship |
| Federal regulation of warranty products | Low | Medium | Monitor legislative developments |

### 9.2 Operational Risk

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Clinic insolvency (warranty claims unpaid) | Medium | Medium | Reserve requirements, clinic vetting |
| Claims volume exceeds projections | Medium | Medium | Actuarial analysis, stop-loss |
| Bad actor clinics | Low | High | Network credentialing, audit rights |

### 9.3 Documentation Safeguards

1. **Legal opinions** from insurance counsel in key states
2. **Clear contract language** emphasizing warranty (not insurance) nature
3. **Training materials** for sales team on compliant positioning
4. **Regulatory monitoring** for enforcement actions in the space

---

## 10. Legal Counsel Requirements

### 10.1 Counsel Specializations Needed

| Specialty | Purpose | When Needed |
|-----------|---------|-------------|
| **Insurance regulatory** | Warranty vs. insurance analysis, state licensing | Immediate |
| **ERISA/Employee benefits** | Self-funded plan structure, DOL compliance | Phase 2 |
| **Healthcare regulatory** | HIPAA, state healthcare laws | Ongoing |
| **Corporate/Transactional** | Clinic agreements, employer contracts | Ongoing |

### 10.2 Key Legal Deliverables

| Deliverable | Timeline | Purpose |
|-------------|----------|---------|
| **50-state warranty classification memo** | Month 1-2 | Confirm warranty treatment by state |
| **Template clinic warranty agreement** | Month 2-3 | Standardize warranty terms |
| **ERISA plan document template** | Month 3-4 | Enable self-funded employer path |
| **State-specific legal opinions** | Ongoing | Defense against regulatory challenge |
| **Regulatory response playbook** | Month 4-5 | Protocol for state inquiries |

### 10.3 Recommended Firms (Categories)

- **National insurance regulatory:** AmLaw 50 with insurance practice
- **ERISA specialists:** Boutiques or BigLaw employee benefits groups
- **Healthcare:** Firms with digital health and payor experience
- **State-specific:** Local counsel in priority states

---

## 11. Timeline & Milestones

### Phase 1: Foundation (Months 1-3)

| Milestone | Target Date | Owner |
|-----------|-------------|-------|
| Engage insurance regulatory counsel | Month 1 | Legal/CEO |
| Complete 50-state warranty analysis | Month 2 | Counsel |
| Finalize warranty structure documentation | Month 2 | Legal |
| Draft template clinic warranty agreement | Month 3 | Legal |
| Establish compliance monitoring process | Month 3 | Operations |

### Phase 2: Warranty Platform Launch (Months 4-6)

| Milestone | Target Date | Owner |
|-----------|-------------|-------|
| Onboard pilot clinics (3-5) | Month 4 | Business Dev |
| Launch warranty platform (beta) | Month 5 | Product |
| Validate claims processing workflow | Month 5 | Operations |
| Expand to 10+ clinics | Month 6 | Business Dev |

### Phase 3: ERISA Path Development (Months 6-9)

| Milestone | Target Date | Owner |
|-----------|-------------|-------|
| Engage ERISA counsel | Month 6 | Legal |
| Develop self-funded plan structure | Month 7 | Legal/Product |
| Create plan document templates | Month 8 | Legal |
| Identify stop-loss carrier partners | Month 8 | Business Dev |
| Pilot with 1-2 employers | Month 9 | Business Dev |

### Phase 4: Scale (Months 10-12)

| Milestone | Target Date | Owner |
|-----------|-------------|-------|
| Warranty platform: 50+ clinics | Month 10 | Business Dev |
| ERISA path: 5+ employer plans | Month 11 | Business Dev |
| Evaluate sandbox need (if any) | Month 11 | Legal |
| Year 1 regulatory review & adjustment | Month 12 | Legal/Exec |

### Contingency: Sandbox Path (If Triggered)

| Milestone | Timeline from Decision | Owner |
|-----------|----------------------|-------|
| Select sandbox state | Week 1 | Legal/Exec |
| Prepare application | Weeks 2-6 | Legal |
| Submit and engage regulator | Week 6 | Legal |
| Sandbox approval (target) | Months 3-6 | Regulator |
| Operate under sandbox | 12-24 months | Operations |

---

## Appendices

### Appendix A: Warranty Language Guidelines

**Do Use:**
- "Warranty"
- "Guarantee of service quality"
- "Performance commitment"
- "Included coverage"
- "Service protection"

**Do Not Use:**
- "Insurance"
- "Policy"
- "Premium"
- "Indemnification for loss"
- "Risk transfer"

### Appendix B: Geisinger ProvenCare Model Reference

The Geisinger ProvenCare bundled warranty model demonstrates accepted warranty treatment:

- Hospital bundles surgical procedure with warranty
- If complications occur within warranty period, additional care provided at no cost
- Single price includes procedure + warranty
- Risk remains with provider (warrantor controls outcomes)
- Universally recognized as warranty, not insurance

DeInsure clinic warranties should follow this structural precedent.

### Appendix C: Key Regulatory Contacts

| Jurisdiction | Agency | Notes |
|--------------|--------|-------|
| **Federal (ERISA)** | DOL Employee Benefits Security Administration | Self-funded plan oversight |
| **Vermont** | Dept. of Financial Regulation | Healthcare sandbox |
| **Utah** | Dept. of Commerce | Broad sandbox |
| **[State]** | Dept. of Insurance | State-specific |

*Specific contacts to be identified with counsel*

---

**Document Control**

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | January 2026 | DeInsure Legal/Strategy | Initial release |

---

*This document is intended for internal strategic planning purposes and does not constitute legal advice. All regulatory strategies should be reviewed and validated by qualified legal counsel before implementation.*

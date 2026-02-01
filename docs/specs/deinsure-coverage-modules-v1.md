# DeInsure Coverage Modules Specification v1.0

## Overview

Coverage Modules are the core product unit of DeInsure - standardized warranty templates that clinics attach to their deployable care systems. These modules transform healthcare cost uncertainty into predictable, bounded financial exposure for both providers and patients.

### Design Philosophy

1. **Warranty Framing**: Clinic warrants their own work (not insurance regulation)
2. **Receipt-Driven Settlement**: Automated triggers from EDI/FHIR transactions
3. **Bounded Liability**: Coverage limits aligned with procedure pricing
4. **Fast Settlement**: 72 hours to 7 days, not weeks/months

---

## Module 1: Readmission Protection (30-Day)

### Module Name
**RP-30: Thirty-Day Readmission Protection Warranty**

### Description
Protects patients and clinics from the financial burden of unplanned hospital readmissions within 30 days of initial discharge. The clinic warrants that their discharge planning and care coordination will prevent avoidable readmissions.

### Target Use Case
- **Primary**: Post-surgical discharge (orthopedic, cardiac, general surgery)
- **Secondary**: Chronic disease management programs (CHF, COPD, diabetes)
- **Ideal Candidates**: Procedures with CMS readmission penalty exposure

### Coverage Terms

**What's Covered:**
- Facility charges for readmission to acute care
- Professional fees during readmission stay
- Emergency department charges if converted to admission
- Ambulance transport to facility

**Exclusions:**
- Readmission for unrelated diagnosis (different MDC)
- Trauma/accident requiring admission
- Scheduled/planned readmissions
- Readmission to psychiatric facility
- Patient non-compliance with discharge instructions (documented)
- Readmission beyond 30-day window

### Trigger Definition

**Primary Trigger (Auto-Settlement Capable):**
```
Receipt Type: UB-04 (837I) or CMS-1500 (837P)
Condition: Type of Bill = 011x (Inpatient) OR 013x (Outpatient-to-Inpatient)
Timing: Admission date within 30 days of prior discharge date
Linkage: Patient ID match + same guarantor/policy
```

**Supporting Evidence Required:**
- Original discharge summary (CCD/C-CDA document)
- Readmission H&P note
- Diagnosis codes (ICD-10) for relatedness determination

**Settlement Decision Logic:**
```
IF readmission_date - discharge_date <= 30 days
AND readmission_MDC == original_MDC OR readmission_DRG in related_DRG_family
AND NOT trauma_code_present
AND NOT scheduled_admission_flag
THEN trigger_payout
```

### Payout Structure

| Component | Calculation |
|-----------|-------------|
| **Base Payout** | Lesser of: (a) Actual readmission charges, (b) Coverage limit |
| **Deductible** | Per-occurrence deductible applied first |
| **Coinsurance** | Clinic retains X% of covered amount |
| **Maximum** | Per-occurrence and annual aggregate limits |

**Payout Formula:**
```
Payout = MIN(actual_charges, coverage_limit) - deductible
Payout = Payout * (1 - coinsurance_rate)
Payout = MIN(Payout, remaining_aggregate)
```

### Settlement Mode
**Hybrid (Auto-Triggered, Human-Verified)**

- Auto-detection via 837I claim monitoring
- Algorithm flags potential triggers
- Clinical reviewer confirms relatedness (< 4 hour SLA)
- Settlement authorized within 24 hours of confirmation

### Settlement Timeline
| Phase | Duration |
|-------|----------|
| Trigger Detection | Real-time to 48 hours |
| Relatedness Review | 4-24 hours |
| Settlement Authorization | 24 hours |
| Funds Transfer | 24-48 hours |
| **Total** | **72 hours - 5 days** |

### Premium Calculation Formula

```
Monthly Premium = Base_Rate * Risk_Multiplier * Volume_Factor * Experience_Mod

Where:
  Base_Rate = Coverage_Limit * 0.018 (1.8% monthly)

  Risk_Multiplier = f(procedure_type, hospital_quality_score, patient_acuity)
    - Low Risk (elective, top-quartile hospital): 0.7
    - Medium Risk (standard procedures): 1.0
    - High Risk (complex, high-comorbidity): 1.5

  Volume_Factor = (Expected_Discharges / 100) ^ 0.85

  Experience_Mod = Historical_Readmission_Rate / Expected_Rate
    - Capped at [0.75, 1.50]
```

### Risk Parameters

| Parameter | Source | Weight |
|-----------|--------|--------|
| Hospital CMS Star Rating | CMS Hospital Compare | 20% |
| Historical Readmission Rate | CMS/Internal Data | 30% |
| Case Mix Index | Claims Data | 15% |
| Discharge Destination | Discharge Data | 15% |
| Patient Age/Comorbidity | Clinical Data | 20% |

**Underwriting Thresholds:**
- Decline if readmission rate > 1.5x national average
- Require higher deductible if CMI > 1.8
- Mandatory quality improvement plan if experience mod > 1.25

### Sample Pricing

| Tier | Coverage Limit | Deductible | Coinsurance | Monthly Premium* | Annual Aggregate |
|------|----------------|------------|-------------|------------------|------------------|
| **Basic** | $15,000 | $2,500 | 20% | $180/discharge | $150,000 |
| **Standard** | $20,000 | $1,500 | 15% | $290/discharge | $300,000 |
| **Premium** | $30,000 | $1,000 | 10% | $450/discharge | $500,000 |

*Premium based on medium-risk profile, 100 discharges/month expected

---

## Module 2: Surgical Complication Warranty (90-Day)

### Module Name
**SCW-90: Ninety-Day Surgical Complication Warranty**

### Description
Warrants that surgical procedures will be performed to professional standards, covering the cost of remediation if defined complications occur within 90 days. The clinic guarantees their surgical quality and absorbs the financial risk of complications.

### Target Use Case
- **Primary**: Elective surgical procedures (orthopedic, bariatric, general)
- **Secondary**: Ambulatory surgical center (ASC) procedures
- **Ideal Candidates**: High-volume procedures with well-defined complication profiles

### Coverage Terms

**What's Covered:**
- Surgical site infection requiring intervention
- Wound dehiscence requiring repair
- Implant failure/revision within 90 days
- Hemorrhage requiring return to OR
- Anastomotic leak (GI procedures)
- Deep vein thrombosis/pulmonary embolism
- Nerve injury requiring treatment

**Exclusions:**
- Complications from patient non-compliance
- Pre-existing conditions not disclosed
- Complications arising from subsequent procedures (other providers)
- Expected complications disclosed in informed consent
- Complications from fortuitous events (falls, accidents)
- Cosmetic outcomes (unless objective criteria defined)

### Trigger Definition

**Primary Trigger:**
```
Receipt Type: 837P (Professional) or 837I (Institutional)
Condition:
  - CPT code in complication_intervention_set
  - Diagnosis code indicates post-surgical complication (T81.x, T84.x, etc.)
  - Date of service within 90 days of index procedure
  - Same anatomical site/related body system
```

**Complication Code Sets:**
```yaml
surgical_site_infection:
  diagnosis: [T81.41XA, T81.42XA, T81.43XA, T81.44XA]
  procedures: [10180, 10181, 11042-11047] # I&D, debridement

wound_dehiscence:
  diagnosis: [T81.31XA, T81.32XA, T81.33XA]
  procedures: [12001-12057, 13100-13160] # Wound repair

implant_complication:
  diagnosis: [T84.0XXA - T84.9XXA]
  procedures: [Revision codes specific to implant type]

hemorrhage:
  diagnosis: [T81.01XA, T81.02XA]
  procedures: [Control hemorrhage codes, Return to OR]
```

**Supporting Evidence:**
- Operative report from index procedure
- Complication event documentation
- Return to OR report (if applicable)

### Payout Structure

| Complication Category | Base Payout | Severity Multiplier |
|-----------------------|-------------|---------------------|
| Minor (office-based treatment) | $2,500 | 1.0x |
| Moderate (outpatient procedure) | $8,000 | 1.5x |
| Major (return to OR/admission) | $25,000 | 2.0x |
| Catastrophic (extended stay/ICU) | $45,000 | 3.0x |

**Payout Formula:**
```
Payout = Base_Payout * Severity_Multiplier
Payout = MIN(Payout, actual_remediation_cost)
Payout = MIN(Payout, coverage_limit - YTD_paid)
```

### Settlement Mode
**Hybrid (Human-Initiated, Data-Verified)**

- Surgeon or patient reports complication
- Claims data validates occurrence
- Medical director reviews clinical documentation
- Settlement within 5 business days

### Settlement Timeline
| Phase | Duration |
|-------|----------|
| Complication Report | Patient/provider initiated |
| Claims Verification | 24-48 hours |
| Clinical Review | 2-3 business days |
| Settlement Authorization | 24 hours |
| Funds Transfer | 24-48 hours |
| **Total** | **5-7 business days** |

### Premium Calculation Formula

```
Per-Procedure Premium = Base_Rate * Procedure_Risk_Class * Surgeon_Factor * Facility_Factor

Where:
  Base_Rate = f(procedure_category)
    - Minor procedures: $75
    - Moderate procedures: $250
    - Major procedures: $600
    - Complex procedures: $1,200

  Procedure_Risk_Class (from CMS complication rates):
    - Low (< 2% complication rate): 0.8
    - Medium (2-5%): 1.0
    - High (5-10%): 1.4
    - Very High (> 10%): 2.0

  Surgeon_Factor = f(experience, board_certification, volume)
    - High-volume, board-certified: 0.85
    - Standard: 1.0
    - Low-volume: 1.25

  Facility_Factor = f(accreditation, infection_rates, safety_scores)
    - Top-tier (Leapfrog A): 0.9
    - Standard: 1.0
    - Below-average: 1.3
```

### Risk Parameters

| Parameter | Source | Weight |
|-----------|--------|--------|
| Procedure Complication Rate (National) | CMS/NSQIP | 25% |
| Surgeon Complication Rate | Claims/Registry | 25% |
| Facility HAI Rates | CMS Hospital Compare | 20% |
| Patient ASA Class | Clinical Data | 15% |
| Procedure Complexity (RVU) | CMS Fee Schedule | 15% |

### Sample Pricing

| Tier | Coverage Limit | Deductible | Monthly Premium* | Per-Procedure Premium** |
|------|----------------|------------|------------------|-------------------------|
| **Basic** | $25,000 | $5,000 | $850 | $180 |
| **Standard** | $45,000 | $3,000 | $1,400 | $320 |
| **Premium** | $75,000 | $1,500 | $2,200 | $520 |

*Based on 50 procedures/month, medium complexity
**Average across procedure mix

---

## Module 3: No Surprise OOP Cap

### Module Name
**NSC-OOP: No Surprise Out-of-Pocket Cap Warranty**

### Description
Guarantees that patient out-of-pocket costs will not exceed a defined threshold for covered episodes of care. The clinic warrants cost predictability by absorbing charges that exceed the stated maximum.

### Target Use Case
- **Primary**: Self-pay patients with defined episodes
- **Secondary**: High-deductible health plan patients
- **Ideal Candidates**: Bundled payment arrangements, price-transparent procedures

### Coverage Terms

**What's Covered:**
- All patient responsibility amounts exceeding OOP cap
- Includes: deductibles, coinsurance, copays, balance billing
- Applies to: defined episode of care (DRG-based or time-bounded)

**Exclusions:**
- Services outside defined episode scope
- Non-covered services (cosmetic, experimental)
- Patient-elected upgrades (private room, etc.)
- Out-of-network services not pre-approved
- Services rendered after episode end date

**Episode Definitions:**
```yaml
surgical_episode:
  start: Date of procedure
  end: 90 days post-procedure
  scope: All related professional and facility services

maternity_episode:
  start: First prenatal visit
  end: 6 weeks postpartum
  scope: All routine and complication care

chronic_management_episode:
  start: Program enrollment
  end: 12 months or program completion
  scope: All program-defined services
```

### Trigger Definition

**Primary Trigger (Auto-Settlement Capable):**
```
Receipt Type: ERA (835) - Electronic Remittance Advice
Condition:
  - Cumulative patient_responsibility > OOP_cap
  - Services within episode date range
  - Services match episode service scope

Calculation:
  patient_responsibility = SUM(deductible + coinsurance + copay + denied_but_billed)
  trigger_amount = patient_responsibility - OOP_cap
  IF trigger_amount > 0 THEN trigger_payout(trigger_amount)
```

**Real-Time Monitoring:**
- 270/271 eligibility responses track accumulator status
- ERA (835) processing captures patient responsibility
- Running total maintained per episode

### Payout Structure

| Component | Calculation |
|-----------|-------------|
| **Trigger Threshold** | Defined OOP cap per episode |
| **Payout** | Actual patient responsibility exceeding cap |
| **Maximum** | Per-episode limit (typically 2x OOP cap) |

**Payout Formula:**
```
Current_OOP = SUM(all patient_responsibility in episode)
IF Current_OOP > OOP_Cap:
  Payout = Current_OOP - OOP_Cap
  Payout = MIN(Payout, per_episode_maximum - prior_payouts)
```

### Settlement Mode
**Auto (Continuous Monitoring)**

- ERA processing automatically updates OOP accumulator
- Threshold breach triggers immediate settlement authorization
- Patient receives credit or direct payment within 72 hours

### Settlement Timeline
| Phase | Duration |
|-------|----------|
| ERA Receipt | Real-time to 5 days |
| Accumulator Update | Immediate |
| Threshold Detection | Immediate |
| Settlement Authorization | Auto (< 1 hour) |
| Patient Notification | Same day |
| Credit/Payment | 24-72 hours |
| **Total** | **1-5 days from ERA** |

### Premium Calculation Formula

```
Episode Premium = Expected_OOP_Excess * Load_Factor * Utilization_Adjustment

Where:
  Expected_OOP_Excess = Integral from OOP_Cap to infinity of [OOP_Distribution(x) * (x - OOP_Cap) dx]

  Simplified:
  Expected_OOP_Excess = Probability(OOP > Cap) * E[OOP | OOP > Cap] - OOP_Cap

  Load_Factor = 1.35 (admin + margin)

  Utilization_Adjustment = f(patient_demographics, procedure_type, payer_mix)
    - Low utilization expected: 0.85
    - Standard: 1.0
    - High utilization expected: 1.25
```

**Pricing Model Inputs:**
- Historical OOP distribution for procedure/episode type
- Patient insurance status and plan design
- Procedure pricing and typical charge patterns

### Risk Parameters

| Parameter | Source | Weight |
|-----------|--------|--------|
| Procedure Expected Charges | Claims Data | 30% |
| Patient Insurance Design | Eligibility Data | 25% |
| Historical OOP Distribution | Claims Analysis | 25% |
| Complication Probability | Clinical Data | 20% |

### Sample Pricing

| Tier | OOP Cap | Per-Episode Max | Episode Premium | Annual Premium* |
|------|---------|-----------------|-----------------|-----------------|
| **Basic** | $5,000 | $10,000 | $350 | $2,800 |
| **Standard** | $3,500 | $7,500 | $525 | $4,200 |
| **Premium** | $2,000 | $5,000 | $750 | $6,000 |

*Based on 8 covered episodes/year average

---

## Module 4: Outcome Guarantee (Recovery Program)

### Module Name
**OG-RP: Outcome Guarantee for Recovery Programs**

### Description
Warrants that patients who follow prescribed protocols will achieve defined outcomes. If the patient is compliant but outcomes fail to meet criteria, the program is extended at no cost or a refund is provided.

### Target Use Case
- **Primary**: Physical therapy / rehabilitation programs
- **Secondary**: Weight management / metabolic health programs
- **Tertiary**: Mental health treatment programs with measurable outcomes
- **Ideal Candidates**: Programs with objective outcome measures and clear protocols

### Coverage Terms

**What's Covered:**
- Program extension (additional sessions) if outcome not achieved
- Alternative: Partial or full refund of program fees
- Additional assessments needed to verify outcome status

**Exclusions:**
- Patient non-compliance with protocol (< 80% adherence)
- Outcomes affected by new injury/illness during program
- Patient voluntary withdrawal
- Outcomes outside defined measurement window
- Subjective outcomes without objective measurement criteria

**Outcome Definitions (Examples):**
```yaml
orthopedic_rehab:
  metric: Functional outcome score (KOOS, HOOS, etc.)
  target: Improvement >= MCID from baseline
  timeline: By program completion (typically 12 weeks)

weight_management:
  metric: Body weight or BMI
  target: >= 5% weight loss from baseline
  timeline: 12-week program completion

chronic_pain:
  metric: Pain score (VAS/NRS)
  target: >= 30% reduction from baseline
  timeline: 8-week program completion

mental_health:
  metric: Validated assessment (PHQ-9, GAD-7)
  target: >= 50% score reduction OR below clinical threshold
  timeline: 12-week program completion
```

### Trigger Definition

**Primary Trigger (Hybrid):**
```
Data Required:
  - Baseline assessment score (program start)
  - Final assessment score (program end)
  - Compliance tracking data (attendance, homework, etc.)

Trigger Condition:
  IF compliance_rate >= 80%
  AND final_score NOT meeting target
  AND no disqualifying_events
  THEN trigger_outcome_guarantee

Disqualifying Events:
  - New diagnosis affecting outcome
  - Injury during program unrelated to program activities
  - Medication change affecting outcome
  - Voluntary withdrawal
```

**Compliance Verification:**
- Session attendance (from scheduling/billing system)
- Home exercise completion (patient app/portal)
- Assessment completion at required intervals

### Payout Structure

| Outcome Status | Benefit |
|----------------|---------|
| **Partial Achievement** (50-99% of target) | Program extension: 4 additional sessions |
| **Minimal Achievement** (25-49% of target) | Program extension: 8 additional sessions |
| **No Achievement** (< 25% of target) | Full program extension OR 50% refund |

**Alternative Refund Option:**
```
Refund_Amount = Program_Fee * Refund_Percentage * Compliance_Factor

Where:
  Refund_Percentage = f(outcome_achievement_level)
  Compliance_Factor = MIN(1.0, compliance_rate / 0.80)
```

### Settlement Mode
**Hybrid (Assessment-Triggered, Clinical-Verified)**

- Final assessment auto-captured from EHR/assessment system
- Algorithm calculates outcome achievement
- Clinical review confirms no disqualifying events
- Patient chooses extension vs. refund

### Settlement Timeline
| Phase | Duration |
|-------|----------|
| Final Assessment | Program completion date |
| Outcome Calculation | Immediate (automated) |
| Compliance Verification | 24-48 hours |
| Clinical Review | 2-3 business days |
| Patient Choice (extension/refund) | 5 business days |
| Settlement Execution | 3-5 business days |
| **Total** | **7-14 days** |

### Premium Calculation Formula

```
Program Premium = Program_Fee * Guarantee_Rate * Risk_Adjustment

Where:
  Guarantee_Rate = Historical_Failure_Rate * Benefit_Cost_Factor * Load

  Historical_Failure_Rate = f(program_type, population)
    - Typical range: 15-35%

  Benefit_Cost_Factor = Average_Payout / Program_Fee
    - Extension: ~0.3 (assuming 4-8 sessions = 30% of program)
    - Refund: ~0.5 (assuming 50% refund)

  Load = 1.40 (admin + margin + adverse selection buffer)

  Risk_Adjustment = f(patient_baseline, program_difficulty, provider_track_record)
```

### Risk Parameters

| Parameter | Source | Weight |
|-----------|--------|--------|
| Historical Program Success Rate | Program Data | 35% |
| Patient Baseline Severity | Initial Assessment | 25% |
| Provider/Therapist Track Record | Historical Data | 20% |
| Program Protocol Fidelity | Quality Metrics | 10% |
| Patient Demographics | Enrollment Data | 10% |

### Sample Pricing

| Tier | Coverage Level | Program Fee Basis | Premium (% of fee) | Sample Premium* |
|------|----------------|-------------------|-------------------|-----------------|
| **Basic** | Extension only (4 sessions) | $2,000 | 8% | $160 |
| **Standard** | Extension (8 sessions) + 25% refund option | $2,000 | 12% | $240 |
| **Premium** | Full extension + 50% refund option | $2,000 | 18% | $360 |

*Based on $2,000 program fee, medium-risk population

---

## Module 5: Post-Op Follow-Up Coverage (14-Day)

### Module Name
**PFC-14: Fourteen-Day Post-Operative Follow-Up Coverage**

### Description
Covers the cost of unplanned follow-up care within 14 days of surgery when complications or concerns arise that require clinical evaluation. Bridges the gap between routine follow-up and full complication coverage.

### Target Use Case
- **Primary**: Ambulatory/outpatient surgical procedures
- **Secondary**: Minor surgical procedures in office settings
- **Ideal Candidates**: High-volume, lower-acuity procedures where quick follow-up prevents escalation

### Coverage Terms

**What's Covered:**
- Unscheduled office/clinic visits within 14 days
- Urgent care visits for surgical site concerns
- Wound care and dressing changes
- Minor interventions (suture removal complications, drain management)
- Phone/telehealth consultations resulting in visit
- Diagnostic imaging for concern evaluation
- Lab work for infection workup

**Exclusions:**
- Scheduled/routine post-op visits (included in global surgical fee)
- Emergency department visits (covered under SCW-90 if applicable)
- Complications requiring return to OR (covered under SCW-90)
- Issues unrelated to surgical procedure
- Patient-initiated cosmetic concerns
- Follow-up beyond 14-day window

### Trigger Definition

**Primary Trigger (Auto-Settlement Capable):**
```
Receipt Type: 837P (Professional Claims)
Condition:
  - CPT code = E/M visit (99201-99215, 99241-99245) OR
  - CPT code = wound care (97597-97598, 11042-11047) OR
  - CPT code = telehealth visit with surgical follow-up

  AND Date of service within 14 days of procedure
  AND Modifier != -58, -78, -79 (not included in global)
  AND Diagnosis related to procedure (post-op codes, surgical site)

Real-time eligibility check:
  - 270/271 verifies patient coverage
  - Links to index procedure via patient ID + date logic
```

**Smart Detection:**
- Monitors appointment scheduling for "urgent" or "concern" flags
- Tracks nurse triage calls mentioning surgical site
- Patient portal messages indicating issues

### Payout Structure

| Service Category | Fixed Payout | Maximum per Episode |
|------------------|--------------|---------------------|
| Telehealth/Phone Consult | $50 | 2 consults |
| Office Visit (Level 1-2) | $125 | 2 visits |
| Office Visit (Level 3-4) | $200 | 1 visit |
| Wound Care | $150 | 2 services |
| Diagnostic Imaging | $300 | 1 study |
| Lab Panel | $100 | 1 panel |

**Per-Procedure Episode Maximum:** $600

**Payout Formula:**
```
Per_Service_Payout = Fixed_Rate[service_category]
Episode_Payout = SUM(Per_Service_Payout) up to Episode_Maximum
```

### Settlement Mode
**Auto (Real-Time or Near-Real-Time)**

- Claims auto-adjudicate against trigger criteria
- Eligible claims receive immediate authorization
- Payment processed within 48 hours of claim

### Settlement Timeline
| Phase | Duration |
|-------|----------|
| Service Rendered | Day 0 |
| Claim Submission | 1-3 days |
| Auto-Adjudication | < 24 hours |
| Payment Processing | 24-48 hours |
| **Total** | **2-5 days** |

### Premium Calculation Formula

```
Per-Procedure Premium = Expected_Utilization * Average_Payout * Load_Factor

Where:
  Expected_Utilization = Probability of unplanned follow-up within 14 days
    - Typical range: 8-20% depending on procedure

  Average_Payout = Expected payout per triggered episode
    - Typical range: $150-$350

  Load_Factor = 1.30 (lower due to high automation)
```

**Simplified Formula:**
```
Premium = Base_Rate * Procedure_Complexity_Factor * Patient_Risk_Factor

Base_Rate by procedure category:
  - Minor (skin, simple): $15
  - Moderate (scope, excision): $35
  - Major (lap, open): $65
```

### Risk Parameters

| Parameter | Source | Weight |
|-----------|--------|--------|
| Procedure Type/Complexity | CPT Analysis | 30% |
| Historical Unplanned Follow-up Rate | Claims Data | 30% |
| Patient Comorbidity Score | Clinical Data | 20% |
| Facility Infection Rates | CMS Data | 10% |
| Season (infection rates vary) | Calendar | 10% |

### Sample Pricing

| Tier | Episode Maximum | Services Covered | Per-Procedure Premium |
|------|-----------------|------------------|----------------------|
| **Basic** | $300 | Office visits only | $25 |
| **Standard** | $600 | Office + wound care + imaging | $45 |
| **Premium** | $1,000 | All services + extended to 21 days | $75 |

---

## Cross-Module Integration

### Stacking and Bundling

Modules can be combined for comprehensive coverage:

| Bundle | Modules | Combined Premium Discount |
|--------|---------|---------------------------|
| **Surgical Complete** | SCW-90 + PFC-14 | 15% |
| **Hospitalist Bundle** | RP-30 + NSC-OOP | 10% |
| **Episode Guarantee** | OG-RP + NSC-OOP | 12% |
| **Full Warranty Suite** | All 5 modules | 20% |

### Settlement Priority

When multiple modules may apply to same event:
1. PFC-14 (lowest severity, fastest settlement)
2. NSC-OOP (continuous, auto-settling)
3. RP-30 (readmission-specific)
4. SCW-90 (complication-specific)
5. OG-RP (program-completion gated)

### Data Requirements Summary

| Module | Primary Data Source | Settlement Speed |
|--------|---------------------|------------------|
| RP-30 | 837I/UB-04 | 72 hrs - 5 days |
| SCW-90 | 837P + Clinical Docs | 5-7 days |
| NSC-OOP | 835/ERA | 1-5 days |
| OG-RP | EHR Assessments | 7-14 days |
| PFC-14 | 837P | 2-5 days |

---

## Implementation Roadmap

### Phase 1 (Months 1-3): Foundation
- PFC-14: Simplest trigger logic, highest automation potential
- NSC-OOP: Clear financial trigger, no clinical judgment needed

### Phase 2 (Months 4-6): Complexity Addition
- RP-30: Requires relatedness determination
- Build clinical review workflows

### Phase 3 (Months 7-9): Full Suite
- SCW-90: Complex complication taxonomies
- OG-RP: Compliance tracking integration

### Phase 4 (Months 10-12): Optimization
- Machine learning for trigger detection
- Predictive risk scoring
- Real-time premium adjustment

---

## Appendix A: ICD-10 Code Sets

### Readmission-Related Codes
```
Post-procedural complications: T81.x
Implant complications: T84.x (orthopedic), T82.x (cardiac), T83.x (GU)
Surgical site infections: T81.4x
Post-procedural hemorrhage: T81.0x
```

### Surgical Complication Codes
```
Surgical wound disruption: T81.3x
Foreign body left during procedure: T81.5x
Vascular complications: T81.7x
Other post-procedural complications: T81.8x, T81.9x
```

## Appendix B: CPT Code References

### Follow-Up Visit Codes
```
Office visits: 99201-99215
Consultations: 99241-99245
Wound care: 97597-97598, 11042-11047
Telehealth: 99441-99443, 99421-99423
```

### Complication Intervention Codes
```
I&D: 10060-10180
Wound repair: 12001-13160
Hemorrhage control: 35201-35286
Revision procedures: Varies by specialty
```

---

## Document Control

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 1.0 | 2025-01-22 | DeInsure Product Team | Initial specification |

**Review Cycle:** Quarterly
**Next Review:** 2025-04-22

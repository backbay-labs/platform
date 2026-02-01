# DeInsure Technical Architecture

**Status:** Draft
**Version:** 0.1.0
**Audience:** system architects, implementers, integration partners, security reviewers

**Related:**
- Receipts: `docs/specs/backbay/run-receipt.md`
- Proof bundles: `docs/specs/backbay/proof-bundle.md`
- Platform architecture: `docs/architecture/backbay-platform-architecture.md`

---

## 0. Executive Summary

DeInsure is a **coverage exchange** enabling clinics to offer warranties on deployable care systems, with settlement via **verifiable receipts**. It bridges healthcare data standards (EDI X12, FHIR R4) with cryptographically-verifiable settlement primitives from the Opus platform.

**Core value proposition:** Transform opaque claims processing into transparent, receipt-driven settlement where every coverage event is auditable and every payout is triggered by verifiable clinical truth.

---

## 1. System Overview

### 1.1 Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              EXTERNAL DATA SOURCES                               │
│  EDI Gateway (834/837/835/270/271)  │  FHIR R4 APIs  │  Clearinghouses          │
└────────────────────────────────────────┬────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           DATA INTEGRATION LAYER                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐ │
│  │ EDI Parser  │  │ FHIR Client │  │ Eligibility │  │ Clearinghouse Adapters  │ │
│  │ (X12 ↔ JSON)│  │ (R4 Bundle) │  │   Cache     │  │ (Availity/Change HC)    │ │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────────────────┘ │
└────────────────────────────────────────┬────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              RECEIPTS ENGINE                                     │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────────┐  │
│  │ Event Ingestion     │  │ Receipt Generator   │  │ Receipt Store           │  │
│  │ (T1/T2 triggers)    │  │ (Canonical JSON)    │  │ (Merkle-indexed)        │  │
│  └─────────────────────┘  └─────────────────────┘  └─────────────────────────┘  │
└────────────────────────────────────────┬────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                            COVERAGE MODULE ENGINE                                │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────────┐  │
│  │ Policy Templates    │  │ Pricing Engine      │  │ Settlement Matcher      │  │
│  │ (YAML/JSON schema)  │  │ (actuarial models)  │  │ (receipt → payout)      │  │
│  └─────────────────────┘  └─────────────────────┘  └─────────────────────────┘  │
└────────────────────────────────────────┬────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                            CAPITAL POOL LAYER                                    │
│  ┌─────────────────────┐  ┌─────────────────────┐  ┌─────────────────────────┐  │
│  │ Reserve Manager     │  │ Tranche Engine      │  │ Liquidity Queue         │  │
│  │ (ratio enforcement) │  │ (senior/junior)     │  │ (deposit/withdrawal)    │  │
│  └─────────────────────┘  └─────────────────────┘  └─────────────────────────┘  │
└────────────────────────────────────────┬────────────────────────────────────────┘
                                         │
                                         ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                         OPUS PLATFORM INTEGRATION                                │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌────────────┐ ┌──────────┐│
│  │ Auto Clinic │  │ Protocols   │  │ Receipts    │  │ Sentinel   │ │ Cohorts  ││
│  │ (runtime)   │  │ (pathways)  │  │ (truth)     │  │ (fraud)    │ │ (measure)││
│  └─────────────┘  └─────────────┘  └─────────────┘  └────────────┘ └──────────┘│
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Data Flow Summary

```
[Clinical Event] → [EDI/FHIR Capture] → [Event Normalization] → [Receipt Generation]
                                                                        │
                                                                        ▼
[Capital Pool] ← [Settlement Execution] ← [Policy Matching] ← [Receipt Validation]
      │
      ▼
[Payout/Reserve Adjustment]
```

---

## 2. Data Integration Layer

### 2.1 EDI X12 Transaction Support

DeInsure processes the following EDI transaction sets:

| Transaction | Name | Direction | SLA | Purpose |
|-------------|------|-----------|-----|---------|
| **834** | Benefit Enrollment | Inbound | Batch (daily) | Member enrollment/disenrollment |
| **837** | Healthcare Claim | Inbound | Real-time/Batch | Professional (837P), Institutional (837I), Dental (837D) claims |
| **835** | Remittance Advice | Inbound | Batch | Payment/adjustment details |
| **270** | Eligibility Inquiry | Outbound | 1-20 sec | Real-time eligibility check |
| **271** | Eligibility Response | Inbound | 1-20 sec | Real-time eligibility response |
| **276** | Claim Status Request | Outbound | Near-real-time | Claim status inquiry |
| **277** | Claim Status Response | Inbound | Near-real-time | Claim status response |

#### 2.1.1 EDI Parser Architecture

```typescript
interface EDIParserConfig {
  transaction_type: "834" | "837" | "835" | "270" | "271" | "276" | "277";
  version: "5010" | "5010A1";  // X12 version
  validation_level: "syntax" | "semantic" | "business";
  error_threshold: number;  // max errors before rejection
}

interface ParsedEDITransaction {
  transaction_id: string;
  transaction_type: string;
  sender_id: string;
  receiver_id: string;
  timestamp: string;  // ISO 8601
  segments: EDISegment[];
  normalized_json: object;  // Canonical JSON representation
  validation_errors: ValidationError[];
}
```

#### 2.1.2 EDI-to-JSON Normalization

All EDI transactions are normalized to canonical JSON for downstream processing:

```json
{
  "edi_source": {
    "transaction_type": "837",
    "control_number": "000000001",
    "sender_id": "CLINIC_001",
    "receiver_id": "DEINSURE",
    "created_at": "2027-01-15T10:30:00Z"
  },
  "claim": {
    "claim_id": "CLM-2027-001234",
    "patient": {
      "member_id": "MBR-12345",
      "dob": "1985-03-15",
      "gender": "M"
    },
    "provider": {
      "npi": "1234567890",
      "taxonomy": "207Q00000X"
    },
    "service_lines": [
      {
        "line_number": 1,
        "procedure_code": "99213",
        "modifier": ["25"],
        "diagnosis_pointers": ["A"],
        "charge_amount": 150.00,
        "units": 1,
        "service_date": "2027-01-14"
      }
    ],
    "diagnoses": [
      {
        "code": "J06.9",
        "qualifier": "ABK",
        "pointer": "A"
      }
    ],
    "total_charge": 150.00
  }
}
```

### 2.2 FHIR R4 Integration

#### 2.2.1 CMS-0057-F Compliance (Mandatory January 2027)

DeInsure implements the CMS Interoperability and Prior Authorization Final Rule requirements:

| API | Purpose | FHIR Resources | Required By |
|-----|---------|----------------|-------------|
| **Patient Access API** | Member data access | Patient, Coverage, ExplanationOfBenefit, Claim | Jan 2027 |
| **Provider Access API** | Provider data exchange | Patient, Encounter, Condition, Procedure | Jan 2027 |
| **Prior Authorization API** | PA workflow | ServiceRequest, ClaimResponse, Task | Jan 2027 |
| **Payer-to-Payer API** | Coverage transitions | Coverage, ExplanationOfBenefit | Jan 2027 |

#### 2.2.2 FHIR Client Configuration

```typescript
interface FHIRClientConfig {
  base_url: string;
  auth: {
    type: "smart-on-fhir" | "oauth2" | "basic";
    client_id?: string;
    client_secret?: string;
    token_endpoint?: string;
    scopes?: string[];
  };
  capability_statement_url: string;
  supported_resources: string[];
  bulk_data_enabled: boolean;
  subscription_enabled: boolean;  // FHIR R4 Subscriptions for real-time
}
```

#### 2.2.3 FHIR Resource Mapping to Receipts

```yaml
# fhir-receipt-mapping.yaml
mappings:
  - fhir_resource: Claim
    receipt_trigger: procedure_completion
    tier: 1
    fields:
      - fhir_path: Claim.identifier
        receipt_field: claim_id
      - fhir_path: Claim.item.productOrService
        receipt_field: procedure_code
      - fhir_path: Claim.total.value
        receipt_field: charge_amount

  - fhir_resource: ClaimResponse
    receipt_trigger: adjudication_outcome
    tier: 2
    fields:
      - fhir_path: ClaimResponse.outcome
        receipt_field: adjudication_result
      - fhir_path: ClaimResponse.payment.amount
        receipt_field: payment_amount

  - fhir_resource: ServiceRequest
    receipt_trigger: prior_auth_decision
    tier: 2
    condition: status in ['approved', 'denied']
    fields:
      - fhir_path: ServiceRequest.status
        receipt_field: auth_decision
```

### 2.3 Clearinghouse Integration

#### 2.3.1 Supported Clearinghouses

| Clearinghouse | Integration Type | Transactions | Volume |
|---------------|-----------------|--------------|--------|
| **Availity** | API + SFTP | All X12 | Primary |
| **Change Healthcare** | API + AS2 | All X12 | Secondary |
| **Trizetto** | SFTP | 837/835 | Legacy |
| **Waystar** | API | 270/271, 276/277 | Real-time |

#### 2.3.2 Clearinghouse Adapter Interface

```typescript
interface ClearinghouseAdapter {
  name: string;
  submit_claim(claim: Claim837): Promise<SubmissionResult>;
  check_eligibility(request: EligibilityRequest): Promise<Eligibility271>;
  get_remittance(date_range: DateRange): Promise<Remittance835[]>;
  get_claim_status(claim_id: string): Promise<ClaimStatus277>;

  // Webhook handlers for real-time
  on_adjudication_complete(handler: (result: AdjudicationResult) => void): void;
  on_eligibility_change(handler: (change: EligibilityChange) => void): void;
}
```

### 2.4 Eligibility Cache

Real-time eligibility checking (270/271) has strict SLA requirements (1-20 seconds). DeInsure implements a multi-tier cache:

```
┌─────────────────────────────────────────────────────────────────┐
│                     ELIGIBILITY CACHE                            │
├─────────────────────────────────────────────────────────────────┤
│  L1: In-Memory (Redis)          TTL: 5 min     Hit rate: ~60%   │
│  L2: Database (PostgreSQL)      TTL: 24 hr     Hit rate: ~30%   │
│  L3: Clearinghouse (Live)       TTL: N/A       Fallback: 10%    │
└─────────────────────────────────────────────────────────────────┘
```

```typescript
interface EligibilityRecord {
  member_id: string;
  payer_id: string;
  coverage_type: "medical" | "dental" | "vision" | "pharmacy";
  effective_date: string;
  termination_date: string | null;
  plan_details: {
    plan_id: string;
    group_number: string;
    copay: Record<string, number>;
    deductible: DeductibleInfo;
    coinsurance: number;
    out_of_pocket_max: number;
  };
  verified_at: string;
  source: "cache" | "clearinghouse" | "fhir";
  cache_expires_at: string;
}
```

---

## 3. Receipts Engine

### 3.1 Settlement Trigger Taxonomy

DeInsure defines two tiers of settlement triggers based on confidence level and latency:

#### 3.1.1 Tier 1: Real-Time, High Confidence

These triggers fire immediately upon event occurrence with high settlement confidence:

| Trigger | Source | Latency | Confidence | Receipt Fields |
|---------|--------|---------|------------|----------------|
| **Eligibility Verification** | 270/271 | 1-20 sec | 99.5% | member_id, coverage_status, effective_date |
| **Pharmacy POS** | NCPDP D.0 | Real-time | 99.9% | ndc, quantity, days_supply, copay_paid |
| **Lab Result Delivery** | HL7v2 / FHIR | Minutes | 99% | loinc_code, result_value, reference_range |
| **Procedure Completion** | 837 Submission | Minutes | 95% | cpt_code, modifier, service_date, charge |

#### 3.1.2 Tier 2: Near-Real-Time, Post-2027

These triggers require FHIR R4 APIs mandated by CMS-0057-F:

| Trigger | Source | Latency | Confidence | Receipt Fields |
|---------|--------|---------|------------|----------------|
| **Prior Auth Decision** | FHIR PA API | Hours | 99% | auth_number, decision, valid_through |
| **Auto-Adjudication Outcome** | ClaimResponse | Hours | 98% | allowed_amount, patient_responsibility, denial_reason |
| **Clinical Event** | FHIR Subscription | Minutes | 95% | encounter_id, condition_code, observation_values |

### 3.2 Receipt Schema (DeInsure Extension)

DeInsure extends the Backbay `RunReceipt` schema for healthcare settlement:

```json
{
  "version": "2.0.0",
  "receipt_id": "rcpt_deinsure_2027011501234",
  "universe": {
    "id": "universe_deinsure",
    "name": "DeInsure Coverage Exchange"
  },
  "world": {
    "id": "world_clinic_001",
    "name": "Acme Medical Clinic",
    "version": "1.0.0"
  },
  "run": {
    "id": "run_20270115_clm_001234",
    "timestamp": "2027-01-15T10:35:00Z",
    "toolchain": "deinsure-settlement",
    "trigger": {
      "type": "procedure_completion",
      "tier": 1,
      "source": "837_professional"
    }
  },
  "healthcare": {
    "event_type": "claim_submission",
    "member": {
      "id_hash": "sha256(member_id)",
      "coverage_id": "cov_12345"
    },
    "provider": {
      "npi": "1234567890",
      "facility_id": "fac_001"
    },
    "service": {
      "procedure_code": "99213",
      "icd10_codes": ["J06.9"],
      "service_date": "2027-01-14",
      "charge_amount": 150.00
    },
    "coverage": {
      "policy_id": "pol_warranty_basic",
      "covered_amount": 135.00,
      "patient_responsibility": 15.00
    }
  },
  "artifacts": {
    "edi_837_hash": "sha256:abc123...",
    "eligibility_proof_hash": "sha256:def456...",
    "policy_snapshot_hash": "sha256:ghi789..."
  },
  "verdict": {
    "passed": true,
    "settlement_action": "payout",
    "settlement_amount": 135.00,
    "scores": {
      "eligibility_confidence": 0.995,
      "fraud_score": 0.02,
      "coverage_match": 1.0
    }
  }
}
```

### 3.3 Receipt Generation Pipeline

```
┌──────────────────────────────────────────────────────────────────────────┐
│                        RECEIPT GENERATION PIPELINE                        │
├──────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  [Event Stream] ──► [Deduplication] ──► [Normalization] ──► [Enrichment] │
│        │                  │                   │                  │       │
│        ▼                  ▼                   ▼                  ▼       │
│   Kafka/NATS         Idempotency         Canonical JSON      Eligibility │
│   event topic         key check          transformation       lookup     │
│                                                                  │       │
│                                                                  ▼       │
│  [Settlement Logic] ◄── [Policy Matching] ◄── [Fraud Check] ◄───┘       │
│        │                       │                   │                     │
│        ▼                       ▼                   ▼                     │
│   Payout calc            Template eval        Sentinel API              │
│   Reserve update         Coverage limits      Anomaly score             │
│                                                                          │
│                              │                                           │
│                              ▼                                           │
│                      [Receipt Assembly]                                  │
│                              │                                           │
│                              ▼                                           │
│  [Canonical Hash] ──► [Signature] ──► [Store] ──► [Settlement Queue]    │
│                                                                          │
└──────────────────────────────────────────────────────────────────────────┘
```

### 3.4 Receipt Store

Receipts are stored in a Merkle-indexed append-only store:

```typescript
interface ReceiptStore {
  // Write path
  insert(receipt: SignedReceipt): Promise<InsertResult>;

  // Read path
  get_by_id(receipt_id: string): Promise<SignedReceipt | null>;
  get_by_member(member_id_hash: string, options?: QueryOptions): Promise<SignedReceipt[]>;
  get_by_policy(policy_id: string, options?: QueryOptions): Promise<SignedReceipt[]>;
  get_by_time_range(start: Date, end: Date): Promise<SignedReceipt[]>;

  // Verification
  get_merkle_proof(receipt_id: string): Promise<MerkleProof>;
  verify_inclusion(receipt_id: string, root_hash: string): Promise<boolean>;

  // Aggregation
  get_settlement_summary(policy_id: string, period: Period): Promise<SettlementSummary>;
}
```

---

## 4. Coverage Module Schema

### 4.1 Policy Template Structure

```yaml
# coverage-templates/warranty-basic-v1.yaml
schema_version: "1.0.0"
template_id: "tmpl_warranty_basic"
name: "Basic Care Warranty"
description: "Standard warranty coverage for deployable care systems"

coverage:
  type: "warranty"
  effective_period:
    min_days: 30
    max_days: 365
    renewal: "annual"

  covered_services:
    - category: "preventive"
      procedure_codes:
        include: ["99381-99397", "G0402", "G0438", "G0439"]
      limits:
        annual_visits: 2
        per_visit_max: 250.00

    - category: "acute"
      procedure_codes:
        include: ["99201-99215"]
        exclude: ["99211"]  # Minimal service excluded
      limits:
        annual_max: 5000.00
        per_claim_max: 500.00
      waiting_period_days: 0

    - category: "diagnostic"
      procedure_codes:
        include_pattern: "^8[0-9]{4}$"  # Lab codes
      limits:
        annual_max: 2000.00
      requires:
        - "prior_auth_for_advanced_imaging"

  exclusions:
    - code_pattern: "^D[0-9]{4}$"  # Dental
    - code_pattern: "^V[0-9]{4}$"  # Vision
    - condition: "pre_existing"
      lookback_days: 180
    - condition: "cosmetic"
    - condition: "experimental"

pricing:
  model: "community_rated"
  base_premium_monthly: 125.00
  age_bands:
    - range: [0, 29]
      factor: 0.8
    - range: [30, 49]
      factor: 1.0
    - range: [50, 64]
      factor: 1.5
    - range: [65, 999]
      factor: 2.0
  geography_factors:
    - zip_prefix: "100"  # NYC
      factor: 1.3
    - zip_prefix: "900"  # LA
      factor: 1.2
  risk_adjustments:
    smoker: 1.25
    chronic_condition: 1.15

settlement:
  triggers:
    tier_1:
      - "eligibility_verification"
      - "procedure_completion"
      - "pharmacy_pos"
    tier_2:
      - "adjudication_outcome"
      - "prior_auth_decision"

  payout_rules:
    - trigger: "procedure_completion"
      condition: "covered_service AND within_limits"
      action: "immediate_payout"
      amount: "min(charge_amount * 0.9, per_claim_max)"

    - trigger: "adjudication_outcome"
      condition: "denied_at_payer"
      action: "queue_for_review"
      escalation: "dispute_review"

dispute:
  path:
    - level: "automated_review"
      sla_hours: 24
      resolver: "rules_engine"
    - level: "clinical_review"
      sla_hours: 72
      resolver: "clinical_reviewer"
    - level: "arbitration"
      sla_days: 30
      resolver: "third_party_arbitrator"

  appeal_window_days: 180
  max_appeals: 2

metadata:
  version: "1.2.0"
  effective_date: "2027-01-01"
  created_by: "actuarial_team"
  approved_by: "compliance_officer"
  regulatory_filing: "DOI-2026-12345"
```

### 4.2 Policy Instance

When a clinic purchases coverage, a policy instance is created:

```typescript
interface PolicyInstance {
  policy_id: string;
  template_id: string;
  template_version: string;

  holder: {
    clinic_id: string;
    name: string;
    npi: string;
    address: Address;
  };

  covered_population: {
    type: "defined_cohort" | "open_enrollment";
    member_count?: number;
    cohort_id?: string;
  };

  effective_period: {
    start: string;  // ISO date
    end: string;
    auto_renew: boolean;
  };

  premium: {
    monthly_amount: number;
    payment_schedule: "monthly" | "quarterly" | "annual";
    last_paid_through: string;
    status: "current" | "grace_period" | "lapsed";
  };

  limits_used: {
    annual_total: number;
    by_category: Record<string, number>;
    by_member: Record<string, number>;
  };

  state: "active" | "suspended" | "terminated" | "pending";

  // Immutable audit trail
  amendments: PolicyAmendment[];
  created_at: string;
  updated_at: string;
}
```

### 4.3 Coverage Evaluation Engine

```typescript
interface CoverageEvaluator {
  // Real-time evaluation
  evaluate(
    claim: NormalizedClaim,
    policy: PolicyInstance,
    eligibility: EligibilityRecord
  ): Promise<CoverageDecision>;

  // Batch evaluation for reporting
  simulate_coverage(
    claims: NormalizedClaim[],
    policy: PolicyInstance
  ): Promise<SimulationResult>;

  // Limit checking
  check_limits(
    member_id: string,
    policy_id: string,
    category: string,
    amount: number
  ): Promise<LimitCheckResult>;
}

interface CoverageDecision {
  covered: boolean;
  covered_amount: number;
  patient_responsibility: number;
  denial_reason?: DenialReason;
  applied_rules: AppliedRule[];
  limits_remaining: LimitInfo;
  requires_prior_auth: boolean;
  settlement_tier: 1 | 2;
}
```

---

## 5. Capital Pool Architecture

### 5.1 Pool Structure

DeInsure implements a DeFi-inspired capital pool with healthcare-specific risk management:

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                           CAPITAL POOL STRUCTURE                                 │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                         SENIOR TRANCHE (70%)                             │   │
│  │  - First loss protection                                                 │   │
│  │  - Fixed yield: 6-8% APY                                                 │   │
│  │  - Principal protected (by junior tranche)                               │   │
│  │  - Withdrawal: 30-day notice                                             │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                 │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                         JUNIOR TRANCHE (20%)                             │   │
│  │  - First to absorb losses                                                │   │
│  │  - Variable yield: 12-20% APY (excess spread)                            │   │
│  │  - Higher risk / higher return                                           │   │
│  │  - Withdrawal: 90-day notice                                             │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                 │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                         RESERVE BUFFER (10%)                             │   │
│  │  - Catastrophic loss reserve                                             │   │
│  │  - Regulatory capital requirement                                        │   │
│  │  - No yield (held in stablecoins/treasuries)                             │   │
│  │  - Withdrawal: Requires governance approval                              │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 5.2 Reserve Ratio Management

```typescript
interface ReserveManager {
  // Core ratios
  MINIMUM_RESERVE_RATIO: 0.10;  // 10% minimum
  TARGET_RESERVE_RATIO: 0.15;   // 15% target
  MAXIMUM_RESERVE_RATIO: 0.25;  // 25% max (excess deployed)

  // Reserve calculation
  calculate_required_reserve(
    total_coverage_liability: number,
    risk_adjustment: number
  ): number;

  // Reserve actions
  check_reserve_adequacy(): ReserveStatus;
  trigger_reserve_replenishment(): Promise<ReplenishmentAction>;
  release_excess_reserves(): Promise<ReleaseAction>;

  // IBNR (Incurred But Not Reported) estimation
  estimate_ibnr(
    claims_history: ClaimRecord[],
    development_factors: DevelopmentFactor[]
  ): IBNREstimate;
}

interface ReserveStatus {
  current_ratio: number;
  required_reserve: number;
  actual_reserve: number;
  shortfall: number;
  status: "adequate" | "warning" | "critical";
  recommended_action: ReserveAction | null;
}
```

### 5.3 Deposit/Withdrawal Queue

```typescript
interface LiquidityQueue {
  // Deposits
  queue_deposit(
    depositor: string,
    amount: number,
    tranche: "senior" | "junior"
  ): Promise<DepositTicket>;

  process_deposits(): Promise<ProcessedDeposit[]>;

  // Withdrawals
  request_withdrawal(
    depositor: string,
    amount: number,
    tranche: "senior" | "junior"
  ): Promise<WithdrawalTicket>;

  // Withdrawal processing respects:
  // 1. Notice period (30d senior, 90d junior)
  // 2. Reserve ratio maintenance
  // 3. Pro-rata distribution if insufficient liquidity
  process_withdrawals(): Promise<ProcessedWithdrawal[]>;

  // Queue status
  get_queue_status(): QueueStatus;
  estimate_withdrawal_date(ticket_id: string): Date;
}

interface WithdrawalTicket {
  ticket_id: string;
  depositor: string;
  amount_requested: number;
  tranche: "senior" | "junior";
  requested_at: string;
  earliest_available: string;  // After notice period
  estimated_completion: string;
  status: "pending" | "processing" | "completed" | "partial" | "rejected";
}
```

### 5.4 Risk Segmentation

Pools are segmented by coverage type to isolate risk:

```yaml
# pool-configuration.yaml
pools:
  - pool_id: "pool_preventive"
    name: "Preventive Care Pool"
    coverage_types: ["preventive", "wellness"]
    risk_profile: "low"
    reserve_ratio: 0.08
    max_liability: 10000000

  - pool_id: "pool_acute"
    name: "Acute Care Pool"
    coverage_types: ["acute", "urgent"]
    risk_profile: "medium"
    reserve_ratio: 0.12
    max_liability: 25000000

  - pool_id: "pool_chronic"
    name: "Chronic Care Pool"
    coverage_types: ["chronic", "maintenance"]
    risk_profile: "high"
    reserve_ratio: 0.18
    max_liability: 15000000

  - pool_id: "pool_pharmacy"
    name: "Pharmacy Pool"
    coverage_types: ["pharmacy", "specialty_drug"]
    risk_profile: "high"
    reserve_ratio: 0.20
    max_liability: 20000000
```

---

## 6. Settlement Logic

### 6.1 Settlement State Machine

```
                              ┌──────────────┐
                              │   PENDING    │
                              │  (receipt    │
                              │  received)   │
                              └──────┬───────┘
                                     │
                        ┌────────────┼────────────┐
                        ▼            ▼            ▼
                 ┌──────────┐ ┌──────────┐ ┌──────────┐
                 │ ELIGIBLE │ │ INELIGIBLE│ │  REVIEW  │
                 │          │ │           │ │ REQUIRED │
                 └────┬─────┘ └─────┬─────┘ └────┬─────┘
                      │             │            │
                      ▼             ▼            ▼
               ┌──────────┐  ┌──────────┐  ┌──────────┐
               │ COVERAGE │  │  DENIED  │  │ MANUAL   │
               │  CHECK   │  │          │  │ REVIEW   │
               └────┬─────┘  └──────────┘  └────┬─────┘
                    │                           │
          ┌─────────┼─────────┐                 │
          ▼         ▼         ▼                 │
    ┌─────────┐ ┌────────┐ ┌────────┐          │
    │ COVERED │ │PARTIAL │ │  NOT   │          │
    │         │ │        │ │COVERED │          │
    └────┬────┘ └───┬────┘ └───┬────┘          │
         │          │          │               │
         └──────────┴──────────┴───────────────┘
                           │
                           ▼
                    ┌──────────┐
                    │ SETTLE-  │
                    │  MENT    │
                    │ QUEUED   │
                    └────┬─────┘
                         │
              ┌──────────┼──────────┐
              ▼          ▼          ▼
       ┌──────────┐ ┌────────┐ ┌────────┐
       │  PAID    │ │ PARTIAL│ │  HELD  │
       │          │ │  PAID  │ │(dispute)│
       └──────────┘ └────────┘ └────────┘
```

### 6.2 Settlement Executor

```typescript
interface SettlementExecutor {
  // Core settlement
  execute_settlement(
    receipt: SignedReceipt,
    coverage_decision: CoverageDecision,
    pool_id: string
  ): Promise<SettlementResult>;

  // Batch settlement (end of day)
  batch_settle(
    settlements: PendingSettlement[],
    pool_id: string
  ): Promise<BatchSettlementResult>;

  // Reversal (for disputes)
  reverse_settlement(
    settlement_id: string,
    reason: ReversalReason
  ): Promise<ReversalResult>;

  // Reconciliation
  reconcile_pool(
    pool_id: string,
    period: Period
  ): Promise<ReconciliationReport>;
}

interface SettlementResult {
  settlement_id: string;
  receipt_id: string;
  pool_id: string;

  amounts: {
    gross_settlement: number;
    reserve_contribution: number;  // To replenish reserves
    net_payout: number;
  };

  pool_state: {
    pre_balance: number;
    post_balance: number;
    reserve_ratio: number;
  };

  execution: {
    timestamp: string;
    block_number?: number;  // If on-chain
    transaction_hash?: string;
  };

  status: "completed" | "pending" | "failed";
}
```

### 6.3 Payout Calculation

```typescript
function calculate_payout(
  claim: NormalizedClaim,
  policy: PolicyInstance,
  coverage: CoverageDecision
): PayoutCalculation {

  // Step 1: Determine allowed amount
  const allowed_amount = Math.min(
    claim.charge_amount,
    coverage.covered_amount,
    get_remaining_limit(policy, claim.category)
  );

  // Step 2: Apply cost sharing
  const deductible_applied = apply_deductible(
    allowed_amount,
    policy,
    claim.member_id
  );

  const coinsurance = (allowed_amount - deductible_applied) *
    policy.coinsurance_rate;

  const copay = get_copay(policy, claim.service_type);

  // Step 3: Calculate patient responsibility
  const patient_responsibility = Math.min(
    deductible_applied + coinsurance + copay,
    get_remaining_oop_max(policy, claim.member_id)
  );

  // Step 4: Calculate payout
  const payout = allowed_amount - patient_responsibility;

  return {
    charge_amount: claim.charge_amount,
    allowed_amount,
    deductible_applied,
    coinsurance,
    copay,
    patient_responsibility,
    payout,
    reserve_contribution: payout * RESERVE_CONTRIBUTION_RATE,
    net_payout: payout * (1 - RESERVE_CONTRIBUTION_RATE)
  };
}
```

---

## 7. Security and Privacy (HIPAA)

### 7.1 Data Classification

| Classification | Examples | Storage | Transmission | Access |
|---------------|----------|---------|--------------|--------|
| **PHI** | Member name, DOB, SSN, diagnoses | Encrypted at rest (AES-256) | TLS 1.3 only | Role-based, audited |
| **ePHI** | Electronic health records, claims | Encrypted + access logged | TLS 1.3 + mTLS | MFA required |
| **De-identified** | Aggregate statistics, hashed IDs | Standard encryption | TLS 1.2+ | Restricted API |
| **Public** | Policy templates, general docs | Standard | HTTPS | Public |

### 7.2 HIPAA Safeguards Implementation

#### 7.2.1 Administrative Safeguards

```yaml
administrative_safeguards:
  security_officer: true
  workforce_training:
    frequency: "annual"
    topics: ["HIPAA", "security_awareness", "incident_response"]
  risk_analysis:
    frequency: "annual"
    methodology: "NIST_800-30"
  contingency_plan:
    backup_frequency: "daily"
    disaster_recovery_rto: "4_hours"
    disaster_recovery_rpo: "1_hour"
  business_associate_agreements:
    required_for: ["clearinghouses", "cloud_providers", "analytics_vendors"]
```

#### 7.2.2 Physical Safeguards

```yaml
physical_safeguards:
  data_center:
    provider: "aws"  # or "gcp", "azure"
    certifications: ["SOC2", "HIPAA", "HITRUST"]
    regions: ["us-east-1", "us-west-2"]
  workstation_security:
    encryption: "full_disk"
    auto_lock: "5_minutes"
    remote_wipe: true
  device_controls:
    usb_disabled: true
    screen_recording_blocked: true
```

#### 7.2.3 Technical Safeguards

```typescript
interface TechnicalSafeguards {
  access_control: {
    authentication: "oauth2_with_mfa";
    authorization: "rbac_with_abac";
    session_timeout_minutes: 15;
    failed_login_lockout: 5;
  };

  audit_controls: {
    log_all_phi_access: true;
    log_retention_days: 2555;  // 7 years
    immutable_logs: true;
    real_time_alerting: true;
  };

  integrity_controls: {
    data_validation: "schema_enforced";
    checksums: "sha256";
    digital_signatures: "ed25519";
  };

  transmission_security: {
    tls_version: "1.3";
    certificate_pinning: true;
    mtls_for_partners: true;
  };

  encryption: {
    at_rest: "aes-256-gcm";
    key_management: "aws_kms";  // or HSM
    key_rotation_days: 90;
  };
}
```

### 7.3 PHI Minimization in Receipts

Receipts are designed to minimize PHI while maintaining verifiability:

```typescript
interface PHIMinimization {
  // Never stored in receipts
  excluded: [
    "patient_name",
    "ssn",
    "address",
    "phone",
    "email",
    "medical_record_number"
  ];

  // Hashed before storage
  hashed: [
    "member_id",      // sha256(member_id + salt)
    "provider_npi",   // Optional: may be public
  ];

  // Stored as-is (required for settlement)
  included: [
    "procedure_code",     // CPT/HCPCS
    "diagnosis_pointer",  // Not the full code
    "service_date",
    "charge_amount",
    "coverage_decision"
  ];

  // Diagnosis codes: stored in separate encrypted envelope
  // Linked by reference, not embedded in receipt
  diagnosis_handling: "encrypted_reference";
}
```

### 7.4 Audit Logging

```typescript
interface AuditLog {
  log_id: string;
  timestamp: string;
  actor: {
    user_id: string;
    role: string;
    ip_address: string;
    user_agent: string;
  };
  action: {
    type: "create" | "read" | "update" | "delete" | "export";
    resource_type: string;
    resource_id: string;
    phi_accessed: boolean;
  };
  context: {
    reason: string;  // Business justification
    authorization: string;  // Policy that permitted access
  };
  result: "success" | "failure" | "partial";

  // Immutability
  previous_log_hash: string;
  log_hash: string;
}
```

---

## 8. API Specifications

### 8.1 API Overview

| API | Authentication | Rate Limit | Purpose |
|-----|---------------|------------|---------|
| **Coverage API** | OAuth 2.0 + SMART | 1000/min | Policy management, eligibility |
| **Claims API** | mTLS + API Key | 5000/min | Claim submission, status |
| **Settlement API** | mTLS + API Key | 500/min | Receipt queries, payouts |
| **Admin API** | OAuth 2.0 + MFA | 100/min | Pool management, reporting |
| **FHIR API** | SMART on FHIR | 1000/min | CMS-0057-F compliance |

### 8.2 Coverage API

```yaml
openapi: 3.1.0
info:
  title: DeInsure Coverage API
  version: 1.0.0

paths:
  /v1/policies:
    post:
      summary: Create a new policy
      requestBody:
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CreatePolicyRequest'
      responses:
        '201':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Policy'

  /v1/policies/{policy_id}:
    get:
      summary: Get policy details
      parameters:
        - name: policy_id
          in: path
          required: true
          schema:
            type: string
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Policy'

  /v1/eligibility/check:
    post:
      summary: Real-time eligibility check
      requestBody:
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/EligibilityRequest'
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/EligibilityResponse'
      x-sla:
        p50: 2s
        p99: 10s
        max: 20s

  /v1/coverage/evaluate:
    post:
      summary: Evaluate coverage for a service
      requestBody:
        content:
          application/json:
            schema:
              $ref: '#/components/schemas/CoverageEvaluationRequest'
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/CoverageDecision'

components:
  schemas:
    EligibilityRequest:
      type: object
      required:
        - member_id
        - service_date
      properties:
        member_id:
          type: string
        policy_id:
          type: string
        service_date:
          type: string
          format: date
        provider_npi:
          type: string
        service_type:
          type: string
          enum: [medical, dental, vision, pharmacy]

    EligibilityResponse:
      type: object
      properties:
        eligible:
          type: boolean
        coverage:
          $ref: '#/components/schemas/CoverageSummary'
        limits_remaining:
          $ref: '#/components/schemas/LimitsRemaining'
        verified_at:
          type: string
          format: date-time
        source:
          type: string
          enum: [cache, clearinghouse, fhir]
```

### 8.3 Settlement API

```yaml
paths:
  /v1/receipts:
    get:
      summary: List receipts
      parameters:
        - name: policy_id
          in: query
          schema:
            type: string
        - name: from_date
          in: query
          schema:
            type: string
            format: date
        - name: to_date
          in: query
          schema:
            type: string
            format: date
        - name: status
          in: query
          schema:
            type: string
            enum: [pending, settled, disputed]
      responses:
        '200':
          content:
            application/json:
              schema:
                type: array
                items:
                  $ref: '#/components/schemas/Receipt'

  /v1/receipts/{receipt_id}:
    get:
      summary: Get receipt with merkle proof
      parameters:
        - name: receipt_id
          in: path
          required: true
          schema:
            type: string
        - name: include_proof
          in: query
          schema:
            type: boolean
            default: false
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/ReceiptWithProof'

  /v1/settlements/{settlement_id}:
    get:
      summary: Get settlement details
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/Settlement'

  /v1/pools/{pool_id}/summary:
    get:
      summary: Get pool status and metrics
      responses:
        '200':
          content:
            application/json:
              schema:
                $ref: '#/components/schemas/PoolSummary'
```

### 8.4 Webhook Events

```typescript
interface WebhookEvent {
  event_id: string;
  event_type: WebhookEventType;
  timestamp: string;
  payload: object;
  signature: string;  // HMAC-SHA256
}

type WebhookEventType =
  | "eligibility.verified"
  | "eligibility.changed"
  | "claim.received"
  | "claim.adjudicated"
  | "receipt.created"
  | "settlement.completed"
  | "settlement.failed"
  | "dispute.opened"
  | "dispute.resolved"
  | "policy.activated"
  | "policy.terminated"
  | "pool.reserve_warning"
  | "pool.reserve_critical";
```

---

## 9. Infrastructure Requirements

### 9.1 Compute Architecture

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              INFRASTRUCTURE                                      │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                         EDGE LAYER                                       │   │
│  │  CloudFlare/Fastly WAF  │  DDoS Protection  │  SSL Termination          │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                        │                                        │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                         API GATEWAY                                      │   │
│  │  Kong/AWS API Gateway  │  Rate Limiting  │  Auth  │  Request Routing    │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                        │                                        │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                         SERVICES (K8s)                                   │   │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐      │   │
│  │  │ Coverage │ │  Claims  │ │Settlement│ │   EDI    │ │   FHIR   │      │   │
│  │  │ Service  │ │ Service  │ │ Service  │ │ Gateway  │ │ Gateway  │      │   │
│  │  └──────────┘ └──────────┘ └──────────┘ └──────────┘ └──────────┘      │   │
│  │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐                   │   │
│  │  │ Receipt  │ │   Pool   │ │ Sentinel │ │  Audit   │                   │   │
│  │  │ Engine   │ │ Manager  │ │ (Fraud)  │ │ Logger   │                   │   │
│  │  └──────────┘ └──────────┘ └──────────┘ └──────────┘                   │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                        │                                        │
│  ┌─────────────────────────────────────────────────────────────────────────┐   │
│  │                         DATA LAYER                                       │   │
│  │  PostgreSQL (Primary)  │  Redis (Cache)  │  Kafka (Events)              │   │
│  │  TimescaleDB (Metrics) │  S3 (Documents) │  Elasticsearch (Search)      │   │
│  └─────────────────────────────────────────────────────────────────────────┘   │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 9.2 Database Schema (Core Tables)

```sql
-- Policies
CREATE TABLE policies (
    policy_id UUID PRIMARY KEY,
    template_id VARCHAR(64) NOT NULL,
    holder_clinic_id UUID NOT NULL,
    effective_date DATE NOT NULL,
    termination_date DATE,
    premium_monthly DECIMAL(10,2) NOT NULL,
    state VARCHAR(20) NOT NULL,
    limits_json JSONB NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Members (PHI encrypted)
CREATE TABLE members (
    member_id UUID PRIMARY KEY,
    member_id_hash VARCHAR(64) NOT NULL UNIQUE,  -- For receipt lookups
    policy_id UUID REFERENCES policies(policy_id),
    phi_encrypted BYTEA NOT NULL,  -- AES-256 encrypted PHI
    effective_date DATE NOT NULL,
    termination_date DATE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Claims
CREATE TABLE claims (
    claim_id UUID PRIMARY KEY,
    member_id_hash VARCHAR(64) NOT NULL,
    policy_id UUID REFERENCES policies(policy_id),
    edi_transaction_id VARCHAR(64),
    claim_data_encrypted BYTEA NOT NULL,
    charge_amount DECIMAL(10,2) NOT NULL,
    service_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Receipts (append-only)
CREATE TABLE receipts (
    receipt_id VARCHAR(64) PRIMARY KEY,
    receipt_hash VARCHAR(64) NOT NULL UNIQUE,
    policy_id UUID REFERENCES policies(policy_id),
    claim_id UUID REFERENCES claims(claim_id),
    receipt_json JSONB NOT NULL,
    signature BYTEA,
    merkle_leaf_index BIGINT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Settlements
CREATE TABLE settlements (
    settlement_id UUID PRIMARY KEY,
    receipt_id VARCHAR(64) REFERENCES receipts(receipt_id),
    pool_id VARCHAR(64) NOT NULL,
    gross_amount DECIMAL(10,2) NOT NULL,
    reserve_contribution DECIMAL(10,2) NOT NULL,
    net_payout DECIMAL(10,2) NOT NULL,
    status VARCHAR(20) NOT NULL,
    executed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Capital Pools
CREATE TABLE capital_pools (
    pool_id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    total_capital DECIMAL(18,2) NOT NULL,
    senior_tranche DECIMAL(18,2) NOT NULL,
    junior_tranche DECIMAL(18,2) NOT NULL,
    reserve_buffer DECIMAL(18,2) NOT NULL,
    reserve_ratio DECIMAL(5,4) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Audit Log (immutable)
CREATE TABLE audit_logs (
    log_id UUID PRIMARY KEY,
    previous_log_hash VARCHAR(64),
    log_hash VARCHAR(64) NOT NULL,
    timestamp TIMESTAMPTZ NOT NULL,
    actor_id VARCHAR(64) NOT NULL,
    action_type VARCHAR(20) NOT NULL,
    resource_type VARCHAR(64) NOT NULL,
    resource_id VARCHAR(64),
    phi_accessed BOOLEAN NOT NULL,
    details_json JSONB,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_receipts_policy ON receipts(policy_id);
CREATE INDEX idx_receipts_created ON receipts(created_at);
CREATE INDEX idx_claims_member ON claims(member_id_hash);
CREATE INDEX idx_audit_timestamp ON audit_logs(timestamp);
CREATE INDEX idx_audit_actor ON audit_logs(actor_id);
```

### 9.3 Scaling Requirements

| Component | Baseline | Peak | Scaling Strategy |
|-----------|----------|------|------------------|
| **API Gateway** | 1000 RPS | 10000 RPS | Horizontal (auto-scale) |
| **Coverage Service** | 500 RPS | 5000 RPS | Horizontal |
| **Settlement Service** | 100 TPS | 1000 TPS | Horizontal + queue |
| **EDI Gateway** | 50 TPS | 500 TPS | Horizontal |
| **PostgreSQL** | 10K QPS | 50K QPS | Read replicas + sharding |
| **Redis** | 50K ops/s | 200K ops/s | Cluster mode |
| **Kafka** | 10K msg/s | 100K msg/s | Partition scaling |

### 9.4 Disaster Recovery

```yaml
disaster_recovery:
  rto: 4_hours  # Recovery Time Objective
  rpo: 1_hour   # Recovery Point Objective

  backup_strategy:
    database:
      type: "continuous_replication"
      secondary_region: "us-west-2"
      point_in_time_recovery: true
      retention_days: 35

    documents:
      type: "cross_region_replication"
      versioning: true

    receipts:
      type: "immutable_append_only"
      replication_factor: 3

  failover:
    automatic: true
    health_check_interval: 30s
    failover_threshold: 3_consecutive_failures
    dns_ttl: 60s
```

---

## 10. Migration Path

### 10.1 Phase 1: Pre-2027 (EDI-First)

**Timeline:** Now through December 2026

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                        PHASE 1: EDI-FIRST ARCHITECTURE                          │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│  Data Sources:                                                                  │
│  - EDI 270/271 (eligibility) ─────────────────────────────┐                    │
│  - EDI 837 (claims) ──────────────────────────────────────┤                    │
│  - EDI 835 (remittance) ──────────────────────────────────┼──► Integration     │
│  - Clearinghouse APIs (Availity, Change HC) ──────────────┘     Layer          │
│                                                                                 │
│  Settlement Triggers:                                                           │
│  - Tier 1 only (eligibility, procedure completion, pharmacy POS)               │
│  - Batch processing for claims adjudication                                     │
│                                                                                 │
│  Limitations:                                                                   │
│  - No real-time prior auth                                                      │
│  - Limited clinical event visibility                                            │
│  - Manual eligibility refresh (24hr cache)                                      │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

**Phase 1 Milestones:**

| Milestone | Target Date | Deliverables |
|-----------|-------------|--------------|
| **P1.1** | Q2 2026 | EDI parser (834/837/835/270/271), Clearinghouse adapters |
| **P1.2** | Q3 2026 | Receipt engine (Tier 1), Coverage module engine |
| **P1.3** | Q4 2026 | Capital pool v1, Settlement logic, Admin dashboard |
| **P1.4** | Q4 2026 | HIPAA audit, Penetration testing, SOC 2 prep |

### 10.2 Phase 2: FHIR Expansion (Post-January 2027)

**Timeline:** January 2027 through December 2027

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                      PHASE 2: FHIR R4 INTEGRATION                               │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│  New Data Sources (CMS-0057-F mandated):                                        │
│  - Patient Access API ─────────────────────────────────────┐                   │
│  - Provider Access API ────────────────────────────────────┤                   │
│  - Prior Authorization API ────────────────────────────────┼──► FHIR Gateway   │
│  - Payer-to-Payer API ─────────────────────────────────────┘                   │
│                                                                                 │
│  New Settlement Triggers (Tier 2):                                              │
│  - Prior auth decision (real-time)                                              │
│  - Auto-adjudication outcome (near-real-time)                                   │
│  - Clinical events via FHIR Subscriptions                                       │
│                                                                                 │
│  Benefits:                                                                      │
│  - Real-time prior auth visibility                                              │
│  - Faster settlement (hours → minutes)                                          │
│  - Richer clinical context for fraud detection                                  │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

**Phase 2 Milestones:**

| Milestone | Target Date | Deliverables |
|-----------|-------------|--------------|
| **P2.1** | Q1 2027 | FHIR R4 client, SMART on FHIR auth |
| **P2.2** | Q2 2027 | Prior Auth API integration, Tier 2 triggers |
| **P2.3** | Q3 2027 | FHIR Subscriptions (real-time events) |
| **P2.4** | Q4 2027 | Payer-to-Payer data exchange |

### 10.3 Phase 3: Full Integration (2028+)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                      PHASE 3: UNIFIED PLATFORM                                  │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                 │
│  Opus Platform Integration:                                                     │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐           │
│  │ Auto Clinic │  │  Protocols  │  │  Receipts   │  │  Sentinel   │           │
│  │             │◄─┤             │◄─┤             │◄─┤             │           │
│  │  Program    │  │  Pathway    │  │ Settlement  │  │   Fraud     │           │
│  │  Runtime    │  │  Versions   │  │   Truth     │  │  Detection  │           │
│  └─────────────┘  └─────────────┘  └─────────────┘  └─────────────┘           │
│         │                │                │                │                   │
│         └────────────────┴────────────────┴────────────────┘                   │
│                                    │                                            │
│                                    ▼                                            │
│                            ┌─────────────┐                                      │
│                            │   Cohorts   │                                      │
│                            │  Outcomes   │                                      │
│                            │ Measurement │                                      │
│                            └─────────────┘                                      │
│                                                                                 │
│  Features:                                                                      │
│  - Auto Clinic: Automated care program execution with coverage verification    │
│  - Protocols: Versioned clinical pathways linked to coverage policies          │
│  - Receipts: Unified settlement truth across all event types                   │
│  - Sentinel: ML-based fraud detection with clinical context                    │
│  - Cohorts: Outcomes measurement for value-based coverage                      │
│                                                                                 │
└─────────────────────────────────────────────────────────────────────────────────┘
```

### 10.4 Data Migration Strategy

```typescript
interface MigrationPlan {
  phase: "pre_2027" | "post_2027" | "full_integration";

  data_sources: {
    primary: DataSource[];
    deprecated: DataSource[];
    new: DataSource[];
  };

  migration_steps: [
    {
      step: "dual_write";
      description: "Write to both old and new systems";
      duration_weeks: 4;
      rollback: "disable_new_system_writes";
    },
    {
      step: "validation";
      description: "Compare outputs between systems";
      duration_weeks: 2;
      success_criteria: "99.9% match rate";
    },
    {
      step: "cutover";
      description: "Switch reads to new system";
      duration_weeks: 1;
      rollback: "switch_reads_back";
    },
    {
      step: "cleanup";
      description: "Deprecate old system";
      duration_weeks: 4;
    }
  ];

  compatibility: {
    backward_compatible_apis: true;
    version_header: "X-DeInsure-API-Version";
    sunset_period_months: 12;
  };
}
```

---

## 11. Appendix

### A. Glossary

| Term | Definition |
|------|------------|
| **EDI** | Electronic Data Interchange - standardized format for healthcare transactions |
| **FHIR** | Fast Healthcare Interoperability Resources - modern healthcare data standard |
| **Receipt** | Cryptographically-verifiable record of a coverage event |
| **Settlement** | The execution of a payout from a capital pool based on a receipt |
| **Tranche** | A slice of a capital pool with specific risk/return characteristics |
| **CMS-0057-F** | CMS Interoperability and Prior Authorization Final Rule |
| **HIPAA** | Health Insurance Portability and Accountability Act |
| **PHI** | Protected Health Information |
| **IBNR** | Incurred But Not Reported (claims reserve methodology) |

### B. Related Documents

- `docs/specs/backbay/run-receipt.md` - Receipt schema specification
- `docs/specs/backbay/proof-bundle.md` - Proof bundle layout
- `docs/architecture/backbay-platform-architecture.md` - Platform architecture
- `docs/philosophy/05-security-architecture.md` - Security principles

### C. Revision History

| Version | Date | Author | Changes |
|---------|------|--------|---------|
| 0.1.0 | 2027-01-22 | Architecture Team | Initial draft |

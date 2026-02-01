# Providence MVP Plan: The Security Commonwealth

**Version:** 1.0
**Date:** 2026-01-17
**Status:** Draft for Review

---

## 1. Executive Summary

- **Providence** is a decentralized security marketplace within Backbay, branded as "The Security Commonwealth" — a civic-themed exchange for verified protection, detection, and incident response services.
- **Core value proposition:** Buyers can validate signatures + evidence without trusting sellers; trust is cryptographically verifiable, not assumed.
- **Marketplace goods:** Wards (hardening policies), Sentinels (detections), Responders (IR playbooks), Verifiers (build validators), and Bounties (hunt/audit tasks).
- **Aegis integration:** Every artifact is signed via Aegis nodes with run receipts; verification is client-side (WASM) and transparency-log backed.
- **Adopt for MVP:** in-toto attestation format, Ed25519 signing (existing), EAS on Base (L2), receipt hash anchoring; defer SCITT, TEEs, and on-chain settlement.
- **Trust model:** Identity-based signing (Sigstore-inspired) + append-only evidence log + quorum verification; sybil resistance via stake-gating.
- **Existing Backbay plumbing** covers 70%+ of marketplace CRUD, listings, attestations, and incidents; Providence layers cluster-specific routing and governance.
- **MVP scope:** 12 user stories (P0/P1), 4-week sprint, "verify + publish + buy" loop complete with working Aegis-signed listings.
- **Key risk:** Key management UX and cold-start liquidity; mitigated by managed Aegis mode and seed content curation.
- **UX tone:** Civic/Commonwealth language — "Ledger," "Wardroom," "Covenant," "Sentinel Watch."
- **Success criteria:** End-to-end purchase + verification of a Sentinel by a buyer who validates signatures without trusting seller infrastructure.
- **Differentiation vs. SOC Prime / Immunefi:** Decentralized, permissionless publishing with cryptographic verification; not gated by vendor approval.

---

## 2. Research Findings

### 2.1 State of the Art: Supply Chain Security Standards

| Standard / Project | Purpose | Maturity | Key Insight |
|--------------------|---------|----------|-------------|
| **SLSA (v1.2)** | Framework for supply chain security levels (L0-L4) | Graduated (OpenSSF) | Incremental levels let us start at L1 (provenance) and add L2+ later; widely adopted baseline [slsa.dev] |
| **in-toto** | Attestation framework for software supply chain | CNCF Graduated | Lightweight Statement envelope + predicate model; already used by SLSA provenance; adopt as attestation format [in-toto.io] |
| **Sigstore** (Fulcio/Rekor/Cosign) | Keyless signing + transparency log | Production (OpenSSF) | Ephemeral keys + OIDC identity + public Rekor log; model for identity-based signing; evaluate Rekor vs. self-hosted log [docs.sigstore.dev] |
| **SCITT** (IETF) | Supply chain transparency + trust; eNotary model | Draft standard | Ideal long-term target; append-only log + detached payloads; defer for MVP due to spec immaturity [scitt.io, datatracker.ietf.org/group/scitt] |
| **CycloneDX / SPDX** | SBOM formats | Mature | CycloneDX preferred for security context (VEX, attestations); SPDX for license compliance [cyclonedx.org] |
| **TUF** | Secure software updates | CNCF Graduated | Role-based key hierarchy for update systems; useful reference for key rotation, defer full implementation [theupdateframework.io] |
| **OCI Artifacts** | Container/artifact signing | Production | Cosign/Notation for OCI registries; relevant if we ship container-based Sentinels [Microsoft Learn] |

### 2.2 Comparable Systems & Lessons

| System | Domain | What Worked | What Failed / Gaps | Lesson for Providence |
|--------|--------|-------------|-------------------|----------------------|
| **SOC Prime TDM** | Threat detection marketplace | Sigma rule exchange, vendor-agnostic, curator quality control | Centralized gate-keeping, not decentralized; no cryptographic provenance | Decentralize publishing; add cryptographic signatures to detections |
| **Immunefi** | Web3 bug bounties | $100M+ paid; tiered severity rewards; crypto payouts | Centralized triage; limited automation; disputes manual | Automate verification where possible; on-chain escrow for bounties |
| **HackerOne** | Enterprise bug bounties | Large researcher pool; workflow maturity | Closed ecosystem; no artifact provenance | Open, permissionless submission with signature requirements |
| **SigmaHQ** | OSS detection rules | Community contribution; GitHub-native | No marketplace economics; no signing | Add economic layer + signing to community model |
| **Rekor (Sigstore)** | Transparency log | Append-only, publicly auditable, Merkle proofs | Requires OIDC identity; not designed for marketplace | Use as transparency log component; extend identity model for pseudonymous sellers |

### 2.3 Adopt vs. Defer Table

| Component | Decision | Rationale |
|-----------|----------|-----------|
| **in-toto Attestation Format** | **Adopt** | CNCF graduated; used by SLSA; lightweight envelope; extensible predicates |
| **Ed25519 Signing** | **Adopt** | Already in Backbay (receipt.rs); fast, secure, well-supported |
| **EAS on Base (L2)** | **Adopt** | Existing integration in packages/membrane; cheap anchoring |
| **Receipt Hash Anchoring** | **Adopt** | Existing pattern; canonical JSON + SHA256/Keccak256 |
| **CycloneDX for SBOMs** | **Adopt** | Security-focused SBOM format; VEX support |
| **Sigma Rule Format** | **Adopt** | Industry standard for detection rules; platform-agnostic |
| **YARA Rules** | **Adopt** | Standard for file/malware detection |
| **Sigstore Model (ephemeral keys)** | **Partial Adopt** | Adopt identity-based concept; self-host transparency log vs. public Rekor |
| **SCITT** | **Defer** | Spec not finalized; adopt when IETF stabilizes |
| **TUF Key Hierarchy** | **Defer** | Over-engineered for MVP; revisit for key rotation |
| **TEE Attestation (SGX/SEV)** | **Defer** | Adds complexity; not required for MVP trust model |
| **TPM-based Attestation** | **Defer** | Hardware dependency; future enhancement for Aegis nodes |
| **On-chain Settlement (Solana)** | **Defer** | Existing stub; MVP can use L2 (EAS) + off-chain escrow |
| **WASM Sandbox Execution** | **Partial Adopt** | Use for client-side verification; defer for server-side workloads |

### 2.4 Key Technical Insights

1. **Provenance is the MVP anchor:** SLSA L1 (provenance attestation) is achievable immediately with existing receipt infrastructure.
2. **Identity-based > key-based:** Sigstore's ephemeral key model reduces key management burden; Providence can use Aegis node identity + short-lived signing keys.
3. **Transparency logs are essential:** Append-only logs (Rekor-style) make signing events auditable; self-hosted log acceptable for MVP.
4. **Detached payloads work:** SCITT's model of storing metadata on-log and payloads in object storage aligns with Backbay's existing artifact storage.
5. **Sybil resistance via stake:** Web3 bounty platforms (Immunefi, Hats) use stake/bond for quality signaling; adopt for verifier eligibility.

---

## 3. MVP Definition

### 3.1 Target User Personas

#### 3.1.1 Operator/Defender (Aegis Node Runner)
- **Who:** Security team member, sysadmin, or infrastructure operator
- **Goal:** Protect machines, sign production artifacts, earn verification fees
- **Context:** Runs Aegis node on protected infrastructure; wants passive income from verification work
- **Key needs:** Simple node setup, clear fee structure, reputation building

#### 3.1.2 Buyer (Protection Seeker)
- **Who:** Security engineer, CISO, or startup founder
- **Goal:** Acquire verified defenses without building from scratch
- **Context:** Needs detection rules, hardening baselines, or IR playbooks; skeptical of unverified sources
- **Key needs:** Verify seller claims cryptographically, understand what they're buying, easy deployment

#### 3.1.3 Seller (Security Content Creator)
- **Who:** Threat researcher, detection engineer, security consultant
- **Goal:** Monetize detection rules, playbooks, or verification services
- **Context:** Creates Sigma rules, YARA signatures, or hardening guides; wants distribution + revenue
- **Key needs:** Publish easily, set pricing, build reputation, get paid

#### 3.1.4 Arbiter/Verifier (Optional for MVP)
- **Who:** Trusted third-party security auditor or Aegis node with verifier role
- **Goal:** Adjudicate disputed claims, verify seller attestations
- **Context:** Has reputation at stake; earns fees for accurate verification
- **Key needs:** Clear verification criteria, dispute resolution workflow, slashing protection

### 3.2 User Stories (Prioritized)

#### P0 (Must Have for MVP)

| ID | Story | Acceptance Criteria |
|----|-------|---------------------|
| P0-1 | As a **Seller**, I can publish a Sentinel (detection rule) with Aegis signature | Rule uploaded, signed by Aegis node, listed on Providence with verified badge |
| P0-2 | As a **Buyer**, I can browse Providence listings and filter by type | Category filter (Ward/Sentinel/Responder/Verifier/Bounty), search works |
| P0-3 | As a **Buyer**, I can verify a listing's signature without trusting the seller | Client-side WASM verification returns pass/fail; shows signer identity |
| P0-4 | As a **Buyer**, I can purchase a Sentinel and download the artifact | Payment processed, artifact URL revealed, download works |
| P0-5 | As a **Seller**, I can set pricing for my listing (fixed price) | Price in USD/USDC, displayed on listing, collected on purchase |
| P0-6 | As an **Operator**, I can run Aegis node and sign artifacts | Node binary runs, generates keypair, signs artifacts, publishes signature |

#### P1 (Should Have)

| ID | Story | Acceptance Criteria |
|----|-------|---------------------|
| P1-1 | As a **Buyer**, I can see the seller's reputation score | Score displayed on profile; based on sales + verification outcomes |
| P1-2 | As a **Seller**, I can publish a Ward (hardening baseline) | Ward uploaded with policy YAML, signed, listed |
| P1-3 | As a **Buyer**, I can report a listing as fraudulent | Report submitted, flagged for review, seller notified |
| P1-4 | As an **Operator**, I can stake tokens to become a Verifier | Stake deposited, verifier role activated, eligible for verification tasks |
| P1-5 | As a **Buyer**, I can see verification evidence (receipt, attestations) | Evidence panel shows receipt hash, signer, timestamp, attestation chain |
| P1-6 | As a **Seller**, I can publish a Bounty (hunt/audit task) | Bounty created with requirements, escrow deposited, claimable by hunters |

#### P2 (Nice to Have)

| ID | Story | Acceptance Criteria |
|----|-------|---------------------|
| P2-1 | As a **Verifier**, I can attest to a listing's quality | Attestation recorded, quorum logic applied, affects listing badge |
| P2-2 | As a **Buyer**, I can dispute a purchase | Dispute filed, evidence submitted, arbiter assigned |
| P2-3 | As a **Seller**, I can publish a Responder (IR playbook) | Playbook uploaded with execution requirements, signed, listed |

### 3.3 MVP Done Criteria

**MVP is complete when:**
1. A Seller can publish a Sentinel (Sigma rule) signed by their Aegis node
2. A Buyer can browse, filter, and view listing details including verification evidence
3. A Buyer can verify the listing's signature client-side (WASM) and see pass/fail
4. A Buyer can purchase the Sentinel (fiat or USDC) and download the artifact
5. The receipt hash is anchored to EAS on Base
6. End-to-end latency from publish to purchasable < 60 seconds
7. No crashes or data loss in happy path

**Measurable success metrics:**
- 10+ test listings published with valid signatures
- 5+ test purchases completed end-to-end
- 100% signature verification accuracy
- < 3 second verification time (client-side)

---

## 4. Object Model & Schemas

### 4.1 Core Marketplace Goods

#### 4.1.1 Ward (Hardening Baseline)

**Definition:** A declarative security policy or hardening configuration that can be applied to infrastructure.

```typescript
interface Ward {
  // Identity
  id: string;                          // UUID
  version: string;                     // SemVer
  name: string;                        // "CIS-Ubuntu-22.04-L1"

  // Classification
  category: "os" | "cloud" | "container" | "application" | "network";
  target_platform: string[];           // ["ubuntu-22.04", "debian-12"]
  compliance_frameworks: string[];     // ["CIS", "NIST-800-53", "SOC2"]

  // Content
  policy_format: "yaml" | "json" | "rego" | "sentinel";
  policy_hash: string;                 // SHA256 of policy content
  policy_uri: string;                  // Storage URI

  // Evidence
  test_coverage: number;               // 0-100%
  test_results_hash?: string;          // Hash of test execution
  sbom_hash?: string;                  // If tooling included

  // Provenance
  created_by: "human" | "ai_assisted" | "ai_generated";
  source_repo?: string;                // Git repo if open source

  // Marketplace
  seller_id: string;
  price: MoneyAmount;
  license: LicenseType;

  // Trust
  aegis_signature: AegisSignature;
  receipt_hash: string;
  attestations: Attestation[];
}
```

#### 4.1.2 Sentinel (Detection Rule)

**Definition:** A detection signature or query that identifies threats, anomalies, or policy violations.

```typescript
interface Sentinel {
  // Identity
  id: string;
  version: string;
  name: string;                        // "Cobalt Strike Beacon DNS"

  // Classification
  detection_type: "sigma" | "yara" | "suricata" | "kql" | "spl" | "eql" | "custom";
  threat_category: string[];           // ["malware", "c2", "exfiltration"]
  mitre_attack: string[];              // ["T1071.004", "T1041"]
  severity: "low" | "medium" | "high" | "critical";

  // Content
  rule_hash: string;                   // SHA256 of rule content
  rule_uri: string;

  // Compatibility
  target_platforms: string[];          // ["splunk", "elastic", "sentinel"]
  min_log_sources: string[];           // ["dns", "proxy", "edr"]

  // Evidence
  detection_logic_review: boolean;     // Human-reviewed logic
  false_positive_rate?: number;        // Estimated FP rate
  test_dataset_hash?: string;          // Hash of test data

  // Provenance
  created_by: "human" | "ai_assisted" | "ai_generated";
  threat_intel_sources?: string[];     // Attribution

  // Marketplace
  seller_id: string;
  price: MoneyAmount;
  license: LicenseType;

  // Trust
  aegis_signature: AegisSignature;
  receipt_hash: string;
  attestations: Attestation[];
}
```

#### 4.1.3 Responder (IR Playbook)

**Definition:** An incident response playbook with optional automation that guides or executes containment/remediation.

```typescript
interface Responder {
  // Identity
  id: string;
  version: string;
  name: string;                        // "Ransomware Containment v2"

  // Classification
  incident_types: string[];            // ["ransomware", "data_breach"]
  automation_level: "manual" | "semi_auto" | "full_auto";

  // Content
  playbook_format: "markdown" | "yaml" | "json" | "bpmn";
  playbook_hash: string;
  playbook_uri: string;

  // Automation (if applicable)
  automation_runtime?: "python" | "bash" | "powershell" | "soar";
  automation_hash?: string;
  required_integrations?: string[];    // ["crowdstrike", "sentinel", "slack"]

  // Evidence
  tested_scenarios: string[];          // Tabletop or live test descriptions
  avg_containment_time?: number;       // Minutes, if measured

  // Risk
  destructive_actions: boolean;        // Does it isolate/wipe/block?
  requires_approval: boolean;          // Human-in-loop required?

  // Marketplace
  seller_id: string;
  price: MoneyAmount;
  license: LicenseType;

  // Trust
  aegis_signature: AegisSignature;
  receipt_hash: string;
  attestations: Attestation[];
}
```

#### 4.1.4 Verifier (Build/Provenance Validator)

**Definition:** A tool or service that validates reproducible builds, provenance, or artifact integrity.

```typescript
interface Verifier {
  // Identity
  id: string;
  version: string;
  name: string;                        // "Docker Image Provenance Checker"

  // Classification
  verification_type: "build_repro" | "provenance" | "sbom" | "signature" | "compliance";
  target_artifacts: string[];          // ["oci_image", "npm_package", "binary"]

  // Content
  verifier_runtime: "wasm" | "docker" | "binary" | "api";
  verifier_hash: string;
  verifier_uri: string;

  // Capabilities
  slsa_level_checked: number;          // 0-4
  checks_performed: string[];          // ["signature", "provenance", "sbom_completeness"]

  // Evidence
  conformance_tests_hash?: string;     // Test suite results
  false_negative_rate?: number;

  // Marketplace
  seller_id: string;
  price: MoneyAmount;                  // Per-verification or subscription
  license: LicenseType;

  // Trust
  aegis_signature: AegisSignature;
  receipt_hash: string;
  attestations: Attestation[];
}
```

#### 4.1.5 Bounty (Task)

**Definition:** A request for security work — threat hunting, auditing, red-teaming, or research.

```typescript
interface Bounty {
  // Identity
  id: string;
  title: string;                       // "Audit Smart Contract XYZ"

  // Classification
  bounty_type: "bug_bounty" | "audit" | "hunt" | "red_team" | "research";
  scope: BountyScope;

  // Requirements
  requirements_hash: string;           // Hash of detailed requirements
  requirements_uri: string;

  // Economics
  reward_pool: MoneyAmount;
  reward_tiers: RewardTier[];          // Severity-based payouts
  escrow_address?: string;             // On-chain escrow if applicable

  // Timeline
  start_date: string;                  // ISO 8601
  end_date: string;

  // Eligibility
  min_reputation_score?: number;
  required_credentials?: string[];     // ["OSCP", "verified_researcher"]

  // State
  status: "open" | "in_progress" | "under_review" | "completed" | "cancelled";
  submissions: BountySubmission[];

  // Marketplace
  poster_id: string;                   // Buyer posting the bounty

  // Trust
  aegis_signature: AegisSignature;     // Poster's signature
  receipt_hash: string;
}

interface BountyScope {
  in_scope: string[];                  // URLs, repos, contracts
  out_of_scope: string[];
  rules: string[];
}

interface RewardTier {
  severity: "info" | "low" | "medium" | "high" | "critical";
  min_reward: MoneyAmount;
  max_reward: MoneyAmount;
}

interface BountySubmission {
  id: string;
  hunter_id: string;
  submission_hash: string;             // Hash of submission content
  submission_uri: string;              // Encrypted storage
  severity_claim: string;
  status: "pending" | "accepted" | "rejected" | "duplicate";
  payout?: MoneyAmount;
  aegis_signature: AegisSignature;
}
```

### 4.2 Common Types

```typescript
interface AegisSignature {
  signer_id: string;                   // Aegis node ID
  public_key: string;                  // Ed25519 public key (hex)
  signature: string;                   // Ed25519 signature (hex)
  timestamp: string;                   // ISO 8601
  algorithm: "ed25519";
}

interface Attestation {
  id: string;
  attester_id: string;                 // Verifier node ID
  receipt_hash: string;                // What was attested
  verdict: "approve" | "reject";
  evidence_hash?: string;              // Additional evidence
  timestamp: string;
  signature: AegisSignature;
}

interface MoneyAmount {
  amount: number;
  currency: "USD" | "USDC" | "ETH" | "SOL";
}

type LicenseType =
  | "personal"
  | "commercial"
  | "commercial_resale"
  | "exclusive"
  | "open_source"
  | "custom";
```

### 4.3 Versioning & Compatibility

- **Versioning:** All goods use SemVer; major version changes indicate breaking changes
- **Compatibility:** `target_platforms` and `min_log_sources` define compatibility constraints
- **Deprecation:** Sellers can mark versions as deprecated; buyers see warning
- **Evidence requirements:** Minimum viable evidence varies by type:
  - Sentinel: rule_hash, detection_type, mitre_attack
  - Ward: policy_hash, target_platform, compliance_frameworks
  - Responder: playbook_hash, automation_level
  - Verifier: verifier_hash, slsa_level_checked

---

## 5. Trust & Verification Specification

### 5.1 End-to-End Trust Pipeline

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           PROVIDENCE TRUST PIPELINE                         │
└─────────────────────────────────────────────────────────────────────────────┘

    Seller                    Aegis Node                 Providence              Buyer
      │                          │                          │                      │
      │  1. Create artifact      │                          │                      │
      │─────────────────────────>│                          │                      │
      │                          │                          │                      │
      │  2. Sign artifact        │                          │                      │
      │     (Ed25519 + receipt)  │                          │                      │
      │<─────────────────────────│                          │                      │
      │                          │                          │                      │
      │  3. Publish listing      │                          │                      │
      │─────────────────────────────────────────────────────>│                      │
      │                          │                          │                      │
      │                          │  4. Anchor receipt       │                      │
      │                          │     (EAS on Base)        │                      │
      │                          │─────────────────────────>│                      │
      │                          │                          │                      │
      │                          │                          │  5. Browse listings  │
      │                          │                          │<─────────────────────│
      │                          │                          │                      │
      │                          │                          │  6. Fetch evidence   │
      │                          │                          │<─────────────────────│
      │                          │                          │                      │
      │                          │                          │  7. Verify (WASM)    │
      │                          │                          │      - Signature OK  │
      │                          │                          │      - Receipt match │
      │                          │                          │      - EAS anchor OK │
      │                          │                          │─────────────────────>│
      │                          │                          │                      │
      │                          │                          │  8. Purchase         │
      │                          │                          │<─────────────────────│
      │                          │                          │                      │
      │                          │                          │  9. Download artifact│
      │                          │                          │─────────────────────>│
      │                          │                          │                      │
```

### 5.2 Cryptographic Primitives

| Component | Algorithm | Key Size | Purpose |
|-----------|-----------|----------|---------|
| **Artifact Signing** | Ed25519 | 256-bit | Sign artifacts + receipts |
| **Receipt Hash** | SHA-256 | 256-bit | Canonical digest of receipt |
| **Content Hash** | SHA-256 | 256-bit | Artifact content integrity |
| **Anchor Hash** | Keccak-256 | 256-bit | EVM-compatible for EAS |
| **Merkle Proofs** | SHA-256 | Variable | Transparency log inclusion |

### 5.3 Identity & Key Management

#### 5.3.1 Aegis Node Identity

```typescript
interface AegisNodeIdentity {
  node_id: string;                     // UUID, derived from public key
  public_key: string;                  // Ed25519 public key (hex)
  owner_id: string;                    // Backbay user ID

  // Key lifecycle
  created_at: string;
  expires_at?: string;                 // For ephemeral keys
  revoked_at?: string;

  // Trust tier
  trust_tier: "unverified" | "verified" | "staked" | "audited";
  stake_amount?: MoneyAmount;

  // Capabilities
  roles: ("signer" | "verifier" | "arbiter")[];
}
```

#### 5.3.2 Key Generation & Storage

**MVP approach (managed mode):**
1. Aegis node generates Ed25519 keypair on first run
2. Private key stored in OS keychain (macOS Keychain, Windows DPAPI, Linux Secret Service)
3. Public key registered with Providence backend
4. Node ID = first 16 bytes of SHA-256(public_key)

**Future enhancement (self-custody):**
1. HSM/hardware key support
2. Multi-sig for high-value operations
3. Threshold signatures for distributed Aegis clusters

#### 5.3.3 Key Rotation

**MVP:** Manual rotation via CLI command; old key marked as revoked; new key published.

**Future:** TUF-style key hierarchy with offline root key and online signing keys.

### 5.4 Minimum Viable Attestation (MVA)

**What MUST be signed in MVP:**

```typescript
interface MinimumViableReceipt {
  // Required fields
  version: "1.0";
  type: "providence_listing";

  // Identity
  listing_id: string;
  seller_id: string;
  signer_node_id: string;

  // Content
  artifact_hash: string;               // SHA-256 of artifact content
  artifact_uri: string;                // Where artifact is stored
  metadata_hash: string;               // SHA-256 of listing metadata

  // Timestamp
  signed_at: string;                   // ISO 8601, must be within 5 min of publish

  // Signature (computed over canonical JSON of above fields)
  signature: string;
}
```

**Canonical JSON:** Fields sorted alphabetically, no whitespace, UTF-8 encoded.

**Receipt Hash:** `SHA-256(canonical_json(receipt))`

### 5.5 Transparency Log (Evidence Store)

**MVP Implementation:**
- Append-only PostgreSQL table with Merkle tree overlay
- Each entry: `(sequence_number, receipt_hash, receipt_json, merkle_root)`
- Merkle proofs generated on-demand for verification
- Periodic snapshots anchored to EAS on Base

**Future:** Self-hosted Rekor instance or SCITT-compliant log.

### 5.6 Verification Flow (Client-Side)

```typescript
async function verifyListing(listing: Listing): Promise<VerificationResult> {
  // 1. Fetch evidence
  const receipt = await fetchReceipt(listing.receipt_hash);
  const publicKey = await fetchPublicKey(receipt.signer_node_id);

  // 2. Verify signature
  const signatureValid = ed25519.verify(
    receipt.signature,
    canonicalJson(receipt),
    publicKey
  );
  if (!signatureValid) return { valid: false, error: "INVALID_SIGNATURE" };

  // 3. Verify artifact hash
  const artifact = await fetchArtifact(listing.artifact_uri);
  const computedHash = sha256(artifact);
  if (computedHash !== receipt.artifact_hash) {
    return { valid: false, error: "ARTIFACT_TAMPERED" };
  }

  // 4. Verify timestamp freshness
  const signedAt = new Date(receipt.signed_at);
  const publishedAt = new Date(listing.published_at);
  if (Math.abs(signedAt - publishedAt) > 300000) { // 5 min tolerance
    return { valid: false, error: "TIMESTAMP_DRIFT" };
  }

  // 5. Verify EAS anchor (optional, enhances trust)
  if (listing.eas_attestation_id) {
    const easValid = await verifyEAS(listing.eas_attestation_id, receipt.hash);
    if (!easValid) return { valid: false, error: "EAS_MISMATCH" };
  }

  // 6. Check revocation
  const revoked = await checkRevocation(receipt.signer_node_id);
  if (revoked) return { valid: false, error: "KEY_REVOKED" };

  return { valid: true, signer: receipt.signer_node_id, timestamp: signedAt };
}
```

### 5.7 Fraud & Abuse Mitigations

| Threat | Mitigation | MVP Implementation |
|--------|------------|-------------------|
| **Sybil attack (fake sellers)** | Stake requirement for verifier role | 100 USDC minimum stake |
| **Key theft** | Key revocation + transparency log | Manual revocation; future: time-bound keys |
| **Replay attack** | Unique receipt IDs + timestamp validation | Receipt ID = UUID; 5-min timestamp tolerance |
| **Content tampering** | Artifact hash in receipt | SHA-256 verified on download |
| **Fraudulent claims** | Dispute flow + arbiter review | MVP: manual review; future: arbiter quorum |
| **Spam listings** | Rate limits + listing fee | 10 listings/day free; $1 per additional |
| **Counterfeit verification badges** | Client-side verification | WASM verifier in browser; can't be faked |

### 5.8 Dispute Resolution

**MVP (manual):**
1. Buyer files dispute via UI
2. Dispute includes: listing ID, reason, evidence
3. Platform admin reviews within 72 hours
4. Admin can: dismiss, refund, or ban seller

**Future (quorum-based):**
1. Random arbiter selection from staked verifier pool
2. 3-of-5 quorum required for resolution
3. Losing party's stake slashed
4. Appeals process with higher quorum

---

## 6. Architecture Plan

### 6.1 Component Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              PROVIDENCE ARCHITECTURE                        │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                           PRESENTATION LAYER                                │
├─────────────────────────────────────────────────────────────────────────────┤
│  Providence Web App (React)                                                 │
│  ├── Exchange (Browse/Search listings)                                      │
│  ├── Wardroom (Category: Wards)                                             │
│  ├── Sentinel Watch (Category: Sentinels)                                   │
│  ├── Responder Station (Category: Responders)                               │
│  ├── Bounty Board (Category: Bounties)                                      │
│  ├── Ledger (Verification/Evidence viewer)                                  │
│  ├── Seller Profile (Reputation, listings)                                  │
│  └── Verify (Client-side WASM verification)                                 │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────────────┐
│                              BFF API LAYER                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│  Providence API Module (extends existing BFF)                               │
│  ├── /api/providence/listings     (CRUD for all goods types)               │
│  ├── /api/providence/receipts     (Evidence/receipt retrieval)             │
│  ├── /api/providence/verify       (Server-assisted verification)           │
│  ├── /api/providence/purchase     (Payment + delivery)                     │
│  ├── /api/providence/bounties     (Bounty lifecycle)                       │
│  ├── /api/providence/disputes     (Dispute management)                     │
│  └── /api/providence/nodes        (Aegis node registry)                    │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────────────┐
│                              SERVICE LAYER                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐             │
│  │ Listing Service │  │ Receipt Service │  │ Verify Service  │             │
│  │ - CRUD          │  │ - Generate      │  │ - Signature     │             │
│  │ - Search        │  │ - Store         │  │ - Merkle proof  │             │
│  │ - Filter        │  │ - Merkle tree   │  │ - EAS check     │             │
│  └────────┬────────┘  └────────┬────────┘  └────────┬────────┘             │
│           │                    │                    │                       │
│  ┌────────▼────────┐  ┌────────▼────────┐  ┌────────▼────────┐             │
│  │ Purchase Svc    │  │ Reputation Svc  │  │ Dispute Service │             │
│  │ - Payment       │  │ - Score calc    │  │ - Filing        │             │
│  │ - Escrow        │  │ - History       │  │ - Review        │             │
│  │ - Delivery      │  │ - Tiers         │  │ - Resolution    │             │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘             │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────────────┐
│                              DATA LAYER                                     │
├─────────────────────────────────────────────────────────────────────────────┤
│  ┌─────────────────┐  ┌─────────────────┐  ┌─────────────────┐             │
│  │ PostgreSQL      │  │ Object Storage  │  │ EAS (Base L2)   │             │
│  │ - Listings      │  │ - Artifacts     │  │ - Receipt       │             │
│  │ - Receipts      │  │ - Evidence      │  │   anchors       │             │
│  │ - Users         │  │ - Playbooks     │  │                 │             │
│  │ - Disputes      │  │                 │  │                 │             │
│  │ - Merkle nodes  │  │                 │  │                 │             │
│  └─────────────────┘  └─────────────────┘  └─────────────────┘             │
└────────────────────────────────┬────────────────────────────────────────────┘
                                 │
┌────────────────────────────────▼────────────────────────────────────────────┐
│                              AEGIS LAYER                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│  Aegis Node (Rust binary, runs on operator machines)                        │
│  ├── Key management (Ed25519 keypair)                                       │
│  ├── Artifact signing                                                       │
│  ├── Receipt generation                                                     │
│  ├── Publish to Providence API                                              │
│  └── Optional: Verification workloads                                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 6.2 Data Flow Diagrams

#### 6.2.1 Publish Flow

```
Seller                Aegis CLI              Providence API           Storage
  │                      │                        │                      │
  │ aegis publish        │                        │                      │
  │ --file rule.sigma    │                        │                      │
  │ --price 50           │                        │                      │
  │─────────────────────>│                        │                      │
  │                      │                        │                      │
  │                      │ 1. Hash artifact       │                      │
  │                      │ 2. Generate receipt    │                      │
  │                      │ 3. Sign receipt        │                      │
  │                      │                        │                      │
  │                      │ POST /listings         │                      │
  │                      │─────────────────────────>                      │
  │                      │                        │                      │
  │                      │                        │ 4. Validate receipt  │
  │                      │                        │ 5. Store listing     │
  │                      │                        │─────────────────────>│
  │                      │                        │    (artifact)        │
  │                      │                        │                      │
  │                      │                        │ 6. Anchor to EAS     │
  │                      │                        │─────────────────────>│
  │                      │                        │    (Base L2)         │
  │                      │                        │                      │
  │                      │ 201 Created            │                      │
  │                      │<─────────────────────────                      │
  │                      │                        │                      │
  │ Listing published!   │                        │                      │
  │<─────────────────────│                        │                      │
```

#### 6.2.2 Purchase Flow

```
Buyer                 Providence UI          Providence API          Payment
  │                      │                        │                      │
  │ Click "Buy"          │                        │                      │
  │─────────────────────>│                        │                      │
  │                      │                        │                      │
  │                      │ POST /purchase         │                      │
  │                      │─────────────────────────>                      │
  │                      │                        │                      │
  │                      │                        │ 1. Validate listing  │
  │                      │                        │ 2. Create order      │
  │                      │                        │                      │
  │                      │ Payment URL            │                      │
  │                      │<─────────────────────────                      │
  │                      │                        │                      │
  │ Redirect to Stripe   │                        │                      │
  │<─────────────────────│                        │                      │
  │                      │                        │                      │
  │ Complete payment     │                        │                      │
  │──────────────────────────────────────────────────────────────────────>│
  │                      │                        │                      │
  │                      │                        │ Webhook: paid        │
  │                      │                        │<─────────────────────│
  │                      │                        │                      │
  │                      │                        │ 3. Mark delivered    │
  │                      │                        │ 4. Emit event        │
  │                      │                        │                      │
  │ Download link        │                        │                      │
  │<─────────────────────────────────────────────────                      │
```

### 6.3 API Specification

#### 6.3.1 Listings API

```yaml
# POST /api/providence/listings
# Create a new listing (requires Aegis signature)
Request:
  type: string                    # "sentinel" | "ward" | "responder" | "verifier" | "bounty"
  name: string
  description: string
  price: { amount: number, currency: string }
  artifact_uri: string            # Pre-uploaded to storage
  artifact_hash: string
  metadata: object                # Type-specific fields
  receipt: MinimumViableReceipt   # Signed by Aegis

Response:
  id: string
  status: "pending_review" | "active"
  published_at: string
  eas_attestation_id?: string

# GET /api/providence/listings
# Browse/search listings
Query:
  type?: string
  category?: string
  search?: string
  min_price?: number
  max_price?: number
  sort?: "newest" | "popular" | "price_asc" | "price_desc"
  page?: number
  limit?: number

Response:
  listings: Listing[]
  total: number
  page: number

# GET /api/providence/listings/:id
# Get listing details
Response:
  listing: Listing
  seller: SellerProfile
  receipt: MinimumViableReceipt
  attestations: Attestation[]
  verification_status: "verified" | "pending" | "failed"
```

#### 6.3.2 Verification API

```yaml
# GET /api/providence/receipts/:hash
# Get receipt and evidence
Response:
  receipt: MinimumViableReceipt
  merkle_proof: string[]          # Proof of inclusion
  merkle_root: string
  eas_attestation?: EASAttestation

# POST /api/providence/verify
# Server-assisted verification (optional; client can do locally)
Request:
  listing_id: string

Response:
  valid: boolean
  checks:
    signature: boolean
    artifact_hash: boolean
    timestamp: boolean
    eas_anchor: boolean
    key_revoked: boolean
  signer: AegisNodeIdentity
  signed_at: string
```

#### 6.3.3 Purchase API

```yaml
# POST /api/providence/purchase
# Initiate purchase
Request:
  listing_id: string
  payment_method: "stripe" | "usdc" | "eth"

Response:
  order_id: string
  payment_url?: string            # For Stripe redirect
  payment_address?: string        # For crypto
  amount: MoneyAmount
  expires_at: string

# GET /api/providence/purchase/:order_id
# Get order status
Response:
  order_id: string
  status: "pending" | "paid" | "delivered" | "refunded"
  download_url?: string           # Available after payment
  download_expires_at?: string
```

#### 6.3.4 Nodes API

```yaml
# POST /api/providence/nodes/register
# Register an Aegis node
Request:
  public_key: string
  capabilities: string[]

Response:
  node_id: string
  registered_at: string

# GET /api/providence/nodes/:id
# Get node details (for verification)
Response:
  node_id: string
  public_key: string
  owner_id: string
  trust_tier: string
  stake_amount?: MoneyAmount
  revoked_at?: string
```

### 6.4 Storage Design

| Data Type | Storage | Retention | Notes |
|-----------|---------|-----------|-------|
| Listings (metadata) | PostgreSQL | Indefinite | Indexed for search |
| Receipts | PostgreSQL | Indefinite | Append-only; Merkle tree overlay |
| Artifacts (files) | S3/R2 | Indefinite | Encrypted at rest |
| Merkle nodes | PostgreSQL | Indefinite | For proof generation |
| EAS attestations | Base L2 | On-chain | Immutable |
| User sessions | Redis | 24h | Ephemeral |
| Audit logs | PostgreSQL | 90 days | Compliance |

### 6.5 Observability

**Key Metrics:**
- `providence.listings.created` - Counter, by type
- `providence.listings.purchased` - Counter, by type
- `providence.verification.duration_ms` - Histogram
- `providence.verification.success_rate` - Gauge
- `providence.eas.anchor_latency_ms` - Histogram
- `providence.disputes.opened` - Counter
- `providence.aegis.nodes.active` - Gauge

**Traces:**
- Publish flow: Aegis CLI → API → Storage → EAS
- Purchase flow: UI → API → Payment → Delivery
- Verification flow: UI → API (or WASM) → Merkle proof → EAS

**Audit Logs:**
- All listing state changes
- All purchase events
- All dispute actions
- Key registration/revocation

---

## 7. Roadmap & Execution Plan

### 7.1 Sprint Plan (4 Weeks)

#### Week 1: Foundation

| Epic | Task | Size | Owner | Notes |
|------|------|------|-------|-------|
| **Aegis CLI** | Keypair generation + storage | M | - | Ed25519, OS keychain |
| **Aegis CLI** | `aegis sign` command | S | - | Sign arbitrary file |
| **Aegis CLI** | Receipt generation | M | - | MVA format |
| **API** | Providence module scaffold | S | - | New module in BFF |
| **API** | Node registration endpoint | S | - | Store public keys |
| **DB** | Providence schema (Prisma) | M | - | Listings, receipts, nodes |
| **UI** | Providence cluster nav | S | - | Route + placeholder pages |

**Week 1 Milestone:** `aegis sign file.txt` produces valid receipt; node registered via API.

#### Week 2: Publish + Browse

| Epic | Task | Size | Owner | Notes |
|------|------|------|-------|-------|
| **Aegis CLI** | `aegis publish` command | M | - | Upload + sign + POST |
| **API** | Listings CRUD | M | - | Create, read, list |
| **API** | Receipt storage + Merkle tree | L | - | Append-only + proofs |
| **API** | Search + filter | M | - | Type, price, text |
| **UI** | Exchange page (browse) | M | - | Grid, filters, search |
| **UI** | Listing detail page | M | - | Metadata, evidence panel |
| **Storage** | Artifact upload (presigned URLs) | S | - | S3/R2 integration |

**Week 2 Milestone:** Seller can publish Sentinel via CLI; Buyer can browse + view on web.

#### Week 3: Verify + Purchase

| Epic | Task | Size | Owner | Notes |
|------|------|------|-------|-------|
| **Verify** | WASM verification module | L | - | Ed25519 + SHA256 + Merkle |
| **Verify** | Client-side verification UI | M | - | Pass/fail + details |
| **API** | EAS anchoring | M | - | Existing membrane lib |
| **API** | Purchase flow (Stripe) | M | - | Order → payment → deliver |
| **UI** | Purchase modal | S | - | Price, payment, download |
| **UI** | Ledger page (evidence viewer) | M | - | Receipt + proofs + EAS |

**Week 3 Milestone:** Buyer can verify listing (WASM), purchase (Stripe), download artifact.

#### Week 4: Polish + Hardening

| Epic | Task | Size | Owner | Notes |
|------|------|------|-------|-------|
| **API** | Rate limiting | S | - | 10 listings/day free |
| **API** | Dispute filing | M | - | Report + evidence |
| **UI** | Seller profile page | M | - | Listings, reputation stub |
| **UI** | Providence home page | M | - | Hero, categories, featured |
| **UX** | Error handling + loading states | M | - | Skeletons, error boundaries |
| **QA** | E2E tests (publish → verify → buy) | L | - | Happy path coverage |
| **Docs** | API docs (OpenAPI) | S | - | Auto-generated |
| **Ops** | Monitoring dashboards | S | - | Grafana panels |

**Week 4 Milestone:** MVP complete; 10 test listings; 5 test purchases; no critical bugs.

### 7.2 Epic Sequencing

```
Week 1        Week 2        Week 3        Week 4
─────────────────────────────────────────────────────
[Aegis CLI  ]
        [Publish Flow ]
                      [Verify + Purchase]
                                    [Polish]
[DB Schema  ]
        [Listings API ]
                      [Receipt + EAS   ]
                                    [Dispute ]
[UI Scaffold]
        [Browse UI    ]
                      [Verify + Buy UI ]
                                    [Profile ]
```

### 7.3 Dependencies

```
Aegis keypair → Aegis sign → Aegis publish → Listings API
                                              ↓
                                        Receipt storage
                                              ↓
                              WASM verify ← Merkle tree
                                              ↓
                                        EAS anchoring
                                              ↓
                              Purchase flow ← Stripe setup
```

---

## 8. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation | Fallback |
|------|------------|--------|------------|----------|
| **Key management UX too complex** | High | High | Default to managed mode; Aegis handles keys in keychain | CLI-only publish for power users |
| **Cold-start liquidity (no listings)** | High | Medium | Seed with curated Sigma rules from SigmaHQ; partner with researchers | Free tier for first 50 sellers |
| **WASM verification slow on mobile** | Medium | Low | Lazy load; offer server-side fallback | Server-side verify with proof of work |
| **EAS anchor latency spikes** | Medium | Low | Async anchoring; show "pending anchor" state | Anchor hourly batches instead of per-listing |
| **Fraudulent seller abuse** | Medium | High | Rate limits; listing fee after free tier; report flow | Manual review queue; IP bans |
| **Scope creep (Bounty flow complexity)** | High | Medium | Defer full bounty flow to post-MVP | Simple "coming soon" bounty page |
| **Payment integration delays** | Medium | Medium | Stripe priority; crypto as P1 | MVP with Stripe only |
| **Ed25519 WASM bundle size** | Low | Low | Use existing packages/verify lib | Tree-shake aggressively |

### 8.1 Technical Debt Accepted for MVP

1. **Single-tenant Merkle tree:** MVP uses one tree for all receipts; future: per-seller trees
2. **No key rotation:** Manual key revocation only; TUF-style rotation deferred
3. **Stub reputation:** Score = sale count; ML-based scoring deferred
4. **No arbiter quorum:** Manual dispute resolution by platform admin
5. **No on-chain escrow:** Off-chain order tracking; Solana escrow deferred

---

## 9. UX Specification

### 9.1 Information Architecture

```
Providence (cluster)
├── Exchange (home)
│   ├── Featured listings
│   ├── Category tiles (Ward, Sentinel, Responder, Verifier, Bounty)
│   └── Search bar
│
├── Wardroom (Wards category)
│   ├── Filter: platform, compliance, price
│   └── Listing grid
│
├── Sentinel Watch (Sentinels category)
│   ├── Filter: detection type, severity, MITRE
│   └── Listing grid
│
├── Responder Station (Responders category)
│   ├── Filter: incident type, automation level
│   └── Listing grid
│
├── Verification Bureau (Verifiers category)
│   ├── Filter: artifact type, SLSA level
│   └── Listing grid
│
├── Bounty Board (Bounties category)
│   ├── Filter: type, reward range, status
│   └── Bounty grid
│
├── Ledger (verification/evidence)
│   ├── Search by receipt hash
│   ├── Receipt detail view
│   ├── Merkle proof visualization
│   └── EAS anchor link
│
├── Covenant (seller profile)
│   ├── Seller info + reputation
│   ├── Listings by seller
│   └── Verification history
│
└── My Armory (buyer dashboard)
    ├── Purchased items
    ├── Active bounties
    └── Disputes
```

### 9.2 Key UI Copy (Providence Tone)

| Element | Copy |
|---------|------|
| **Cluster tagline** | "The Security Commonwealth — Verified Protection for the Digital Frontier" |
| **Browse CTA** | "Enter the Exchange" |
| **Verification badge** | "Covenant Verified" ✓ |
| **Unverified warning** | "This listing awaits verification. Proceed with discernment." |
| **Purchase button** | "Secure This Asset" |
| **Publish button** | "Register in the Ledger" |
| **Dispute action** | "File a Grievance" |
| **Seller profile heading** | "Covenant of [Seller Name]" |
| **Receipt viewer** | "Examine the Ledger Entry" |
| **Empty state (no listings)** | "The Wardroom stands ready. Be the first to contribute." |
| **Error state** | "The Ledger encountered an obstacle. Refresh to retry." |

### 9.3 Page Naming Convention

| Page | Route | Name |
|------|-------|------|
| Providence home | `/providence` | **Exchange** |
| Wards category | `/providence/wards` | **Wardroom** |
| Sentinels category | `/providence/sentinels` | **Sentinel Watch** |
| Responders category | `/providence/responders` | **Responder Station** |
| Verifiers category | `/providence/verifiers` | **Verification Bureau** |
| Bounties category | `/providence/bounties` | **Bounty Board** |
| Listing detail | `/providence/listing/:id` | **Covenant Entry** |
| Seller profile | `/providence/seller/:id` | **Covenant of [Name]** |
| Evidence viewer | `/providence/ledger/:hash` | **Ledger Entry** |
| Buyer dashboard | `/providence/armory` | **My Armory** |
| Publish flow | `/providence/publish` | **Register Offering** |

### 9.4 Visual Direction

- **Color palette:** Deep navy (#0A1628), gold accents (#C9A227), parchment white (#F5F0E6)
- **Typography:** Serif headings (e.g., Cormorant Garamond), sans-serif body (e.g., Source Sans Pro)
- **Iconography:** Shield, scroll, seal, quill motifs
- **Patterns:** Subtle guilloche patterns (like currency); fine border lines
- **Badges:** Wax-seal styled verification badges; embossed effect

---

## 10. Appendix: Sources

### 10.1 Standards & Specifications

1. SLSA Specification v1.2 — https://slsa.dev/spec/v1.2/
2. in-toto Attestation Framework — https://in-toto.io/, https://github.com/in-toto/attestation
3. Sigstore Overview — https://docs.sigstore.dev/about/overview/
4. SCITT (IETF) — https://scitt.io/, https://datatracker.ietf.org/group/scitt/
5. CycloneDX SBOM Standard — https://cyclonedx.org/
6. TUF Specification — https://theupdateframework.io/
7. W3C Verifiable Credentials v2.0 — https://www.w3.org/TR/vc-data-model-2.0/
8. W3C DIDs v1.1 — https://www.w3.org/TR/did-1.1/

### 10.2 Security Tools & Platforms

9. Sigma Detection Format — https://sigmahq.io/
10. SigmaHQ Rules Repository — https://github.com/SigmaHQ/sigma
11. SOC Prime Threat Detection Marketplace — https://socprime.com/, https://my.socprime.com/threat-detection-marketplace/
12. Immunefi Bug Bounty — https://immunefi.com/
13. HackerOne — https://www.hackerone.com/
14. Tetragon (eBPF Security) — https://tetragon.io/
15. Falco (Runtime Security) — https://falco.org/

### 10.3 Infrastructure & Tooling

16. Cosign (Sigstore) — https://github.com/sigstore/cosign
17. Rekor Transparency Log — https://docs.sigstore.dev/logging/overview/
18. Wasmtime Security — https://docs.wasmtime.dev/security.html
19. Azure Attestation (TEE) — https://learn.microsoft.com/en-us/azure/attestation/overview

### 10.4 Research & Background

20. Software Supply Chain Security (awesome list) — https://github.com/bureado/awesome-software-supply-chain-security
21. AWS: Reproducible Builds + Nitro Enclaves — https://aws.amazon.com/blogs/web3/establishing-verifiable-security-reproducible-builds-and-aws-nitro-enclaves/
22. IETF SCITT Architecture Draft — https://datatracker.ietf.org/doc/draft-ietf-scitt-architecture/

### 10.5 Internal Backbay References

23. Aegis Net Architecture — `docs/architecture/aegis-net.md`
24. Run Receipt Specification — `docs/specs/backbay/run-receipt.md`
25. Marketplace Service — `apps/backbay/services/bff/src/modules/marketplace/`
26. Listings Service — `apps/backbay/services/bff/src/modules/listings/`
27. EAS Integration — `packages/membrane/src/lib/eas.ts`
28. Verification Package — `packages/verify/`
29. Receipt Hash (Rust) — `crates/cyntra-trust/src/receipt.rs`

---

*Document prepared by Research+Planner Agent. Ready for stakeholder review.*

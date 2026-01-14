# Cyntra Aegis Defender Swarm Architecture v1

**Status:** Draft  
**Version:** 0.1.0  
**Date:** 2026-01-13  
**Audience:** Aegis OS / aegis-daemon contributors, security architects

**Related:**
- `docs/specs/cyntra-aegis-net-design-axioms.md` (top-level invariants: subsidiarity, transparency, no panopticon)
- `docs/specs/cyntra-aegis-kernel-enforcement.md` (kernel-level enforcement)
- `docs/specs/cyntra-aegis-edr.md` (EDR and telemetry)
- `docs/specs/cyntra-aegis-trust-infrastructure.md` (attestation and proofs)
- `docs/specs/cyntra-aegis-spine.md` (global identity mesh + truth log replication)

---

## 0. Executive Summary

This spec formalizes the **Anchor + Satellites** security architecture pattern for Aegis OS. Instead of building a "hydra" of resilient daemons trying to confuse attackers (which creates more attack surface), we build:

1. **One Anchor**: A minimal, boring, verifiable trusted core
2. **Many Satellites**: Disposable, single-purpose observers that emit evidence
3. **Consensus Layer**: Structured aggregation of satellite reports into decisions
4. **Tripwire Module**: Zero-false-positive honeytokens for instant breach detection
5. **Incident Episodes**: First-class ledger objects for incident lifecycle

The key insight: **Satellites observe and recommend. The Anchor decides.**

---

## 1. Philosophy and Threat Model

### 1.1 Why Anchor + Satellites (Not Hydra)

A "network of daemons trying to confuse attackers" fails because:

- **More attack surface**: More code, more IPC, more parsing, more bugs
- **Operational chaos**: Harder to debug, easier to DoS yourself
- **Security ambiguity**: Hard to prove what's trusted
- **Malware-adjacent**: Optimizing for "hard to kill" drifts toward adversarial territory

The Anchor + Satellites pattern succeeds because:

- **Redundancy of sensing**: Many small observers with different viewpoints
- **Graceful degradation**: If one satellite dies, others provide coverage
- **Clear trust boundary**: Only the Anchor takes enforcement actions
- **Auditability**: Everything is explainable, logged, and attestable

### 1.2 What This Protects Against

**Strong protection:**
- Commodity malware and opportunistic intrusions
- Misconfigurations and supply-chain accidents
- Partial telemetry loss ("blindness" scenarios)
- Policy violations by workloads

**Limited protection (requires additional measures):**
- Kernel-level compromise (need measured boot, attestation)
- Attacker with full admin control and time (need recovery to known-good)
- Physical access attacks (need hardware security modules)

### 1.3 Assumptions

- The Aegis OS base image (kernel + aegis-daemon) is trusted at boot
- Workloads run as unprivileged users without CAP_SYS_ADMIN/CAP_BPF
- Administrators can disable controls; the system focuses on **tamper-evidence**, not stealth
- Network connectivity may be intermittent; local decisions must be possible

---

## 2. Anchor Contract

The Anchor is the minimal trusted computing base. It provides exactly 6 privileged actions:

### 2.1 Action Surface

| Action | Description | Privilege Level | Implementation |
|--------|-------------|-----------------|----------------|
| `enforce_policy` | Apply compiled policy to a run | root via kernel-loader | AppArmor + systemd + nftables |
| `isolate_run` | Drop network, freeze cgroup | root via kernel-loader | nftables + cgroup freeze |
| `revoke_secrets` | Invalidate run credentials | daemon-level | Secret manager integration |
| `rollback_state` | Revert to LKG policy/config | daemon-level | Policy store swap |
| `record_verdict` | Write to tamper-evident ledger | daemon-level | SQLite + hash chain |
| `escalate_human` | Alert operator, pause actions | daemon-level | Webhook + hold pattern |

### 2.2 Anchor Invariants

1. **No parsing of untrusted rich formats** in the Anchor hot path
2. **All decisions are logged** before execution
3. **Actions are atomic** - succeed fully or rollback
4. **Human override is always possible** via authenticated channel
5. **Anchor failure → safe mode**, not silent degradation

### 2.3 RPC Interface

```rust
/// Anchor RPC methods (server.rs)
trait AnchorRpc {
    /// Create a run with security policy
    async fn create_run(&self, params: CreateRunParams) -> Result<ExecutionHandle>;
    
    /// Isolate a compromised run
    async fn isolate_run(&self, run_id: &str) -> Result<()>;
    
    /// Revoke secrets for a run
    async fn revoke_run_secrets(&self, run_id: &str) -> Result<()>;
    
    /// Record an incident verdict
    async fn record_verdict(&self, verdict: IncidentVerdict) -> Result<()>;
    
    /// Escalate to human operator
    async fn escalate(&self, incident_id: &str, reason: &str) -> Result<()>;
    
    /// Get current system health
    async fn health(&self) -> Result<SystemHealth>;
}
```

---

## 3. Satellite Protocol

Satellites are unprivileged, disposable, single-purpose observers. They emit evidence but never take enforcement actions.

### 3.1 Evidence Schema

```rust
/// Report emitted by a satellite
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SatelliteReport {
    /// Unique report identifier
    pub report_id: String,
    /// Satellite that generated this report
    pub satellite_id: SatelliteId,
    /// What the satellite thinks is happening
    pub hypothesis: Hypothesis,
    /// Confidence in the hypothesis (0.0 - 1.0)
    pub confidence: f32,
    /// Supporting evidence
    pub evidence: Vec<Evidence>,
    /// When this was observed
    pub timestamp: DateTime<Utc>,
    /// Associated run if known
    pub run_id: Option<String>,
}

/// Known satellite types
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SatelliteId {
    Auditd,
    EgressProxy,
    CgroupMapper,
    Tripwire,
    MicrovmAgent,
    Custom(String),
}

/// What a satellite thinks is happening
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Hypothesis {
    /// Policy rule was violated
    PolicyViolation,
    /// Data exfiltration attempt
    ExfilAttempt,
    /// Lateral movement in network
    LateralMovement,
    /// Honeytoken/tripwire was accessed
    DecoyAccess,
    /// System integrity compromised
    IntegrityBreach,
    /// Privilege escalation attempt
    PrivilegeEscalation,
    /// Suspicious but unclear
    Unknown,
}

/// Evidence supporting a hypothesis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Evidence {
    /// Type of evidence
    pub evidence_type: String,
    /// Structured data
    pub data: serde_json::Value,
    /// Source (file, syscall, packet, etc.)
    pub source: String,
}
```

### 3.2 Satellite Requirements

| Requirement | Level | Description |
|-------------|-------|-------------|
| Heartbeat | MUST | Emit heartbeat every 30 seconds |
| No enforcement | MUST | Never take enforcement actions directly |
| Killable | SHOULD | Be terminable without system failure |
| Restartable | SHOULD | Support restart by Anchor on failure |
| Stateless | SHOULD | Minimize local state; rely on Anchor for truth |
| Isolated | MAY | Run in separate namespace/cgroup |

### 3.3 Heartbeat Protocol

```rust
/// Satellite heartbeat message
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SatelliteHeartbeat {
    pub satellite_id: SatelliteId,
    pub status: SatelliteStatus,
    pub events_processed: u64,
    pub last_report_at: Option<DateTime<Utc>>,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum SatelliteStatus {
    Healthy,
    Degraded { reason: String },
    Unhealthy { reason: String },
}
```

### 3.4 Current Satellites

| Satellite | Location | Evidence Type |
|-----------|----------|---------------|
| Auditd Ingestor | `telemetry/auditd.rs` | Syscall events, file access |
| Egress Proxy | `proxy.rs` | Network connections, blocked domains |
| Cgroup Mapper | `telemetry/cgroup.rs` | PID → run attribution |
| MicroVM Agent | `aegis-agent/` | Guest-side telemetry |
| Tripwire (NEW) | `tripwire.rs` | Honeytoken access |

---

## 4. Tripwire Module

Tripwires provide **zero-false-positive detection** through honeytokens. Any access to a tripwire is definitionally suspicious.

### 4.1 Honeytoken Types

| Type | Default Location | Trigger Condition | Severity |
|------|------------------|-------------------|----------|
| Fake AWS credentials | `/root/.aws/fake_credentials` | Any read | Critical |
| Decoy SSH key | `/home/admin/.ssh/id_rsa_decoy` | Any read | Critical |
| Canary file | `/var/lib/aegis/.canary` | Any modification | High |
| Fake API token | `CANARY_API_KEY` env var | Any use | High |
| Decoy database | `/var/lib/aegis/decoy.db` | Any access | Medium |
| Fake config | `/etc/aegis/decoy.conf` | Any read | Medium |

### 4.2 Implementation

```rust
/// Tripwire configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TripwireConfig {
    /// Whether tripwires are enabled
    pub enabled: bool,
    /// Honeytokens to deploy
    pub honeytokens: Vec<Honeytoken>,
    /// Auditd rules for monitoring
    pub auditd_rules: Vec<String>,
}

/// A single honeytoken
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Honeytoken {
    /// Unique identifier
    pub id: String,
    /// Type of honeytoken
    pub token_type: HoneytokenType,
    /// Path on filesystem (if file-based)
    pub path: Option<PathBuf>,
    /// Environment variable name (if env-based)
    pub env_var: Option<String>,
    /// Severity when triggered
    pub severity: Severity,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HoneytokenType {
    FakeCredential,
    DecoyFile,
    CanaryToken,
    FakeService,
}
```

### 4.3 Tripwire Lifecycle

1. **Deploy**: At daemon startup, create honeytokens at configured paths
2. **Monitor**: Configure auditd rules to watch honeytoken paths
3. **Detect**: When auditd sees access, tripwire satellite emits report
4. **Alert**: Immediate escalation to Level 3 (no cross-validation needed)
5. **Cleanup**: On run completion or incident resolution, rotate honeytokens

### 4.4 Auditd Integration

```bash
# Example auditd rules for tripwire monitoring
-w /root/.aws/fake_credentials -p r -k aegis_tripwire
-w /home/admin/.ssh/id_rsa_decoy -p r -k aegis_tripwire
-w /var/lib/aegis/.canary -p wa -k aegis_tripwire
```

---

## 5. Consensus and Escalation

The consensus engine aggregates satellite reports into decisions using confidence scoring and an escalation ladder.

### 5.1 Confidence Aggregation

```rust
/// Aggregate confidence from multiple satellite reports
fn aggregate_confidence(reports: &[SatelliteReport]) -> AggregatedConfidence {
    let base_confidence = weighted_average(&reports);
    
    // Bonus for agreement
    let agreement_bonus = if reports.len() >= 2 && all_agree(&reports) {
        0.2
    } else {
        0.0
    };
    
    // Penalty for contradiction
    let contradiction_penalty = if has_contradictions(&reports) {
        0.3
    } else {
        0.0
    };
    
    let final_confidence = (base_confidence + agreement_bonus - contradiction_penalty)
        .clamp(0.0, 1.0);
    
    AggregatedConfidence {
        value: final_confidence,
        report_count: reports.len(),
        agreeing_satellites: count_agreeing(&reports),
        hypothesis: majority_hypothesis(&reports),
    }
}
```

### 5.2 Escalation Ladder

| Level | Name | Threshold | Automated Actions | Human Required |
|-------|------|-----------|-------------------|----------------|
| 0 | Normal | No alerts | None | No |
| 1 | Suspicious | 1 report, confidence < 0.5 | Log, increase monitoring | No |
| 2 | Likely Hostile | 2+ agree OR confidence ≥ 0.7 | Throttle egress, revoke secrets | No |
| 3 | Confirmed Breach | Tripwire OR integrity violation | Isolate run, snapshot state | Yes (async) |
| 4 | Recovery | Anchor compromise detected | Rollback to LKG, safe mode | Yes (sync) |

### 5.3 Escalation Engine

```rust
/// Determine escalation level from aggregated confidence
fn determine_escalation(
    aggregated: &AggregatedConfidence,
    has_tripwire: bool,
    has_integrity_violation: bool,
) -> EscalationLevel {
    // Tripwire or integrity = immediate Level 3
    if has_tripwire || has_integrity_violation {
        return EscalationLevel::ConfirmedBreach;
    }
    
    match (aggregated.value, aggregated.agreeing_satellites) {
        (c, _) if c >= 0.9 => EscalationLevel::ConfirmedBreach,
        (c, n) if c >= 0.7 || n >= 2 => EscalationLevel::LikelyHostile,
        (c, _) if c >= 0.3 => EscalationLevel::Suspicious,
        _ => EscalationLevel::Normal,
    }
}
```

### 5.4 Human Override Protocol

1. Human receives escalation alert via configured channel (webhook, Slack, etc.)
2. Human can issue override commands via authenticated RPC:
   - `override_allow` - Allow the action to proceed
   - `override_deny` - Deny the action
   - `override_investigate` - Hold and gather more evidence
3. All overrides are logged with:
   - Human identity (authenticated)
   - Timestamp
   - Original incident context
   - Reason provided
4. System attestation is captured at override time

---

## 6. Incident Episodes

Incidents are first-class ledger objects that capture the full lifecycle from detection to resolution.

### 6.1 Incident Schema

```rust
/// An incident episode in the ledger
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncidentEpisode {
    /// Unique incident identifier
    pub incident_id: String,
    /// What triggered the incident
    pub trigger: TriggerEvent,
    /// All satellite reports for this incident
    pub satellite_reports: Vec<SatelliteReport>,
    /// Current escalation level
    pub escalation_level: EscalationLevel,
    /// Decisions made by the Anchor
    pub anchor_decisions: Vec<AnchorDecision>,
    /// Final outcome
    pub outcome: IncidentOutcome,
    /// System attestation at key decision points
    pub attestations: Vec<SystemAttestation>,
    /// When the incident started
    pub started_at: DateTime<Utc>,
    /// When the incident was resolved (if resolved)
    pub resolved_at: Option<DateTime<Utc>>,
    /// Associated run IDs
    pub affected_runs: Vec<String>,
}

/// What triggered the incident
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TriggerEvent {
    pub event_type: String,
    pub source_satellite: SatelliteId,
    pub initial_confidence: f32,
    pub timestamp: DateTime<Utc>,
}

/// A decision made by the Anchor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnchorDecision {
    pub decision_id: String,
    pub action: AnchorAction,
    pub reason: String,
    pub human_override: Option<HumanOverride>,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AnchorAction {
    Log,
    Throttle,
    RevokeSecrets,
    Isolate,
    Snapshot,
    Rollback,
    EscalateHuman,
}

/// How an incident was resolved
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum IncidentOutcome {
    /// Threat was contained
    Resolved,
    /// Retrospectively determined benign
    FalsePositive,
    /// Escalated to human, awaiting response
    EscalatedPending,
    /// Human took over handling
    EscalatedHandled,
    /// Still investigating
    Ongoing,
}
```

### 6.2 Incident Lifecycle

```
┌──────────────┐
│   Created    │ ← Trigger event received
└──────┬───────┘
       │
       ▼
┌──────────────┐
│ Aggregating  │ ← Collecting satellite reports
└──────┬───────┘
       │
       ▼
┌──────────────┐
│  Escalating  │ ← Determining response level
└──────┬───────┘
       │
       ├─────────────────┐
       ▼                 ▼
┌──────────────┐  ┌──────────────┐
│   Actioned   │  │  Escalated   │ → Human
└──────┬───────┘  └──────┬───────┘
       │                 │
       ▼                 ▼
┌──────────────┐  ┌──────────────┐
│   Resolved   │  │   Handled    │
└──────────────┘  └──────────────┘
```

### 6.3 Attestation Binding

At each major decision point, the system captures:

```rust
/// System attestation at decision time
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncidentAttestation {
    /// TPM PCR quote (if available)
    pub tpm_quote: Option<String>,
    /// Ledger root hash at this moment
    pub ledger_root: String,
    /// System uptime
    pub uptime_seconds: u64,
    /// Active policy hash
    pub policy_hash: String,
    /// Timestamp
    pub attested_at: DateTime<Utc>,
}
```

---

## 7. Coordination Policies

Eight concrete policies govern how the system responds to events.

### 7.1 Heartbeat Timeout

```yaml
policy: heartbeat_timeout
description: Detect dead or compromised satellites
threshold: 3 missed heartbeats (90 seconds)
action:
  - Mark satellite as degraded
  - Log warning
  - Attempt satellite restart
  - If restart fails, enter degraded mode for that signal type
```

### 7.2 Cross-Validation

```yaml
policy: cross_validation
description: Require agreement for significant actions
threshold: 2+ satellites agree on hypothesis
action:
  - Elevate to Level 2 automatically
  - Single-satellite reports stay at Level 1 unless high confidence
```

### 7.3 Tripwire Instant

```yaml
policy: tripwire_instant
description: Immediate response to honeytoken access
threshold: Any tripwire trigger
action:
  - Immediate Level 3 (no cross-validation)
  - Isolate affected run
  - Snapshot system state
  - Alert human
```

### 7.4 Egress Anomaly

```yaml
policy: egress_anomaly
description: Detect suspicious outbound traffic
threshold: Unknown domain + transfer > 1MB
action:
  - Elevate to Level 2
  - Throttle egress to 10KB/s
  - Log connection details
```

### 7.5 Integrity Check

```yaml
policy: integrity_check
description: Detect ledger or system tampering
threshold: Hash chain mismatch OR missing events
action:
  - Immediate Level 4
  - Enter recovery mode
  - Rollback to LKG
  - Require human to exit recovery
```

### 7.6 Secret Exposure

```yaml
policy: secret_exposure
description: Respond to detected secrets in output
threshold: Secret pattern detected by secret_leak guard
action:
  - Elevate to Level 2
  - Revoke all run secrets immediately
  - Block the output
  - Log for audit
```

### 7.7 Lateral Movement

```yaml
policy: lateral_movement
description: Detect internal network reconnaissance
threshold: >5 internal IPs contacted in 60 seconds
action:
  - Elevate to Level 2
  - Throttle internal network
  - Log all connection attempts
```

### 7.8 Recovery Trigger

```yaml
policy: recovery_trigger
description: Anchor self-protection
threshold: Anchor RPC unresponsive for 30 seconds
action:
  - Kernel-loader initiates safe mode
  - Deny all new runs
  - Preserve existing isolation
  - Attempt Anchor restart
```

---

## 8. Integration Points

### 8.1 Existing Components

| Component | Location | Role in Swarm |
|-----------|----------|---------------|
| Anchor RPC | `crates/aegis-daemon/src/server.rs` | Decision surface |
| Policy Engine | `crates/aegis-daemon/src/policy.rs` | Compiled policy source |
| Guard Registry | `crates/aegis-daemon/src/guards/mod.rs` | Pre-execution checks |
| Auditd Satellite | `crates/aegis-daemon/src/telemetry/auditd.rs` | Syscall evidence |
| Egress Satellite | `crates/aegis-daemon/src/proxy.rs` | Network evidence |
| Cgroup Mapper | `crates/aegis-daemon/src/telemetry/cgroup.rs` | Run attribution |
| MicroVM Agent | `crates/aegis-agent/src/main.rs` | Guest evidence |
| Ledger | `crates/aegis-daemon/src/ledger.rs` | Tamper-evident log |
| Kernel Loader | `crates/aegis-kernel-loader/src/main.rs` | Privileged actions |
| Replicator | `crates/aegis-daemon/src/replicator.rs` | Remote evidence stream |

### 8.2 New Components (Implementation Phase)

| Component | Location | Purpose |
|-----------|----------|---------|
| Tripwire Module | `crates/aegis-daemon/src/tripwire.rs` | Honeytoken deployment + monitoring |
| Consensus Engine | `crates/aegis-daemon/src/consensus.rs` | Evidence aggregation + escalation |
| Incident Manager | `crates/aegis-daemon/src/incident.rs` | Incident lifecycle management |
| Satellite Protocol | `crates/aegis-daemon/src/satellite.rs` | Common satellite traits + heartbeat |

### 8.3 Configuration Schema

```yaml
# Example aegis.yaml configuration
defender_swarm:
  enabled: true
  
  anchor:
    escalation_webhook: "https://ops.example.com/aegis/alert"
    human_timeout_seconds: 300
    
  satellites:
    heartbeat_interval_seconds: 30
    max_missed_heartbeats: 3
    
  tripwire:
    enabled: true
    honeytokens:
      - id: "fake_aws"
        type: "fake_credential"
        path: "/root/.aws/fake_credentials"
        severity: "critical"
      - id: "decoy_ssh"
        type: "decoy_file"
        path: "/home/admin/.ssh/id_rsa_decoy"
        severity: "critical"
        
  consensus:
    cross_validation_threshold: 2
    high_confidence_threshold: 0.7
    agreement_bonus: 0.2
    contradiction_penalty: 0.3
    
  escalation:
    level_2_actions: ["throttle_egress", "revoke_secrets"]
    level_3_actions: ["isolate", "snapshot", "alert_human"]
    level_4_actions: ["rollback_lkg", "safe_mode"]
```

---

## 9. Witness Protocol

The Witness is the third party that prevents a compromised host from lying convincingly.

### 9.1 Three-Party Trust Model

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│  Satellites  │────▶│    Anchor    │────▶│   Witness    │
│ (observe)    │     │ (decide)     │     │ (validate)   │
└──────────────┘     └──────────────┘     └──────────────┘
  Unprivileged         Local trust          External trust
  Disposable           Take actions         Remember/prove
```

**Without witness:** Attacker with host control can forge ledger, fake satellite reports, lie about everything.

**With witness:** Evidence exists externally with cryptographic binding. Even if host is owned, proof persists.

### 9.2 Hardware Root-of-Trust (TPM 2.0)

Already implemented in `attestation.rs`:

| Component | Description |
|-----------|-------------|
| `TpmAttestation` | Manufacturer, firmware, PCR values |
| `PcrValue` | Individual PCR register (0-7 for boot chain) |
| `TpmQuote` | Signed attestation bound to nonce |

**Usage in Incidents:**
- Every escalation to Level 3+ includes TPM quote
- Quote nonce = ledger root hash (binds to specific state)
- Remote verifier can challenge for fresh quote

### 9.3 Remote Witness Service

```yaml
# Configuration
witness:
  enabled: true
  endpoint: "https://witness.aegis.net/attest"
  auth_token: "${WITNESS_TOKEN}"
  challenge_interval_seconds: 300
  
  attestation_triggers:
    - incident_level_3
    - rollback_lkg
    - satellite_quarantine
```

**Protocol:**

```rust
/// Attestation request to witness
struct WitnessAttestation {
    /// Node identifier
    node_id: String,
    /// TPM quote with nonce = ledger_root
    tpm_quote: TpmQuote,
    /// Current ledger root hash
    ledger_root: String,
    /// Active incident (if any)
    incident_id: Option<String>,
    /// Timestamp
    timestamp: DateTime<Utc>,
}

/// Witness challenge (verify liveness)
struct WitnessChallenge {
    /// Random nonce for fresh quote
    nonce: String,
    /// Challenge expiry
    expires_at: DateTime<Utc>,
}

/// Challenge response
struct ChallengeResponse {
    /// Fresh TPM quote with challenge nonce
    tpm_quote: TpmQuote,
    /// Current ledger root
    ledger_root: String,
}
```

### 9.4 Ledger Divergence Detection

Remote witness compares received ledger events with local copies:

| Scenario | Detection | Response |
|----------|-----------|----------|
| Events match | Normal | Continue |
| Events missing | Gap detected | Request resend |
| Events conflict | Divergence | Alert + escalate |
| No events | Node offline | Mark stale |

**Divergence triggers automatic escalation to Level 4 (Recovery).**

---

## 10. Healer Policies

Concrete mechanics that create emergent resilience without "confusing attackers."

### 10.1 Heartbeat + Quorum

Trust a satellite's claim only if corroborated:

```yaml
healer:
  quorum:
    # Minimum satellites that must agree for high-confidence action
    min_corroboration: 1
    # Source types that count as independent (same type = single source)
    independent_sources: [auditd, tripwire, egress_proxy, cgroup_mapper]
```

**Exception:** Tripwires are trusted alone (definitionally zero false positive).

### 10.2 Revive Budgets

Prevent crash loops from becoming DoS:

```yaml
healer:
  revive:
    # Maximum restarts per satellite per window
    max_revives: 3
    # Window duration
    window_minutes: 10
    # Action when budget exceeded
    on_budget_exceeded: quarantine
    # Cooldown before manual restart allowed
    quarantine_cooldown_minutes: 30
```

**Ledger events:**
- `satellite_restarted` - Each restart logged with reason
- `satellite_quarantined` - Budget exceeded, manual intervention required
- `satellite_released` - Quarantine lifted after cooldown

### 10.3 Diversity Requirement

Run different watchers, not N copies of the same:

```yaml
healer:
  diversity:
    required_types:
      - auditd      # Syscall monitoring
      - tripwire    # Honeytoken detection
      - egress_proxy # Network policy
      - cgroup_mapper # Run attribution
    alert_on_missing: true
```

**Why:** Diversity beats redundancy. 5 different sensors > 10 copies of one sensor.

### 10.4 Contain-Before-Repair

First move on integrity breach is isolate, then heal:

```yaml
healer:
  contain_first:
    # Auto-isolate on these conditions
    triggers:
      - tripwire_accessed
      - integrity_violation
      - satellite_reports_conflict
    # Healing only after containment confirmed
    heal_after_contain: true
    # Require human approval to release
    require_human_release: true
```

**Sequence:**
1. Breach detected → Isolate run (network drop, cgroup freeze)
2. Snapshot state for forensics
3. Attempt satellite restart
4. If restart succeeds, remain isolated
5. Human reviews, approves release OR rollback

### 10.5 Proof-or-it-didn't-happen

Every revive writes a ledger event:

```rust
/// Satellite lifecycle event
struct SatelliteLifecycleEvent {
    satellite_id: SatelliteId,
    event_type: LifecycleEventType,
    reason: String,
    // What changed in config/state
    config_hash_before: String,
    config_hash_after: String,
    // Evidence supporting the action
    triggering_reports: Vec<String>,
    timestamp: DateTime<Utc>,
}

enum LifecycleEventType {
    Started,
    Heartbeat,
    Restarted,
    Quarantined,
    Released,
    Stopped,
}
```

### 10.6 Graduated Escalation Thresholds

```yaml
healer:
  escalation:
    thresholds:
      suspicious: 0.3   # Log + monitor
      likely: 0.7       # Throttle + revoke
      confirmed: 0.9    # Isolate + alert
    
    # Special cases that bypass thresholds
    instant_confirmed:
      - tripwire_access
      - integrity_violation
```

### 10.7 Human Timeout

Unacknowledged escalations auto-resolve to safe state:

```yaml
healer:
  human:
    timeout_seconds: 300
    # Action if human doesn't respond
    on_timeout: hold_and_log
    # Maximum hold duration before auto-safe-mode
    max_hold_seconds: 3600
```

### 10.8 Witness Binding

Critical decisions include attestation:

```yaml
healer:
  witness:
    require_attestation_for:
      - isolate_run
      - rollback_lkg
      - satellite_quarantine
      - incident_resolution
```

---

## 11. State Export (Safe Diagnostics)

### 11.1 Why Not Memory Reading

"Anchor can read satellite memory through kernel" is dangerous:
- Effectively process memory scraping
- Powerful and easily abused
- Creates unnecessary attack surface

### 11.2 Safe Alternative: Explicit State Export

Satellites publish state; Anchor requests diagnostic artifacts under strict gates.

**State Snapshot Schema:**

```rust
/// Satellite state snapshot (published periodically)
struct StateSnapshot {
    satellite_id: SatelliteId,
    /// Counts since last snapshot
    events_processed: u64,
    events_emitted: u64,
    errors_encountered: u64,
    /// Last N significant events (ring buffer)
    recent_events: Vec<SummaryEvent>,
    /// Config hash (detect drift)
    config_hash: String,
    /// Health indicators
    health: HealthStatus,
    /// Timestamp
    snapshot_at: DateTime<Utc>,
}

/// Summary of an event (not full data)
struct SummaryEvent {
    event_type: String,
    timestamp: DateTime<Utc>,
    severity: Severity,
}
```

### 11.3 Crash-Only Diagnostics

On fault, satellite emits structured crash report that Anchor stores:

```rust
/// Crash report (emitted on satellite failure)
struct CrashReport {
    satellite_id: SatelliteId,
    exit_code: i32,
    signal: Option<i32>,
    /// Structured stack summary (not raw memory)
    stack_summary: Vec<StackFrame>,
    /// Last state snapshot before crash
    last_snapshot: StateSnapshot,
    /// Crash timestamp
    crashed_at: DateTime<Utc>,
}

struct StackFrame {
    function: String,
    file: Option<String>,
    line: Option<u32>,
}
```

### 11.4 Forensic Mode Gating

Deeper diagnostics only in explicit **incident mode**:

```yaml
forensic:
  # Can only be enabled during active incident
  require_incident: true
  # Scope limited to specific satellite
  scoped: true
  # Audit log entry required
  audit_enabled: true
  # Satellite restarted after capture
  restart_after_capture: true
  # Optional human approval
  require_human_approval: true
  # Optional witness challenge
  witness_challenge: true
```

---

## 12. V1 API Surfaces

### 12.1 Anchor API (6 Privileged Actions)

```rust
/// Anchor's privileged interface - the ONLY component that can:
#[async_trait]
pub trait AnchorApi {
    /// Apply or update a run's security policy
    async fn enforce_policy(&self, run_id: &str, policy: &SecurityPolicy) -> Result<()>;
    
    /// Isolate a run (network drop, cgroup freeze)
    async fn isolate_run(&self, run_id: &str, reason: &str) -> Result<IsolationHandle>;
    
    /// Revoke secrets/credentials associated with a run
    async fn revoke_secrets(&self, run_id: &str) -> Result<RevocationReceipt>;
    
    /// Rollback to Last Known Good state
    async fn rollback_state(&self, run_id: &str) -> Result<RollbackReceipt>;
    
    /// Record an authoritative verdict to the ledger
    async fn record_verdict(&self, incident: &IncidentId, verdict: Verdict) -> Result<VerdictHash>;
    
    /// Escalate to human (create alert, pause for acknowledgment)
    async fn escalate_human(&self, incident: &IncidentId, level: u8) -> Result<EscalationId>;
}
```

### 12.2 Satellite Contract

```rust
/// What every satellite must implement
pub trait Satellite: Send + Sync {
    /// Unique identifier
    fn id(&self) -> SatelliteId;
    
    /// Type for diversity tracking
    fn satellite_type(&self) -> SatelliteType;
    
    /// Start watching (non-blocking)
    async fn start(&self) -> Result<()>;
    
    /// Stop watching
    async fn stop(&self) -> Result<()>;
    
    /// Emit heartbeat with health
    async fn heartbeat(&self) -> HealthStatus;
    
    /// Export current state snapshot
    async fn state_snapshot(&self) -> StateSnapshot;
    
    /// Subscribe to reports (evidence emissions)
    fn reports(&self) -> impl Stream<Item = SatelliteReport>;
}

/// Evidence emitted by satellites
pub struct SatelliteReport {
    pub satellite_id: SatelliteId,
    pub report_type: ReportType,
    pub confidence: f64,
    pub evidence: Evidence,
    pub timestamp: DateTime<Utc>,
}

/// Report types for consensus
pub enum ReportType {
    Observation,      // Something happened (FYI)
    Anomaly,          // Something suspicious
    Violation,        // Policy breach
    TripwireAccess,   // High-confidence threat
}
```

### 12.3 Witness Protocol

```rust
/// Remote witness interface
#[async_trait]
pub trait WitnessProtocol {
    /// Send attestation (periodic or triggered)
    async fn attest(&self, attestation: WitnessAttestation) -> Result<AttestationReceipt>;
    
    /// Receive and respond to liveness challenge
    async fn respond_challenge(&self, challenge: WitnessChallenge) -> Result<ChallengeResponse>;
    
    /// Query for divergence alerts
    async fn check_divergence(&self, since: DateTime<Utc>) -> Result<Vec<DivergenceAlert>>;
}

/// Attestation receipt from witness
pub struct AttestationReceipt {
    pub witness_id: String,
    pub attestation_hash: String,
    pub received_at: DateTime<Utc>,
    pub signature: String,
}
```

### 12.4 Healer Policy Schema

```yaml
# Full healer configuration
healer:
  # Heartbeat and quorum
  quorum:
    min_corroboration: 1
    independent_sources: [auditd, tripwire, egress_proxy, cgroup_mapper]
  
  # Restart budgets
  revive:
    max_revives: 3
    window_minutes: 10
    on_budget_exceeded: quarantine
    quarantine_cooldown_minutes: 30
  
  # Diversity requirements
  diversity:
    required_types: [auditd, tripwire, egress_proxy]
    alert_on_missing: true
  
  # Containment policy
  contain_first:
    triggers: [tripwire_accessed, integrity_violation]
    heal_after_contain: true
    require_human_release: true
  
  # Escalation thresholds
  escalation:
    thresholds:
      suspicious: 0.3
      likely: 0.7
      confirmed: 0.9
    instant_confirmed: [tripwire_access]
  
  # Human timeout
  human:
    timeout_seconds: 300
    on_timeout: hold_and_log
    max_hold_seconds: 3600
  
  # Witness binding
  witness:
    require_attestation_for:
      - isolate_run
      - rollback_lkg
      - incident_resolution
```

---

## 13. Real Win Conditions

What the Defender Swarm actually achieves:

| Objective | Mechanism |
|-----------|-----------|
| **Make compromise loud** | Tripwires + immediate ledger events |
| **Limit blast radius** | Anchor isolates runs within seconds |
| **Recover to known-good** | LKG rollback with attestation |
| **Prove state** | Witness attestation + TPM quotes |

**Not goals:**
- Confusing attackers (attacker can read code)
- Preventing all attacks (impossible)
- Zero false positives (trade-off with coverage)

---

## 14. Future Work

### 14.1 Phase 2 Enhancements

- **eBPF satellites**: Lower-overhead syscall monitoring
- **ML anomaly detection**: Behavioral analysis as a satellite (not in hot path)
- **Distributed consensus**: Multi-host incident correlation
- **Automated playbooks**: Scripted response sequences
- **Witness Network**: Multiple independent witnesses for Byzantine fault tolerance

### 14.2 Phase 3 Enhancements

- **Deception networks**: Isolated decoy services for attacker misdirection
- **Threat intelligence integration**: External IOC feeds as satellite input
- **Automated forensics**: Evidence collection for post-incident analysis
- **Realm integration**: Incidents as realm events for economic consequences

---

## 15. Appendix: Design Rationale

### 15.1 Why Not In-Kernel Consensus?

Consensus logic involves complex aggregation, timeouts, and state management. Putting this in the kernel would:
- Increase kernel attack surface
- Make updates risky (need to patch kernel)
- Limit the algorithms we can use

The Anchor runs in user space with appropriate privileges. This is safer.

### 15.2 Why Tripwires Work

Tripwires have **zero false positives by design**:
- No legitimate process should ever access `/root/.aws/fake_credentials`
- Any access is definitionally suspicious
- This allows instant escalation without cross-validation

Traditional detection (behavioral analysis, anomaly detection) has false positives. Tripwires don't.

### 15.3 Why Satellites Can't Enforce

If satellites could enforce, a compromised satellite could:
- Block legitimate traffic
- DoS the system
- Create inconsistent state

By keeping enforcement in the Anchor, we have:
- Single point of truth
- Consistent policy application
- Auditable decision log

### 10.4 Graceful Degradation

When satellites fail:

| Failure | Impact | Mitigation |
|---------|--------|------------|
| Auditd satellite down | No syscall visibility | Other satellites still work; log warning |
| Egress proxy down | No network visibility | Fail-closed: block all network |
| Tripwire down | No honeytoken alerts | Other detection still works |
| All satellites down | Blind mode | Anchor enters safe mode, denies new runs |
| Anchor down | No decisions | Kernel-loader enters safe mode |

The system degrades gracefully, never silently.

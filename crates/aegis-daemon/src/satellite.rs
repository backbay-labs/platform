//! Satellite Protocol
//!
//! Common traits and heartbeat mechanism for evidence producers.
//! Satellites observe and emit evidence but never take enforcement actions.
//!
//! Implements spec §3 of the Defender Swarm Architecture.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;

use chrono::{DateTime, Duration, Utc};
use serde::{Deserialize, Serialize};
use tokio::sync::RwLock;
use tracing::{debug, info, warn};
use sha2::{Digest, Sha256};

use md5;
use crate::config::{ForensicConfig, HealerConfig};
use crate::error::{Result, Severity};
use crate::guards::{EventData, EventType, ExecutionEvent};
use crate::ledger::Ledger;
/// Heartbeat interval in seconds
pub const HEARTBEAT_INTERVAL_SECS: u64 = 30;

/// Maximum missed heartbeats before satellite is considered unhealthy
pub const MAX_MISSED_HEARTBEATS: u32 = 3;

/// Maximum number of recent events stored per satellite
const MAX_RECENT_EVENTS: usize = 20;

/// Known satellite types
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum SatelliteId {
    /// Auditd log ingestor
    Auditd,
    /// Egress proxy
    EgressProxy,
    /// Cgroup mapper for attribution
    CgroupMapper,
    /// Tripwire/honeytoken monitor
    Tripwire,
    /// MicroVM guest agent
    MicrovmAgent,
    /// Custom satellite
    Custom(String),
}

impl std::fmt::Display for SatelliteId {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SatelliteId::Auditd => write!(f, "auditd"),
            SatelliteId::EgressProxy => write!(f, "egress_proxy"),
            SatelliteId::CgroupMapper => write!(f, "cgroup_mapper"),
            SatelliteId::Tripwire => write!(f, "tripwire"),
            SatelliteId::MicrovmAgent => write!(f, "microvm_agent"),
            SatelliteId::Custom(name) => write!(f, "custom:{}", name),
        }
    }
}

/// Satellite health status
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SatelliteStatus {
    /// Satellite is operating normally
    Healthy,
    /// Satellite is degraded but functional
    Degraded { reason: String },
    /// Satellite is not functioning
    Unhealthy { reason: String },
}

/// What a satellite thinks is happening
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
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
    /// Secret was exposed
    SecretExposure,
    /// Suspicious but unclear
    Unknown,
}

/// Evidence supporting a hypothesis
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Evidence {
    /// Type of evidence (e.g., "syscall", "network_connection", "file_access")
    pub evidence_type: String,
    /// Structured data about the evidence
    pub data: serde_json::Value,
    /// Source of the evidence (file, syscall, packet, etc.)
    pub source: String,
}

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

impl SatelliteReport {
    /// Create a new report
    pub fn new(
        satellite_id: SatelliteId,
        hypothesis: Hypothesis,
        confidence: f32,
        run_id: Option<String>,
    ) -> Self {
        Self {
            report_id: uuid::Uuid::new_v4().to_string(),
            satellite_id,
            hypothesis,
            confidence: confidence.clamp(0.0, 1.0),
            evidence: Vec::new(),
            timestamp: Utc::now(),
            run_id,
        }
    }

    /// Add evidence to the report
    pub fn with_evidence(mut self, evidence: Evidence) -> Self {
        self.evidence.push(evidence);
        self
    }

    /// Add multiple pieces of evidence
    pub fn with_evidence_vec(mut self, evidence: Vec<Evidence>) -> Self {
        self.evidence.extend(evidence);
        self
    }
}

/// Summary of a satellite event (safe diagnostic payload)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SummaryEvent {
    pub event_type: String,
    pub timestamp: DateTime<Utc>,
    pub severity: Severity,
}

/// Satellite state snapshot (safe diagnostics)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StateSnapshot {
    pub satellite_id: SatelliteId,
    /// Counts since last snapshot
    pub events_processed: u64,
    pub events_emitted: u64,
    pub errors_encountered: u64,
    /// Last N significant events (ring buffer)
    pub recent_events: Vec<SummaryEvent>,
    /// Config hash (detect drift)
    pub config_hash: String,
    /// Health indicators
    pub health: SatelliteStatus,
    /// Timestamp
    pub snapshot_at: DateTime<Utc>,
}

impl StateSnapshot {
    fn empty(satellite_id: SatelliteId, config_hash: String) -> Self {
        Self {
            satellite_id,
            events_processed: 0,
            events_emitted: 0,
            errors_encountered: 0,
            recent_events: Vec::new(),
            config_hash,
            health: SatelliteStatus::Unhealthy {
                reason: "no_state".to_string(),
            },
            snapshot_at: Utc::now(),
        }
    }
}

/// Crash-only diagnostics for a satellite
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrashReport {
    pub satellite_id: SatelliteId,
    pub exit_code: i32,
    pub signal: Option<i32>,
    pub stack_summary: Vec<StackFrame>,
    pub last_snapshot: StateSnapshot,
    pub crashed_at: DateTime<Utc>,
}

/// Stack frame summary for crash reports
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StackFrame {
    pub function: String,
    pub file: Option<String>,
    pub line: Option<u32>,
}

/// Satellite lifecycle event (proof-or-it-didn't-happen)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SatelliteLifecycleEvent {
    pub satellite_id: SatelliteId,
    pub event_type: LifecycleEventType,
    pub reason: String,
    pub config_hash_before: String,
    pub config_hash_after: String,
    pub triggering_reports: Vec<String>,
    pub timestamp: DateTime<Utc>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum LifecycleEventType {
    Started,
    Heartbeat,
    Restarted,
    Quarantined,
    Released,
    Stopped,
}

/// Satellite heartbeat message
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SatelliteHeartbeat {
    /// Which satellite sent this heartbeat
    pub satellite_id: SatelliteId,
    /// Current status
    pub status: SatelliteStatus,
    /// Events processed since last heartbeat
    pub events_processed: u64,
    /// When the last report was generated
    pub last_report_at: Option<DateTime<Utc>>,
    /// Heartbeat timestamp
    pub timestamp: DateTime<Utc>,
}

impl SatelliteHeartbeat {
    /// Create a healthy heartbeat
    pub fn healthy(satellite_id: SatelliteId, events_processed: u64) -> Self {
        Self {
            satellite_id,
            status: SatelliteStatus::Healthy,
            events_processed,
            last_report_at: None,
            timestamp: Utc::now(),
        }
    }

    /// Create a degraded heartbeat
    pub fn degraded(satellite_id: SatelliteId, reason: String, events_processed: u64) -> Self {
        Self {
            satellite_id,
            status: SatelliteStatus::Degraded { reason },
            events_processed,
            last_report_at: None,
            timestamp: Utc::now(),
        }
    }

    /// Create an unhealthy heartbeat
    pub fn unhealthy(satellite_id: SatelliteId, reason: String) -> Self {
        Self {
            satellite_id,
            status: SatelliteStatus::Unhealthy { reason },
            events_processed: 0,
            last_report_at: None,
            timestamp: Utc::now(),
        }
    }
}

/// State of a tracked satellite
#[derive(Debug, Clone)]
pub struct SatelliteState {
    /// Satellite identifier
    pub satellite_id: SatelliteId,
    /// Current status
    pub status: SatelliteStatus,
    /// Last heartbeat received
    pub last_heartbeat: DateTime<Utc>,
    /// Missed heartbeat count
    pub missed_heartbeats: u32,
    /// Total events processed
    pub events_processed: u64,
    /// Total reports generated
    pub reports_generated: u64,
    /// Total errors encountered
    pub errors_encountered: u64,
    /// Recent summary events
    pub recent_events: Vec<SummaryEvent>,
    /// Configuration hash for drift detection
    pub config_hash: String,
}

/// Satellite registry - tracks all satellites and their health
pub struct SatelliteRegistry {
    /// Registered satellites
    satellites: Arc<RwLock<HashMap<SatelliteId, SatelliteState>>>,
    /// Pending reports from satellites
    pending_reports: Arc<RwLock<Vec<SatelliteReport>>>,
    /// Heartbeat timeout threshold
    heartbeat_timeout_secs: i64,
}

impl SatelliteRegistry {
    fn default_config_hash(satellite_id: &SatelliteId) -> String {
        let mut hasher = Sha256::new();
        hasher.update(satellite_id.to_string().as_bytes());
        format!("{:x}", hasher.finalize())
    }

    fn push_event(state: &mut SatelliteState, event_type: impl Into<String>, severity: Severity) {
        state.recent_events.push(SummaryEvent {
            event_type: event_type.into(),
            timestamp: Utc::now(),
            severity,
        });
        if state.recent_events.len() > MAX_RECENT_EVENTS {
            let drain = state.recent_events.len() - MAX_RECENT_EVENTS;
            state.recent_events.drain(0..drain);
        }
    }

    fn severity_for_status(status: &SatelliteStatus) -> Severity {
        match status {
            SatelliteStatus::Healthy => Severity::Low,
            SatelliteStatus::Degraded { .. } => Severity::Medium,
            SatelliteStatus::Unhealthy { .. } => Severity::High,
        }
    }

    fn severity_for_hypothesis(hypothesis: &Hypothesis) -> Severity {
        match hypothesis {
            Hypothesis::IntegrityBreach | Hypothesis::PrivilegeEscalation => Severity::Critical,
            Hypothesis::ExfilAttempt | Hypothesis::SecretExposure => Severity::High,
            Hypothesis::PolicyViolation | Hypothesis::LateralMovement => Severity::Medium,
            Hypothesis::DecoyAccess => Severity::Critical,
            Hypothesis::Unknown => Severity::Low,
        }
    }

    fn hypothesis_label(hypothesis: &Hypothesis) -> &'static str {
        match hypothesis {
            Hypothesis::PolicyViolation => "policy_violation",
            Hypothesis::ExfilAttempt => "exfil_attempt",
            Hypothesis::LateralMovement => "lateral_movement",
            Hypothesis::DecoyAccess => "decoy_access",
            Hypothesis::IntegrityBreach => "integrity_breach",
            Hypothesis::PrivilegeEscalation => "privilege_escalation",
            Hypothesis::SecretExposure => "secret_exposure",
            Hypothesis::Unknown => "unknown",
        }
    }

    /// Create a new satellite registry
    pub fn new() -> Self {
        Self {
            satellites: Arc::new(RwLock::new(HashMap::new())),
            pending_reports: Arc::new(RwLock::new(Vec::new())),
            heartbeat_timeout_secs: (HEARTBEAT_INTERVAL_SECS * MAX_MISSED_HEARTBEATS as u64) as i64,
        }
    }

    /// Register a new satellite
    pub async fn register(&self, satellite_id: SatelliteId) {
        let config_hash = Self::default_config_hash(&satellite_id);
        self.register_with_config(satellite_id, config_hash).await;
    }

    /// Register a new satellite with a configuration hash
    pub async fn register_with_config(&self, satellite_id: SatelliteId, config_hash: String) {
        let mut satellites = self.satellites.write().await;
        satellites.insert(
            satellite_id.clone(),
            SatelliteState {
                satellite_id: satellite_id.clone(),
                status: SatelliteStatus::Healthy,
                last_heartbeat: Utc::now(),
                missed_heartbeats: 0,
                events_processed: 0,
                reports_generated: 0,
                errors_encountered: 0,
                recent_events: Vec::new(),
                config_hash,
            },
        );
        info!("Registered satellite: {}", satellite_id);
    }

    /// Unregister a satellite
    pub async fn unregister(&self, satellite_id: &SatelliteId) {
        let mut satellites = self.satellites.write().await;
        satellites.remove(satellite_id);
        info!("Unregistered satellite: {}", satellite_id);
    }

    /// Process a heartbeat from a satellite
    pub async fn process_heartbeat(&self, heartbeat: SatelliteHeartbeat) {
        let mut satellites = self.satellites.write().await;

        if let Some(state) = satellites.get_mut(&heartbeat.satellite_id) {
            state.status = heartbeat.status;
            state.last_heartbeat = heartbeat.timestamp;
            state.missed_heartbeats = 0;
            state.events_processed = heartbeat.events_processed;
            Self::push_event(
                state,
                "heartbeat",
                Self::severity_for_status(&state.status),
            );
            debug!("Received heartbeat from {}", heartbeat.satellite_id);
        } else {
            // Auto-register unknown satellites
            satellites.insert(
                heartbeat.satellite_id.clone(),
                SatelliteState {
                    satellite_id: heartbeat.satellite_id.clone(),
                    status: heartbeat.status,
                    last_heartbeat: heartbeat.timestamp,
                    missed_heartbeats: 0,
                    events_processed: heartbeat.events_processed,
                    reports_generated: 0,
                    errors_encountered: 0,
                    recent_events: Vec::new(),
                    config_hash: Self::default_config_hash(&heartbeat.satellite_id),
                },
            );
            info!("Auto-registered satellite: {}", heartbeat.satellite_id);
        }
    }

    /// Check for satellites with missed heartbeats
    pub async fn check_heartbeats(&self) -> Vec<SatelliteId> {
        let mut satellites = self.satellites.write().await;
        let now = Utc::now();
        let mut unhealthy = Vec::new();

        for (id, state) in satellites.iter_mut() {
            let elapsed = (now - state.last_heartbeat).num_seconds();
            let expected_interval = HEARTBEAT_INTERVAL_SECS as i64;

            if elapsed > expected_interval {
                let missed = (elapsed / expected_interval) as u32;
                state.missed_heartbeats = missed;

                if missed >= MAX_MISSED_HEARTBEATS {
                    state.status = SatelliteStatus::Unhealthy {
                        reason: format!("Missed {} heartbeats", missed),
                    };
                    Self::push_event(state, "heartbeat_missed", Severity::High);
                    unhealthy.push(id.clone());
                    warn!(
                        "Satellite {} is unhealthy: missed {} heartbeats",
                        id, missed
                    );
                } else if missed >= 1 {
                    state.status = SatelliteStatus::Degraded {
                        reason: format!("Missed {} heartbeat(s)", missed),
                    };
                    Self::push_event(state, "heartbeat_missed", Severity::Medium);
                    debug!("Satellite {} is degraded: missed {} heartbeat(s)", id, missed);
                }
            }
        }

        unhealthy
    }

    /// Submit a report from a satellite
    pub async fn submit_report(&self, report: SatelliteReport) {
        // Update satellite state
        {
            let mut satellites = self.satellites.write().await;
            if let Some(state) = satellites.get_mut(&report.satellite_id) {
                state.reports_generated += 1;
                let label = Self::hypothesis_label(&report.hypothesis);
                let severity = Self::severity_for_hypothesis(&report.hypothesis);
                Self::push_event(state, format!("report:{}", label), severity);
            }
        }

        // Store the report
        let mut reports = self.pending_reports.write().await;
        reports.push(report.clone());
        
        debug!(
            "Received report from {} with hypothesis {:?} (confidence: {})",
            report.satellite_id, report.hypothesis, report.confidence
        );
    }

    /// Get and clear pending reports
    pub async fn drain_reports(&self) -> Vec<SatelliteReport> {
        let mut reports = self.pending_reports.write().await;
        std::mem::take(&mut *reports)
    }

    /// Get pending reports without clearing
    pub async fn peek_reports(&self) -> Vec<SatelliteReport> {
        self.pending_reports.read().await.clone()
    }

    /// Get all satellite states
    pub async fn get_all_states(&self) -> Vec<SatelliteState> {
        self.satellites.read().await.values().cloned().collect()
    }

    /// Get a specific satellite's state
    pub async fn get_state(&self, satellite_id: &SatelliteId) -> Option<SatelliteState> {
        self.satellites.read().await.get(satellite_id).cloned()
    }

    /// Check if all satellites are healthy
    pub async fn all_healthy(&self) -> bool {
        let satellites = self.satellites.read().await;
        satellites
            .values()
            .all(|s| matches!(s.status, SatelliteStatus::Healthy))
    }

    /// Get count of healthy satellites
    pub async fn healthy_count(&self) -> usize {
        let satellites = self.satellites.read().await;
        satellites
            .values()
            .filter(|s| matches!(s.status, SatelliteStatus::Healthy))
            .count()
    }

    /// Record a satellite error for diagnostics
    pub async fn record_error(&self, satellite_id: &SatelliteId, reason: &str) {
        let mut satellites = self.satellites.write().await;
        if let Some(state) = satellites.get_mut(satellite_id) {
            state.errors_encountered += 1;
            Self::push_event(state, format!("error:{}", reason), Severity::High);
        }
    }

    /// Generate a state snapshot for a satellite
    pub async fn state_snapshot(&self, satellite_id: &SatelliteId) -> Option<StateSnapshot> {
        let satellites = self.satellites.read().await;
        satellites.get(satellite_id).map(|state| StateSnapshot {
            satellite_id: state.satellite_id.clone(),
            events_processed: state.events_processed,
            events_emitted: state.reports_generated,
            errors_encountered: state.errors_encountered,
            recent_events: state.recent_events.clone(),
            config_hash: state.config_hash.clone(),
            health: state.status.clone(),
            snapshot_at: Utc::now(),
        })
    }

    /// Generate state snapshots for all satellites
    pub async fn state_snapshots(&self) -> Vec<StateSnapshot> {
        let satellites = self.satellites.read().await;
        satellites
            .values()
            .map(|state| StateSnapshot {
                satellite_id: state.satellite_id.clone(),
                events_processed: state.events_processed,
                events_emitted: state.reports_generated,
                errors_encountered: state.errors_encountered,
                recent_events: state.recent_events.clone(),
                config_hash: state.config_hash.clone(),
                health: state.status.clone(),
                snapshot_at: Utc::now(),
            })
            .collect()
    }

    /// Check diversity requirements and return missing types
    pub async fn check_diversity(
        &self,
        required_types: &[String],
        alert_on_missing: bool,
    ) -> Vec<String> {
        let satellites = self.satellites.read().await;
        let present: HashSet<String> = satellites
            .keys()
            .map(|id| id.to_string())
            .collect();

        let missing: Vec<String> = required_types
            .iter()
            .filter(|t| !present.contains(*t))
            .cloned()
            .collect();

        if alert_on_missing && !missing.is_empty() {
            warn!("Satellite diversity missing types: {:?}", missing);
        }

        missing
    }

    /// Get summary statistics
    pub async fn stats(&self) -> SatelliteRegistryStats {
        let satellites = self.satellites.read().await;
        let reports = self.pending_reports.read().await;

        let mut healthy = 0;
        let mut degraded = 0;
        let mut unhealthy = 0;
        let mut total_events = 0;
        let mut total_reports = 0;

        for state in satellites.values() {
            match &state.status {
                SatelliteStatus::Healthy => healthy += 1,
                SatelliteStatus::Degraded { .. } => degraded += 1,
                SatelliteStatus::Unhealthy { .. } => unhealthy += 1,
            }
            total_events += state.events_processed;
            total_reports += state.reports_generated;
        }

        SatelliteRegistryStats {
            total_satellites: satellites.len(),
            healthy,
            degraded,
            unhealthy,
            total_events_processed: total_events,
            total_reports_generated: total_reports,
            pending_reports: reports.len(),
        }
    }
}

impl Default for SatelliteRegistry {
    fn default() -> Self {
        Self::new()
    }
}

/// Statistics about the satellite registry
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SatelliteRegistryStats {
    pub total_satellites: usize,
    pub healthy: usize,
    pub degraded: usize,
    pub unhealthy: usize,
    pub total_events_processed: u64,
    pub total_reports_generated: u64,
    pub pending_reports: usize,
}

/// Outcome of a satellite restart attempt
#[derive(Debug, Clone)]
pub struct RestartOutcome {
    pub restart_count: usize,
    pub quarantined_until: Option<DateTime<Utc>>,
}

/// Healer for satellite lifecycle management
pub struct SatelliteHealer {
    config: HealerConfig,
    forensic: ForensicConfig,
    registry: Arc<SatelliteRegistry>,
    ledger: Arc<Ledger>,
    restart_history: Arc<RwLock<HashMap<SatelliteId, Vec<DateTime<Utc>>>>>,
    quarantined_until: Arc<RwLock<HashMap<SatelliteId, DateTime<Utc>>>>,
    forensic_mode: Arc<RwLock<bool>>,
}

impl SatelliteHealer {
    pub fn new(
        config: HealerConfig,
        forensic: ForensicConfig,
        registry: Arc<SatelliteRegistry>,
        ledger: Arc<Ledger>,
    ) -> Self {
        Self {
            config,
            forensic,
            registry,
            ledger,
            restart_history: Arc::new(RwLock::new(HashMap::new())),
            quarantined_until: Arc::new(RwLock::new(HashMap::new())),
            forensic_mode: Arc::new(RwLock::new(false)),
        }
    }

    /// Enable or disable forensic mode (only allowed during incidents)
    pub async fn set_forensic_mode(&self, active: bool) {
        let mut mode = self.forensic_mode.write().await;
        *mode = active;
    }

    /// Check if a satellite is currently quarantined
    pub async fn is_quarantined(&self, satellite_id: &SatelliteId) -> bool {
        let now = Utc::now();
        let mut quarantined = self.quarantined_until.write().await;
        if let Some(until) = quarantined.get(satellite_id) {
            if *until > now {
                return true;
            }
            quarantined.remove(satellite_id);
        }
        false
    }

    /// Record a satellite restart and enforce revive budgets
    pub async fn record_restart(
        &self,
        satellite_id: SatelliteId,
        reason: &str,
        triggering_reports: Vec<String>,
    ) -> Result<RestartOutcome> {
        let now = Utc::now();
        let window = Duration::minutes(self.config.revive.window_minutes as i64);

        let mut history = self.restart_history.write().await;
        let entries = history.entry(satellite_id.clone()).or_insert_with(Vec::new);
        entries.retain(|t| now.signed_duration_since(*t) <= window);
        entries.push(now);
        let restart_count = entries.len();

        let config_hash = self
            .registry
            .get_state(&satellite_id)
            .await
            .map(|state| state.config_hash)
            .unwrap_or_else(|| SatelliteRegistry::default_config_hash(&satellite_id));

        let restart_event = SatelliteLifecycleEvent {
            satellite_id: satellite_id.clone(),
            event_type: LifecycleEventType::Restarted,
            reason: reason.to_string(),
            config_hash_before: config_hash.clone(),
            config_hash_after: config_hash.clone(),
            triggering_reports: triggering_reports.clone(),
            timestamp: now,
        };
        self.log_lifecycle_event(EventType::SatelliteRestarted, restart_event)
            .await?;

        let mut quarantined_until = None;
        if restart_count > self.config.revive.max_revives as usize {
            let until = now + Duration::minutes(self.config.revive.quarantine_cooldown_minutes as i64);
            quarantined_until = Some(until);
            self.quarantined_until
                .write()
                .await
                .insert(satellite_id.clone(), until);

            let quarantine_event = SatelliteLifecycleEvent {
                satellite_id: satellite_id.clone(),
                event_type: LifecycleEventType::Quarantined,
                reason: format!(
                    "revive_budget_exceeded:{} in {}m",
                    restart_count, self.config.revive.window_minutes
                ),
                config_hash_before: config_hash.clone(),
                config_hash_after: config_hash,
                triggering_reports,
                timestamp: now,
            };
            self.log_lifecycle_event(EventType::SatelliteQuarantined, quarantine_event)
                .await?;
        }

        Ok(RestartOutcome {
            restart_count,
            quarantined_until,
        })
    }

    /// Record a satellite crash report with forensic gating
    pub async fn record_crash(
        &self,
        satellite_id: SatelliteId,
        exit_code: i32,
        signal: Option<i32>,
        stack_summary: Vec<StackFrame>,
    ) -> Result<CrashReport> {
        let allow_forensics = {
            let mode = *self.forensic_mode.read().await;
            if self.forensic.require_incident {
                mode
            } else {
                true
            }
        };

        let filtered_stack = if allow_forensics { stack_summary } else { Vec::new() };

        let snapshot = match self.registry.state_snapshot(&satellite_id).await {
            Some(snapshot) => snapshot,
            None => StateSnapshot::empty(
                satellite_id.clone(),
                SatelliteRegistry::default_config_hash(&satellite_id),
            ),
        };

        let report = CrashReport {
            satellite_id: satellite_id.clone(),
            exit_code,
            signal,
            stack_summary: filtered_stack,
            last_snapshot: snapshot,
            crashed_at: Utc::now(),
        };

        self.log_crash_report(report.clone()).await?;
        Ok(report)
    }

    async fn log_lifecycle_event(
        &self,
        event_type: EventType,
        event: SatelliteLifecycleEvent,
    ) -> Result<()> {
        let entry = ExecutionEvent {
            event_id: format!("satellite:{}:{}", event.satellite_id, uuid::Uuid::new_v4()),
            event_type,
            timestamp: Utc::now(),
            run_id: None,
            data: EventData::SatelliteLifecycle(event),
        };
        self.ledger.record_event(&entry).await?;
        Ok(())
    }

    async fn log_crash_report(&self, report: CrashReport) -> Result<()> {
        let entry = ExecutionEvent {
            event_id: format!(
                "satellite_crash:{}:{}",
                report.satellite_id,
                uuid::Uuid::new_v4()
            ),
            event_type: EventType::SatelliteCrashReport,
            timestamp: Utc::now(),
            run_id: None,
            data: EventData::SatelliteCrash(report),
        };
        self.ledger.record_event(&entry).await?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_register_satellite() {
        let registry = SatelliteRegistry::new();
        registry.register(SatelliteId::Auditd).await;

        let state = registry.get_state(&SatelliteId::Auditd).await;
        assert!(state.is_some());
        assert!(matches!(state.unwrap().status, SatelliteStatus::Healthy));
    }

    #[tokio::test]
    async fn test_heartbeat_processing() {
        let registry = SatelliteRegistry::new();
        registry.register(SatelliteId::Tripwire).await;

        let heartbeat = SatelliteHeartbeat::healthy(SatelliteId::Tripwire, 100);
        registry.process_heartbeat(heartbeat).await;

        let state = registry.get_state(&SatelliteId::Tripwire).await.unwrap();
        assert_eq!(state.events_processed, 100);
        assert_eq!(state.missed_heartbeats, 0);
    }

    #[tokio::test]
    async fn test_submit_report() {
        let registry = SatelliteRegistry::new();
        registry.register(SatelliteId::EgressProxy).await;

        let report = SatelliteReport::new(
            SatelliteId::EgressProxy,
            Hypothesis::ExfilAttempt,
            0.8,
            Some("run-123".to_string()),
        );
        registry.submit_report(report).await;

        let reports = registry.drain_reports().await;
        assert_eq!(reports.len(), 1);
        assert_eq!(reports[0].hypothesis, Hypothesis::ExfilAttempt);

        // Verify reports are cleared
        let reports = registry.drain_reports().await;
        assert!(reports.is_empty());
    }

    #[tokio::test]
    async fn test_satellite_report_builder() {
        let report = SatelliteReport::new(
            SatelliteId::Auditd,
            Hypothesis::PolicyViolation,
            0.7,
            None,
        )
        .with_evidence(Evidence {
            evidence_type: "syscall".to_string(),
            data: serde_json::json!({"syscall": "execve", "path": "/bin/rm"}),
            source: "auditd".to_string(),
        });

        assert_eq!(report.evidence.len(), 1);
        assert_eq!(report.confidence, 0.7);
    }

    #[tokio::test]
    async fn test_confidence_clamping() {
        let high = SatelliteReport::new(SatelliteId::Tripwire, Hypothesis::DecoyAccess, 1.5, None);
        assert_eq!(high.confidence, 1.0);

        let low = SatelliteReport::new(SatelliteId::Tripwire, Hypothesis::Unknown, -0.5, None);
        assert_eq!(low.confidence, 0.0);
    }

    #[tokio::test]
    async fn test_registry_stats() {
        let registry = SatelliteRegistry::new();
        registry.register(SatelliteId::Auditd).await;
        registry.register(SatelliteId::Tripwire).await;
        registry.register(SatelliteId::EgressProxy).await;

        // Make one degraded
        let heartbeat = SatelliteHeartbeat::degraded(
            SatelliteId::EgressProxy,
            "test degradation".to_string(),
            50,
        );
        registry.process_heartbeat(heartbeat).await;

        let stats = registry.stats().await;
        assert_eq!(stats.total_satellites, 3);
        assert_eq!(stats.healthy, 2);
        assert_eq!(stats.degraded, 1);
        assert_eq!(stats.unhealthy, 0);
    }

    #[tokio::test]
    async fn test_all_healthy() {
        let registry = SatelliteRegistry::new();
        registry.register(SatelliteId::Auditd).await;
        registry.register(SatelliteId::Tripwire).await;

        assert!(registry.all_healthy().await);

        // Make one unhealthy
        let heartbeat = SatelliteHeartbeat::unhealthy(
            SatelliteId::Auditd,
            "test failure".to_string(),
        );
        registry.process_heartbeat(heartbeat).await;

        assert!(!registry.all_healthy().await);
    }
}

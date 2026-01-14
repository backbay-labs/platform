//! Incident Episodes
//!
//! First-class ledger objects that capture the full lifecycle of security
//! incidents from detection to resolution.
//!
//! Implements spec §6 of the Defender Swarm Architecture.

use std::collections::HashMap;
use std::sync::Arc;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::sync::RwLock;
use tracing::{debug, info};

use crate::anchor::{Anchor, AnchorVerdict};
use crate::consensus::{AnchorAction, AnchorDecision, ConsensusResult, EscalationLevel, HumanOverride};
use crate::error::Result;
use crate::ledger::Ledger;
use crate::satellite::{SatelliteId, SatelliteReport};
use crate::witness::WitnessClient;

/// Incident outcome
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Hash)]
#[serde(rename_all = "snake_case")]
pub enum IncidentOutcome {
    /// Threat was contained successfully
    Resolved,
    /// Retrospectively determined to be benign
    FalsePositive,
    /// Escalated to human, awaiting response
    EscalatedPending,
    /// Human took over handling
    EscalatedHandled,
    /// Still investigating
    Ongoing,
    /// Incident was cancelled/dismissed
    Dismissed,
}

impl std::fmt::Display for IncidentOutcome {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            IncidentOutcome::Resolved => write!(f, "resolved"),
            IncidentOutcome::FalsePositive => write!(f, "false_positive"),
            IncidentOutcome::EscalatedPending => write!(f, "escalated_pending"),
            IncidentOutcome::EscalatedHandled => write!(f, "escalated_handled"),
            IncidentOutcome::Ongoing => write!(f, "ongoing"),
            IncidentOutcome::Dismissed => write!(f, "dismissed"),
        }
    }
}

/// What triggered the incident
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TriggerEvent {
    /// Type of trigger
    pub event_type: String,
    /// Which satellite first reported
    pub source_satellite: SatelliteId,
    /// Initial confidence
    pub initial_confidence: f32,
    /// When the trigger occurred
    pub timestamp: DateTime<Utc>,
    /// Original report ID
    pub report_id: String,
}

/// System attestation at a decision point
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncidentAttestation {
    /// TPM PCR quote (if available)
    pub tpm_quote: Option<String>,
    /// Ledger root hash at this moment
    pub ledger_root: String,
    /// System uptime in seconds
    pub uptime_seconds: u64,
    /// Active policy hash
    pub policy_hash: String,
    /// When attestation was captured
    pub attested_at: DateTime<Utc>,
}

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
    /// System attestations at key decision points
    pub attestations: Vec<IncidentAttestation>,
    /// When the incident started
    pub started_at: DateTime<Utc>,
    /// When the incident was resolved (if resolved)
    pub resolved_at: Option<DateTime<Utc>>,
    /// Associated run IDs
    pub affected_runs: Vec<String>,
    /// Tags for categorization
    pub tags: Vec<String>,
    /// Notes from operators
    pub notes: Vec<IncidentNote>,
}

/// A note attached to an incident
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncidentNote {
    /// Note identifier
    pub note_id: String,
    /// Author (operator ID)
    pub author: String,
    /// Note content
    pub content: String,
    /// When the note was added
    pub timestamp: DateTime<Utc>,
}

impl IncidentEpisode {
    /// Create a new incident from a trigger event
    pub fn new(trigger: TriggerEvent) -> Self {
        Self {
            incident_id: uuid::Uuid::new_v4().to_string(),
            trigger,
            satellite_reports: Vec::new(),
            escalation_level: EscalationLevel::Suspicious,
            anchor_decisions: Vec::new(),
            outcome: IncidentOutcome::Ongoing,
            attestations: Vec::new(),
            started_at: Utc::now(),
            resolved_at: None,
            affected_runs: Vec::new(),
            tags: Vec::new(),
            notes: Vec::new(),
        }
    }

    /// Add a satellite report to this incident
    pub fn add_report(&mut self, report: SatelliteReport) {
        // Track affected runs
        if let Some(run_id) = &report.run_id {
            if !self.affected_runs.contains(run_id) {
                self.affected_runs.push(run_id.clone());
            }
        }
        self.satellite_reports.push(report);
    }

    /// Record an anchor decision
    pub fn add_decision(&mut self, decision: AnchorDecision) {
        self.anchor_decisions.push(decision);
    }

    /// Update escalation level
    pub fn escalate(&mut self, level: EscalationLevel) {
        if level > self.escalation_level {
            self.escalation_level = level;
        }
    }

    /// Add an attestation
    pub fn add_attestation(&mut self, attestation: IncidentAttestation) {
        self.attestations.push(attestation);
    }

    /// Resolve the incident
    pub fn resolve(&mut self, outcome: IncidentOutcome) {
        self.outcome = outcome;
        self.resolved_at = Some(Utc::now());
    }

    /// Check if incident is still active
    pub fn is_active(&self) -> bool {
        matches!(
            self.outcome,
            IncidentOutcome::Ongoing | IncidentOutcome::EscalatedPending
        )
    }

    /// Add a tag
    pub fn add_tag(&mut self, tag: impl Into<String>) {
        let tag = tag.into();
        if !self.tags.contains(&tag) {
            self.tags.push(tag);
        }
    }

    /// Add a note
    pub fn add_note(&mut self, author: impl Into<String>, content: impl Into<String>) {
        self.notes.push(IncidentNote {
            note_id: uuid::Uuid::new_v4().to_string(),
            author: author.into(),
            content: content.into(),
            timestamp: Utc::now(),
        });
    }

    /// Compute incident hash for integrity
    pub fn compute_hash(&self) -> String {
        let json = serde_json::to_string(self).unwrap_or_default();
        let mut hasher = Sha256::new();
        hasher.update(json.as_bytes());
        format!("{:x}", hasher.finalize())
    }

    /// Get duration of incident
    pub fn duration(&self) -> chrono::Duration {
        let end = self.resolved_at.unwrap_or_else(Utc::now);
        end - self.started_at
    }
}

/// Incident manager - tracks and persists incidents
pub struct IncidentManager {
    /// Active incidents
    incidents: Arc<RwLock<HashMap<String, IncidentEpisode>>>,
    /// Reference to the ledger for persistence
    ledger: Arc<Ledger>,
    /// Anchor for privileged actions
    anchor: Arc<dyn Anchor>,
    /// Witness client for attestation
    witness: Option<Arc<WitnessClient>>,
}

impl IncidentManager {
    /// Create a new incident manager
    pub fn new(
        ledger: Arc<Ledger>,
        anchor: Arc<dyn Anchor>,
        witness: Option<Arc<WitnessClient>>,
    ) -> Self {
        Self {
            incidents: Arc::new(RwLock::new(HashMap::new())),
            ledger,
            anchor,
            witness,
        }
    }

    /// Create a new incident from a consensus result
    pub async fn create_incident(
        &self,
        consensus: &ConsensusResult,
        initial_reports: Vec<SatelliteReport>,
    ) -> Result<String> {
        // Determine trigger from first report
        let trigger = if let Some(first_report) = initial_reports.first() {
            TriggerEvent {
                event_type: format!("{:?}", first_report.hypothesis),
                source_satellite: first_report.satellite_id.clone(),
                initial_confidence: first_report.confidence,
                timestamp: first_report.timestamp,
                report_id: first_report.report_id.clone(),
            }
        } else {
            TriggerEvent {
                event_type: "unknown".to_string(),
                source_satellite: SatelliteId::Custom("system".to_string()),
                initial_confidence: 0.0,
                timestamp: Utc::now(),
                report_id: "none".to_string(),
            }
        };

        let mut incident = IncidentEpisode::new(trigger);
        incident.escalation_level = consensus.escalation_level;

        // Add initial reports
        for report in initial_reports {
            incident.add_report(report);
        }

        // Add initial decision
        if !consensus.actions.is_empty() {
            for action in &consensus.actions {
                let decision = AnchorDecision {
                    decision_id: uuid::Uuid::new_v4().to_string(),
                    action: action.clone(),
                    reason: format!(
                        "Automated response to {:?} (confidence: {:.2})",
                        consensus.aggregated.hypothesis, consensus.aggregated.value
                    ),
                    human_override: None,
                    timestamp: Utc::now(),
                };
                incident.add_decision(decision);
            }
        }

        // Tag based on characteristics
        if consensus.tripwire_triggered {
            incident.add_tag("tripwire");
        }
        if consensus.integrity_violation {
            incident.add_tag("integrity");
        }

        let incident_id = incident.incident_id.clone();

        // Store in memory
        self.incidents
            .write()
            .await
            .insert(incident_id.clone(), incident.clone());

        // Persist to ledger
        self.persist_incident(&incident).await?;

        if incident.escalation_level >= EscalationLevel::ConfirmedBreach {
            self.maybe_attest(&incident_id).await?;
        }

        info!(
            "Created incident {} at level {:?}",
            incident_id, incident.escalation_level
        );

        Ok(incident_id)
    }

    /// Get an incident by ID
    pub async fn get_incident(&self, incident_id: &str) -> Option<IncidentEpisode> {
        self.incidents.read().await.get(incident_id).cloned()
    }

    /// Update an incident
    pub async fn update_incident<F>(&self, incident_id: &str, update_fn: F) -> Result<Option<IncidentEpisode>>
    where
        F: FnOnce(&mut IncidentEpisode),
    {
        let mut incidents = self.incidents.write().await;

        if let Some(incident) = incidents.get_mut(incident_id) {
            update_fn(incident);

            // Persist changes
            let incident_clone = incident.clone();
            drop(incidents);
            self.persist_incident(&incident_clone).await?;

            return Ok(Some(incident_clone));
        }

        Ok(None)
    }

    /// Add a report to an incident
    pub async fn add_report(&self, incident_id: &str, report: SatelliteReport) -> Result<bool> {
        let result = self
            .update_incident(incident_id, |incident| {
                incident.add_report(report);
            })
            .await?;

        Ok(result.is_some())
    }

    /// Escalate an incident
    pub async fn escalate(
        &self,
        incident_id: &str,
        level: EscalationLevel,
        action: AnchorAction,
        reason: &str,
    ) -> Result<bool> {
        let should_attest =
            level >= EscalationLevel::ConfirmedBreach || action == AnchorAction::RollbackLKG;
        let action_for_decision = action.clone();

        let result = self
            .update_incident(incident_id, |incident| {
                incident.escalate(level);
                incident.add_decision(AnchorDecision {
                    decision_id: uuid::Uuid::new_v4().to_string(),
                    action: action_for_decision,
                    reason: reason.to_string(),
                    human_override: None,
                    timestamp: Utc::now(),
                });
            })
            .await?;

        if result.is_some() {
            info!("Escalated incident {} to level {:?}", incident_id, level);
        }

        if result.is_some() && should_attest {
            self.maybe_attest(incident_id).await?;
        }

        Ok(result.is_some())
    }

    /// Record a human override
    pub async fn record_override(
        &self,
        incident_id: &str,
        override_info: HumanOverride,
    ) -> Result<bool> {
        let result = self
            .update_incident(incident_id, |incident| {
                // Mark the last decision as overridden
                if let Some(last_decision) = incident.anchor_decisions.last_mut() {
                    last_decision.human_override = Some(override_info.clone());
                }

                // Add a note about the override
                incident.add_note(
                    &override_info.operator_id,
                    format!("Override: {:?} - {}", override_info.override_type, override_info.reason),
                );
            })
            .await?;

        Ok(result.is_some())
    }

    /// Resolve an incident
    pub async fn resolve_incident(
        &self,
        incident_id: &str,
        outcome: IncidentOutcome,
        resolution_note: Option<String>,
    ) -> Result<bool> {
        let result = self
            .update_incident(incident_id, |incident| {
                incident.resolve(outcome.clone());

                if let Some(note) = resolution_note {
                    incident.add_note("system", note);
                }
            })
            .await?;

        if result.is_some() {
            info!("Resolved incident {} with outcome {:?}", incident_id, outcome);
        }

        Ok(result.is_some())
    }

    /// Add attestation to an incident
    pub async fn add_attestation(
        &self,
        incident_id: &str,
        ledger_root: &str,
        policy_hash: &str,
    ) -> Result<bool> {
        let attestation = IncidentAttestation {
            tpm_quote: None, // Would be populated from TPM if available
            ledger_root: ledger_root.to_string(),
            uptime_seconds: get_uptime_seconds(),
            policy_hash: policy_hash.to_string(),
            attested_at: Utc::now(),
        };

        let result = self
            .update_incident(incident_id, |incident| {
                incident.add_attestation(attestation);
            })
            .await?;

        Ok(result.is_some())
    }

    /// Get all active incidents
    pub async fn get_active_incidents(&self) -> Vec<IncidentEpisode> {
        self.incidents
            .read()
            .await
            .values()
            .filter(|i| i.is_active())
            .cloned()
            .collect()
    }

    /// Get incidents for a specific run
    pub async fn get_run_incidents(&self, run_id: &str) -> Vec<IncidentEpisode> {
        self.incidents
            .read()
            .await
            .values()
            .filter(|i| i.affected_runs.contains(&run_id.to_string()))
            .cloned()
            .collect()
    }

    /// Get incidents by tag
    pub async fn get_incidents_by_tag(&self, tag: &str) -> Vec<IncidentEpisode> {
        self.incidents
            .read()
            .await
            .values()
            .filter(|i| i.tags.contains(&tag.to_string()))
            .cloned()
            .collect()
    }

    /// Persist an incident to the ledger
    async fn persist_incident(&self, incident: &IncidentEpisode) -> Result<()> {
        let verdict = AnchorVerdict {
            incident_id: incident.incident_id.clone(),
            run_id: incident.affected_runs.first().cloned(),
            escalation_level: incident.escalation_level,
            outcome: incident.outcome.clone(),
            report_count: incident.satellite_reports.len(),
            decision_count: incident.anchor_decisions.len(),
            recorded_at: Utc::now(),
        };

        self.anchor.record_verdict(verdict).await?;
        debug!("Persisted incident {} to ledger", incident.incident_id);

        Ok(())
    }

    async fn maybe_attest(&self, incident_id: &str) -> Result<()> {
        let Some(witness) = &self.witness else {
            return Ok(());
        };

        let ledger_root = self
            .ledger
            .current_root_hash()
            .await?
            .unwrap_or_else(|| "empty".to_string());
        witness
            .attest(&ledger_root, Some(incident_id.to_string()))
            .await?;
        Ok(())
    }

    /// Get statistics
    pub async fn stats(&self) -> IncidentStats {
        let incidents = self.incidents.read().await;

        let mut by_level: HashMap<EscalationLevel, usize> = HashMap::new();
        let mut by_outcome: HashMap<IncidentOutcome, usize> = HashMap::new();
        let mut active_count = 0;

        for incident in incidents.values() {
            *by_level.entry(incident.escalation_level).or_insert(0) += 1;
            *by_outcome.entry(incident.outcome.clone()).or_insert(0) += 1;
            if incident.is_active() {
                active_count += 1;
            }
        }

        IncidentStats {
            total: incidents.len(),
            active: active_count,
            by_level,
            by_outcome,
        }
    }
}

/// Statistics about incidents
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IncidentStats {
    pub total: usize,
    pub active: usize,
    pub by_level: HashMap<EscalationLevel, usize>,
    pub by_outcome: HashMap<IncidentOutcome, usize>,
}

/// Get system uptime in seconds
fn get_uptime_seconds() -> u64 {
    // Try to read from /proc/uptime on Linux
    std::fs::read_to_string("/proc/uptime")
        .ok()
        .and_then(|s| s.split_whitespace().next().map(String::from))
        .and_then(|s| s.parse::<f64>().ok())
        .map(|f| f as u64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::satellite::Hypothesis;
    use async_trait::async_trait;
    use tempfile::tempdir;

    use crate::anchor::{Anchor, AnchorVerdict, EscalationReceipt, IsolationHandle, RevocationReceipt, RollbackReceipt};
    use crate::error::AegisError;
    use crate::run_policy::CompiledPolicy;

    fn make_trigger() -> TriggerEvent {
        TriggerEvent {
            event_type: "PolicyViolation".to_string(),
            source_satellite: SatelliteId::Auditd,
            initial_confidence: 0.8,
            timestamp: Utc::now(),
            report_id: "report-001".to_string(),
        }
    }

    struct TestAnchor;

    #[async_trait]
    impl Anchor for TestAnchor {
        async fn enforce_policy(
            &self,
            _run_id: &str,
            _policy: &crate::run_policy::SecurityPolicy,
        ) -> crate::error::Result<CompiledPolicy> {
            Err(AegisError::Policy("not implemented".to_string()))
        }

        async fn isolate_run(
            &self,
            _run_id: &str,
            _reason: &str,
        ) -> crate::error::Result<IsolationHandle> {
            Err(AegisError::Policy("not implemented".to_string()))
        }

        async fn revoke_secrets(&self, _run_id: &str) -> crate::error::Result<RevocationReceipt> {
            Err(AegisError::Policy("not implemented".to_string()))
        }

        async fn rollback_state(&self, _run_id: &str) -> crate::error::Result<RollbackReceipt> {
            Err(AegisError::Policy("not implemented".to_string()))
        }

        async fn record_verdict(&self, _verdict: AnchorVerdict) -> crate::error::Result<String> {
            Ok("test-verdict".to_string())
        }

        async fn escalate_human(
            &self,
            _incident_id: &str,
            _level: u8,
        ) -> crate::error::Result<EscalationReceipt> {
            Ok(EscalationReceipt {
                escalation_id: "test-escalation".to_string(),
                incident_id: "test-incident".to_string(),
                level: 0,
                status: "pending".to_string(),
                created_at: Utc::now(),
            })
        }
    }

    fn make_report(run_id: Option<&str>) -> SatelliteReport {
        SatelliteReport {
            report_id: uuid::Uuid::new_v4().to_string(),
            satellite_id: SatelliteId::Auditd,
            hypothesis: Hypothesis::PolicyViolation,
            confidence: 0.8,
            evidence: vec![],
            timestamp: Utc::now(),
            run_id: run_id.map(String::from),
        }
    }

    #[test]
    fn test_incident_creation() {
        let incident = IncidentEpisode::new(make_trigger());
        assert!(incident.is_active());
        assert_eq!(incident.outcome, IncidentOutcome::Ongoing);
        assert!(incident.satellite_reports.is_empty());
    }

    #[test]
    fn test_add_report_tracks_runs() {
        let mut incident = IncidentEpisode::new(make_trigger());
        
        incident.add_report(make_report(Some("run-1")));
        incident.add_report(make_report(Some("run-1"))); // Duplicate
        incident.add_report(make_report(Some("run-2")));

        assert_eq!(incident.affected_runs.len(), 2);
        assert!(incident.affected_runs.contains(&"run-1".to_string()));
        assert!(incident.affected_runs.contains(&"run-2".to_string()));
    }

    #[test]
    fn test_escalation() {
        let mut incident = IncidentEpisode::new(make_trigger());
        assert_eq!(incident.escalation_level, EscalationLevel::Suspicious);

        incident.escalate(EscalationLevel::LikelyHostile);
        assert_eq!(incident.escalation_level, EscalationLevel::LikelyHostile);

        // Should not downgrade
        incident.escalate(EscalationLevel::Suspicious);
        assert_eq!(incident.escalation_level, EscalationLevel::LikelyHostile);
    }

    #[test]
    fn test_resolve() {
        let mut incident = IncidentEpisode::new(make_trigger());
        assert!(incident.is_active());
        assert!(incident.resolved_at.is_none());

        incident.resolve(IncidentOutcome::Resolved);
        assert!(!incident.is_active());
        assert!(incident.resolved_at.is_some());
        assert_eq!(incident.outcome, IncidentOutcome::Resolved);
    }

    #[test]
    fn test_tags_and_notes() {
        let mut incident = IncidentEpisode::new(make_trigger());

        incident.add_tag("tripwire");
        incident.add_tag("tripwire"); // Duplicate
        incident.add_tag("critical");

        assert_eq!(incident.tags.len(), 2);

        incident.add_note("admin", "Investigating...");
        incident.add_note("admin", "Found root cause");

        assert_eq!(incident.notes.len(), 2);
    }

    #[test]
    fn test_compute_hash() {
        let incident = IncidentEpisode::new(make_trigger());
        let hash1 = incident.compute_hash();
        
        // Same incident should produce same hash
        let hash2 = incident.compute_hash();
        assert_eq!(hash1, hash2);

        // Different incident should produce different hash
        let other = IncidentEpisode::new(make_trigger());
        let hash3 = other.compute_hash();
        assert_ne!(hash1, hash3); // Different incident IDs
    }

    #[test]
    fn test_duration() {
        let mut incident = IncidentEpisode::new(make_trigger());
        
        // Active incident duration should be from start to now
        let duration = incident.duration();
        assert!(duration.num_seconds() >= 0);

        // Resolved incident duration should be fixed
        incident.resolve(IncidentOutcome::Resolved);
        let duration_after = incident.duration();
        assert!(duration_after.num_seconds() >= 0);
    }

    #[tokio::test]
    async fn test_incident_manager() {
        let dir = tempdir().unwrap();
        let ledger = Arc::new(Ledger::open(dir.path().to_str().unwrap()).await.unwrap());
        let anchor = Arc::new(TestAnchor);
        let manager = IncidentManager::new(ledger, anchor, None);

        // Create consensus result
        let consensus = ConsensusResult {
            escalation_level: EscalationLevel::LikelyHostile,
            aggregated: crate::consensus::AggregatedConfidence {
                value: 0.8,
                report_count: 1,
                agreeing_satellites: 1,
                hypothesis: Some(Hypothesis::PolicyViolation),
                has_contradiction: false,
                satellite_contributions: HashMap::new(),
            },
            tripwire_triggered: false,
            integrity_violation: false,
            actions: vec![AnchorAction::ThrottleEgress],
            contributing_reports: vec![],
            evaluated_at: Utc::now(),
        };

        let reports = vec![make_report(Some("run-1"))];
        let incident_id = manager.create_incident(&consensus, reports).await.unwrap();

        // Should be retrievable
        let incident = manager.get_incident(&incident_id).await;
        assert!(incident.is_some());
        let incident = incident.unwrap();
        assert!(incident.is_active());
        assert_eq!(incident.escalation_level, EscalationLevel::LikelyHostile);

        // Should be in active list
        let active = manager.get_active_incidents().await;
        assert_eq!(active.len(), 1);

        // Resolve
        manager
            .resolve_incident(&incident_id, IncidentOutcome::Resolved, Some("Threat contained".to_string()))
            .await
            .unwrap();

        let resolved = manager.get_incident(&incident_id).await.unwrap();
        assert!(!resolved.is_active());
        assert_eq!(resolved.outcome, IncidentOutcome::Resolved);

        // Should no longer be active
        let active = manager.get_active_incidents().await;
        assert!(active.is_empty());
    }
}

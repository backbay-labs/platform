//! Consensus Engine
//!
//! Aggregates satellite evidence into decisions using confidence scoring
//! and an escalation ladder.
//!
//! Implements spec §5 of the Defender Swarm Architecture.

use std::collections::HashMap;
use std::sync::Arc;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

use crate::satellite::{Hypothesis, SatelliteId, SatelliteReport, SatelliteRegistry};

/// Escalation levels (spec §5.2)
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
#[repr(u8)]
pub enum EscalationLevel {
    /// No alerts - normal operation
    Normal = 0,
    /// Low-confidence single report - log and monitor
    Suspicious = 1,
    /// Multiple satellites agree OR high-confidence - throttle, revoke secrets
    LikelyHostile = 2,
    /// Tripwire OR integrity violation - isolate, snapshot, alert human
    ConfirmedBreach = 3,
    /// Anchor compromise detected - rollback to LKG, safe mode
    Recovery = 4,
}

impl std::fmt::Display for EscalationLevel {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            EscalationLevel::Normal => write!(f, "normal"),
            EscalationLevel::Suspicious => write!(f, "suspicious"),
            EscalationLevel::LikelyHostile => write!(f, "likely_hostile"),
            EscalationLevel::ConfirmedBreach => write!(f, "confirmed_breach"),
            EscalationLevel::Recovery => write!(f, "recovery"),
        }
    }
}

/// Actions that can be taken at each escalation level
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AnchorAction {
    /// Log the event
    Log,
    /// Increase monitoring frequency
    IncreaseMonitoring,
    /// Throttle egress traffic
    ThrottleEgress,
    /// Revoke run secrets
    RevokeSecrets,
    /// Isolate the run (drop network, freeze cgroup)
    Isolate,
    /// Snapshot system state for forensics
    Snapshot,
    /// Alert human operator
    AlertHuman,
    /// Rollback to last-known-good state
    RollbackLKG,
    /// Enter safe mode
    SafeMode,
}

/// Configuration for consensus engine
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusConfig {
    /// Minimum satellites that must agree for cross-validation
    pub cross_validation_threshold: usize,
    /// Confidence threshold for high-confidence (triggers Level 2 alone)
    pub high_confidence_threshold: f32,
    /// Bonus for multiple satellites agreeing
    pub agreement_bonus: f32,
    /// Penalty for contradictory reports
    pub contradiction_penalty: f32,
    /// Actions for each escalation level
    pub level_actions: HashMap<EscalationLevel, Vec<AnchorAction>>,
}

impl Default for ConsensusConfig {
    fn default() -> Self {
        let mut level_actions = HashMap::new();
        level_actions.insert(EscalationLevel::Normal, vec![]);
        level_actions.insert(
            EscalationLevel::Suspicious,
            vec![AnchorAction::Log, AnchorAction::IncreaseMonitoring],
        );
        level_actions.insert(
            EscalationLevel::LikelyHostile,
            vec![
                AnchorAction::Log,
                AnchorAction::ThrottleEgress,
                AnchorAction::RevokeSecrets,
            ],
        );
        level_actions.insert(
            EscalationLevel::ConfirmedBreach,
            vec![
                AnchorAction::Log,
                AnchorAction::Isolate,
                AnchorAction::Snapshot,
                AnchorAction::AlertHuman,
            ],
        );
        level_actions.insert(
            EscalationLevel::Recovery,
            vec![
                AnchorAction::Log,
                AnchorAction::RollbackLKG,
                AnchorAction::SafeMode,
                AnchorAction::AlertHuman,
            ],
        );

        Self {
            cross_validation_threshold: 2,
            high_confidence_threshold: 0.7,
            agreement_bonus: 0.2,
            contradiction_penalty: 0.3,
            level_actions,
        }
    }
}

/// Aggregated confidence from multiple satellite reports
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AggregatedConfidence {
    /// Final computed confidence value (0.0 - 1.0)
    pub value: f32,
    /// Number of reports considered
    pub report_count: usize,
    /// Number of satellites that agree on the hypothesis
    pub agreeing_satellites: usize,
    /// Majority hypothesis (if any)
    pub hypothesis: Option<Hypothesis>,
    /// Did satellites contradict each other?
    pub has_contradiction: bool,
    /// Breakdown by satellite
    pub satellite_contributions: HashMap<SatelliteId, f32>,
}

/// Result of consensus evaluation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusResult {
    /// Determined escalation level
    pub escalation_level: EscalationLevel,
    /// Aggregated confidence
    pub aggregated: AggregatedConfidence,
    /// Whether this was triggered by a tripwire
    pub tripwire_triggered: bool,
    /// Whether an integrity violation was detected
    pub integrity_violation: bool,
    /// Recommended actions
    pub actions: Vec<AnchorAction>,
    /// Reports that contributed to this decision
    pub contributing_reports: Vec<String>,
    /// Timestamp of evaluation
    pub evaluated_at: DateTime<Utc>,
}

/// A decision made by the Anchor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnchorDecision {
    /// Unique decision identifier
    pub decision_id: String,
    /// Action taken
    pub action: AnchorAction,
    /// Reason for the action
    pub reason: String,
    /// Human override (if any)
    pub human_override: Option<HumanOverride>,
    /// Timestamp
    pub timestamp: DateTime<Utc>,
}

/// Human override of an anchor decision
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HumanOverride {
    /// Operator identifier
    pub operator_id: String,
    /// Override type
    pub override_type: OverrideType,
    /// Reason provided
    pub reason: String,
    /// Timestamp
    pub timestamp: DateTime<Utc>,
}

/// Types of human overrides
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum OverrideType {
    /// Allow the action to proceed
    Allow,
    /// Deny the action
    Deny,
    /// Hold and investigate further
    Investigate,
}

/// Consensus engine for aggregating satellite evidence
pub struct ConsensusEngine {
    config: ConsensusConfig,
    satellite_registry: Arc<SatelliteRegistry>,
    /// Current escalation level per run
    run_escalation: Arc<RwLock<HashMap<String, EscalationLevel>>>,
    /// Pending human escalations
    pending_escalations: Arc<RwLock<Vec<PendingEscalation>>>,
}

/// A pending escalation waiting for human response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PendingEscalation {
    /// Escalation identifier
    pub escalation_id: String,
    /// Run identifier
    pub run_id: Option<String>,
    /// Consensus result that triggered this
    pub consensus: ConsensusResult,
    /// When escalation was created
    pub created_at: DateTime<Utc>,
    /// Whether this has been acknowledged
    pub acknowledged: bool,
    /// Human response (if any)
    pub response: Option<HumanOverride>,
}

impl ConsensusEngine {
    /// Create a new consensus engine
    pub fn new(config: ConsensusConfig, satellite_registry: Arc<SatelliteRegistry>) -> Self {
        Self {
            config,
            satellite_registry,
            run_escalation: Arc::new(RwLock::new(HashMap::new())),
            pending_escalations: Arc::new(RwLock::new(Vec::new())),
        }
    }

    /// Evaluate reports and determine escalation level
    pub async fn evaluate(&self, run_id: Option<&str>) -> ConsensusResult {
        let reports = self.satellite_registry.drain_reports().await;
        self.evaluate_reports(&reports, run_id).await
    }

    /// Evaluate specific reports
    pub async fn evaluate_reports(
        &self,
        reports: &[SatelliteReport],
        run_id: Option<&str>,
    ) -> ConsensusResult {
        // Filter to relevant reports for this run
        let relevant: Vec<_> = if let Some(rid) = run_id {
            reports
                .iter()
                .filter(|r| r.run_id.as_deref() == Some(rid) || r.run_id.is_none())
                .collect()
        } else {
            reports.iter().collect()
        };

        // Check for special conditions
        let tripwire_triggered = relevant
            .iter()
            .any(|r| r.hypothesis == Hypothesis::DecoyAccess);
        let integrity_violation = relevant
            .iter()
            .any(|r| r.hypothesis == Hypothesis::IntegrityBreach);

        // Aggregate confidence
        let aggregated = self.aggregate_confidence(&relevant);

        // Determine escalation level
        let escalation_level = self.determine_escalation(&aggregated, tripwire_triggered, integrity_violation);

        // Get actions for this level
        let actions = self
            .config
            .level_actions
            .get(&escalation_level)
            .cloned()
            .unwrap_or_default();

        let result = ConsensusResult {
            escalation_level,
            aggregated,
            tripwire_triggered,
            integrity_violation,
            actions,
            contributing_reports: relevant.iter().map(|r| r.report_id.clone()).collect(),
            evaluated_at: Utc::now(),
        };

        // Update run escalation level if this is higher than current
        if let Some(rid) = run_id {
            let mut levels = self.run_escalation.write().await;
            let current = levels.get(rid).copied().unwrap_or(EscalationLevel::Normal);
            if escalation_level > current {
                levels.insert(rid.to_string(), escalation_level);
                info!(
                    "Escalated run {} from {:?} to {:?}",
                    rid, current, escalation_level
                );
            }
        }

        result
    }

    /// Aggregate confidence from multiple reports
    fn aggregate_confidence(&self, reports: &[&SatelliteReport]) -> AggregatedConfidence {
        if reports.is_empty() {
            return AggregatedConfidence {
                value: 0.0,
                report_count: 0,
                agreeing_satellites: 0,
                hypothesis: None,
                has_contradiction: false,
                satellite_contributions: HashMap::new(),
            };
        }

        // Group by hypothesis
        let mut hypothesis_counts: HashMap<&Hypothesis, Vec<&SatelliteReport>> = HashMap::new();
        for report in reports {
            hypothesis_counts
                .entry(&report.hypothesis)
                .or_default()
                .push(report);
        }

        // Find majority hypothesis
        let (majority_hypothesis, majority_reports) = hypothesis_counts
            .iter()
            .max_by_key(|(_, v)| v.len())
            .map(|(h, v)| (Some((*h).clone()), v.as_slice()))
            .unwrap_or((None, &[]));

        // Check for contradictions (significant minority with different hypothesis)
        let has_contradiction = hypothesis_counts.len() > 1
            && hypothesis_counts
                .values()
                .filter(|v| v.len() > 1)
                .count() > 1;

        // Compute weighted average confidence
        let mut satellite_contributions: HashMap<SatelliteId, f32> = HashMap::new();
        let mut total_weight = 0.0f32;
        let mut weighted_sum = 0.0f32;

        for report in reports.iter() {
            // Weight by satellite type (tripwires always 1.0 confidence)
            let weight = if report.satellite_id == SatelliteId::Tripwire {
                1.0
            } else {
                report.confidence
            };
            weighted_sum += weight;
            total_weight += 1.0;
            *satellite_contributions
                .entry(report.satellite_id.clone())
                .or_insert(0.0) += report.confidence;
        }

        let base_confidence = if total_weight > 0.0 {
            weighted_sum / total_weight
        } else {
            0.0
        };

        // Count agreeing satellites (on majority hypothesis)
        let agreeing_satellites = majority_reports
            .iter()
            .map(|r| &r.satellite_id)
            .collect::<std::collections::HashSet<_>>()
            .len();

        // Apply bonuses and penalties
        let agreement_bonus = if agreeing_satellites >= self.config.cross_validation_threshold {
            self.config.agreement_bonus
        } else {
            0.0
        };

        let contradiction_penalty = if has_contradiction {
            self.config.contradiction_penalty
        } else {
            0.0
        };

        let final_confidence = (base_confidence + agreement_bonus - contradiction_penalty).clamp(0.0, 1.0);

        AggregatedConfidence {
            value: final_confidence,
            report_count: reports.len(),
            agreeing_satellites,
            hypothesis: majority_hypothesis,
            has_contradiction,
            satellite_contributions,
        }
    }

    /// Determine escalation level from aggregated confidence
    fn determine_escalation(
        &self,
        aggregated: &AggregatedConfidence,
        tripwire_triggered: bool,
        integrity_violation: bool,
    ) -> EscalationLevel {
        // Tripwire or integrity = immediate Level 3
        if tripwire_triggered || integrity_violation {
            return EscalationLevel::ConfirmedBreach;
        }

        // Very high confidence = confirmed breach
        if aggregated.value >= 0.9 {
            return EscalationLevel::ConfirmedBreach;
        }

        // High confidence OR multiple satellites agree = likely hostile
        if aggregated.value >= self.config.high_confidence_threshold
            || aggregated.agreeing_satellites >= self.config.cross_validation_threshold
        {
            return EscalationLevel::LikelyHostile;
        }

        // Any reports with some confidence = suspicious
        if aggregated.report_count > 0 && aggregated.value >= 0.3 {
            return EscalationLevel::Suspicious;
        }

        EscalationLevel::Normal
    }

    /// Get current escalation level for a run
    pub async fn get_run_level(&self, run_id: &str) -> EscalationLevel {
        self.run_escalation
            .read()
            .await
            .get(run_id)
            .copied()
            .unwrap_or(EscalationLevel::Normal)
    }

    /// Reset escalation level for a run
    pub async fn reset_run_level(&self, run_id: &str) {
        self.run_escalation.write().await.remove(run_id);
        debug!("Reset escalation level for run {}", run_id);
    }

    /// Create a pending escalation for human review
    pub async fn create_escalation(
        &self,
        run_id: Option<String>,
        consensus: ConsensusResult,
    ) -> String {
        let escalation_id = uuid::Uuid::new_v4().to_string();
        let escalation = PendingEscalation {
            escalation_id: escalation_id.clone(),
            run_id,
            consensus,
            created_at: Utc::now(),
            acknowledged: false,
            response: None,
        };

        self.pending_escalations.write().await.push(escalation);
        warn!("Created pending escalation: {}", escalation_id);
        escalation_id
    }

    /// Acknowledge an escalation with human response
    pub async fn acknowledge_escalation(
        &self,
        escalation_id: &str,
        response: HumanOverride,
    ) -> Option<PendingEscalation> {
        let mut escalations = self.pending_escalations.write().await;
        
        if let Some(escalation) = escalations.iter_mut().find(|e| e.escalation_id == escalation_id) {
            escalation.acknowledged = true;
            escalation.response = Some(response);
            info!(
                "Escalation {} acknowledged by {}",
                escalation_id, escalation.response.as_ref().unwrap().operator_id
            );
            return Some(escalation.clone());
        }

        None
    }

    /// Get pending (unacknowledged) escalations
    pub async fn get_pending_escalations(&self) -> Vec<PendingEscalation> {
        self.pending_escalations
            .read()
            .await
            .iter()
            .filter(|e| !e.acknowledged)
            .cloned()
            .collect()
    }

    /// Get all escalations for a run
    pub async fn get_run_escalations(&self, run_id: &str) -> Vec<PendingEscalation> {
        self.pending_escalations
            .read()
            .await
            .iter()
            .filter(|e| e.run_id.as_deref() == Some(run_id))
            .cloned()
            .collect()
    }

    /// Get statistics
    pub async fn stats(&self) -> ConsensusStats {
        let escalations = self.pending_escalations.read().await;
        let run_levels = self.run_escalation.read().await;

        ConsensusStats {
            pending_escalations: escalations.iter().filter(|e| !e.acknowledged).count(),
            acknowledged_escalations: escalations.iter().filter(|e| e.acknowledged).count(),
            runs_at_level: run_levels
                .values()
                .fold(HashMap::new(), |mut acc, level| {
                    *acc.entry(*level).or_insert(0) += 1;
                    acc
                }),
        }
    }
}

/// Consensus engine statistics
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusStats {
    pub pending_escalations: usize,
    pub acknowledged_escalations: usize,
    pub runs_at_level: HashMap<EscalationLevel, usize>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::satellite::Evidence;

    fn make_report(
        satellite_id: SatelliteId,
        hypothesis: Hypothesis,
        confidence: f32,
        run_id: Option<&str>,
    ) -> SatelliteReport {
        SatelliteReport {
            report_id: uuid::Uuid::new_v4().to_string(),
            satellite_id,
            hypothesis,
            confidence,
            evidence: vec![],
            timestamp: Utc::now(),
            run_id: run_id.map(String::from),
        }
    }

    #[tokio::test]
    async fn test_single_low_confidence_report() {
        let registry = Arc::new(SatelliteRegistry::new());
        let engine = ConsensusEngine::new(ConsensusConfig::default(), registry.clone());

        let reports = vec![make_report(
            SatelliteId::Auditd,
            Hypothesis::PolicyViolation,
            0.4,
            Some("run-1"),
        )];

        let result = engine.evaluate_reports(&reports, Some("run-1")).await;
        assert_eq!(result.escalation_level, EscalationLevel::Suspicious);
    }

    #[tokio::test]
    async fn test_high_confidence_triggers_level_2() {
        let registry = Arc::new(SatelliteRegistry::new());
        let engine = ConsensusEngine::new(ConsensusConfig::default(), registry.clone());

        let reports = vec![make_report(
            SatelliteId::EgressProxy,
            Hypothesis::ExfilAttempt,
            0.85,
            Some("run-1"),
        )];

        let result = engine.evaluate_reports(&reports, Some("run-1")).await;
        assert_eq!(result.escalation_level, EscalationLevel::LikelyHostile);
    }

    #[tokio::test]
    async fn test_cross_validation_triggers_level_2() {
        let registry = Arc::new(SatelliteRegistry::new());
        let engine = ConsensusEngine::new(ConsensusConfig::default(), registry.clone());

        let reports = vec![
            make_report(SatelliteId::Auditd, Hypothesis::LateralMovement, 0.5, Some("run-1")),
            make_report(SatelliteId::EgressProxy, Hypothesis::LateralMovement, 0.5, Some("run-1")),
        ];

        let result = engine.evaluate_reports(&reports, Some("run-1")).await;
        assert_eq!(result.escalation_level, EscalationLevel::LikelyHostile);
        assert_eq!(result.aggregated.agreeing_satellites, 2);
    }

    #[tokio::test]
    async fn test_tripwire_triggers_level_3() {
        let registry = Arc::new(SatelliteRegistry::new());
        let engine = ConsensusEngine::new(ConsensusConfig::default(), registry.clone());

        let reports = vec![make_report(
            SatelliteId::Tripwire,
            Hypothesis::DecoyAccess,
            1.0,
            Some("run-1"),
        )];

        let result = engine.evaluate_reports(&reports, Some("run-1")).await;
        assert_eq!(result.escalation_level, EscalationLevel::ConfirmedBreach);
        assert!(result.tripwire_triggered);
    }

    #[tokio::test]
    async fn test_integrity_violation_triggers_level_3() {
        let registry = Arc::new(SatelliteRegistry::new());
        let engine = ConsensusEngine::new(ConsensusConfig::default(), registry.clone());

        let reports = vec![make_report(
            SatelliteId::Auditd,
            Hypothesis::IntegrityBreach,
            0.9,
            Some("run-1"),
        )];

        let result = engine.evaluate_reports(&reports, Some("run-1")).await;
        assert_eq!(result.escalation_level, EscalationLevel::ConfirmedBreach);
        assert!(result.integrity_violation);
    }

    #[tokio::test]
    async fn test_contradiction_penalty() {
        let registry = Arc::new(SatelliteRegistry::new());
        let engine = ConsensusEngine::new(ConsensusConfig::default(), registry.clone());

        // Two satellites disagree
        let reports = vec![
            make_report(SatelliteId::Auditd, Hypothesis::ExfilAttempt, 0.6, Some("run-1")),
            make_report(SatelliteId::Auditd, Hypothesis::ExfilAttempt, 0.6, Some("run-1")),
            make_report(SatelliteId::EgressProxy, Hypothesis::PolicyViolation, 0.6, Some("run-1")),
            make_report(SatelliteId::EgressProxy, Hypothesis::PolicyViolation, 0.6, Some("run-1")),
        ];

        let result = engine.evaluate_reports(&reports, Some("run-1")).await;
        assert!(result.aggregated.has_contradiction);
        // Should apply contradiction penalty
        assert!(result.aggregated.value < 0.6);
    }

    #[tokio::test]
    async fn test_escalation_level_persists() {
        let registry = Arc::new(SatelliteRegistry::new());
        let engine = ConsensusEngine::new(ConsensusConfig::default(), registry.clone());

        // First evaluation triggers Level 2
        let reports = vec![make_report(
            SatelliteId::Auditd,
            Hypothesis::ExfilAttempt,
            0.8,
            Some("run-1"),
        )];
        engine.evaluate_reports(&reports, Some("run-1")).await;

        // Level should persist
        assert_eq!(
            engine.get_run_level("run-1").await,
            EscalationLevel::LikelyHostile
        );

        // Lower severity shouldn't downgrade
        let low_reports = vec![make_report(
            SatelliteId::Auditd,
            Hypothesis::Unknown,
            0.2,
            Some("run-1"),
        )];
        engine.evaluate_reports(&low_reports, Some("run-1")).await;
        assert_eq!(
            engine.get_run_level("run-1").await,
            EscalationLevel::LikelyHostile
        );
    }

    #[tokio::test]
    async fn test_human_override() {
        let registry = Arc::new(SatelliteRegistry::new());
        let engine = ConsensusEngine::new(ConsensusConfig::default(), registry.clone());

        let consensus = ConsensusResult {
            escalation_level: EscalationLevel::LikelyHostile,
            aggregated: AggregatedConfidence {
                value: 0.8,
                report_count: 1,
                agreeing_satellites: 1,
                hypothesis: Some(Hypothesis::ExfilAttempt),
                has_contradiction: false,
                satellite_contributions: HashMap::new(),
            },
            tripwire_triggered: false,
            integrity_violation: false,
            actions: vec![AnchorAction::ThrottleEgress],
            contributing_reports: vec![],
            evaluated_at: Utc::now(),
        };

        let escalation_id = engine
            .create_escalation(Some("run-1".to_string()), consensus)
            .await;

        // Should be pending
        let pending = engine.get_pending_escalations().await;
        assert_eq!(pending.len(), 1);

        // Acknowledge
        let response = HumanOverride {
            operator_id: "admin@example.com".to_string(),
            override_type: OverrideType::Allow,
            reason: "False positive - expected behavior".to_string(),
            timestamp: Utc::now(),
        };
        let acked = engine.acknowledge_escalation(&escalation_id, response).await;
        assert!(acked.is_some());
        assert!(acked.unwrap().acknowledged);

        // Should no longer be pending
        let pending = engine.get_pending_escalations().await;
        assert!(pending.is_empty());
    }

    #[tokio::test]
    async fn test_actions_by_level() {
        let config = ConsensusConfig::default();

        // Level 0 should have no actions
        assert!(config.level_actions[&EscalationLevel::Normal].is_empty());

        // Level 2 should include throttle and revoke
        let l2_actions = &config.level_actions[&EscalationLevel::LikelyHostile];
        assert!(l2_actions.contains(&AnchorAction::ThrottleEgress));
        assert!(l2_actions.contains(&AnchorAction::RevokeSecrets));

        // Level 3 should include isolate and alert
        let l3_actions = &config.level_actions[&EscalationLevel::ConfirmedBreach];
        assert!(l3_actions.contains(&AnchorAction::Isolate));
        assert!(l3_actions.contains(&AnchorAction::AlertHuman));

        // Level 4 should include rollback and safe mode
        let l4_actions = &config.level_actions[&EscalationLevel::Recovery];
        assert!(l4_actions.contains(&AnchorAction::RollbackLKG));
        assert!(l4_actions.contains(&AnchorAction::SafeMode));
    }
}

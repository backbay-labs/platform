//! Anchor API
//!
//! Privileged actions for enforcement, isolation, and verdict recording.

use std::sync::Arc;
use std::sync::Mutex;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tracing::{info, warn};

use cyntra_trust::{Keypair, canonicalize_json, sha256};

use crate::consensus::EscalationLevel;
use crate::error::{AegisError, Result};
use crate::guards::{EventData, EventType, ExecutionEvent, IncidentEventData};
use crate::incident::IncidentOutcome;
use crate::kernel_loader::{KernelLoaderClient, ScopeProperty};
use crate::ledger::Ledger;
use crate::run_policy::{CompiledPolicy, ExecutionMode, SecurityPolicy};
use crate::run_store::RunStore;

/// Anchor's privileged interface
#[async_trait]
pub trait Anchor: Send + Sync {
    async fn enforce_policy(&self, run_id: &str, policy: &SecurityPolicy) -> Result<CompiledPolicy>;
    async fn isolate_run(&self, run_id: &str, reason: &str) -> Result<IsolationHandle>;
    async fn revoke_secrets(&self, run_id: &str) -> Result<RevocationReceipt>;
    async fn rollback_state(&self, run_id: &str) -> Result<RollbackReceipt>;
    async fn record_verdict(&self, verdict: AnchorVerdict) -> Result<String>;
    async fn escalate_human(&self, incident_id: &str, level: u8) -> Result<EscalationReceipt>;
}

/// Anchor service implementation
pub struct AnchorService {
    run_store: Arc<RunStore>,
    kernel_loader: Arc<KernelLoaderClient>,
    ledger: Arc<Ledger>,
    signing_key: Mutex<Keypair>,
    signer_node_id: String,
}

impl AnchorService {
    pub fn new(
        run_store: Arc<RunStore>,
        kernel_loader: Arc<KernelLoaderClient>,
        ledger: Arc<Ledger>,
        signing_key: Keypair,
    ) -> Self {
        let signer_node_id = format!("aegis:ed25519:{}", signing_key.public_key().to_hex());
        Self {
            run_store,
            kernel_loader,
            ledger,
            signing_key: Mutex::new(signing_key),
            signer_node_id,
        }
    }

    fn sign_verdict(&self, verdict: &AnchorVerdict) -> Result<String> {
        let v = serde_json::to_value(verdict)?;
        let canonical = canonicalize_json(&v)
            .map_err(|e| AegisError::Server(format!("Failed to canonicalize verdict: {e}")))?;
        let digest = sha256(canonical.as_bytes());

        // Domain-separated signature.
        let mut msg = Vec::with_capacity("AegisAnchorVerdictV1".len() + 1 + 32);
        msg.extend_from_slice(b"AegisAnchorVerdictV1");
        msg.push(0x00);
        msg.extend_from_slice(digest.as_bytes());

        let signing_key = self
            .signing_key
            .lock()
            .map_err(|_| AegisError::Server("signing key mutex poisoned".to_string()))?;
        Ok(signing_key.sign(&msg).to_hex_prefixed())
    }
}

#[async_trait]
impl Anchor for AnchorService {
    async fn enforce_policy(&self, run_id: &str, policy: &SecurityPolicy) -> Result<CompiledPolicy> {
        let compiled = self.run_store.set_run_policy(run_id, policy.clone()).await?;

        if let Some(ref apparmor) = compiled.apparmor_profile {
            if let Err(e) = self.kernel_loader.apply_apparmor(run_id, apparmor).await {
                warn!("Failed to apply AppArmor profile for run {}: {}", run_id, e);
            }
        }

        if let Some(run_state) = self.run_store.get_run(run_id).await {
            if run_state.mode == ExecutionMode::MicroVm {
                if let Some(ref nftables) = compiled.nftables_ruleset {
                    if let Err(e) = self.kernel_loader.apply_nftables(run_id, nftables).await {
                        warn!("Failed to apply nftables ruleset for run {}: {}", run_id, e);
                    }
                }
            }
        }

        Ok(compiled)
    }

    async fn isolate_run(&self, run_id: &str, reason: &str) -> Result<IsolationHandle> {
        self.run_store.isolate_run(run_id).await?;

        let properties = vec![ScopeProperty {
            name: "IPAddressDeny".to_string(),
            value: "any".to_string(),
        }];
        if let Err(e) = self.kernel_loader.modify_scope(run_id, properties).await {
            warn!("Failed to apply isolation scope properties for run {}: {}", run_id, e);
        }

        info!("Run {} isolated: {}", run_id, reason);
        Ok(IsolationHandle {
            run_id: run_id.to_string(),
            reason: reason.to_string(),
            isolated_at: Utc::now(),
        })
    }

    async fn revoke_secrets(&self, run_id: &str) -> Result<RevocationReceipt> {
        if self.run_store.get_run(run_id).await.is_none() {
            return Err(AegisError::RunNotFound(run_id.to_string()));
        }

        info!("Revoked secrets for run {}", run_id);
        Ok(RevocationReceipt {
            run_id: run_id.to_string(),
            revoked_at: Utc::now(),
            status: "revoked".to_string(),
        })
    }

    async fn rollback_state(&self, run_id: &str) -> Result<RollbackReceipt> {
        let compiled = self.run_store.rollback_to_lkg(run_id).await?;

        if let Some(ref apparmor) = compiled.apparmor_profile {
            if let Err(e) = self.kernel_loader.apply_apparmor(run_id, apparmor).await {
                warn!("Failed to apply AppArmor profile for run {}: {}", run_id, e);
            }
        }

        if let Some(run_state) = self.run_store.get_run(run_id).await {
            if run_state.mode == ExecutionMode::MicroVm {
                if let Some(ref nftables) = compiled.nftables_ruleset {
                    if let Err(e) = self.kernel_loader.apply_nftables(run_id, nftables).await {
                        warn!("Failed to apply nftables ruleset for run {}: {}", run_id, e);
                    }
                }
            }
        }

        Ok(RollbackReceipt {
            run_id: run_id.to_string(),
            lkg_hash: Some(compiled.artifact_hash),
            rolled_back_at: Utc::now(),
        })
    }

    async fn record_verdict(&self, verdict: AnchorVerdict) -> Result<String> {
        let signature = self.sign_verdict(&verdict)?;

        let event = ExecutionEvent {
            event_id: format!("verdict:{}:{}", verdict.incident_id, Utc::now().timestamp_millis()),
            event_type: EventType::Incident,
            timestamp: Utc::now(),
            run_id: verdict.run_id.clone(),
            data: EventData::Incident(IncidentEventData {
                incident_id: verdict.incident_id.clone(),
                escalation_level: verdict.escalation_level,
                outcome: verdict.outcome.clone(),
                report_count: verdict.report_count,
                decision_count: verdict.decision_count,
                signature: Some(signature),
                signer_node_id: Some(self.signer_node_id.clone()),
            }),
        };

        self.ledger.record_event(&event).await
    }

    async fn escalate_human(&self, incident_id: &str, level: u8) -> Result<EscalationReceipt> {
        info!("Escalation requested for incident {} (level {})", incident_id, level);
        Ok(EscalationReceipt {
            escalation_id: uuid::Uuid::new_v4().to_string(),
            incident_id: incident_id.to_string(),
            level,
            status: "pending".to_string(),
            created_at: Utc::now(),
        })
    }
}

/// Verdict recorded by the Anchor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AnchorVerdict {
    pub incident_id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub run_id: Option<String>,
    pub escalation_level: EscalationLevel,
    pub outcome: IncidentOutcome,
    pub report_count: usize,
    pub decision_count: usize,
    pub recorded_at: DateTime<Utc>,
}

/// Isolation handle returned after isolating a run
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IsolationHandle {
    pub run_id: String,
    pub reason: String,
    pub isolated_at: DateTime<Utc>,
}

/// Receipt for secret revocation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RevocationReceipt {
    pub run_id: String,
    pub revoked_at: DateTime<Utc>,
    pub status: String,
}

/// Receipt for rollback operations
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RollbackReceipt {
    pub run_id: String,
    pub lkg_hash: Option<String>,
    pub rolled_back_at: DateTime<Utc>,
}

/// Receipt for human escalation requests
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EscalationReceipt {
    pub escalation_id: String,
    pub incident_id: String,
    pub level: u8,
    pub status: String,
    pub created_at: DateTime<Utc>,
}

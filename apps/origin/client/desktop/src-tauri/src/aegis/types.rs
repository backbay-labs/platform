//! Shared types for Aegis integration

use serde::{Deserialize, Serialize};

/// Status of the Aegis service
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AegisStatus {
    /// Current operating mode
    pub mode: String,
    /// Whether local service is running
    pub local_running: bool,
    /// Local log ID (if running)
    pub local_log_id: Option<String>,
    /// Number of local checkpoints
    pub local_checkpoint_count: u64,
    /// Remote URL (if configured)
    pub remote_url: Option<String>,
    /// Last sync timestamp (if syncing)
    pub last_sync: Option<String>,
    /// Sync status
    pub sync_status: Option<String>,
}

/// Checkpoint from the transparency log
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Checkpoint {
    pub schema: String,
    pub log_id: String,
    pub checkpoint_seq: u64,
    pub prev_checkpoint_hash: Option<String>,
    pub merkle_root: String,
    pub tree_size: u64,
    pub issued_at: String,
}

/// Witness signature on a checkpoint
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WitnessSignature {
    pub witness_node_id: String,
    pub checkpoint_hash: String,
    pub signature: String,
}

/// Signed envelope in the log
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SignedEnvelope {
    pub schema: String,
    pub issuer: String,
    pub seq: u64,
    pub prev_envelope_hash: Option<String>,
    pub issued_at: String,
    pub fact: serde_json::Value,
    pub envelope_hash: String,
    pub signature: String,
}

/// RFC 6962 inclusion proof
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InclusionProof {
    pub schema: String,
    pub log_id: String,
    pub checkpoint_seq: u64,
    pub tree_size: u64,
    pub log_index: u64,
    pub envelope_hash: String,
    pub audit_path: Vec<String>,
}

/// Result of verifying an inclusion proof
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VerifyResult {
    pub valid: bool,
    pub envelope_hash: String,
    pub checkpoint_seq: u64,
    pub merkle_root: String,
    pub witnesses_verified: u32,
    pub error: Option<String>,
}

/// Result of publishing an envelope
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PublishResult {
    pub envelope_hash: String,
    pub seq: u64,
    pub log_id: String,
}

/// Info about the local service
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalServiceInfo {
    pub running: bool,
    pub log_id: String,
    pub witness_id: String,
    pub nats_url: String,
    pub checkpoint_count: u64,
    pub envelope_count: u64,
}

/// Remote sync configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemoteSyncConfig {
    pub enabled: bool,
    pub remote_url: String,
    pub sync_interval_secs: u64,
    pub auto_verify: bool,
}

/// Sync status
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SyncStatus {
    pub last_sync: Option<String>,
    pub last_sync_result: Option<String>,
    pub pending_push: u64,
    pub pending_pull: u64,
}

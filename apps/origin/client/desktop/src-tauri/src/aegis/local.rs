//! Local Aegis service (embedded checkpointer + witness)
//!
//! Provides offline-first transparency log functionality without requiring
//! external NATS. Uses in-memory storage with periodic persistence to disk.

use anyhow::{Context, Result};
use cyntra_trust::{CtMerkleTree, Keypair};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::RwLock;

use super::config::AegisConfig;
use super::types::*;

/// Persistent state for the local log
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct LocalLogState {
    /// Next envelope sequence number
    next_seq: u64,
    /// Next checkpoint sequence number
    next_checkpoint_seq: u64,
    /// Previous envelope hash (for chaining)
    prev_envelope_hash: Option<String>,
    /// Previous checkpoint hash (for chaining)
    prev_checkpoint_hash: Option<String>,
    /// Envelope hashes in log order (for Merkle tree)
    envelope_hashes: Vec<String>,
    /// Index: envelope_hash -> log_index
    envelope_index: HashMap<String, u64>,
    /// Checkpoints by sequence
    checkpoints: HashMap<u64, StoredCheckpoint>,
    /// Latest checkpoint sequence
    latest_checkpoint_seq: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredCheckpoint {
    statement: Value,
    witnesses: Vec<WitnessSignature>,
    envelope: Value,
}

/// Local Aegis service with embedded checkpointer + witness
pub struct LocalAegisService {
    /// Log operator keypair
    log_keypair: Keypair,
    /// Witness keypair
    witness_keypair: Keypair,
    /// Log ID (derived from log keypair)
    log_id: String,
    /// Witness ID (derived from witness keypair)
    witness_id: String,
    /// Log state (in-memory, periodically persisted)
    state: Arc<RwLock<LocalLogState>>,
    /// State file path
    state_path: PathBuf,
    /// Checkpoint threshold (emit checkpoint after N envelopes)
    checkpoint_threshold: u64,
}

impl LocalAegisService {
    /// Create a new local service from config
    pub fn new(config: &AegisConfig) -> Result<Self> {
        let log_keypair = config.log_keypair()?;
        let witness_keypair = config.witness_keypair()?;

        let log_id = format!("aegis:ed25519:{}", log_keypair.public_key().to_hex());
        let witness_id = format!("aegis:ed25519:{}", witness_keypair.public_key().to_hex());

        let state_path = AegisConfig::config_dir().join("local_log_state.json");

        // Load existing state or create new
        let state = if state_path.exists() {
            let content = fs::read_to_string(&state_path)
                .with_context(|| "failed to read local log state")?;
            serde_json::from_str(&content)
                .with_context(|| "failed to parse local log state")?
        } else {
            LocalLogState::default()
        };

        Ok(Self {
            log_keypair,
            witness_keypair,
            log_id,
            witness_id,
            state: Arc::new(RwLock::new(state)),
            state_path,
            checkpoint_threshold: 10, // Emit checkpoint every 10 envelopes
        })
    }

    /// Get service info
    pub async fn info(&self) -> LocalServiceInfo {
        let state = self.state.read().await;
        LocalServiceInfo {
            running: true,
            log_id: self.log_id.clone(),
            witness_id: self.witness_id.clone(),
            nats_url: "local://embedded".to_string(),
            checkpoint_count: state.checkpoints.len() as u64,
            envelope_count: state.envelope_hashes.len() as u64,
        }
    }

    /// Publish a fact as a signed envelope
    pub async fn publish(&self, fact: Value) -> Result<PublishResult> {
        let mut state = self.state.write().await;

        let seq = state.next_seq;
        let issued_at = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true);

        // Build unsigned envelope
        let unsigned = json!({
            "schema": "aegis.spine.envelope.v1",
            "issuer": self.log_id,
            "seq": seq,
            "prev_envelope_hash": state.prev_envelope_hash,
            "issued_at": issued_at,
            "capability_token": Value::Null,
            "fact": fact,
        });

        // Compute hash and sign
        let canonical = cyntra_trust::canonicalize_json(&unsigned)?;
        let envelope_hash = cyntra_trust::sha256_hex(canonical.as_bytes());
        let _signature = self.log_keypair.sign(canonical.as_bytes()).to_hex_prefixed();

        // Store envelope hash
        let log_index = state.envelope_hashes.len() as u64;
        state.envelope_hashes.push(envelope_hash.clone());
        state.envelope_index.insert(envelope_hash.clone(), log_index);
        state.prev_envelope_hash = Some(envelope_hash.clone());
        state.next_seq = seq + 1;

        // Check if we should emit a checkpoint
        let envelopes_since_checkpoint = state.envelope_hashes.len() as u64
            - state.latest_checkpoint_seq.map(|s| {
                state.checkpoints.get(&s)
                    .map(|c| c.statement.get("tree_size").and_then(|v| v.as_u64()).unwrap_or(0))
                    .unwrap_or(0)
            }).unwrap_or(0);

        if envelopes_since_checkpoint >= self.checkpoint_threshold {
            drop(state);
            self.emit_checkpoint().await?;
        } else {
            // Persist state
            self.persist_state(&state)?;
        }

        Ok(PublishResult {
            envelope_hash,
            seq,
            log_id: self.log_id.clone(),
        })
    }

    /// Emit a checkpoint (Merkle root + witness signature)
    async fn emit_checkpoint(&self) -> Result<Checkpoint> {
        let mut state = self.state.write().await;

        if state.envelope_hashes.is_empty() {
            return Err(anyhow::anyhow!("no envelopes to checkpoint"));
        }

        let checkpoint_seq = state.next_checkpoint_seq;
        let issued_at = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
        let tree_size = state.envelope_hashes.len() as u64;

        // Build Merkle tree from envelope hashes (as raw bytes)
        let leaf_bytes: Vec<Vec<u8>> = state.envelope_hashes.iter()
            .map(|h| {
                hex::decode(h.trim_start_matches("0x")).unwrap_or_else(|_| h.as_bytes().to_vec())
            })
            .collect();

        let tree = CtMerkleTree::from_leaf_bytes(&leaf_bytes)
            .map_err(|e| anyhow::anyhow!("failed to build merkle tree: {}", e))?;
        let merkle_root = tree.root().to_hex_prefixed();

        // Build checkpoint statement
        let statement = json!({
            "schema": "aegis.spine.checkpoint_statement.v1",
            "log_id": self.log_id,
            "checkpoint_seq": checkpoint_seq,
            "prev_checkpoint_hash": state.prev_checkpoint_hash,
            "merkle_root": merkle_root,
            "tree_size": tree_size,
            "issued_at": issued_at,
        });

        // Sign with witness key
        let canonical = cyntra_trust::canonicalize_json(&statement)?;
        let checkpoint_hash = cyntra_trust::sha256_hex(canonical.as_bytes());

        // Witness message format: "AegisNetCheckpointHashV1" || 0x00 || sha256(statement)
        let hash_bytes = hex::decode(checkpoint_hash.trim_start_matches("0x"))?;
        let mut witness_msg = Vec::with_capacity(25 + 32);
        witness_msg.extend_from_slice(b"AegisNetCheckpointHashV1");
        witness_msg.push(0x00);
        witness_msg.extend_from_slice(&hash_bytes);

        let witness_sig = self.witness_keypair.sign(&witness_msg).to_hex_prefixed();

        let witness = WitnessSignature {
            witness_node_id: self.witness_id.clone(),
            checkpoint_hash: format!("0x{}", checkpoint_hash.trim_start_matches("0x")),
            signature: witness_sig,
        };

        // Build checkpoint fact (embedded in envelope)
        let checkpoint_fact = json!({
            "schema": "aegis.spine.fact.log_checkpoint.v1",
            "fact_id": format!("cp_{}", uuid::Uuid::new_v4()),
            "log_id": self.log_id,
            "checkpoint_seq": checkpoint_seq,
            "prev_checkpoint_hash": state.prev_checkpoint_hash,
            "merkle_root": merkle_root,
            "tree_size": tree_size,
            "included_heads": [],
            "witnesses": [witness.clone()],
            "anchors": { "rekor": Value::Null, "eas": Value::Null, "solana": Value::Null },
            "issued_at": issued_at,
        });

        // Build signed envelope for checkpoint
        let envelope_seq = state.next_seq;
        let unsigned_envelope = json!({
            "schema": "aegis.spine.envelope.v1",
            "issuer": self.log_id,
            "seq": envelope_seq,
            "prev_envelope_hash": state.prev_envelope_hash,
            "issued_at": issued_at,
            "capability_token": Value::Null,
            "fact": checkpoint_fact,
        });

        let envelope_canonical = cyntra_trust::canonicalize_json(&unsigned_envelope)?;
        let envelope_hash = cyntra_trust::sha256_hex(envelope_canonical.as_bytes());
        let envelope_sig = self.log_keypair.sign(envelope_canonical.as_bytes()).to_hex_prefixed();

        let mut signed_envelope = unsigned_envelope;
        signed_envelope["envelope_hash"] = json!(envelope_hash);
        signed_envelope["signature"] = json!(envelope_sig);

        // Store checkpoint
        let stored = StoredCheckpoint {
            statement: statement.clone(),
            witnesses: vec![witness],
            envelope: signed_envelope,
        };
        state.checkpoints.insert(checkpoint_seq, stored);
        state.latest_checkpoint_seq = Some(checkpoint_seq);
        state.prev_checkpoint_hash = Some(format!("0x{}", checkpoint_hash.trim_start_matches("0x")));
        state.next_checkpoint_seq = checkpoint_seq + 1;

        // Also store the checkpoint envelope hash in the log
        let log_index = state.envelope_hashes.len() as u64;
        state.envelope_hashes.push(envelope_hash.clone());
        state.envelope_index.insert(envelope_hash.clone(), log_index);
        state.prev_envelope_hash = Some(envelope_hash);
        state.next_seq = envelope_seq + 1;

        // Persist state
        self.persist_state(&state)?;

        Ok(Checkpoint {
            schema: "aegis.spine.checkpoint_statement.v1".to_string(),
            log_id: self.log_id.clone(),
            checkpoint_seq,
            prev_checkpoint_hash: statement.get("prev_checkpoint_hash")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string()),
            merkle_root,
            tree_size,
            issued_at,
        })
    }

    /// Get latest checkpoint
    pub async fn get_latest_checkpoint(&self) -> Option<Checkpoint> {
        let state = self.state.read().await;
        let seq = state.latest_checkpoint_seq?;
        let stored = state.checkpoints.get(&seq)?;

        let statement = &stored.statement;
        Some(Checkpoint {
            schema: statement.get("schema")?.as_str()?.to_string(),
            log_id: statement.get("log_id")?.as_str()?.to_string(),
            checkpoint_seq: statement.get("checkpoint_seq")?.as_u64()?,
            prev_checkpoint_hash: statement.get("prev_checkpoint_hash")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string()),
            merkle_root: statement.get("merkle_root")?.as_str()?.to_string(),
            tree_size: statement.get("tree_size")?.as_u64()?,
            issued_at: statement.get("issued_at")?.as_str()?.to_string(),
        })
    }

    /// Get checkpoint by sequence
    pub async fn get_checkpoint(&self, seq: u64) -> Option<Checkpoint> {
        let state = self.state.read().await;
        let stored = state.checkpoints.get(&seq)?;

        let statement = &stored.statement;
        Some(Checkpoint {
            schema: statement.get("schema")?.as_str()?.to_string(),
            log_id: statement.get("log_id")?.as_str()?.to_string(),
            checkpoint_seq: statement.get("checkpoint_seq")?.as_u64()?,
            prev_checkpoint_hash: statement.get("prev_checkpoint_hash")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string()),
            merkle_root: statement.get("merkle_root")?.as_str()?.to_string(),
            tree_size: statement.get("tree_size")?.as_u64()?,
            issued_at: statement.get("issued_at")?.as_str()?.to_string(),
        })
    }

    /// Get inclusion proof for an envelope
    pub async fn get_inclusion_proof(&self, envelope_hash: &str) -> Result<InclusionProof> {
        let state = self.state.read().await;

        // Find the envelope in the log
        let normalized_hash = envelope_hash.trim_start_matches("0x");
        let log_index = state.envelope_index.iter()
            .find(|(k, _)| k.trim_start_matches("0x") == normalized_hash)
            .map(|(_, &idx)| idx)
            .ok_or_else(|| anyhow::anyhow!("envelope not found in log"))?;

        // Find the checkpoint that includes this envelope
        let checkpoint_seq = state.latest_checkpoint_seq
            .ok_or_else(|| anyhow::anyhow!("no checkpoints yet"))?;
        let stored = state.checkpoints.get(&checkpoint_seq)
            .ok_or_else(|| anyhow::anyhow!("checkpoint not found"))?;

        let tree_size = stored.statement.get("tree_size")
            .and_then(|v| v.as_u64())
            .ok_or_else(|| anyhow::anyhow!("invalid checkpoint"))?;

        if log_index >= tree_size {
            return Err(anyhow::anyhow!("envelope not included in latest checkpoint"));
        }

        // Build Merkle tree and get proof
        let leaf_bytes: Vec<Vec<u8>> = state.envelope_hashes[..tree_size as usize].iter()
            .map(|h| {
                hex::decode(h.trim_start_matches("0x")).unwrap_or_else(|_| h.as_bytes().to_vec())
            })
            .collect();

        let tree = CtMerkleTree::from_leaf_bytes(&leaf_bytes)
            .map_err(|e| anyhow::anyhow!("failed to build merkle tree: {}", e))?;
        let proof = tree.inclusion_proof(log_index as usize)
            .map_err(|e| anyhow::anyhow!("failed to generate proof: {}", e))?;

        let audit_path: Vec<String> = proof.audit_path.iter()
            .map(|h| h.to_hex_prefixed())
            .collect();

        let _merkle_root = stored.statement.get("merkle_root")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();

        Ok(InclusionProof {
            schema: "aegis.spine.proof.inclusion.v1".to_string(),
            log_id: self.log_id.clone(),
            checkpoint_seq,
            tree_size,
            log_index,
            envelope_hash: format!("0x{}", normalized_hash),
            audit_path,
        })
    }

    /// Force emit a checkpoint (manual trigger)
    pub async fn force_checkpoint(&self) -> Result<Checkpoint> {
        self.emit_checkpoint().await
    }

    /// Persist state to disk
    fn persist_state(&self, state: &LocalLogState) -> Result<()> {
        if let Some(parent) = self.state_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let content = serde_json::to_string_pretty(state)?;
        fs::write(&self.state_path, content)?;
        Ok(())
    }
}

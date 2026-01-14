//! Multi-chain attestation types for CNP Phase 2.
//!
//! This module defines the attestation pipeline types for:
//! - Rekor (Sigstore transparency log)
//! - EAS (Ethereum Attestation Service)
//! - Solana Aegis (Solana attestation program)

use serde::{Deserialize, Serialize};
use chrono::{DateTime, Utc};

use crate::hashing::Hash;

/// Reference to an attestation on a specific chain/log.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum AttestationRef {
    /// Rekor transparency log entry
    Rekor(RekorRef),
    /// Ethereum Attestation Service (EAS) on Base
    Eas(EasRef),
    /// Solana Aegis program
    Solana(SolanaRef),
}

impl AttestationRef {
    /// Get the chain/log identifier
    pub fn chain_id(&self) -> &str {
        match self {
            AttestationRef::Rekor(_) => "rekor",
            AttestationRef::Eas(r) => match r.chain_id {
                8453 => "base",
                84532 => "base-sepolia",
                1 => "ethereum",
                _ => "unknown",
            },
            AttestationRef::Solana(r) => match r.cluster.as_str() {
                "mainnet-beta" => "solana",
                "devnet" => "solana-devnet",
                _ => "solana-unknown",
            },
        }
    }

    /// Get the unique identifier for this attestation
    pub fn uid(&self) -> &str {
        match self {
            AttestationRef::Rekor(r) => &r.uuid,
            AttestationRef::Eas(r) => &r.uid,
            AttestationRef::Solana(r) => &r.signature,
        }
    }
}

/// Reference to a Rekor transparency log entry.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RekorRef {
    /// Unique identifier for the log entry
    pub uuid: String,
    /// Log index (sequential)
    pub log_index: u64,
    /// Integrated time (when Rekor signed the entry)
    pub integrated_time: DateTime<Utc>,
    /// SHA-256 of the entry body
    pub body_hash: Hash,
    /// Inclusion proof (base64-encoded)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub inclusion_proof: Option<String>,
    /// Rekor instance URL (defaults to public Rekor)
    #[serde(default = "default_rekor_url")]
    pub rekor_url: String,
}

fn default_rekor_url() -> String {
    "https://rekor.sigstore.dev".to_string()
}

/// Reference to an EAS attestation.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct EasRef {
    /// Attestation UID (bytes32 as hex)
    pub uid: String,
    /// Chain ID (8453 = Base, 84532 = Base Sepolia)
    pub chain_id: u64,
    /// Schema UID that this attestation follows
    pub schema_uid: String,
    /// Attester address (0x-prefixed)
    pub attester: String,
    /// Recipient address (0x-prefixed, often the subject)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub recipient: Option<String>,
    /// Block number when attested
    pub block_number: u64,
    /// Transaction hash
    pub tx_hash: String,
    /// Timestamp from block
    pub timestamp: DateTime<Utc>,
}

/// Reference to a Solana Aegis attestation.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SolanaRef {
    /// Transaction signature (base58)
    pub signature: String,
    /// Slot number
    pub slot: u64,
    /// Cluster (mainnet-beta, devnet, testnet)
    pub cluster: String,
    /// Aegis program ID
    pub program_id: String,
    /// Receipt PDA address
    pub receipt_pda: String,
    /// Block time (Unix timestamp)
    pub block_time: i64,
}

/// Multi-chain attestation bundle.
///
/// Contains attestations from multiple chains for redundancy
/// and censorship resistance.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AttestationBundle {
    /// The receipt hash being attested
    pub receipt_hash: Hash,
    /// Attestations from various chains
    pub attestations: Vec<AttestationRef>,
    /// When the bundle was created
    pub created_at: DateTime<Utc>,
}

impl AttestationBundle {
    /// Create a new empty bundle for a receipt hash.
    pub fn new(receipt_hash: Hash) -> Self {
        Self {
            receipt_hash,
            attestations: Vec::new(),
            created_at: Utc::now(),
        }
    }

    /// Add an attestation to the bundle.
    pub fn add(&mut self, attestation: AttestationRef) {
        self.attestations.push(attestation);
    }

    /// Check if bundle has attestation from a specific chain.
    pub fn has_chain(&self, chain_id: &str) -> bool {
        self.attestations.iter().any(|a| a.chain_id() == chain_id)
    }

    /// Get attestation for a specific chain.
    pub fn get_chain(&self, chain_id: &str) -> Option<&AttestationRef> {
        self.attestations.iter().find(|a| a.chain_id() == chain_id)
    }

    /// Count total attestations.
    pub fn count(&self) -> usize {
        self.attestations.len()
    }
}

/// CNP Receipt schema for EAS.
///
/// This is the Solidity struct that gets registered as an EAS schema:
/// ```solidity
/// struct CNPReceipt {
///     bytes32 receiptHash;
///     bytes32 taskId;
///     address worker;
///     bool passed;
///     uint256 difficulty;
///     uint256 tokenCount;
///     uint256 timestamp;
/// }
/// ```
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct EasReceiptData {
    /// SHA-256 hash of the full receipt (as bytes32)
    pub receipt_hash: Hash,
    /// Task/issue identifier (as bytes32)
    pub task_id: Hash,
    /// Worker address (20 bytes, 0x-prefixed)
    pub worker: String,
    /// Whether the run passed all gates
    pub passed: bool,
    /// Calculated difficulty score
    pub difficulty: u64,
    /// Total tokens used
    pub token_count: u64,
    /// Execution timestamp (Unix seconds)
    pub timestamp: u64,
}

impl EasReceiptData {
    /// Encode as ABI-compatible bytes for EAS.
    pub fn abi_encode(&self) -> Vec<u8> {
        // Simplified ABI encoding - in practice use ethabi crate
        let mut data = Vec::new();

        // receiptHash (bytes32)
        data.extend_from_slice(self.receipt_hash.as_bytes());

        // taskId (bytes32)
        data.extend_from_slice(self.task_id.as_bytes());

        // worker (address - padded to 32 bytes)
        let worker_bytes = hex::decode(self.worker.trim_start_matches("0x"))
            .unwrap_or_else(|_| vec![0u8; 20]);
        data.extend_from_slice(&[0u8; 12]); // left-pad
        data.extend_from_slice(&worker_bytes);

        // passed (bool - padded to 32 bytes)
        data.extend_from_slice(&[0u8; 31]);
        data.push(if self.passed { 1 } else { 0 });

        // difficulty (uint256)
        let mut diff_bytes = [0u8; 32];
        diff_bytes[24..].copy_from_slice(&self.difficulty.to_be_bytes());
        data.extend_from_slice(&diff_bytes);

        // tokenCount (uint256)
        let mut token_bytes = [0u8; 32];
        token_bytes[24..].copy_from_slice(&self.token_count.to_be_bytes());
        data.extend_from_slice(&token_bytes);

        // timestamp (uint256)
        let mut ts_bytes = [0u8; 32];
        ts_bytes[24..].copy_from_slice(&self.timestamp.to_be_bytes());
        data.extend_from_slice(&ts_bytes);

        data
    }
}

/// Rekor entry type for Cyntra receipts.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RekorEntry {
    /// Entry kind (always "hashedrekord" for CNP)
    pub kind: String,
    /// API version
    pub api_version: String,
    /// The receipt hash being logged
    pub spec: RekorSpec,
}

/// Rekor entry specification.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RekorSpec {
    /// Hash algorithm (sha256)
    pub algorithm: String,
    /// Hash value (hex-encoded)
    pub hash: String,
    /// Signature over the hash
    pub signature: RekorSignature,
}

/// Signature in Rekor entry.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RekorSignature {
    /// Signature format (x509, pgp, ssh, etc.)
    pub format: String,
    /// Base64-encoded signature bytes
    pub content: String,
    /// Base64-encoded public key
    pub public_key: String,
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::hashing::sha256;

    #[test]
    fn test_attestation_bundle() {
        let receipt_hash = sha256(b"test receipt");
        let mut bundle = AttestationBundle::new(receipt_hash);

        assert_eq!(bundle.count(), 0);
        assert!(!bundle.has_chain("rekor"));

        bundle.add(AttestationRef::Rekor(RekorRef {
            uuid: "test-uuid".to_string(),
            log_index: 12345,
            integrated_time: Utc::now(),
            body_hash: sha256(b"body"),
            inclusion_proof: None,
            rekor_url: default_rekor_url(),
        }));

        assert_eq!(bundle.count(), 1);
        assert!(bundle.has_chain("rekor"));
    }

    #[test]
    fn test_eas_receipt_data_abi_encode() {
        let data = EasReceiptData {
            receipt_hash: sha256(b"receipt"),
            task_id: sha256(b"task"),
            worker: "0x1234567890123456789012345678901234567890".to_string(),
            passed: true,
            difficulty: 100,
            token_count: 5000,
            timestamp: 1704067200,
        };

        let encoded = data.abi_encode();

        // 7 fields * 32 bytes = 224 bytes
        assert_eq!(encoded.len(), 224);
    }
}

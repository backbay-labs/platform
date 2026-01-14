//! Error types for trust operations

use thiserror::Error;

/// Errors that can occur during trust operations
#[derive(Error, Debug)]
pub enum TrustError {
    #[error("Invalid signature")]
    InvalidSignature,

    #[error("Invalid public key: {0}")]
    InvalidPublicKey(String),

    #[error("Invalid private key")]
    InvalidPrivateKey,

    #[error("Invalid hex encoding: {0}")]
    InvalidHex(String),

    #[error("Invalid hash length: expected {expected}, got {actual}")]
    InvalidHashLength { expected: usize, actual: usize },

    #[error("Merkle proof verification failed")]
    MerkleProofFailed,

    #[error("Empty tree: cannot compute root")]
    EmptyTree,

    #[error("Invalid proof: leaf index {index} out of bounds for tree with {leaves} leaves")]
    InvalidProofIndex { index: usize, leaves: usize },

    #[error("JSON serialization error: {0}")]
    JsonError(String),

    #[error("Receipt verification failed: {0}")]
    ReceiptVerificationFailed(String),

    #[error("Network error: {0}")]
    NetworkError(String),

    #[error("Rekor error: {0}")]
    RekorError(String),

    #[error("Invalid base64 encoding: {0}")]
    InvalidBase64(String),

    #[error("EAS error: {0}")]
    EasError(String),

    #[error("Solana error: {0}")]
    SolanaError(String),
}

impl From<serde_json::Error> for TrustError {
    fn from(e: serde_json::Error) -> Self {
        TrustError::JsonError(e.to_string())
    }
}

pub type Result<T> = std::result::Result<T, TrustError>;

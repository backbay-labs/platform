//! Cyntra Trust Primitives
//!
//! Core cryptographic operations for the Cyntra attestation system:
//! - Ed25519 signing and verification
//! - SHA-256 and Keccak-256 hashing
//! - Merkle tree construction and proof verification
//! - Signed RunReceipt handling
//! - Multi-chain attestation (Rekor, EAS, Solana Aegis)
//!
//! This crate is designed to compile to both native and WASM targets.

pub mod signing;
pub mod hashing;
pub mod canonical_json;
pub mod merkle;
pub mod ct_merkle;
pub mod receipt;
pub mod error;
pub mod attestation;

#[cfg(feature = "client")]
pub mod rekor;

pub use signing::{Keypair, PublicKey, Signature};
pub use hashing::{Hash, sha256, sha256_hex, keccak256, keccak256_hex};
pub use canonical_json::canonicalize as canonicalize_json;
pub use merkle::{MerkleTree, MerkleProof};
pub use ct_merkle::{CtMerkleTree, CtInclusionProof, ct_leaf_hash, ct_node_hash};
pub use receipt::{
    RunReceipt,
    SignedRunReceipt,
    Signatures,
    VerificationResult,
    SystemAttestation,
    AegisLedgerRef,
    PlaySession,
    PlayStream,
};
pub use error::TrustError;
pub use attestation::{
    AttestationRef, AttestationBundle,
    RekorRef, EasRef, SolanaRef,
    EasReceiptData, RekorEntry, RekorSpec, RekorSignature,
};

/// Re-export commonly used types
pub mod prelude {
    pub use crate::{
        Keypair, PublicKey, Signature,
        Hash, sha256, keccak256,
        MerkleTree, MerkleProof,
        CtMerkleTree, CtInclusionProof,
        RunReceipt, SignedRunReceipt,
        PlaySession, PlayStream,
        AttestationRef, AttestationBundle,
        TrustError,
    };
}

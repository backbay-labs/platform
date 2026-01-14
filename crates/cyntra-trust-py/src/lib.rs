//! Python bindings for Cyntra Trust Primitives
//!
//! This module provides Python access to the Cyntra trust primitives:
//! - Ed25519 signing and verification
//! - SHA-256 and Keccak-256 hashing
//! - Merkle tree construction and proof verification
//! - Signed RunReceipt handling
//!
//! ## Usage
//!
//! ```python
//! from cyntra_trust import (
//!     Keypair, PublicKey, Signature,
//!     sha256, keccak256,
//!     MerkleTree,
//!     sign_receipt, verify_receipt,
//! )
//!
//! # Generate keypair
//! kp = Keypair.generate()
//! pubkey = kp.public_key()
//!
//! # Sign data
//! sig = kp.sign(b"hello")
//! assert pubkey.verify(b"hello", sig)
//!
//! # Hash data
//! h = sha256(b"hello")
//! print(h)  # 0x2cf24dba...
//!
//! # Build Merkle tree
//! tree = MerkleTree.from_data([b"leaf1", b"leaf2", b"leaf3"])
//! print(tree.root())  # 0x...
//!
//! proof = tree.get_proof(0)
//! assert proof.verify()
//! ```

use pyo3::prelude::*;
use pyo3::exceptions::{PyValueError, PyRuntimeError};
use pyo3::types::PyDict;

use ::cyntra_trust as trust;
use trust::Hash;

/// Ed25519 keypair for signing
#[pyclass(name = "Keypair")]
#[derive(Clone)]
struct PyKeypair {
    inner: trust::Keypair,
}

#[pymethods]
impl PyKeypair {
    /// Generate a new random keypair
    #[staticmethod]
    fn generate() -> Self {
        Self {
            inner: trust::Keypair::generate(),
        }
    }

    /// Create from hex-encoded seed (32 bytes)
    #[staticmethod]
    fn from_hex(hex_seed: &str) -> PyResult<Self> {
        let inner = trust::Keypair::from_hex(hex_seed)
            .map_err(|e| PyValueError::new_err(e.to_string()))?;
        Ok(Self { inner })
    }

    /// Get the public key
    fn public_key(&self) -> PyPublicKey {
        PyPublicKey {
            inner: self.inner.public_key(),
        }
    }

    /// Sign a message
    fn sign(&self, message: &[u8]) -> PySignature {
        PySignature {
            inner: self.inner.sign(message),
        }
    }

    /// Export seed as hex
    fn to_hex(&self) -> String {
        self.inner.to_hex()
    }
}

/// Ed25519 public key for verification
#[pyclass(name = "PublicKey")]
#[derive(Clone)]
struct PyPublicKey {
    inner: trust::PublicKey,
}

#[pymethods]
impl PyPublicKey {
    /// Create from hex-encoded bytes
    #[staticmethod]
    fn from_hex(hex_str: &str) -> PyResult<Self> {
        let inner = trust::PublicKey::from_hex(hex_str)
            .map_err(|e| PyValueError::new_err(e.to_string()))?;
        Ok(Self { inner })
    }

    /// Verify a signature
    fn verify(&self, message: &[u8], signature: &PySignature) -> bool {
        self.inner.verify(message, &signature.inner)
    }

    /// Export as hex
    fn to_hex(&self) -> String {
        self.inner.to_hex()
    }

    /// Export as 0x-prefixed hex
    fn to_hex_prefixed(&self) -> String {
        self.inner.to_hex_prefixed()
    }

    fn __repr__(&self) -> String {
        format!("PublicKey({})", self.inner.to_hex_prefixed())
    }

    fn __str__(&self) -> String {
        self.inner.to_hex_prefixed()
    }
}

/// Ed25519 signature
#[pyclass(name = "Signature")]
#[derive(Clone)]
struct PySignature {
    inner: trust::Signature,
}

#[pymethods]
impl PySignature {
    /// Create from hex-encoded bytes
    #[staticmethod]
    fn from_hex(hex_str: &str) -> PyResult<Self> {
        let inner = trust::Signature::from_hex(hex_str)
            .map_err(|e| PyValueError::new_err(e.to_string()))?;
        Ok(Self { inner })
    }

    /// Export as hex
    fn to_hex(&self) -> String {
        self.inner.to_hex()
    }

    /// Export as 0x-prefixed hex
    fn to_hex_prefixed(&self) -> String {
        self.inner.to_hex_prefixed()
    }

    fn __repr__(&self) -> String {
        format!("Signature({}...)", &self.inner.to_hex()[..16])
    }

    fn __str__(&self) -> String {
        self.inner.to_hex_prefixed()
    }
}

/// A 32-byte hash value
#[pyclass(name = "Hash")]
#[derive(Clone)]
struct PyHash {
    inner: Hash,
}

#[pymethods]
impl PyHash {
    /// Create from hex string
    #[staticmethod]
    fn from_hex(hex_str: &str) -> PyResult<Self> {
        let inner = Hash::from_hex(hex_str)
            .map_err(|e| PyValueError::new_err(e.to_string()))?;
        Ok(Self { inner })
    }

    /// Export as hex (no prefix)
    fn to_hex(&self) -> String {
        self.inner.to_hex()
    }

    /// Export as 0x-prefixed hex
    fn to_hex_prefixed(&self) -> String {
        self.inner.to_hex_prefixed()
    }

    fn __repr__(&self) -> String {
        format!("Hash({})", self.inner.to_hex_prefixed())
    }

    fn __str__(&self) -> String {
        self.inner.to_hex_prefixed()
    }

    fn __eq__(&self, other: &PyHash) -> bool {
        self.inner == other.inner
    }

    fn __hash__(&self) -> u64 {
        use std::hash::{Hash as StdHash, Hasher};
        let mut hasher = std::collections::hash_map::DefaultHasher::new();
        self.inner.as_bytes().hash(&mut hasher);
        hasher.finish()
    }
}

/// Merkle tree
#[pyclass(name = "MerkleTree")]
struct PyMerkleTree {
    inner: trust::MerkleTree,
}

#[pymethods]
impl PyMerkleTree {
    /// Build from raw data (hashes each item)
    #[staticmethod]
    fn from_data(items: Vec<Vec<u8>>) -> PyResult<Self> {
        let inner = trust::MerkleTree::from_data(&items)
            .map_err(|e| PyValueError::new_err(e.to_string()))?;
        Ok(Self { inner })
    }

    /// Build from hex-encoded leaf hashes
    #[staticmethod]
    fn from_hex_leaves(hex_leaves: Vec<String>) -> PyResult<Self> {
        let inner = trust::MerkleTree::from_hex_leaves(&hex_leaves)
            .map_err(|e| PyValueError::new_err(e.to_string()))?;
        Ok(Self { inner })
    }

    /// Get the Merkle root
    fn root(&self) -> PyHash {
        PyHash {
            inner: self.inner.root(),
        }
    }

    /// Get number of leaves
    fn leaf_count(&self) -> usize {
        self.inner.leaf_count()
    }

    /// Get a leaf hash by index
    fn leaf(&self, index: usize) -> Option<PyHash> {
        self.inner.leaf(index).map(|h| PyHash { inner: *h })
    }

    /// Generate proof for a leaf
    fn get_proof(&self, leaf_index: usize) -> PyResult<PyMerkleProof> {
        let inner = self.inner.get_proof(leaf_index)
            .map_err(|e| PyValueError::new_err(e.to_string()))?;
        Ok(PyMerkleProof { inner })
    }
}

/// Merkle inclusion proof
#[pyclass(name = "MerkleProof")]
#[derive(Clone)]
struct PyMerkleProof {
    inner: trust::MerkleProof,
}

#[pymethods]
impl PyMerkleProof {
    /// Parse from JSON
    #[staticmethod]
    fn from_json(json: &str) -> PyResult<Self> {
        let inner = trust::MerkleProof::from_json(json)
            .map_err(|e| PyValueError::new_err(e.to_string()))?;
        Ok(Self { inner })
    }

    /// Verify the proof
    fn verify(&self) -> bool {
        self.inner.verify()
    }

    /// Verify against specific leaf and root
    fn verify_against(&self, leaf_hash: &PyHash, root: &PyHash) -> bool {
        self.inner.verify_against(&leaf_hash.inner, &root.inner)
    }

    /// Serialize to JSON
    fn to_json(&self) -> PyResult<String> {
        self.inner.to_json()
            .map_err(|e| PyRuntimeError::new_err(e.to_string()))
    }

    /// Get the leaf hash
    #[getter]
    fn leaf_hash(&self) -> PyHash {
        PyHash {
            inner: self.inner.leaf_hash,
        }
    }

    /// Get the root
    #[getter]
    fn root(&self) -> PyHash {
        PyHash {
            inner: self.inner.root,
        }
    }
}

/// Compute SHA-256 hash
#[pyfunction]
fn sha256(data: &[u8]) -> PyHash {
    PyHash {
        inner: trust::sha256(data),
    }
}

/// Compute SHA-256 hash and return as hex string
#[pyfunction]
fn sha256_hex(data: &[u8]) -> String {
    trust::sha256_hex(data)
}

/// Compute Keccak-256 hash
#[pyfunction]
fn keccak256(data: &[u8]) -> PyHash {
    PyHash {
        inner: trust::keccak256(data),
    }
}

/// Compute Keccak-256 hash and return as hex string
#[pyfunction]
fn keccak256_hex(data: &[u8]) -> String {
    trust::keccak256_hex(data)
}

/// Sign a receipt JSON and return signed receipt JSON
#[pyfunction]
fn sign_receipt(receipt_json: &str, keypair: &PyKeypair) -> PyResult<String> {
    let receipt: trust::RunReceipt = serde_json::from_str(receipt_json)
        .map_err(|e| PyValueError::new_err(format!("Invalid receipt JSON: {}", e)))?;

    let signed = trust::SignedRunReceipt::sign(receipt, &keypair.inner)
        .map_err(|e| PyRuntimeError::new_err(e.to_string()))?;

    signed.to_json()
        .map_err(|e| PyRuntimeError::new_err(e.to_string()))
}

/// Verify a signed receipt JSON
#[pyfunction]
#[pyo3(signature = (receipt_json, kernel_pubkey_hex, verifier_pubkey_hex=None, provider_pubkey_hex=None))]
fn verify_receipt(
    receipt_json: &str,
    kernel_pubkey_hex: &str,
    verifier_pubkey_hex: Option<&str>,
    provider_pubkey_hex: Option<&str>,
) -> PyResult<PyObject> {
    let signed: trust::SignedRunReceipt = serde_json::from_str(receipt_json)
        .map_err(|e| PyValueError::new_err(format!("Invalid receipt JSON: {}", e)))?;

    let kernel_pk = trust::PublicKey::from_hex(kernel_pubkey_hex)
        .map_err(|e| PyValueError::new_err(e.to_string()))?;

    let verifier_pk = match verifier_pubkey_hex {
        Some(hex) => Some(trust::PublicKey::from_hex(hex)
            .map_err(|e| PyValueError::new_err(e.to_string()))?),
        None => None,
    };

    let provider_pk = match provider_pubkey_hex {
        Some(hex) => Some(trust::PublicKey::from_hex(hex)
            .map_err(|e| PyValueError::new_err(e.to_string()))?),
        None => None,
    };

    let keys = trust::receipt::PublicKeySet {
        kernel: kernel_pk,
        verifier: verifier_pk,
        provider: provider_pk,
    };

    let result = signed.verify(&keys);

    // Convert to Python dict
    Python::with_gil(|py| {
        let dict = PyDict::new_bound(py);
        dict.set_item("valid", result.valid)?;
        dict.set_item("kernel_sig_valid", result.kernel_sig_valid)?;
        dict.set_item("verifier_sig_valid", result.verifier_sig_valid)?;
        dict.set_item("provider_sig_valid", result.provider_sig_valid)?;
        dict.set_item("errors", result.errors)?;
        Ok(dict.into())
    })
}

/// Get canonical JSON representation of a receipt
#[pyfunction]
fn get_canonical_json(receipt_json: &str) -> PyResult<String> {
    let receipt: trust::RunReceipt = serde_json::from_str(receipt_json)
        .map_err(|e| PyValueError::new_err(format!("Invalid receipt JSON: {}", e)))?;

    receipt.to_canonical_json()
        .map_err(|e| PyRuntimeError::new_err(e.to_string()))
}

// ============================================================================
// Attestation Types
// ============================================================================

/// Reference to a Rekor transparency log entry
#[pyclass(name = "RekorRef")]
#[derive(Clone)]
struct PyRekorRef {
    inner: trust::RekorRef,
}

#[pymethods]
impl PyRekorRef {
    #[new]
    #[pyo3(signature = (uuid, log_index, integrated_time, body_hash, inclusion_proof=None, rekor_url=None))]
    fn new(
        uuid: String,
        log_index: u64,
        integrated_time: &str,
        body_hash: &PyHash,
        inclusion_proof: Option<String>,
        rekor_url: Option<String>,
    ) -> PyResult<Self> {
        use chrono::DateTime;
        let time = DateTime::parse_from_rfc3339(integrated_time)
            .map_err(|e| PyValueError::new_err(format!("Invalid timestamp: {}", e)))?
            .to_utc();
        
        Ok(Self {
            inner: trust::RekorRef {
                uuid,
                log_index,
                integrated_time: time,
                body_hash: body_hash.inner.clone(),
                inclusion_proof,
                rekor_url: rekor_url.unwrap_or_else(|| "https://rekor.sigstore.dev".to_string()),
            },
        })
    }

    #[getter]
    fn uuid(&self) -> &str {
        &self.inner.uuid
    }

    #[getter]
    fn log_index(&self) -> u64 {
        self.inner.log_index
    }

    #[getter]
    fn integrated_time(&self) -> String {
        self.inner.integrated_time.to_rfc3339()
    }

    #[getter]
    fn body_hash(&self) -> PyHash {
        PyHash { inner: self.inner.body_hash.clone() }
    }

    #[getter]
    fn inclusion_proof(&self) -> Option<&str> {
        self.inner.inclusion_proof.as_deref()
    }

    #[getter]
    fn rekor_url(&self) -> &str {
        &self.inner.rekor_url
    }

    fn to_json(&self) -> PyResult<String> {
        serde_json::to_string(&self.inner)
            .map_err(|e| PyRuntimeError::new_err(e.to_string()))
    }

    #[staticmethod]
    fn from_json(json: &str) -> PyResult<Self> {
        let inner: trust::RekorRef = serde_json::from_str(json)
            .map_err(|e| PyValueError::new_err(format!("Invalid JSON: {}", e)))?;
        Ok(Self { inner })
    }

    fn __repr__(&self) -> String {
        format!("RekorRef(uuid={}, log_index={})", self.inner.uuid, self.inner.log_index)
    }
}

/// Reference to an EAS attestation on Base/Ethereum
#[pyclass(name = "EasRef")]
#[derive(Clone)]
struct PyEasRef {
    inner: trust::EasRef,
}

#[pymethods]
impl PyEasRef {
    #[new]
    #[pyo3(signature = (uid, chain_id, schema_uid, attester, block_number, tx_hash, timestamp, recipient=None))]
    fn new(
        uid: String,
        chain_id: u64,
        schema_uid: String,
        attester: String,
        block_number: u64,
        tx_hash: String,
        timestamp: &str,
        recipient: Option<String>,
    ) -> PyResult<Self> {
        use chrono::DateTime;
        let time = DateTime::parse_from_rfc3339(timestamp)
            .map_err(|e| PyValueError::new_err(format!("Invalid timestamp: {}", e)))?
            .to_utc();
        
        Ok(Self {
            inner: trust::EasRef {
                uid,
                chain_id,
                schema_uid,
                attester,
                recipient,
                block_number,
                tx_hash,
                timestamp: time,
            },
        })
    }

    #[getter]
    fn uid(&self) -> &str {
        &self.inner.uid
    }

    #[getter]
    fn chain_id(&self) -> u64 {
        self.inner.chain_id
    }

    #[getter]
    fn schema_uid(&self) -> &str {
        &self.inner.schema_uid
    }

    #[getter]
    fn attester(&self) -> &str {
        &self.inner.attester
    }

    #[getter]
    fn recipient(&self) -> Option<&str> {
        self.inner.recipient.as_deref()
    }

    #[getter]
    fn block_number(&self) -> u64 {
        self.inner.block_number
    }

    #[getter]
    fn tx_hash(&self) -> &str {
        &self.inner.tx_hash
    }

    #[getter]
    fn timestamp(&self) -> String {
        self.inner.timestamp.to_rfc3339()
    }

    /// Get human-readable chain name
    fn chain_name(&self) -> &str {
        match self.inner.chain_id {
            8453 => "base",
            84532 => "base-sepolia",
            1 => "ethereum",
            _ => "unknown",
        }
    }

    fn to_json(&self) -> PyResult<String> {
        serde_json::to_string(&self.inner)
            .map_err(|e| PyRuntimeError::new_err(e.to_string()))
    }

    #[staticmethod]
    fn from_json(json: &str) -> PyResult<Self> {
        let inner: trust::EasRef = serde_json::from_str(json)
            .map_err(|e| PyValueError::new_err(format!("Invalid JSON: {}", e)))?;
        Ok(Self { inner })
    }

    fn __repr__(&self) -> String {
        format!("EasRef(uid={}, chain={})", self.inner.uid, self.chain_name())
    }
}

/// Reference to a Solana Aegis attestation
#[pyclass(name = "SolanaRef")]
#[derive(Clone)]
struct PySolanaRef {
    inner: trust::SolanaRef,
}

#[pymethods]
impl PySolanaRef {
    #[new]
    fn new(
        signature: String,
        slot: u64,
        cluster: String,
        program_id: String,
        receipt_pda: String,
        block_time: i64,
    ) -> Self {
        Self {
            inner: trust::SolanaRef {
                signature,
                slot,
                cluster,
                program_id,
                receipt_pda,
                block_time,
            },
        }
    }

    #[getter]
    fn signature(&self) -> &str {
        &self.inner.signature
    }

    #[getter]
    fn slot(&self) -> u64 {
        self.inner.slot
    }

    #[getter]
    fn cluster(&self) -> &str {
        &self.inner.cluster
    }

    #[getter]
    fn program_id(&self) -> &str {
        &self.inner.program_id
    }

    #[getter]
    fn receipt_pda(&self) -> &str {
        &self.inner.receipt_pda
    }

    #[getter]
    fn block_time(&self) -> i64 {
        self.inner.block_time
    }

    fn to_json(&self) -> PyResult<String> {
        serde_json::to_string(&self.inner)
            .map_err(|e| PyRuntimeError::new_err(e.to_string()))
    }

    #[staticmethod]
    fn from_json(json: &str) -> PyResult<Self> {
        let inner: trust::SolanaRef = serde_json::from_str(json)
            .map_err(|e| PyValueError::new_err(format!("Invalid JSON: {}", e)))?;
        Ok(Self { inner })
    }

    fn __repr__(&self) -> String {
        format!("SolanaRef(sig={}..., cluster={})", &self.inner.signature[..8], self.inner.cluster)
    }
}

/// Multi-chain attestation bundle
#[pyclass(name = "AttestationBundle")]
#[derive(Clone)]
struct PyAttestationBundle {
    inner: trust::AttestationBundle,
}

#[pymethods]
impl PyAttestationBundle {
    #[new]
    fn new(receipt_hash: &PyHash) -> Self {
        Self {
            inner: trust::AttestationBundle::new(receipt_hash.inner.clone()),
        }
    }

    #[getter]
    fn receipt_hash(&self) -> PyHash {
        PyHash { inner: self.inner.receipt_hash.clone() }
    }

    #[getter]
    fn created_at(&self) -> String {
        self.inner.created_at.to_rfc3339()
    }

    /// Number of attestations in the bundle
    fn count(&self) -> usize {
        self.inner.count()
    }

    /// Add a Rekor attestation
    fn add_rekor(&mut self, rekor_ref: &PyRekorRef) {
        self.inner.add(trust::AttestationRef::Rekor(rekor_ref.inner.clone()));
    }

    /// Add an EAS attestation
    fn add_eas(&mut self, eas_ref: &PyEasRef) {
        self.inner.add(trust::AttestationRef::Eas(eas_ref.inner.clone()));
    }

    /// Add a Solana attestation
    fn add_solana(&mut self, solana_ref: &PySolanaRef) {
        self.inner.add(trust::AttestationRef::Solana(solana_ref.inner.clone()));
    }

    /// Check if bundle has attestation from a specific chain
    fn has_chain(&self, chain_id: &str) -> bool {
        self.inner.has_chain(chain_id)
    }

    /// Get list of chains with attestations
    fn chains(&self) -> Vec<String> {
        self.inner.attestations.iter()
            .map(|a| a.chain_id().to_string())
            .collect()
    }

    /// Get Rekor attestation if present
    fn get_rekor(&self) -> Option<PyRekorRef> {
        self.inner.get_chain("rekor").and_then(|a| {
            match a {
                trust::AttestationRef::Rekor(r) => Some(PyRekorRef { inner: r.clone() }),
                _ => None,
            }
        })
    }

    fn to_json(&self) -> PyResult<String> {
        serde_json::to_string(&self.inner)
            .map_err(|e| PyRuntimeError::new_err(e.to_string()))
    }

    #[staticmethod]
    fn from_json(json: &str) -> PyResult<Self> {
        let inner: trust::AttestationBundle = serde_json::from_str(json)
            .map_err(|e| PyValueError::new_err(format!("Invalid JSON: {}", e)))?;
        Ok(Self { inner })
    }

    fn __repr__(&self) -> String {
        format!("AttestationBundle(hash={}, chains={:?})", 
            self.inner.receipt_hash.to_hex_prefixed(),
            self.chains())
    }
}

/// EAS receipt data for attestation
#[pyclass(name = "EasReceiptData")]
#[derive(Clone)]
struct PyEasReceiptData {
    inner: trust::EasReceiptData,
}

#[pymethods]
impl PyEasReceiptData {
    #[new]
    fn new(
        receipt_hash: &PyHash,
        task_id: &PyHash,
        worker: String,
        passed: bool,
        difficulty: u64,
        token_count: u64,
        timestamp: u64,
    ) -> Self {
        Self {
            inner: trust::EasReceiptData {
                receipt_hash: receipt_hash.inner.clone(),
                task_id: task_id.inner.clone(),
                worker,
                passed,
                difficulty,
                token_count,
                timestamp,
            },
        }
    }

    #[getter]
    fn receipt_hash(&self) -> PyHash {
        PyHash { inner: self.inner.receipt_hash.clone() }
    }

    #[getter]
    fn task_id(&self) -> PyHash {
        PyHash { inner: self.inner.task_id.clone() }
    }

    #[getter]
    fn worker(&self) -> &str {
        &self.inner.worker
    }

    #[getter]
    fn passed(&self) -> bool {
        self.inner.passed
    }

    #[getter]
    fn difficulty(&self) -> u64 {
        self.inner.difficulty
    }

    #[getter]
    fn token_count(&self) -> u64 {
        self.inner.token_count
    }

    #[getter]
    fn timestamp(&self) -> u64 {
        self.inner.timestamp
    }

    /// ABI-encode for EAS attestation
    fn abi_encode(&self) -> Vec<u8> {
        self.inner.abi_encode()
    }

    /// ABI-encode as hex string with 0x prefix
    fn abi_encode_hex(&self) -> String {
        format!("0x{}", hex::encode(self.inner.abi_encode()))
    }

    fn to_json(&self) -> PyResult<String> {
        serde_json::to_string(&self.inner)
            .map_err(|e| PyRuntimeError::new_err(e.to_string()))
    }

    #[staticmethod]
    fn from_json(json: &str) -> PyResult<Self> {
        let inner: trust::EasReceiptData = serde_json::from_str(json)
            .map_err(|e| PyValueError::new_err(format!("Invalid JSON: {}", e)))?;
        Ok(Self { inner })
    }
}

/// Python module definition
#[pymodule]
fn cyntra_trust(m: &Bound<'_, PyModule>) -> PyResult<()> {
    // Core crypto
    m.add_class::<PyKeypair>()?;
    m.add_class::<PyPublicKey>()?;
    m.add_class::<PySignature>()?;
    m.add_class::<PyHash>()?;
    
    // Merkle tree
    m.add_class::<PyMerkleTree>()?;
    m.add_class::<PyMerkleProof>()?;
    
    // Attestation types
    m.add_class::<PyRekorRef>()?;
    m.add_class::<PyEasRef>()?;
    m.add_class::<PySolanaRef>()?;
    m.add_class::<PyAttestationBundle>()?;
    m.add_class::<PyEasReceiptData>()?;

    // Hash functions
    m.add_function(wrap_pyfunction!(sha256, m)?)?;
    m.add_function(wrap_pyfunction!(sha256_hex, m)?)?;
    m.add_function(wrap_pyfunction!(keccak256, m)?)?;
    m.add_function(wrap_pyfunction!(keccak256_hex, m)?)?;
    
    // Receipt functions
    m.add_function(wrap_pyfunction!(sign_receipt, m)?)?;
    m.add_function(wrap_pyfunction!(verify_receipt, m)?)?;
    m.add_function(wrap_pyfunction!(get_canonical_json, m)?)?;

    Ok(())
}

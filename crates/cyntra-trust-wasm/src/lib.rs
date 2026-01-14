//! WASM bindings for Cyntra Trust Primitives
//!
//! This crate provides browser-side verification of Cyntra attestations.
//! It enables trustless verification where users can independently verify
//! that RunReceipts are validly signed and Merkle proofs are correct.
//!
//! ## Usage (JavaScript/TypeScript)
//!
//! ```javascript
//! import init, { verify_ed25519, hash_sha256, verify_merkle_proof } from 'cyntra-trust-wasm';
//!
//! await init();
//!
//! // Verify a signature
//! const valid = verify_ed25519(publicKeyHex, message, signatureHex);
//!
//! // Hash data
//! const hash = hash_sha256(new Uint8Array([1, 2, 3]));
//!
//! // Verify Merkle proof
//! const proofValid = verify_merkle_proof(leafHash, proofJson, rootHash);
//! ```

use wasm_bindgen::prelude::*;
use cyntra_trust::{
    PublicKey, Signature, Hash,
    sha256, keccak256,
    MerkleTree, MerkleProof,
    SignedRunReceipt,
    AttestationBundle,
    EasReceiptData,
};

/// Initialize the WASM module (call once at startup)
#[wasm_bindgen(start)]
pub fn init() {
    // Better panic messages in browser console
    console_error_panic_hook::set_once();
}

/// Verify an Ed25519 signature over a message.
///
/// # Arguments
/// * `public_key_hex` - Hex-encoded public key (32 bytes, with or without 0x prefix)
/// * `message` - The message bytes that were signed
/// * `signature_hex` - Hex-encoded signature (64 bytes, with or without 0x prefix)
///
/// # Returns
/// `true` if the signature is valid, `false` otherwise
#[wasm_bindgen]
pub fn verify_ed25519(
    public_key_hex: &str,
    message: &[u8],
    signature_hex: &str,
) -> Result<bool, JsError> {
    let pubkey = PublicKey::from_hex(public_key_hex)
        .map_err(|e| JsError::new(&e.to_string()))?;
    let sig = Signature::from_hex(signature_hex)
        .map_err(|e| JsError::new(&e.to_string()))?;

    Ok(pubkey.verify(message, &sig))
}

/// Compute SHA-256 hash of data.
///
/// # Arguments
/// * `data` - The bytes to hash
///
/// # Returns
/// Hex-encoded hash (64 characters, no prefix)
#[wasm_bindgen]
pub fn hash_sha256(data: &[u8]) -> String {
    sha256(data).to_hex()
}

/// Compute SHA-256 hash with 0x prefix.
#[wasm_bindgen]
pub fn hash_sha256_prefixed(data: &[u8]) -> String {
    sha256(data).to_hex_prefixed()
}

/// Compute Keccak-256 hash of data (Ethereum-compatible).
///
/// # Arguments
/// * `data` - The bytes to hash
///
/// # Returns
/// Hex-encoded hash with 0x prefix (66 characters)
#[wasm_bindgen]
pub fn hash_keccak256(data: &[u8]) -> String {
    keccak256(data).to_hex_prefixed()
}

/// Verify a Merkle inclusion proof.
///
/// # Arguments
/// * `leaf_hash_hex` - Hex-encoded leaf hash
/// * `proof_json` - JSON-serialized MerkleProof
/// * `root_hex` - Hex-encoded expected root hash
///
/// # Returns
/// `true` if the proof is valid, `false` otherwise
#[wasm_bindgen]
pub fn verify_merkle_proof(
    leaf_hash_hex: &str,
    proof_json: &str,
    root_hex: &str,
) -> Result<bool, JsError> {
    let leaf = Hash::from_hex(leaf_hash_hex)
        .map_err(|e| JsError::new(&e.to_string()))?;
    let root = Hash::from_hex(root_hex)
        .map_err(|e| JsError::new(&e.to_string()))?;
    let proof: MerkleProof = serde_json::from_str(proof_json)
        .map_err(|e| JsError::new(&format!("Invalid proof JSON: {}", e)))?;

    Ok(proof.verify_against(&leaf, &root))
}

/// Compute Merkle root from leaf hashes.
///
/// # Arguments
/// * `leaf_hashes_json` - JSON array of hex-encoded leaf hashes
///
/// # Returns
/// Hex-encoded Merkle root (with 0x prefix)
#[wasm_bindgen]
pub fn compute_merkle_root(leaf_hashes_json: &str) -> Result<String, JsError> {
    let hashes: Vec<String> = serde_json::from_str(leaf_hashes_json)
        .map_err(|e| JsError::new(&format!("Invalid JSON: {}", e)))?;

    let tree = MerkleTree::from_hex_leaves(&hashes)
        .map_err(|e| JsError::new(&e.to_string()))?;

    Ok(tree.root().to_hex_prefixed())
}

/// Generate a Merkle proof for a specific leaf index.
///
/// # Arguments
/// * `leaf_hashes_json` - JSON array of hex-encoded leaf hashes
/// * `leaf_index` - Index of the leaf to prove (0-based)
///
/// # Returns
/// JSON-serialized MerkleProof
#[wasm_bindgen]
pub fn generate_merkle_proof(
    leaf_hashes_json: &str,
    leaf_index: usize,
) -> Result<String, JsError> {
    let hashes: Vec<String> = serde_json::from_str(leaf_hashes_json)
        .map_err(|e| JsError::new(&format!("Invalid JSON: {}", e)))?;

    let tree = MerkleTree::from_hex_leaves(&hashes)
        .map_err(|e| JsError::new(&e.to_string()))?;

    let proof = tree.get_proof(leaf_index)
        .map_err(|e| JsError::new(&e.to_string()))?;

    serde_json::to_string(&proof)
        .map_err(|e| JsError::new(&format!("Serialization failed: {}", e)))
}

/// Verify a signed RunReceipt.
///
/// # Arguments
/// * `receipt_json` - JSON-serialized SignedRunReceipt
/// * `kernel_pubkey_hex` - Hex-encoded kernel public key
/// * `verifier_pubkey_hex` - Optional hex-encoded verifier public key
/// * `provider_pubkey_hex` - Optional hex-encoded provider public key
///
/// # Returns
/// JavaScript object with verification result:
/// ```json
/// {
///   "valid": true,
///   "kernel_sig_valid": true,
///   "verifier_sig_valid": true,
///   "provider_sig_valid": null,
///   "errors": []
/// }
/// ```
#[wasm_bindgen]
pub fn verify_receipt(
    receipt_json: &str,
    kernel_pubkey_hex: &str,
    verifier_pubkey_hex: Option<String>,
    provider_pubkey_hex: Option<String>,
) -> Result<JsValue, JsError> {
    let signed: SignedRunReceipt = serde_json::from_str(receipt_json)
        .map_err(|e| JsError::new(&format!("Invalid receipt JSON: {}", e)))?;

    let kernel_pk = PublicKey::from_hex(kernel_pubkey_hex)
        .map_err(|e| JsError::new(&e.to_string()))?;

    let verifier_pk = match verifier_pubkey_hex {
        Some(hex) => Some(PublicKey::from_hex(&hex)
            .map_err(|e| JsError::new(&e.to_string()))?),
        None => None,
    };

    let provider_pk = match provider_pubkey_hex {
        Some(hex) => Some(PublicKey::from_hex(&hex)
            .map_err(|e| JsError::new(&e.to_string()))?),
        None => None,
    };

    let keys = cyntra_trust::receipt::PublicKeySet {
        kernel: kernel_pk,
        verifier: verifier_pk,
        provider: provider_pk,
    };

    let result = signed.verify(&keys);

    serde_wasm_bindgen::to_value(&result)
        .map_err(|e| JsError::new(&format!("Serialization failed: {}", e)))
}

/// Hash a RunReceipt to get its canonical hash.
///
/// # Arguments
/// * `receipt_json` - JSON-serialized RunReceipt (unsigned)
/// * `algorithm` - "sha256" or "keccak256"
///
/// # Returns
/// Hex-encoded hash with 0x prefix
#[wasm_bindgen]
pub fn hash_receipt(
    receipt_json: &str,
    algorithm: &str,
) -> Result<String, JsError> {
    let receipt: cyntra_trust::RunReceipt = serde_json::from_str(receipt_json)
        .map_err(|e| JsError::new(&format!("Invalid receipt JSON: {}", e)))?;

    let hash = match algorithm {
        "sha256" => receipt.hash_sha256(),
        "keccak256" => receipt.hash_keccak256(),
        _ => return Err(JsError::new("Invalid algorithm: use 'sha256' or 'keccak256'")),
    }.map_err(|e| JsError::new(&e.to_string()))?;

    Ok(hash.to_hex_prefixed())
}

/// Get the canonical JSON representation of a receipt.
/// This is the exact bytes that are signed.
///
/// # Arguments
/// * `receipt_json` - JSON-serialized RunReceipt
///
/// # Returns
/// Canonical JSON string (sorted keys, no extra whitespace)
#[wasm_bindgen]
pub fn get_canonical_json(receipt_json: &str) -> Result<String, JsError> {
    let receipt: cyntra_trust::RunReceipt = serde_json::from_str(receipt_json)
        .map_err(|e| JsError::new(&format!("Invalid receipt JSON: {}", e)))?;

    receipt.to_canonical_json()
        .map_err(|e| JsError::new(&e.to_string()))
}

/// Get version information about this WASM module.
#[wasm_bindgen]
pub fn version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

// ============================================================================
// Attestation Verification (Phase 2: Multi-chain attestation)
// ============================================================================

/// Parse an attestation bundle from JSON.
///
/// # Arguments
/// * `bundle_json` - JSON-serialized AttestationBundle
///
/// # Returns
/// JavaScript object with bundle information:
/// ```json
/// {
///   "receipt_hash": "0x...",
///   "attestation_count": 3,
///   "chains": ["rekor", "base", "solana"],
///   "created_at": "2024-01-15T10:00:00Z"
/// }
/// ```
#[wasm_bindgen]
pub fn parse_attestation_bundle(bundle_json: &str) -> Result<JsValue, JsError> {
    let bundle: AttestationBundle = serde_json::from_str(bundle_json)
        .map_err(|e| JsError::new(&format!("Invalid bundle JSON: {}", e)))?;

    let chains: Vec<&str> = bundle.attestations.iter()
        .map(|a| a.chain_id())
        .collect();

    let result = serde_json::json!({
        "receipt_hash": bundle.receipt_hash.to_hex_prefixed(),
        "attestation_count": bundle.attestations.len(),
        "chains": chains,
        "created_at": bundle.created_at.to_rfc3339(),
    });

    serde_wasm_bindgen::to_value(&result)
        .map_err(|e| JsError::new(&format!("Serialization failed: {}", e)))
}

/// Check if an attestation bundle contains attestation from a specific chain.
///
/// # Arguments
/// * `bundle_json` - JSON-serialized AttestationBundle
/// * `chain_id` - Chain identifier (e.g., "rekor", "base", "solana")
///
/// # Returns
/// `true` if the bundle has an attestation from that chain
#[wasm_bindgen]
pub fn bundle_has_chain(bundle_json: &str, chain_id: &str) -> Result<bool, JsError> {
    let bundle: AttestationBundle = serde_json::from_str(bundle_json)
        .map_err(|e| JsError::new(&format!("Invalid bundle JSON: {}", e)))?;

    Ok(bundle.has_chain(chain_id))
}

/// Get attestation details for a specific chain from a bundle.
///
/// # Arguments
/// * `bundle_json` - JSON-serialized AttestationBundle
/// * `chain_id` - Chain identifier (e.g., "rekor", "base", "solana")
///
/// # Returns
/// JSON object with attestation details or null if not found
#[wasm_bindgen]
pub fn get_chain_attestation(bundle_json: &str, chain_id: &str) -> Result<JsValue, JsError> {
    let bundle: AttestationBundle = serde_json::from_str(bundle_json)
        .map_err(|e| JsError::new(&format!("Invalid bundle JSON: {}", e)))?;

    match bundle.get_chain(chain_id) {
        Some(attestation) => {
            serde_wasm_bindgen::to_value(&attestation)
                .map_err(|e| JsError::new(&format!("Serialization failed: {}", e)))
        }
        None => Ok(JsValue::NULL),
    }
}

/// Verify that an attestation bundle's receipt hash matches a receipt.
///
/// # Arguments
/// * `bundle_json` - JSON-serialized AttestationBundle
/// * `receipt_json` - JSON-serialized RunReceipt
///
/// # Returns
/// `true` if the bundle's receipt_hash matches the receipt's hash
#[wasm_bindgen]
pub fn verify_bundle_receipt(bundle_json: &str, receipt_json: &str) -> Result<bool, JsError> {
    let bundle: AttestationBundle = serde_json::from_str(bundle_json)
        .map_err(|e| JsError::new(&format!("Invalid bundle JSON: {}", e)))?;

    let receipt: cyntra_trust::RunReceipt = serde_json::from_str(receipt_json)
        .map_err(|e| JsError::new(&format!("Invalid receipt JSON: {}", e)))?;

    let receipt_hash = receipt.hash_sha256()
        .map_err(|e| JsError::new(&e.to_string()))?;

    Ok(bundle.receipt_hash == receipt_hash)
}

/// Encode EAS receipt data for on-chain attestation.
///
/// # Arguments
/// * `receipt_hash_hex` - SHA-256 hash of the receipt
/// * `task_id_hex` - Task/issue identifier as bytes32
/// * `worker_address` - Ethereum address of the worker (0x-prefixed)
/// * `passed` - Whether the run passed all gates
/// * `difficulty` - Calculated difficulty score
/// * `token_count` - Total tokens used
/// * `timestamp` - Unix timestamp
///
/// # Returns
/// Hex-encoded ABI data for EAS attestation
#[wasm_bindgen]
pub fn encode_eas_receipt(
    receipt_hash_hex: &str,
    task_id_hex: &str,
    worker_address: &str,
    passed: bool,
    difficulty: u64,
    token_count: u64,
    timestamp: u64,
) -> Result<String, JsError> {
    let receipt_hash = Hash::from_hex(receipt_hash_hex)
        .map_err(|e| JsError::new(&e.to_string()))?;
    let task_id = Hash::from_hex(task_id_hex)
        .map_err(|e| JsError::new(&e.to_string()))?;

    let data = EasReceiptData {
        receipt_hash,
        task_id,
        worker: worker_address.to_string(),
        passed,
        difficulty,
        token_count,
        timestamp,
    };

    let encoded = data.abi_encode();
    Ok(format!("0x{}", hex::encode(encoded)))
}

/// Verify that a Rekor entry hash matches the expected receipt hash.
///
/// This is used to verify that a Rekor transparency log entry
/// corresponds to a specific receipt without needing to call Rekor.
///
/// # Arguments
/// * `rekor_body_base64` - Base64-encoded Rekor entry body
/// * `expected_hash_hex` - Expected receipt hash (hex-encoded)
///
/// # Returns
/// `true` if the Rekor entry's hash matches the expected hash
#[wasm_bindgen]
pub fn verify_rekor_hash(
    rekor_body_base64: &str,
    expected_hash_hex: &str,
) -> Result<bool, JsError> {
    use base64::Engine;
    let b64 = base64::engine::general_purpose::STANDARD;

    // Decode the base64 body
    let body_bytes = b64.decode(rekor_body_base64)
        .map_err(|e| JsError::new(&format!("Invalid base64: {}", e)))?;

    // Parse the JSON body
    let body: serde_json::Value = serde_json::from_slice(&body_bytes)
        .map_err(|e| JsError::new(&format!("Invalid JSON: {}", e)))?;

    // Extract the hash from spec.data.hash.value
    let hash_value = body
        .get("spec")
        .and_then(|s| s.get("data"))
        .and_then(|d| d.get("hash"))
        .and_then(|h| h.get("value"))
        .and_then(|v| v.as_str())
        .ok_or_else(|| JsError::new("Missing hash in Rekor body"))?;

    // Normalize both hashes for comparison
    let expected = expected_hash_hex.strip_prefix("0x").unwrap_or(expected_hash_hex);
    let actual = hash_value.strip_prefix("0x").unwrap_or(hash_value);

    Ok(expected.eq_ignore_ascii_case(actual))
}

/// Compute a deterministic attestation ID from receipt hash and chain.
///
/// # Arguments
/// * `receipt_hash_hex` - SHA-256 hash of the receipt
/// * `chain_id` - Chain identifier (e.g., "rekor", "base", "solana")
///
/// # Returns
/// Deterministic attestation ID (hex-encoded SHA-256)
#[wasm_bindgen]
pub fn compute_attestation_id(
    receipt_hash_hex: &str,
    chain_id: &str,
) -> Result<String, JsError> {
    let receipt_hash = Hash::from_hex(receipt_hash_hex)
        .map_err(|e| JsError::new(&e.to_string()))?;

    // Combine receipt hash and chain ID
    let mut data = Vec::new();
    data.extend_from_slice(receipt_hash.as_bytes());
    data.extend_from_slice(chain_id.as_bytes());

    Ok(sha256(&data).to_hex_prefixed())
}

#[cfg(test)]
mod tests {
    use super::*;
    use wasm_bindgen_test::*;

    wasm_bindgen_test_configure!(run_in_browser);

    #[wasm_bindgen_test]
    fn test_hash_sha256() {
        let hash = hash_sha256(b"hello");
        assert_eq!(
            hash,
            "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824"
        );
    }

    #[wasm_bindgen_test]
    fn test_hash_keccak256() {
        let hash = hash_keccak256(b"hello");
        assert!(hash.starts_with("0x"));
        assert_eq!(hash.len(), 66);
    }

    #[wasm_bindgen_test]
    fn test_compute_merkle_root() {
        let leaves = r#"["0x1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef", "0xfedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321"]"#;
        let root = compute_merkle_root(leaves).unwrap();
        assert!(root.starts_with("0x"));
        assert_eq!(root.len(), 66);
    }

    #[wasm_bindgen_test]
    fn test_version() {
        let v = version();
        assert!(!v.is_empty());
    }
}

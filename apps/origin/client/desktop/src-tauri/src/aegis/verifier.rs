//! Proof verification utilities

use anyhow::{anyhow, Result};
use cyntra_trust::{Hash, PublicKey, Signature, ct_leaf_hash, ct_node_hash};

use super::types::{InclusionProof, VerifyResult, WitnessSignature};

/// Verify an RFC 6962 inclusion proof
pub fn verify_inclusion_proof(
    proof: &InclusionProof,
    merkle_root: &str,
) -> Result<bool> {
    // Parse the envelope hash (leaf) - the raw bytes are the leaf
    let leaf_bytes = hex::decode(proof.envelope_hash.trim_start_matches("0x"))
        .map_err(|_| anyhow!("invalid envelope hash hex"))?;

    // CT leaf hash = SHA256(0x00 || leaf_bytes)
    let mut current = ct_leaf_hash(&leaf_bytes);

    // Parse the expected root
    let expected_root = Hash::from_hex(merkle_root)
        .map_err(|e| anyhow!("invalid merkle root: {}", e))?;

    // Walk the audit path
    let mut index = proof.log_index;
    let mut size = proof.tree_size;

    for path_hash_hex in &proof.audit_path {
        let path_hash = Hash::from_hex(path_hash_hex)
            .map_err(|e| anyhow!("invalid audit path hash: {}", e))?;

        // Determine if sibling is on left or right
        if index % 2 == 0 {
            // Sibling is on right: node_hash(current, sibling)
            current = ct_node_hash(&current, &path_hash);
        } else {
            // Sibling is on left: node_hash(sibling, current)
            current = ct_node_hash(&path_hash, &current);
        }

        index /= 2;
        size = (size + 1) / 2;
    }

    Ok(current == expected_root)
}

/// Verify a witness signature on a checkpoint
#[allow(dead_code)]
pub fn verify_witness_signature(
    checkpoint_hash: &str,
    witness: &WitnessSignature,
) -> Result<bool> {
    // Parse witness node ID to get public key
    let prefix = "aegis:ed25519:";
    if !witness.witness_node_id.starts_with(prefix) {
        return Err(anyhow!("invalid witness node ID format"));
    }
    let pubkey_hex = &witness.witness_node_id[prefix.len()..];
    let pubkey = PublicKey::from_hex(pubkey_hex)
        .map_err(|_| anyhow!("invalid witness public key"))?;

    // Parse signature
    let signature = Signature::from_hex(&witness.signature)
        .map_err(|_| anyhow!("invalid witness signature"))?;

    // Build witness message: "AegisNetCheckpointHashV1" || 0x00 || checkpoint_hash
    let hash_bytes = hex::decode(checkpoint_hash.trim_start_matches("0x"))
        .map_err(|_| anyhow!("invalid checkpoint hash hex"))?;

    let mut msg = Vec::with_capacity(25 + 32);
    msg.extend_from_slice(b"AegisNetCheckpointHashV1");
    msg.push(0x00);
    msg.extend_from_slice(&hash_bytes);

    Ok(pubkey.verify(&msg, &signature))
}

/// Verify a proof and witnesses, returning a complete result
#[allow(dead_code)]
pub fn verify_proof_with_witnesses(
    proof: &InclusionProof,
    merkle_root: &str,
    checkpoint_hash: &str,
    witnesses: &[WitnessSignature],
) -> VerifyResult {
    // Verify inclusion proof
    let proof_valid = match verify_inclusion_proof(proof, merkle_root) {
        Ok(valid) => valid,
        Err(e) => {
            return VerifyResult {
                valid: false,
                envelope_hash: proof.envelope_hash.clone(),
                checkpoint_seq: proof.checkpoint_seq,
                merkle_root: merkle_root.to_string(),
                witnesses_verified: 0,
                error: Some(format!("proof verification failed: {}", e)),
            };
        }
    };

    if !proof_valid {
        return VerifyResult {
            valid: false,
            envelope_hash: proof.envelope_hash.clone(),
            checkpoint_seq: proof.checkpoint_seq,
            merkle_root: merkle_root.to_string(),
            witnesses_verified: 0,
            error: Some("inclusion proof invalid".to_string()),
        };
    }

    // Verify witness signatures
    let mut witnesses_verified = 0;
    for witness in witnesses {
        match verify_witness_signature(checkpoint_hash, witness) {
            Ok(true) => witnesses_verified += 1,
            Ok(false) => {
                return VerifyResult {
                    valid: false,
                    envelope_hash: proof.envelope_hash.clone(),
                    checkpoint_seq: proof.checkpoint_seq,
                    merkle_root: merkle_root.to_string(),
                    witnesses_verified,
                    error: Some(format!(
                        "witness signature invalid: {}",
                        witness.witness_node_id
                    )),
                };
            }
            Err(e) => {
                return VerifyResult {
                    valid: false,
                    envelope_hash: proof.envelope_hash.clone(),
                    checkpoint_seq: proof.checkpoint_seq,
                    merkle_root: merkle_root.to_string(),
                    witnesses_verified,
                    error: Some(format!("witness verification error: {}", e)),
                };
            }
        }
    }

    VerifyResult {
        valid: true,
        envelope_hash: proof.envelope_hash.clone(),
        checkpoint_seq: proof.checkpoint_seq,
        merkle_root: merkle_root.to_string(),
        witnesses_verified,
        error: None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_verify_single_leaf_proof() {
        // For a single-leaf tree, the root IS the CT leaf hash of the leaf
        let leaf_hex = "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890";
        let leaf_bytes = hex::decode(leaf_hex.trim_start_matches("0x")).unwrap();
        let leaf_hash = Hash::from_bytes(&leaf_bytes).unwrap();
        let root = ct_leaf_hash(&leaf_hash);

        let proof = InclusionProof {
            schema: "aegis.spine.proof.inclusion.v1".to_string(),
            log_id: "aegis:ed25519:test".to_string(),
            checkpoint_seq: 1,
            tree_size: 1,
            log_index: 0,
            envelope_hash: leaf_hex.to_string(),
            audit_path: vec![], // Empty path for single leaf
        };

        let result = verify_inclusion_proof(&proof, &root.to_hex_prefixed());
        assert!(result.unwrap());
    }
}

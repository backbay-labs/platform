// apps/origin/client/desktop/src-tauri/src/workcell_os/verify.rs
//! Ed25519 signature verification for Aegis envelopes

use base64::{engine::general_purpose::STANDARD, Engine};
use ed25519_dalek::{Signature, Verifier, VerifyingKey};

use super::types::AegisEnvelope;

/// Verify an Aegis envelope signature
pub fn verify_envelope(envelope: &AegisEnvelope) -> Result<bool, String> {
    // Decode public key from base64
    let pubkey_bytes = STANDARD
        .decode(&envelope.public_key)
        .map_err(|e| format!("Invalid public key base64: {}", e))?;

    if pubkey_bytes.len() != 32 {
        return Err(format!(
            "Invalid public key length: {}",
            pubkey_bytes.len()
        ));
    }

    let pubkey_array: [u8; 32] = pubkey_bytes
        .try_into()
        .map_err(|_| "Failed to convert public key to array")?;

    let verifying_key = VerifyingKey::from_bytes(&pubkey_array)
        .map_err(|e| format!("Invalid public key: {}", e))?;

    // Decode signature from base64
    let sig_bytes = STANDARD
        .decode(&envelope.signature)
        .map_err(|e| format!("Invalid signature base64: {}", e))?;

    if sig_bytes.len() != 64 {
        return Err(format!("Invalid signature length: {}", sig_bytes.len()));
    }

    let sig_array: [u8; 64] = sig_bytes
        .try_into()
        .map_err(|_| "Failed to convert signature to array")?;

    let signature = Signature::from_bytes(&sig_array);

    // Reconstruct the signed message
    let message = format!(
        "{}:{}:{}",
        envelope.frame_seq, envelope.sha256, envelope.timestamp
    );

    // Verify
    match verifying_key.verify(message.as_bytes(), &signature) {
        Ok(()) => Ok(true),
        Err(_) => Ok(false),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_verify_invalid_signature() {
        let envelope = AegisEnvelope {
            frame_seq: 1,
            sha256: "abc123".to_string(),
            timestamp: "2024-01-01T00:00:00Z".to_string(),
            prev_hash: None,
            signature: STANDARD.encode([0u8; 64]),
            public_key: STANDARD.encode([0u8; 32]),
        };

        // Should return Ok(false) for invalid signature, not error
        let result = verify_envelope(&envelope);
        assert!(result.is_ok());
        assert!(!result.unwrap());
    }

    #[test]
    fn test_verify_invalid_pubkey_length() {
        let envelope = AegisEnvelope {
            frame_seq: 1,
            sha256: "abc123".to_string(),
            timestamp: "2024-01-01T00:00:00Z".to_string(),
            prev_hash: None,
            signature: STANDARD.encode([0u8; 64]),
            public_key: STANDARD.encode([0u8; 16]), // Wrong length
        };

        let result = verify_envelope(&envelope);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Invalid public key length"));
    }

    #[test]
    fn test_verify_invalid_signature_length() {
        let envelope = AegisEnvelope {
            frame_seq: 1,
            sha256: "abc123".to_string(),
            timestamp: "2024-01-01T00:00:00Z".to_string(),
            prev_hash: None,
            signature: STANDARD.encode([0u8; 32]), // Wrong length
            public_key: STANDARD.encode([0u8; 32]),
        };

        let result = verify_envelope(&envelope);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Invalid signature length"));
    }

    #[test]
    fn test_verify_invalid_base64() {
        let envelope = AegisEnvelope {
            frame_seq: 1,
            sha256: "abc123".to_string(),
            timestamp: "2024-01-01T00:00:00Z".to_string(),
            prev_hash: None,
            signature: "not-valid-base64!!!".to_string(),
            public_key: STANDARD.encode([0u8; 32]),
        };

        let result = verify_envelope(&envelope);
        assert!(result.is_err());
        assert!(result.unwrap_err().contains("Invalid signature base64"));
    }
}

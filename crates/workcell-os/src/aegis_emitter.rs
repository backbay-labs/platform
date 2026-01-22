// crates/workcell-os/src/aegis_emitter.rs
use crate::protocol::{AegisEnvelope, CapturedFrame};
use base64::{engine::general_purpose::STANDARD, Engine};
use ed25519_dalek::{Signer, SigningKey, VerifyingKey};
use rand::rngs::OsRng;
use sha2::{Digest, Sha256};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::RwLock;

/// Emits Aegis envelopes for frames, maintaining hash chain
pub struct AegisEmitter {
    #[allow(dead_code)] // Will be used for envelope metadata
    workcell_id: String,
    seq: AtomicU64,
    prev_hash: RwLock<Option<String>>,
    signing_key: SigningKey,
    verifying_key: VerifyingKey,
}

impl AegisEmitter {
    pub fn new(workcell_id: &str) -> Self {
        let signing_key = SigningKey::generate(&mut OsRng);
        let verifying_key = signing_key.verifying_key();
        Self {
            workcell_id: workcell_id.to_string(),
            seq: AtomicU64::new(0),
            prev_hash: RwLock::new(None),
            signing_key,
            verifying_key,
        }
    }

    /// Get the base64-encoded public key for this emitter
    pub fn public_key_base64(&self) -> String {
        STANDARD.encode(self.verifying_key.as_bytes())
    }

    /// Compute SHA-256 hash of frame pixel data
    fn hash_frame_data(data: &[u8]) -> String {
        let mut hasher = Sha256::new();
        hasher.update(data);
        let result = hasher.finalize();
        hex::encode(result)
    }

    /// Create an Aegis envelope for a frame
    pub fn wrap_frame(&self, frame: &CapturedFrame) -> AegisEnvelope {
        let seq = self.seq.fetch_add(1, Ordering::SeqCst);
        let sha256 = Self::hash_frame_data(&frame.rgba_data);
        let timestamp = chrono::Utc::now().to_rfc3339();

        let prev_hash = {
            let guard = self.prev_hash.read().unwrap();
            guard.clone()
        };

        // Update prev_hash for next frame
        {
            let mut guard = self.prev_hash.write().unwrap();
            *guard = Some(sha256.clone());
        }

        // Create message to sign: "frame_seq:sha256:timestamp"
        let message = format!("{}:{}:{}", seq, sha256, timestamp);
        let signature_bytes = self.signing_key.sign(message.as_bytes());
        let signature = STANDARD.encode(signature_bytes.to_bytes());
        let public_key = STANDARD.encode(self.verifying_key.as_bytes());

        AegisEnvelope {
            frame_seq: seq,
            sha256,
            timestamp,
            prev_hash,
            signature,
            public_key,
        }
    }

    /// Get current sequence number
    pub fn current_seq(&self) -> u64 {
        self.seq.load(Ordering::SeqCst)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::Verifier;

    fn create_test_frame(seq: u64, fill_byte: u8) -> CapturedFrame {
        CapturedFrame {
            seq,
            width: 100,
            height: 100,
            rgba_data: vec![fill_byte; 100 * 100 * 4],
            window_rects: vec![],
            timestamp: String::new(),
            aegis_envelope: AegisEnvelope {
                frame_seq: 0,
                sha256: String::new(),
                timestamp: String::new(),
                prev_hash: None,
                signature: String::new(),
                public_key: String::new(),
            },
        }
    }

    #[test]
    fn test_aegis_emitter_hash_chain() {
        let emitter = AegisEmitter::new("test-workcell");

        let frame1 = create_test_frame(0, 0);
        let env1 = emitter.wrap_frame(&frame1);
        assert_eq!(env1.frame_seq, 0);
        assert!(env1.prev_hash.is_none());
        assert!(!env1.sha256.is_empty());

        let frame2 = create_test_frame(1, 1);
        let env2 = emitter.wrap_frame(&frame2);
        assert_eq!(env2.frame_seq, 1);
        assert_eq!(env2.prev_hash, Some(env1.sha256.clone()));
        assert_ne!(env2.sha256, env1.sha256); // Different data = different hash
    }

    #[test]
    fn test_aegis_emitter_signatures_generated() {
        let emitter = AegisEmitter::new("test-workcell");
        let frame = create_test_frame(0, 42);
        let env = emitter.wrap_frame(&frame);

        // Signatures should be non-empty base64 strings
        assert!(!env.signature.is_empty());
        assert!(!env.public_key.is_empty());

        // Verify they're valid base64
        let sig_bytes = STANDARD.decode(&env.signature).expect("signature should be valid base64");
        let pk_bytes = STANDARD.decode(&env.public_key).expect("public_key should be valid base64");

        // Ed25519 signature is 64 bytes, public key is 32 bytes
        assert_eq!(sig_bytes.len(), 64);
        assert_eq!(pk_bytes.len(), 32);
    }

    #[test]
    fn test_aegis_emitter_signature_verification() {
        let emitter = AegisEmitter::new("test-workcell");
        let frame = create_test_frame(0, 42);
        let env = emitter.wrap_frame(&frame);

        // Decode the signature and public key
        let sig_bytes = STANDARD.decode(&env.signature).expect("valid base64");
        let pk_bytes = STANDARD.decode(&env.public_key).expect("valid base64");

        // Reconstruct the message that was signed
        let message = format!("{}:{}:{}", env.frame_seq, env.sha256, env.timestamp);

        // Verify the signature
        let signature = ed25519_dalek::Signature::from_bytes(&sig_bytes.try_into().unwrap());
        let verifying_key = VerifyingKey::from_bytes(&pk_bytes.try_into().unwrap()).unwrap();

        verifying_key
            .verify(message.as_bytes(), &signature)
            .expect("signature should verify");
    }

    #[test]
    fn test_aegis_emitter_different_frames_different_signatures() {
        let emitter = AegisEmitter::new("test-workcell");

        let frame1 = create_test_frame(0, 0);
        let frame2 = create_test_frame(1, 255);

        let env1 = emitter.wrap_frame(&frame1);
        let env2 = emitter.wrap_frame(&frame2);

        // Different frames should produce different signatures
        assert_ne!(env1.signature, env2.signature);

        // But the public key should be the same (same emitter)
        assert_eq!(env1.public_key, env2.public_key);
    }

    #[test]
    fn test_aegis_emitter_public_key_consistency() {
        let emitter = AegisEmitter::new("test-workcell");

        // The public_key_base64 method should return the same key as in envelopes
        let expected_pk = emitter.public_key_base64();

        let frame = create_test_frame(0, 0);
        let env = emitter.wrap_frame(&frame);

        assert_eq!(env.public_key, expected_pk);
    }
}

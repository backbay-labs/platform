// crates/workcell-os/src/aegis_emitter.rs
use crate::protocol::{AegisEnvelope, CapturedFrame};
use sha2::{Digest, Sha256};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::RwLock;

/// Emits Aegis envelopes for frames, maintaining hash chain
pub struct AegisEmitter {
    #[allow(dead_code)] // Will be used for envelope metadata
    workcell_id: String,
    seq: AtomicU64,
    prev_hash: RwLock<Option<String>>,
}

impl AegisEmitter {
    pub fn new(workcell_id: &str) -> Self {
        Self {
            workcell_id: workcell_id.to_string(),
            seq: AtomicU64::new(0),
            prev_hash: RwLock::new(None),
        }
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

        AegisEnvelope {
            frame_seq: seq,
            sha256,
            timestamp,
            prev_hash,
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

    #[test]
    fn test_aegis_emitter_hash_chain() {
        let emitter = AegisEmitter::new("test-workcell");

        let frame1 = CapturedFrame {
            seq: 0,
            width: 100,
            height: 100,
            rgba_data: vec![0u8; 100 * 100 * 4],
            window_rects: vec![],
            timestamp: String::new(),
            aegis_envelope: AegisEnvelope {
                frame_seq: 0,
                sha256: String::new(),
                timestamp: String::new(),
                prev_hash: None,
            },
        };

        let env1 = emitter.wrap_frame(&frame1);
        assert_eq!(env1.frame_seq, 0);
        assert!(env1.prev_hash.is_none());
        assert!(!env1.sha256.is_empty());

        let frame2 = CapturedFrame {
            seq: 1,
            width: 100,
            height: 100,
            rgba_data: vec![1u8; 100 * 100 * 4], // Different data
            window_rects: vec![],
            timestamp: String::new(),
            aegis_envelope: AegisEnvelope {
                frame_seq: 0,
                sha256: String::new(),
                timestamp: String::new(),
                prev_hash: None,
            },
        };

        let env2 = emitter.wrap_frame(&frame2);
        assert_eq!(env2.frame_seq, 1);
        assert_eq!(env2.prev_hash, Some(env1.sha256.clone()));
        assert_ne!(env2.sha256, env1.sha256); // Different data = different hash
    }
}

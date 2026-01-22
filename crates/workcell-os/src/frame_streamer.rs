// crates/workcell-os/src/frame_streamer.rs
use crate::aegis_emitter::AegisEmitter;
use crate::config::WorkcellOSConfig;
use crate::protocol::{ActivityLevel, CapturedFrame};
use anyhow::Result;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::io::AsyncWriteExt;
use tokio::sync::mpsc;

/// Streams frames over vsock/Unix socket to Origin
pub struct FrameStreamer {
    config: Arc<WorkcellOSConfig>,
    frame_rx: mpsc::Receiver<CapturedFrame>,
    aegis: Arc<AegisEmitter>,
    activity_level: ActivityLevel,
    last_activity: Instant,
}

impl FrameStreamer {
    pub fn new(
        config: Arc<WorkcellOSConfig>,
        frame_rx: mpsc::Receiver<CapturedFrame>,
        aegis: Arc<AegisEmitter>,
    ) -> Self {
        Self {
            config,
            frame_rx,
            aegis,
            activity_level: ActivityLevel::Idle,
            last_activity: Instant::now(),
        }
    }

    /// Update activity level based on time since last input
    fn update_activity_level(&mut self) {
        let elapsed = self.last_activity.elapsed();

        self.activity_level = if elapsed < Duration::from_secs(2) {
            ActivityLevel::Active
        } else if elapsed < Duration::from_secs(10) {
            ActivityLevel::Light
        } else {
            ActivityLevel::Idle
        };
    }

    /// Signal that user activity occurred
    pub fn mark_active(&mut self) {
        self.last_activity = Instant::now();
        self.activity_level = ActivityLevel::Active;
    }

    /// Serialize frame for transmission
    fn serialize_frame(frame: &CapturedFrame) -> Result<Vec<u8>> {
        // Frame wire format:
        // [8 bytes: seq (u64 LE)]
        // [4 bytes: width (u32 LE)]
        // [4 bytes: height (u32 LE)]
        // [4 bytes: envelope_len (u32 LE)]
        // [envelope_len bytes: JSON envelope]
        // [4 bytes: rects_len (u32 LE)]
        // [rects_len bytes: JSON window_rects]
        // [remaining: raw RGBA data]

        let envelope_json = serde_json::to_vec(&frame.aegis_envelope)?;
        let rects_json = serde_json::to_vec(&frame.window_rects)?;

        let total_size = 8 + 4 + 4 + 4 + envelope_json.len() + 4 + rects_json.len() + frame.rgba_data.len();
        let mut buf = Vec::with_capacity(total_size);

        buf.extend_from_slice(&frame.seq.to_le_bytes());
        buf.extend_from_slice(&frame.width.to_le_bytes());
        buf.extend_from_slice(&frame.height.to_le_bytes());
        buf.extend_from_slice(&(envelope_json.len() as u32).to_le_bytes());
        buf.extend_from_slice(&envelope_json);
        buf.extend_from_slice(&(rects_json.len() as u32).to_le_bytes());
        buf.extend_from_slice(&rects_json);
        buf.extend_from_slice(&frame.rgba_data);

        Ok(buf)
    }

    /// Run the frame streaming loop
    pub async fn run(mut self) -> Result<()> {
        tracing::info!("FrameStreamer starting");

        // For now, just log frames we would send
        // In production, this would:
        // 1. Connect to vsock (Linux) or Unix socket (macOS)
        // 2. Stream serialized frames at adaptive rate

        while let Some(mut frame) = self.frame_rx.recv().await {
            self.update_activity_level();

            // Wrap frame with Aegis envelope
            frame.aegis_envelope = self.aegis.wrap_frame(&frame);

            let serialized = Self::serialize_frame(&frame)?;
            tracing::debug!(
                seq = frame.seq,
                size = serialized.len(),
                activity = ?self.activity_level,
                "Would send frame"
            );

            // Sleep based on activity level
            let interval = Duration::from_millis(self.activity_level.frame_interval_ms());
            tokio::time::sleep(interval).await;
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::AegisEnvelope;

    #[test]
    fn test_frame_serialization() {
        let frame = CapturedFrame {
            seq: 42,
            width: 100,
            height: 100,
            rgba_data: vec![0xFFu8; 100 * 100 * 4],
            window_rects: vec![],
            timestamp: "2026-01-21T00:00:00Z".to_string(),
            aegis_envelope: AegisEnvelope {
                frame_seq: 42,
                sha256: "abc123".to_string(),
                timestamp: "2026-01-21T00:00:00Z".to_string(),
                prev_hash: None,
            },
        };

        let serialized = FrameStreamer::serialize_frame(&frame).unwrap();

        // Verify header
        let seq = u64::from_le_bytes(serialized[0..8].try_into().unwrap());
        let width = u32::from_le_bytes(serialized[8..12].try_into().unwrap());
        let height = u32::from_le_bytes(serialized[12..16].try_into().unwrap());

        assert_eq!(seq, 42);
        assert_eq!(width, 100);
        assert_eq!(height, 100);
    }

    #[test]
    fn test_activity_level_intervals() {
        assert_eq!(ActivityLevel::Active.frame_interval_ms(), 33);
        assert_eq!(ActivityLevel::Light.frame_interval_ms(), 66);
        assert_eq!(ActivityLevel::Idle.frame_interval_ms(), 200);
    }
}

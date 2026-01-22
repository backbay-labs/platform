// crates/workcell-os/src/frame_streamer.rs
use crate::aegis_emitter::AegisEmitter;
use crate::config::WorkcellOSConfig;
use crate::protocol::{ActivityLevel, CapturedFrame};
use crate::socket::{BoxedTransport, TransportConfig};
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
    transport: Option<BoxedTransport>,
    /// Track pending writes to detect backpressure
    pending_bytes: usize,
    /// Max bytes to buffer before dropping frames
    max_pending_bytes: usize,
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
            transport: None,
            pending_bytes: 0,
            // Allow up to ~30 MB of pending data (roughly 3-4 1080p frames)
            max_pending_bytes: 30 * 1024 * 1024,
        }
    }

    /// Create with an existing transport (for testing or custom setup)
    pub fn with_transport(
        config: Arc<WorkcellOSConfig>,
        frame_rx: mpsc::Receiver<CapturedFrame>,
        aegis: Arc<AegisEmitter>,
        transport: BoxedTransport,
    ) -> Self {
        Self {
            config,
            frame_rx,
            aegis,
            activity_level: ActivityLevel::Idle,
            last_activity: Instant::now(),
            transport: Some(transport),
            pending_bytes: 0,
            max_pending_bytes: 30 * 1024 * 1024,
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
    ///
    /// Wire format:
    /// ```text
    /// [4 bytes: total_len (u32 LE)] - length of everything after this field
    /// [8 bytes: seq (u64 LE)]
    /// [4 bytes: width (u32 LE)]
    /// [4 bytes: height (u32 LE)]
    /// [4 bytes: envelope_len (u32 LE)]
    /// [envelope_len bytes: JSON envelope]
    /// [4 bytes: rects_len (u32 LE)]
    /// [rects_len bytes: JSON window_rects]
    /// [remaining: raw RGBA data]
    /// ```
    fn serialize_frame(frame: &CapturedFrame) -> Result<Vec<u8>> {
        let envelope_json = serde_json::to_vec(&frame.aegis_envelope)?;
        let rects_json = serde_json::to_vec(&frame.window_rects)?;

        // Calculate total payload size (everything after total_len field)
        let payload_size = 8 + 4 + 4 + 4 + envelope_json.len() + 4 + rects_json.len() + frame.rgba_data.len();
        let total_size = 4 + payload_size; // Include total_len field itself

        let mut buf = Vec::with_capacity(total_size);

        // Total length (excluding this 4-byte field)
        buf.extend_from_slice(&(payload_size as u32).to_le_bytes());
        // Header fields
        buf.extend_from_slice(&frame.seq.to_le_bytes());
        buf.extend_from_slice(&frame.width.to_le_bytes());
        buf.extend_from_slice(&frame.height.to_le_bytes());
        // Envelope
        buf.extend_from_slice(&(envelope_json.len() as u32).to_le_bytes());
        buf.extend_from_slice(&envelope_json);
        // Window rects
        buf.extend_from_slice(&(rects_json.len() as u32).to_le_bytes());
        buf.extend_from_slice(&rects_json);
        // Pixel data
        buf.extend_from_slice(&frame.rgba_data);

        Ok(buf)
    }

    /// Send a frame over the transport, handling backpressure
    async fn send_frame(&mut self, frame: &CapturedFrame) -> Result<bool> {
        let Some(ref mut transport) = self.transport else {
            tracing::debug!(seq = frame.seq, "No transport, frame dropped");
            return Ok(false);
        };

        let serialized = Self::serialize_frame(frame)?;
        let frame_size = serialized.len();

        // Check for backpressure - drop frame if too much pending
        if self.pending_bytes + frame_size > self.max_pending_bytes {
            tracing::warn!(
                seq = frame.seq,
                pending = self.pending_bytes,
                frame_size,
                "Backpressure: dropping frame"
            );
            return Ok(false);
        }

        // Attempt to write with a timeout to detect slow consumers
        match tokio::time::timeout(
            Duration::from_millis(100),
            transport.write_all(&serialized),
        )
        .await
        {
            Ok(Ok(())) => {
                tracing::trace!(seq = frame.seq, size = frame_size, "Frame sent");
                Ok(true)
            }
            Ok(Err(e)) => {
                // Write error - likely disconnection
                tracing::error!(seq = frame.seq, error = ?e, "Failed to write frame");
                Err(e.into())
            }
            Err(_) => {
                // Timeout - connection is slow, track backpressure
                self.pending_bytes += frame_size;
                tracing::warn!(
                    seq = frame.seq,
                    pending = self.pending_bytes,
                    "Write timeout, connection slow"
                );
                Ok(false)
            }
        }
    }

    /// Run the frame streaming loop
    pub async fn run(mut self) -> Result<()> {
        tracing::info!("FrameStreamer starting");

        // If no transport was provided, wait for a connection
        if self.transport.is_none() {
            let transport_config = TransportConfig::frames(
                &self.config.workcell_id,
                self.config.vsock_cid,
            );

            tracing::info!(
                workcell_id = %self.config.workcell_id,
                port = transport_config.port,
                "Waiting for frame stream connection"
            );

            match crate::socket::listen_transport(&transport_config).await {
                Ok(transport) => {
                    tracing::info!(
                        transport_type = transport.transport_type(),
                        "Frame stream connected"
                    );
                    self.transport = Some(transport);
                }
                Err(e) => {
                    tracing::error!(error = ?e, "Failed to establish frame transport");
                    return Err(e);
                }
            }
        }

        // Main streaming loop
        while let Some(mut frame) = self.frame_rx.recv().await {
            self.update_activity_level();

            // Wrap frame with Aegis envelope
            frame.aegis_envelope = self.aegis.wrap_frame(&frame);

            match self.send_frame(&frame).await {
                Ok(sent) => {
                    if sent {
                        tracing::debug!(
                            seq = frame.seq,
                            activity = ?self.activity_level,
                            "Frame streamed"
                        );
                    }
                }
                Err(e) => {
                    tracing::error!(error = ?e, "Transport error, attempting reconnection");
                    // Clear transport to trigger reconnection on next frame
                    self.transport = None;

                    // Wait a bit before accepting more frames
                    tokio::time::sleep(Duration::from_secs(1)).await;

                    // Try to reconnect
                    let transport_config = TransportConfig::frames(
                        &self.config.workcell_id,
                        self.config.vsock_cid,
                    );

                    if let Ok(transport) = crate::socket::listen_transport(&transport_config).await {
                        tracing::info!("Reconnected frame transport");
                        self.transport = Some(transport);
                    }
                }
            }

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
                signature: String::new(),
                public_key: String::new(),
            },
        };

        let serialized = FrameStreamer::serialize_frame(&frame).unwrap();

        // Verify we can read the length prefix
        let total_len = u32::from_le_bytes(serialized[0..4].try_into().unwrap()) as usize;
        assert_eq!(serialized.len(), 4 + total_len);

        // Verify header
        let seq = u64::from_le_bytes(serialized[4..12].try_into().unwrap());
        let width = u32::from_le_bytes(serialized[12..16].try_into().unwrap());
        let height = u32::from_le_bytes(serialized[16..20].try_into().unwrap());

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

    #[test]
    fn test_frame_wire_format_parsing() {
        // Test that we can fully parse the wire format
        let frame = CapturedFrame {
            seq: 123,
            width: 64,
            height: 48,
            rgba_data: vec![0xABu8; 64 * 48 * 4],
            window_rects: vec![],
            timestamp: "2026-01-22T00:00:00Z".to_string(),
            aegis_envelope: AegisEnvelope {
                frame_seq: 123,
                sha256: "deadbeef".to_string(),
                timestamp: "2026-01-22T00:00:00Z".to_string(),
                prev_hash: Some("cafebabe".to_string()),
                signature: String::new(),
                public_key: String::new(),
            },
        };

        let serialized = FrameStreamer::serialize_frame(&frame).unwrap();
        let mut cursor = 0;

        // Read total_len (validate it exists)
        let _total_len = u32::from_le_bytes(serialized[cursor..cursor + 4].try_into().unwrap()) as usize;
        cursor += 4;

        // Read seq
        let seq = u64::from_le_bytes(serialized[cursor..cursor + 8].try_into().unwrap());
        cursor += 8;
        assert_eq!(seq, 123);

        // Read width/height
        let width = u32::from_le_bytes(serialized[cursor..cursor + 4].try_into().unwrap());
        cursor += 4;
        let height = u32::from_le_bytes(serialized[cursor..cursor + 4].try_into().unwrap());
        cursor += 4;
        assert_eq!(width, 64);
        assert_eq!(height, 48);

        // Read envelope
        let envelope_len = u32::from_le_bytes(serialized[cursor..cursor + 4].try_into().unwrap()) as usize;
        cursor += 4;
        let envelope: AegisEnvelope = serde_json::from_slice(&serialized[cursor..cursor + envelope_len]).unwrap();
        cursor += envelope_len;
        assert_eq!(envelope.frame_seq, 123);
        assert_eq!(envelope.sha256, "deadbeef");

        // Read rects
        let rects_len = u32::from_le_bytes(serialized[cursor..cursor + 4].try_into().unwrap()) as usize;
        cursor += 4;
        cursor += rects_len;

        // Remaining is RGBA data
        let rgba_data = &serialized[cursor..];
        assert_eq!(rgba_data.len(), 64 * 48 * 4);
        assert!(rgba_data.iter().all(|&b| b == 0xAB));
    }
}

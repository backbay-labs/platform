// crates/workcell-os/src/input_receiver.rs
use crate::config::WorkcellOSConfig;
use crate::protocol::InputEvent;
use crate::socket::{BoxedTransport, TransportConfig};
use anyhow::{Context, Result};
use std::sync::Arc;
use std::time::Duration;
use tokio::io::AsyncReadExt;
use tokio::sync::mpsc;

/// Receives input events from Origin and forwards to renderer
pub struct InputReceiver {
    config: Arc<WorkcellOSConfig>,
    input_tx: mpsc::Sender<InputEvent>,
    activity_tx: mpsc::Sender<()>,
    transport: Option<BoxedTransport>,
}

impl InputReceiver {
    pub fn new(
        config: Arc<WorkcellOSConfig>,
        input_tx: mpsc::Sender<InputEvent>,
        activity_tx: mpsc::Sender<()>,
    ) -> Self {
        Self {
            config,
            input_tx,
            activity_tx,
            transport: None,
        }
    }

    /// Create with an existing transport (for testing or custom setup)
    pub fn with_transport(
        config: Arc<WorkcellOSConfig>,
        input_tx: mpsc::Sender<InputEvent>,
        activity_tx: mpsc::Sender<()>,
        transport: BoxedTransport,
    ) -> Self {
        Self {
            config,
            input_tx,
            activity_tx,
            transport: Some(transport),
        }
    }

    /// Read a length-prefixed message from the transport.
    ///
    /// Wire format:
    /// ```text
    /// [4 bytes: len (u32 LE)]
    /// [len bytes: JSON payload]
    /// ```
    async fn read_message(transport: &mut BoxedTransport) -> Result<Vec<u8>> {
        // Read length prefix
        let mut len_buf = [0u8; 4];
        transport
            .read_exact(&mut len_buf)
            .await
            .context("Failed to read message length")?;

        let len = u32::from_le_bytes(len_buf) as usize;

        // Sanity check length (max 1MB for input events)
        if len > 1024 * 1024 {
            anyhow::bail!("Input message too large: {} bytes", len);
        }

        // Read payload
        let mut payload = vec![0u8; len];
        transport
            .read_exact(&mut payload)
            .await
            .context("Failed to read message payload")?;

        Ok(payload)
    }

    /// Deserialize input event from JSON payload
    fn deserialize_input(data: &[u8]) -> Result<InputEvent> {
        let event: InputEvent = serde_json::from_slice(data)
            .context("Failed to deserialize input event")?;
        Ok(event)
    }

    /// Handle a received input event
    async fn handle_input(&self, event: InputEvent) -> Result<()> {
        // Signal activity (for frame rate adjustment)
        let _ = self.activity_tx.send(()).await;

        // Forward to renderer
        self.input_tx
            .send(event)
            .await
            .context("Failed to forward input event to renderer")?;

        Ok(())
    }

    /// Run the input receiving loop
    pub async fn run(mut self) -> Result<()> {
        tracing::info!("InputReceiver starting");

        // If no transport was provided, wait for a connection
        if self.transport.is_none() {
            let transport_config = TransportConfig::input(
                &self.config.workcell_id,
                self.config.vsock_cid,
            );

            tracing::info!(
                workcell_id = %self.config.workcell_id,
                port = transport_config.port,
                "Waiting for input connection"
            );

            match crate::socket::listen_transport(&transport_config).await {
                Ok(transport) => {
                    tracing::info!(
                        transport_type = transport.transport_type(),
                        "Input connection established"
                    );
                    self.transport = Some(transport);
                }
                Err(e) => {
                    tracing::error!(error = ?e, "Failed to establish input transport");
                    return Err(e);
                }
            }
        }

        // Main receiving loop
        loop {
            let Some(ref mut transport) = self.transport else {
                // No transport, wait for reconnection
                tokio::time::sleep(Duration::from_secs(1)).await;

                let transport_config = TransportConfig::input(
                    &self.config.workcell_id,
                    self.config.vsock_cid,
                );

                if let Ok(new_transport) = crate::socket::listen_transport(&transport_config).await {
                    tracing::info!("Input transport reconnected");
                    self.transport = Some(new_transport);
                }
                continue;
            };

            // Read next message with timeout for graceful shutdown checking
            match tokio::time::timeout(Duration::from_secs(5), Self::read_message(transport)).await {
                Ok(Ok(payload)) => {
                    match Self::deserialize_input(&payload) {
                        Ok(event) => {
                            tracing::debug!(?event, "Received input event");
                            if let Err(e) = self.handle_input(event).await {
                                tracing::error!(error = ?e, "Failed to handle input event");
                            }
                        }
                        Err(e) => {
                            tracing::warn!(error = ?e, "Invalid input event received");
                        }
                    }
                }
                Ok(Err(e)) => {
                    // Read error - likely disconnection
                    if e.to_string().contains("EOF") || e.to_string().contains("end of file") {
                        tracing::info!("Input connection closed by peer");
                    } else {
                        tracing::error!(error = ?e, "Input read error");
                    }

                    // Clear transport to trigger reconnection
                    self.transport = None;
                    tracing::info!("Waiting for input reconnection...");
                }
                Err(_) => {
                    // Timeout - just continue, this allows checking for shutdown
                    tracing::trace!("Input read timeout (normal)");
                }
            }
        }
    }
}

/// Serialize an input event for transmission (used by Origin side)
pub fn serialize_input(event: &InputEvent) -> Result<Vec<u8>> {
    let json = serde_json::to_vec(event)?;
    let mut data = Vec::with_capacity(4 + json.len());
    data.extend_from_slice(&(json.len() as u32).to_le_bytes());
    data.extend_from_slice(&json);
    Ok(data)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::Modifiers;

    #[test]
    fn test_input_serialization_roundtrip() {
        let event = InputEvent::KeyDown {
            key: "a".to_string(),
            code: "KeyA".to_string(),
            modifiers: Modifiers::default(),
            window_id: Some("win-1".to_string()),
        };

        let serialized = serialize_input(&event).unwrap();

        // Verify length prefix
        let len = u32::from_le_bytes(serialized[0..4].try_into().unwrap()) as usize;
        assert_eq!(len, serialized.len() - 4);

        // Deserialize
        let deserialized = InputReceiver::deserialize_input(&serialized[4..]).unwrap();

        match deserialized {
            InputEvent::KeyDown { key, code, modifiers, window_id } => {
                assert_eq!(key, "a");
                assert_eq!(code, "KeyA");
                assert_eq!(window_id, Some("win-1".to_string()));
                assert!(!modifiers.shift);
            }
            _ => panic!("Wrong event type"),
        }
    }

    #[test]
    fn test_mouse_event_serialization() {
        let event = InputEvent::MouseMove {
            x: 100,
            y: 200,
            window_id: Some("editor-1".to_string()),
        };

        let serialized = serialize_input(&event).unwrap();
        let deserialized = InputReceiver::deserialize_input(&serialized[4..]).unwrap();

        match deserialized {
            InputEvent::MouseMove { x, y, window_id } => {
                assert_eq!(x, 100);
                assert_eq!(y, 200);
                assert_eq!(window_id, Some("editor-1".to_string()));
            }
            _ => panic!("Wrong event type"),
        }
    }

    #[test]
    fn test_scroll_event_serialization() {
        let event = InputEvent::Scroll {
            x: 50,
            y: 75,
            delta_x: 0.0,
            delta_y: -120.5,
            window_id: None,
        };

        let serialized = serialize_input(&event).unwrap();
        let deserialized = InputReceiver::deserialize_input(&serialized[4..]).unwrap();

        match deserialized {
            InputEvent::Scroll { x, y, delta_x, delta_y, window_id } => {
                assert_eq!(x, 50);
                assert_eq!(y, 75);
                assert_eq!(delta_x, 0.0);
                assert_eq!(delta_y, -120.5);
                assert!(window_id.is_none());
            }
            _ => panic!("Wrong event type"),
        }
    }

    #[test]
    fn test_key_event_with_modifiers() {
        let event = InputEvent::KeyDown {
            key: "s".to_string(),
            code: "KeyS".to_string(),
            modifiers: Modifiers {
                shift: false,
                ctrl: true,
                alt: false,
                meta: true,
            },
            window_id: Some("editor-main".to_string()),
        };

        let serialized = serialize_input(&event).unwrap();
        let deserialized = InputReceiver::deserialize_input(&serialized[4..]).unwrap();

        match deserialized {
            InputEvent::KeyDown { modifiers, .. } => {
                assert!(modifiers.ctrl);
                assert!(modifiers.meta);
                assert!(!modifiers.shift);
                assert!(!modifiers.alt);
            }
            _ => panic!("Wrong event type"),
        }
    }
}

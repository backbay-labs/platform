// crates/workcell-os/src/input_receiver.rs
use crate::config::WorkcellOSConfig;
use crate::protocol::InputEvent;
use anyhow::Result;
use std::sync::Arc;
use tokio::io::AsyncReadExt;
use tokio::sync::mpsc;

/// Receives input events from Origin and forwards to renderer
pub struct InputReceiver {
    config: Arc<WorkcellOSConfig>,
    input_tx: mpsc::Sender<InputEvent>,
    activity_tx: mpsc::Sender<()>,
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
        }
    }

    /// Deserialize input event from wire format
    fn deserialize_input(data: &[u8]) -> Result<InputEvent> {
        // Wire format: length-prefixed JSON
        // [4 bytes: len (u32 LE)]
        // [len bytes: JSON]
        if data.len() < 4 {
            anyhow::bail!("Input data too short");
        }

        let len = u32::from_le_bytes(data[0..4].try_into()?) as usize;
        if data.len() < 4 + len {
            anyhow::bail!("Input data truncated");
        }

        let event: InputEvent = serde_json::from_slice(&data[4..4 + len])?;
        Ok(event)
    }

    /// Run the input receiving loop
    pub async fn run(self) -> Result<()> {
        tracing::info!("InputReceiver starting");

        // For now, this is a stub
        // In production, this would:
        // 1. Listen on vsock port 5011 (Linux) or Unix socket (macOS)
        // 2. Deserialize input events
        // 3. Forward to renderer via input_tx
        // 4. Signal activity via activity_tx

        // Keep running until shutdown
        loop {
            tokio::time::sleep(tokio::time::Duration::from_secs(1)).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::Modifiers;

    #[test]
    fn test_input_deserialization() {
        let event = InputEvent::KeyDown {
            key: "a".to_string(),
            code: "KeyA".to_string(),
            modifiers: Modifiers::default(),
            window_id: Some("win-1".to_string()),
        };

        let json = serde_json::to_vec(&event).unwrap();
        let mut data = Vec::new();
        data.extend_from_slice(&(json.len() as u32).to_le_bytes());
        data.extend_from_slice(&json);

        let deserialized = InputReceiver::deserialize_input(&data).unwrap();

        match deserialized {
            InputEvent::KeyDown { key, code, .. } => {
                assert_eq!(key, "a");
                assert_eq!(code, "KeyA");
            }
            _ => panic!("Wrong event type"),
        }
    }
}

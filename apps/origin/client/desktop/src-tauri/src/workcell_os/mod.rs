// apps/origin/client/desktop/src-tauri/src/workcell_os/mod.rs
pub mod commands;
pub mod protocol;
pub mod types;

use std::collections::HashMap;
use tokio::sync::RwLock;

pub use commands::*;
pub use types::*;

/// Global state for workcell OS connections
pub struct WorkcellOSState {
    connections: RwLock<HashMap<String, WorkcellConnection>>,
}

struct WorkcellConnection {
    workcell_id: String,
    config_path: String,
    frame_count: u64,
    // In production: actual socket handles
}

impl WorkcellOSState {
    pub fn new() -> Self {
        Self {
            connections: RwLock::new(HashMap::new()),
        }
    }

    pub async fn connect(&self, workcell_id: &str, config_path: &str) -> anyhow::Result<()> {
        let mut connections = self.connections.write().await;

        if connections.contains_key(workcell_id) {
            return Ok(()); // Already connected
        }

        // TODO: Actually spawn workcell-os and connect
        let conn = WorkcellConnection {
            workcell_id: workcell_id.to_string(),
            config_path: config_path.to_string(),
            frame_count: 0,
        };

        connections.insert(workcell_id.to_string(), conn);
        tracing::info!(workcell_id, "Connected to workcell OS");

        Ok(())
    }

    pub async fn disconnect(&self, workcell_id: &str) -> anyhow::Result<()> {
        let mut connections = self.connections.write().await;
        connections.remove(workcell_id);
        tracing::info!(workcell_id, "Disconnected from workcell OS");
        Ok(())
    }

    pub async fn get_state(&self, workcell_id: &str) -> Option<WorkcellConnectionState> {
        let connections = self.connections.read().await;
        connections.get(workcell_id).map(|conn| WorkcellConnectionState {
            workcell_id: conn.workcell_id.clone(),
            connected: true,
            frame_count: conn.frame_count,
            last_frame_time: None,
        })
    }

    pub async fn send_input(&self, workcell_id: &str, event: InputEvent) -> anyhow::Result<()> {
        let connections = self.connections.read().await;
        if !connections.contains_key(workcell_id) {
            anyhow::bail!("Not connected to workcell {}", workcell_id);
        }

        // TODO: Actually send via socket
        tracing::debug!(workcell_id, ?event, "Would send input event");
        Ok(())
    }

    pub async fn send_chat(&self, workcell_id: &str, message: ChatMessage) -> anyhow::Result<()> {
        let connections = self.connections.read().await;
        if !connections.contains_key(workcell_id) {
            anyhow::bail!("Not connected to workcell {}", workcell_id);
        }

        // TODO: Actually send via socket
        tracing::debug!(workcell_id, ?message, "Would send chat message");
        Ok(())
    }
}

impl Default for WorkcellOSState {
    fn default() -> Self {
        Self::new()
    }
}

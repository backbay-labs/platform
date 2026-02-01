//! Aegis integration for Origin Desktop
//!
//! Provides:
//! 1. Transparency log (local checkpointer + witness) for fact publishing/verification
//! 2. aegis-shell integration for sandboxing AI agents
//! 3. Permission management for security features
//!
//! Architecture:
//! - Transparency Log: Embedded checkpointer + witness for offline operation
//! - Shell Manager: Spawns/manages aegis-shell processes for agent sandboxing
//! - Permissions: Tracks user-granted permission levels (Basic/Network/Full)
//! - Remote Sync: Optional sync to cluster AegisNet proofs API

pub mod config;
pub mod local;
pub mod permissions;
pub mod shell;
pub mod types;
pub mod verifier;

use std::sync::Arc;
use tokio::sync::{mpsc, RwLock};

pub use config::{AegisConfig, AegisMode};
pub use local::LocalAegisService;
pub use permissions::{PermissionGrants, PermissionLevel, PermissionStatus};
pub use shell::{ExecutionMode, ProxyLevel, ShellEvent, ShellInfo, ShellManager, ShellRunConfig, ShellRunStatus};
pub use types::*;
pub use verifier::verify_inclusion_proof;

/// Managed state for Aegis in Tauri
pub struct AegisState {
    /// Configuration (persisted)
    pub config: Arc<RwLock<AegisConfig>>,
    /// Permission grants (persisted)
    pub permissions: Arc<RwLock<PermissionGrants>>,
    /// Local transparency log service (if running)
    pub local_service: Arc<RwLock<Option<LocalAegisService>>>,
    /// Shell manager for aegis-shell processes
    pub shell_manager: Arc<RwLock<Option<ShellManager>>>,
    /// Event receiver for shell events (held by app for processing)
    pub shell_event_rx: Arc<RwLock<Option<mpsc::Receiver<ShellEvent>>>>,
    /// Whether the event processor is running
    event_processor_started: std::sync::atomic::AtomicBool,
}

impl AegisState {
    pub fn new(config: AegisConfig) -> Self {
        let permissions = PermissionGrants::load();

        Self {
            config: Arc::new(RwLock::new(config)),
            permissions: Arc::new(RwLock::new(permissions)),
            local_service: Arc::new(RwLock::new(None)),
            shell_manager: Arc::new(RwLock::new(None)),
            shell_event_rx: Arc::new(RwLock::new(None)),
            event_processor_started: std::sync::atomic::AtomicBool::new(false),
        }
    }

    /// Initialize the shell manager based on current permissions
    pub async fn init_shell_manager(&self) -> anyhow::Result<()> {
        let permissions = self.permissions.read().await;
        let flags = permissions.flags();
        drop(permissions);

        match ShellManager::new(flags) {
            Ok((manager, event_rx)) => {
                *self.shell_manager.write().await = Some(manager);
                *self.shell_event_rx.write().await = Some(event_rx);
                Ok(())
            }
            Err(e) => {
                tracing::warn!("Failed to initialize shell manager: {}", e);
                // Not a fatal error - shell features just won't be available
                Ok(())
            }
        }
    }

    /// Update permissions and reinitialize shell manager
    pub async fn update_permissions(&self, level: PermissionLevel) -> anyhow::Result<()> {
        let mut permissions = self.permissions.write().await;
        permissions.grant(level)?;
        let flags = permissions.flags();
        drop(permissions);

        // Update shell manager with new permissions
        if let Some(ref mut manager) = *self.shell_manager.write().await {
            manager.update_permissions(flags);
        }

        Ok(())
    }

    /// Start background event processor that publishes shell events to transparency log
    /// Only starts if not already running.
    pub fn start_event_processor(self: &Arc<Self>) {
        // Check if already started (using compare_exchange for atomicity)
        if self.event_processor_started.compare_exchange(
            false,
            true,
            std::sync::atomic::Ordering::SeqCst,
            std::sync::atomic::Ordering::SeqCst,
        ).is_err() {
            return; // Already started
        }

        let state = Arc::clone(self);

        tokio::spawn(async move {
            loop {
                // Take the receiver temporarily
                let mut rx_guard = state.shell_event_rx.write().await;
                let event = if let Some(ref mut rx) = *rx_guard {
                    rx.recv().await
                } else {
                    drop(rx_guard);
                    tokio::time::sleep(tokio::time::Duration::from_secs(1)).await;
                    continue;
                };
                drop(rx_guard);

                // Process the event
                if let Some(event) = event {
                    // Publish to transparency log if running
                    let local_service = state.local_service.read().await;
                    if let Some(ref service) = *local_service {
                        let fact = serde_json::json!({
                            "schema": "aegis.fact.shell_event.v1",
                            "event_type": event.event_type,
                            "run_id": event.run_id,
                            "timestamp": event.timestamp,
                            "data": event.data,
                        });
                        if let Err(e) = service.publish(fact).await {
                            tracing::warn!("Failed to publish shell event to transparency log: {}", e);
                        }
                    }
                }
            }
        });
    }
}

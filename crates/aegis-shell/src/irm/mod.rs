//! Inline Reference Monitors (IRM)
//!
//! IRMs are intended to intercept host calls from sandboxed modules and enforce policy at runtime.
//!
//! Note: `aegis-shell` can execute `.wasm` modules directly using Wasmtime + WASI, which provides a
//! capability-style sandbox (explicit preopens for filesystem; no ambient networking by default).
//! However, IRM evaluation is still primarily *preflight + telemetry* today: the router is not yet
//! wired into Wasmtime host-call interception for per-operation runtime enforcement/monitoring. For
//! non-Wasm commands (subprocess execution), the IRM cannot observe filesystem or network activity
//! at runtime and should be treated as best-effort.
//!
//! # Architecture
//!
//! ```text
//! ┌─────────────────────────────────────────────────────────────┐
//! │  Sandboxed Module (planned: Wasm Component Model)           │
//! └──────────────────────────┬──────────────────────────────────┘
//!                            │ host call
//!                            ▼
//! ┌─────────────────────────────────────────────────────────────┐
//! │  IRM Router                                                 │
//! │  - Dispatches to specialized monitors                       │
//! │  - Aggregates decisions                                     │
//! │  - Emits telemetry                                          │
//! └──────────────────────────┬──────────────────────────────────┘
//!                            │
//!         ┌──────────────────┼──────────────────┐
//!         │                  │                  │
//!         ▼                  ▼                  ▼
//! ┌───────────────┐  ┌───────────────┐  ┌───────────────┐
//! │ Filesystem    │  │ Network       │  │ Execution     │
//! │ Monitor       │  │ Monitor       │  │ Monitor       │
//! └───────────────┘  └───────────────┘  └───────────────┘
//! ```
//!
//! # Event Types
//!
//! Each monitor produces events that are recorded to the ledger:
//!
//! - `ModuleStart`: Wasm module loaded
//! - `HostCall`: Generic host function invoked
//! - `FsRead`: Filesystem read operation
//! - `FsWrite`: Filesystem write operation
//! - `NetConnect`: Network connection attempt
//! - `ArtifactEmit`: Artifact produced
//! - `PolicyViolation`: Policy rule violated
//! - `ModuleExit`: Module terminated

mod fs;
mod net;
mod exec;

use std::sync::Arc;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::config::Policy;

pub use fs::FilesystemMonitor;
pub use net::NetworkMonitor;
pub use exec::ExecutionMonitor;

/// Event types emitted by IRMs
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EventType {
    /// Module loaded
    ModuleStart,
    /// Generic host call
    HostCall,
    /// Filesystem read
    FsRead,
    /// Filesystem write
    FsWrite,
    /// Network connection
    NetConnect,
    /// DNS resolution
    DnsResolve,
    /// Command execution
    CommandExec,
    /// Artifact produced
    ArtifactEmit,
    /// Policy violation
    PolicyViolation,
    /// Module exit
    ModuleExit,
}

/// Policy decision from a monitor
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "decision", rename_all = "lowercase")]
pub enum PolicyDecision {
    /// Allow the operation
    Allow,
    /// Deny the operation
    Deny {
        reason: String,
        guard: String,
    },
    /// Allow with warning
    Warn {
        message: String,
    },
}

/// Event recorded by an IRM
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IrmEvent {
    /// Unique event ID
    pub event_id: String,
    /// Event type
    pub event_type: EventType,
    /// Timestamp
    pub timestamp: DateTime<Utc>,
    /// Run ID
    pub run_id: String,
    /// Event-specific data
    pub data: serde_json::Value,
    /// Policy decision
    pub decision: PolicyDecision,
}

/// Inline Reference Monitor trait
#[async_trait]
pub trait Monitor: Send + Sync {
    /// Monitor name
    fn name(&self) -> &str;

    /// Check if this monitor handles the given event type
    fn handles(&self, event_type: &EventType) -> bool;

    /// Evaluate a host call against policy
    async fn evaluate(&self, call: &HostCall, policy: &Policy) -> PolicyDecision;
}

/// Host call intercepted by IRM
#[derive(Debug, Clone)]
pub struct HostCall {
    /// Host function name
    pub function: String,
    /// Arguments (serialized)
    pub args: Vec<serde_json::Value>,
    /// Call metadata
    pub metadata: HostCallMetadata,
}

/// Metadata about a host call
#[derive(Debug, Clone, Default)]
pub struct HostCallMetadata {
    /// Source location in module (if available)
    pub source_location: Option<String>,
    /// Call stack depth
    pub stack_depth: usize,
    /// Timestamp
    pub timestamp: DateTime<Utc>,
}

/// IRM router that dispatches to specialized monitors
pub struct IrmRouter {
    monitors: Vec<Arc<dyn Monitor>>,
    policy: Policy,
}

impl IrmRouter {
    /// Create a new IRM router
    pub fn new(policy: Policy) -> Self {
        let monitors: Vec<Arc<dyn Monitor>> = vec![
            Arc::new(FilesystemMonitor::new()),
            Arc::new(NetworkMonitor::new()),
            Arc::new(ExecutionMonitor::new()),
        ];

        Self { monitors, policy }
    }

    /// Evaluate a host call through all applicable monitors
    pub async fn evaluate(&self, call: &HostCall) -> (PolicyDecision, Vec<String>) {
        let mut decisions = Vec::new();
        let mut applied_monitors = Vec::new();

        // Map function to event type
        let event_type = self.function_to_event_type(&call.function);

        for monitor in &self.monitors {
            if monitor.handles(&event_type) {
                let decision = monitor.evaluate(call, &self.policy).await;
                applied_monitors.push(monitor.name().to_string());

                match &decision {
                    PolicyDecision::Deny { .. } => {
                        // Deny takes precedence
                        return (decision, applied_monitors);
                    }
                    PolicyDecision::Warn { .. } => {
                        decisions.push(decision);
                    }
                    PolicyDecision::Allow => {
                        decisions.push(decision);
                    }
                }
            }
        }

        // If any warnings, return the first warning
        for decision in &decisions {
            if matches!(decision, PolicyDecision::Warn { .. }) {
                return (decision.clone(), applied_monitors);
            }
        }

        // All allowed
        (PolicyDecision::Allow, applied_monitors)
    }

    /// Map a host function name to an event type
    fn function_to_event_type(&self, function: &str) -> EventType {
        match function {
            f if f.starts_with("fd_read") || f.starts_with("path_open") => EventType::FsRead,
            f if f.starts_with("fd_write") || f.starts_with("path_create") => EventType::FsWrite,
            f if f.starts_with("sock_") || f.starts_with("connect") => EventType::NetConnect,
            f if f == "command_exec" || f.starts_with("proc_") || f.starts_with("spawn") => EventType::CommandExec,
            _ => EventType::HostCall,
        }
    }

    /// Create an IRM event from a host call evaluation
    pub fn create_event(
        &self,
        call: &HostCall,
        decision: PolicyDecision,
        run_id: &str,
    ) -> IrmEvent {
        let event_type = self.function_to_event_type(&call.function);

        IrmEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event_type,
            timestamp: Utc::now(),
            run_id: run_id.to_string(),
            data: serde_json::json!({
                "function": call.function,
                "args": call.args,
            }),
            decision,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_event_type_serialization() {
        let event_type = EventType::FsRead;
        let json = serde_json::to_string(&event_type).unwrap();
        assert_eq!(json, "\"fs_read\"");
    }

    #[test]
    fn test_policy_decision_serialization() {
        let decision = PolicyDecision::Deny {
            reason: "test".to_string(),
            guard: "test_guard".to_string(),
        };
        let json = serde_json::to_string(&decision).unwrap();
        assert!(json.contains("\"decision\":\"deny\""));
    }

    #[tokio::test]
    async fn test_irm_router() {
        let policy = Policy::default();
        let router = IrmRouter::new(policy);

        let call = HostCall {
            function: "fd_read".to_string(),
            args: vec![serde_json::json!("/etc/passwd")],
            metadata: HostCallMetadata::default(),
        };

        let (decision, monitors) = router.evaluate(&call).await;
        assert!(!monitors.is_empty());
        // Specific decision depends on policy
        let _ = decision;
    }
}

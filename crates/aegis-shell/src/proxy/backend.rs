//! Proxy backend trait and types

use std::path::PathBuf;

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use super::endpoint::ProxyEndpoint;
use super::error::Result;

// Re-export ProxyConfig from aegis-daemon for now
// TODO: When aegis-proxy-core is fully set up, use its types instead
pub use aegis_daemon::config::ProxyConfig;

/// Registration information for a run
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunRegistration {
    /// Unique identifier for the run
    pub run_id: String,
    /// Policy name or identifier to apply
    pub policy: String,
    /// Working directory for the run
    pub workdir: PathBuf,
    /// Command being executed by the agent
    pub agent_command: String,
    /// When the run started
    pub started_at: DateTime<Utc>,
}

impl RunRegistration {
    /// Create a new run registration
    pub fn new(
        run_id: impl Into<String>,
        policy: impl Into<String>,
        workdir: impl Into<PathBuf>,
        agent_command: impl Into<String>,
    ) -> Self {
        Self {
            run_id: run_id.into(),
            policy: policy.into(),
            workdir: workdir.into(),
            agent_command: agent_command.into(),
            started_at: Utc::now(),
        }
    }
}

/// Health status of a proxy backend
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum HealthStatus {
    /// Proxy is healthy and fully operational
    Healthy,
    /// Proxy is running but with degraded functionality
    Degraded {
        /// Reason for degradation
        reason: String,
    },
    /// Proxy is unhealthy and not operational
    Unhealthy {
        /// Reason for being unhealthy
        reason: String,
        /// When the unhealthy state started
        since: DateTime<Utc>,
    },
}

impl HealthStatus {
    /// Check if the status is healthy
    pub fn is_healthy(&self) -> bool {
        matches!(self, HealthStatus::Healthy)
    }

    /// Check if the status allows operation (healthy or degraded)
    pub fn is_operational(&self) -> bool {
        !matches!(self, HealthStatus::Unhealthy { .. })
    }
}

/// A log entry for a connection through the proxy
///
/// This type will be replaced by aegis_proxy_core::ConnectionLogEntry
/// when that crate is fully implemented.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionLogEntry {
    /// Timestamp of the connection
    pub timestamp: DateTime<Utc>,
    /// Run ID that made the connection
    pub run_id: String,
    /// Target host
    pub host: String,
    /// Target port
    pub port: u16,
    /// Whether the connection was allowed
    pub allowed: bool,
    /// Policy rule that matched
    pub matched_rule: Option<String>,
    /// Bytes transferred (if tracked)
    pub bytes_transferred: Option<u64>,
    /// Connection duration in milliseconds
    pub duration_ms: Option<u64>,
}

/// Trait for proxy backends
///
/// Implementations of this trait provide different mechanisms for
/// intercepting and controlling network egress from agent processes.
#[async_trait]
pub trait ProxyBackend: Send + Sync {
    /// Start the proxy with the given configuration
    ///
    /// Returns the endpoint configuration that agents should use.
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint>;

    /// Register a new run with the proxy
    ///
    /// This associates a run ID with a policy so the proxy can
    /// enforce the correct rules for traffic from that run.
    async fn register_run(&self, run: &RunRegistration) -> Result<()>;

    /// Unregister a run from the proxy
    ///
    /// Called when a run completes to clean up any associated state.
    async fn unregister_run(&self, run_id: &str) -> Result<()>;

    /// Get the current health status of the proxy
    async fn health(&self) -> HealthStatus;

    /// Get recent connection log entries
    ///
    /// Returns up to `limit` most recent entries.
    async fn connection_log(&self, limit: usize) -> Result<Vec<ConnectionLogEntry>>;

    /// Shutdown the proxy gracefully
    async fn shutdown(&self) -> Result<()>;

    /// Get the name of this backend
    fn name(&self) -> &'static str;
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_health_status() {
        assert!(HealthStatus::Healthy.is_healthy());
        assert!(HealthStatus::Healthy.is_operational());

        let degraded = HealthStatus::Degraded {
            reason: "test".to_string(),
        };
        assert!(!degraded.is_healthy());
        assert!(degraded.is_operational());

        let unhealthy = HealthStatus::Unhealthy {
            reason: "test".to_string(),
            since: Utc::now(),
        };
        assert!(!unhealthy.is_healthy());
        assert!(!unhealthy.is_operational());
    }

    #[test]
    fn test_run_registration() {
        let reg = RunRegistration::new(
            "run-123",
            "default",
            "/workspace",
            "claude-code --help",
        );
        assert_eq!(reg.run_id, "run-123");
        assert_eq!(reg.policy, "default");
    }
}

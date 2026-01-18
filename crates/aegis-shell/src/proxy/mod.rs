//! Proxy module for Aegis Shell
//!
//! This module provides network egress control for agent processes through
//! a pluggable proxy backend system.
//!
//! # Architecture
//!
//! ```text
//! ┌─────────────────────────────────────────────────────────────┐
//! │  ProxyManager                                               │
//! │  - Manages proxy lifecycle                                  │
//! │  - Routes to appropriate backend                            │
//! └──────────────────────────┬──────────────────────────────────┘
//!                            │
//!                            ▼
//! ┌─────────────────────────────────────────────────────────────┐
//! │  ProxyBackend (trait)                                       │
//! │  - DaemonBackend (delegates to aegis-daemon)                │
//! │  - EmbeddedBackend (in-process, for local mode)             │
//! │  - StubBackend (no-op, for testing)                         │
//! └─────────────────────────────────────────────────────────────┘
//! ```
//!
//! # Usage
//!
//! ```ignore
//! use aegis_shell::proxy::{ProxyManager, ProxyConfig};
//!
//! let manager = ProxyManager::new(backend)?;
//! let endpoint = manager.start(&config).await?;
//!
//! // Register a run
//! manager.register_run(&registration).await?;
//!
//! // Agent uses endpoint.env_vars() for HTTP_PROXY, etc.
//!
//! // Cleanup
//! manager.unregister_run("run-123").await?;
//! manager.shutdown().await?;
//! ```

pub mod backend;
pub mod config;
pub mod daemon;
pub mod endpoint;
pub mod error;
pub mod health;
pub mod injection;
pub mod resolver;
pub mod standalone;

// Re-export key types
pub use backend::{
    ConnectionLogEntry, HealthStatus, ProxyBackend, ProxyConfig, RunRegistration,
};
pub use config::{
    DaemonTransport, FailurePolicy, InjectionStrategy, ProxyConfigLoader, ProxyLevel, ProxyMode,
    ProxySettings,
};
// Note: ProxyConfig from backend (aegis_daemon) is the runtime config
// ProxySettings from config module is the shell-level settings with config loading
pub use endpoint::ProxyEndpoint;
pub use error::{ProxyError, Result};
pub use health::{HealthMonitor, HealthMonitorPolicy};
pub use injection::{create_injector, EnvironmentInjector, InjectorKind};
pub use daemon::{DaemonBackend, DaemonHttpClient, DaemonProxyInfo};
pub use resolver::{DaemonInfo, ModeResolver, ResolvedMode, StandaloneLevel};
pub use standalone::{DnsOnlyProxy, LoggingProxy, StandaloneBackend};

use std::sync::Arc;

use tracing::{debug, info, warn};

/// Manages the proxy lifecycle and delegates to a backend
pub struct ProxyManager {
    /// The underlying proxy backend
    backend: Arc<dyn ProxyBackend>,
    /// Current endpoint configuration (set after start)
    endpoint: tokio::sync::RwLock<Option<ProxyEndpoint>>,
    /// Whether the proxy is running
    running: std::sync::atomic::AtomicBool,
}

impl ProxyManager {
    /// Create a new proxy manager with the given backend
    pub fn new(backend: Arc<dyn ProxyBackend>) -> Self {
        Self {
            backend,
            endpoint: tokio::sync::RwLock::new(None),
            running: std::sync::atomic::AtomicBool::new(false),
        }
    }

    /// Start the proxy with the given configuration
    ///
    /// Returns the endpoint that agents should use for their traffic.
    pub async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        if self.running.load(std::sync::atomic::Ordering::SeqCst) {
            warn!("Proxy already running, returning existing endpoint");
            if let Some(endpoint) = self.endpoint.read().await.clone() {
                return Ok(endpoint);
            }
        }

        info!(backend = self.backend.name(), "Starting proxy");
        let endpoint = self.backend.start(config).await?;

        // Store the endpoint
        *self.endpoint.write().await = Some(endpoint.clone());
        self.running
            .store(true, std::sync::atomic::Ordering::SeqCst);

        debug!(%endpoint, "Proxy started");
        Ok(endpoint)
    }

    /// Register a run with the proxy
    pub async fn register_run(&self, run: &RunRegistration) -> Result<()> {
        if !self.running.load(std::sync::atomic::Ordering::SeqCst) {
            return Err(ProxyError::InvalidConfig(
                "Proxy not started".to_string(),
            ));
        }

        debug!(run_id = %run.run_id, "Registering run with proxy");
        self.backend.register_run(run).await
    }

    /// Unregister a run from the proxy
    pub async fn unregister_run(&self, run_id: &str) -> Result<()> {
        debug!(run_id, "Unregistering run from proxy");
        self.backend.unregister_run(run_id).await
    }

    /// Get the current health status
    pub async fn health(&self) -> HealthStatus {
        self.backend.health().await
    }

    /// Get the connection log
    pub async fn connection_log(&self, limit: usize) -> Result<Vec<ConnectionLogEntry>> {
        self.backend.connection_log(limit).await
    }

    /// Get the current endpoint configuration
    pub async fn endpoint(&self) -> Option<ProxyEndpoint> {
        self.endpoint.read().await.clone()
    }

    /// Check if the proxy is running
    pub fn is_running(&self) -> bool {
        self.running.load(std::sync::atomic::Ordering::SeqCst)
    }

    /// Get the backend name
    pub fn backend_name(&self) -> &'static str {
        self.backend.name()
    }

    /// Shutdown the proxy
    pub async fn shutdown(&self) -> Result<()> {
        if !self.running.load(std::sync::atomic::Ordering::SeqCst) {
            return Ok(());
        }

        info!(backend = self.backend.name(), "Shutting down proxy");
        self.backend.shutdown().await?;

        self.running
            .store(false, std::sync::atomic::Ordering::SeqCst);
        *self.endpoint.write().await = None;

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A stub backend for testing
    struct StubBackend;

    #[async_trait::async_trait]
    impl ProxyBackend for StubBackend {
        async fn start(&self, _config: &ProxyConfig) -> Result<ProxyEndpoint> {
            Ok(ProxyEndpoint::with_http_proxy(
                "127.0.0.1:8080".parse().unwrap(),
            ))
        }

        async fn register_run(&self, _run: &RunRegistration) -> Result<()> {
            Ok(())
        }

        async fn unregister_run(&self, _run_id: &str) -> Result<()> {
            Ok(())
        }

        async fn health(&self) -> HealthStatus {
            HealthStatus::Healthy
        }

        async fn connection_log(&self, _limit: usize) -> Result<Vec<ConnectionLogEntry>> {
            Ok(vec![])
        }

        async fn shutdown(&self) -> Result<()> {
            Ok(())
        }

        fn name(&self) -> &'static str {
            "stub"
        }
    }

    #[tokio::test]
    async fn test_proxy_manager_lifecycle() {
        let backend = Arc::new(StubBackend);
        let manager = ProxyManager::new(backend);

        assert!(!manager.is_running());

        let config = ProxyConfig::default();
        let endpoint = manager.start(&config).await.unwrap();
        assert!(endpoint.is_configured());
        assert!(manager.is_running());

        let reg = RunRegistration::new("run-1", "default", "/workspace", "test");
        manager.register_run(&reg).await.unwrap();

        manager.unregister_run("run-1").await.unwrap();
        manager.shutdown().await.unwrap();

        assert!(!manager.is_running());
    }
}

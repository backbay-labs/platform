//! Daemon proxy backends
//!
//! These backends connect to an external aegis-daemon process to provide
//! network filtering and logging. The daemon runs separately and can serve
//! multiple shell instances.
//!
//! # Available Backends
//!
//! - [`DaemonHttpClient`]: HTTP REST API client for the daemon
//! - `DaemonUnixClient`: Unix socket client (future)
//!
//! # Architecture
//!
//! ```text
//! ┌────────────────────┐         ┌─────────────────────┐
//! │   aegis-shell      │         │    aegis-daemon     │
//! │  ┌──────────────┐  │  HTTP   │  ┌───────────────┐  │
//! │  │DaemonBackend │──┼────────>│  │  REST API     │  │
//! │  └──────────────┘  │         │  └───────────────┘  │
//! └────────────────────┘         │  ┌───────────────┐  │
//!                                │  │ HTTP Proxy    │  │
//!                                │  ├───────────────┤  │
//!                                │  │ DNS Server    │  │
//!                                │  └───────────────┘  │
//!                                └─────────────────────┘
//! ```
//!
//! # Usage
//!
//! ```ignore
//! use aegis_shell::proxy::daemon::{DaemonBackend, DaemonHttpClient};
//!
//! let client = DaemonHttpClient::new("http://127.0.0.1:7890")?;
//! let backend = DaemonBackend::Http(client);
//! let manager = ProxyManager::new(Arc::new(backend));
//! ```

pub mod http;

pub use http::{DaemonHttpClient, DaemonProxyInfo, HealthResponse};

use async_trait::async_trait;

use super::backend::{
    ConnectionLogEntry, HealthStatus, ProxyBackend, ProxyConfig, RunRegistration,
};
use super::endpoint::ProxyEndpoint;
use super::error::Result;

/// Enumeration of daemon proxy backends
///
/// This wrapper allows treating different daemon communication mechanisms
/// uniformly through the [`ProxyBackend`] trait while maintaining type safety.
pub enum DaemonBackend {
    /// HTTP REST API client
    Http(DaemonHttpClient),
    // Future: Unix socket client
    // Unix(DaemonUnixClient),
    // Future: File-based client for restricted environments
    // File(DaemonFileClient),
}

impl DaemonBackend {
    /// Create a new HTTP daemon backend
    ///
    /// # Arguments
    ///
    /// * `base_url` - Base URL of the daemon (e.g., "http://127.0.0.1:7890")
    ///
    /// # Errors
    ///
    /// Returns an error if the HTTP client cannot be created.
    pub fn http(base_url: impl Into<String>) -> Result<Self> {
        let client = DaemonHttpClient::new(base_url)?;
        Ok(Self::Http(client))
    }

    /// Create a new HTTP daemon backend with custom timeout
    pub fn http_with_timeout(
        base_url: impl Into<String>,
        timeout: std::time::Duration,
    ) -> Result<Self> {
        let client = DaemonHttpClient::with_timeout(base_url, timeout)?;
        Ok(Self::Http(client))
    }

    /// Create a daemon backend from an existing HTTP client
    pub fn from_http_client(client: DaemonHttpClient) -> Self {
        Self::Http(client)
    }

    /// Get the base URL if this is an HTTP backend
    pub fn base_url(&self) -> Option<&str> {
        match self {
            DaemonBackend::Http(client) => Some(client.base_url()),
        }
    }

    /// Check if this is an HTTP backend
    pub fn is_http(&self) -> bool {
        matches!(self, DaemonBackend::Http(_))
    }
}

#[async_trait]
impl ProxyBackend for DaemonBackend {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        match self {
            DaemonBackend::Http(client) => client.start(config).await,
        }
    }

    async fn register_run(&self, run: &RunRegistration) -> Result<()> {
        match self {
            DaemonBackend::Http(client) => client.register_run(run).await,
        }
    }

    async fn unregister_run(&self, run_id: &str) -> Result<()> {
        match self {
            DaemonBackend::Http(client) => client.unregister_run(run_id).await,
        }
    }

    async fn health(&self) -> HealthStatus {
        match self {
            DaemonBackend::Http(client) => client.health().await,
        }
    }

    async fn connection_log(&self, limit: usize) -> Result<Vec<ConnectionLogEntry>> {
        match self {
            DaemonBackend::Http(client) => client.connection_log(limit).await,
        }
    }

    async fn shutdown(&self) -> Result<()> {
        match self {
            DaemonBackend::Http(client) => client.shutdown().await,
        }
    }

    fn name(&self) -> &'static str {
        match self {
            DaemonBackend::Http(client) => client.name(),
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;
    use std::time::Duration;

    use super::*;

    #[test]
    fn test_daemon_backend_http_creation() {
        let backend = DaemonBackend::http("http://127.0.0.1:7890").unwrap();

        assert!(backend.is_http());
        assert_eq!(backend.base_url(), Some("http://127.0.0.1:7890"));
        assert_eq!(backend.name(), "daemon-http");
    }

    #[test]
    fn test_daemon_backend_http_with_timeout() {
        let backend = DaemonBackend::http_with_timeout(
            "http://127.0.0.1:7890",
            Duration::from_secs(60),
        )
        .unwrap();

        assert!(backend.is_http());
    }

    #[test]
    fn test_daemon_backend_from_client() {
        let client = DaemonHttpClient::new("http://127.0.0.1:7890").unwrap();
        let backend = DaemonBackend::from_http_client(client);

        assert!(backend.is_http());
        assert_eq!(backend.base_url(), Some("http://127.0.0.1:7890"));
    }

    #[tokio::test]
    async fn test_daemon_backend_as_proxy_backend() {
        let backend: Arc<dyn ProxyBackend> =
            Arc::new(DaemonBackend::http("http://127.0.0.1:7890").unwrap());

        assert_eq!(backend.name(), "daemon-http");

        // Health should be unhealthy since daemon isn't running
        let health = backend.health().await;
        assert!(!health.is_healthy());
    }

    #[tokio::test]
    async fn test_daemon_backend_lifecycle() {
        let backend = DaemonBackend::http_with_timeout(
            "http://127.0.0.1:65534", // Use unlikely port
            Duration::from_millis(100),
        )
        .unwrap();

        let config = ProxyConfig::default();

        // Start should fail since daemon isn't running
        let result = backend.start(&config).await;
        assert!(result.is_err());

        // Shutdown should succeed even without successful start
        backend.shutdown().await.unwrap();
    }

    #[tokio::test]
    async fn test_daemon_backend_health_when_unavailable() {
        let backend = DaemonBackend::http_with_timeout(
            "http://127.0.0.1:65534",
            Duration::from_millis(100),
        )
        .unwrap();

        let health = backend.health().await;

        assert!(!health.is_healthy());
        assert!(!health.is_operational());
    }

    #[tokio::test]
    async fn test_daemon_backend_connection_log_when_unavailable() {
        let backend = DaemonBackend::http_with_timeout(
            "http://127.0.0.1:65534",
            Duration::from_millis(100),
        )
        .unwrap();

        let result = backend.connection_log(10).await;

        // Should error since daemon is unavailable
        assert!(result.is_err());
    }
}

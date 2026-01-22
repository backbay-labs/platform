//! Standalone proxy backends
//!
//! These backends run in-process within aegis-shell and don't require
//! an external daemon. They're suitable for simpler deployments or
//! when full daemon isolation isn't needed.
//!
//! # Available Backends
//!
//! - [`DnsOnlyProxy`]: DNS-layer filtering only (lightest weight)
//! - [`LoggingProxy`]: Audit-only mode, logs all connections but never blocks
//! - [`FullProxy`]: HTTP CONNECT + DNS filtering with TLS SNI inspection
//!
//! # Usage
//!
//! ```ignore
//! use aegis_shell::proxy::standalone::{StandaloneBackend, DnsOnlyProxy, LoggingProxy, FullProxy};
//!
//! // DNS-only filtering
//! let backend = StandaloneBackend::DnsOnly(DnsOnlyProxy::new(policy));
//! let manager = ProxyManager::new(Arc::new(backend));
//!
//! // Logging-only (audit mode)
//! let backend = StandaloneBackend::Logging(LoggingProxy::new());
//! let manager = ProxyManager::new(Arc::new(backend));
//!
//! // Full HTTP/DNS proxy with SNI inspection
//! let backend = StandaloneBackend::Full(FullProxy::new(policy));
//! let manager = ProxyManager::new(Arc::new(backend));
//! ```

pub mod dns;
pub mod full;
pub mod logging;

pub use dns::DnsOnlyProxy;
pub use full::FullProxy;
pub use logging::LoggingProxy;

use async_trait::async_trait;

use super::backend::{
    ConnectionLogEntry, HealthStatus, ProxyBackend, ProxyConfig, RunRegistration,
};
use super::endpoint::ProxyEndpoint;
use super::error::Result;

/// Enumeration of standalone proxy backends
///
/// This wrapper allows treating different standalone backends uniformly
/// through the `ProxyBackend` trait while maintaining type safety.
pub enum StandaloneBackend {
    /// DNS-only filtering (returns NXDOMAIN for blocked domains)
    DnsOnly(DnsOnlyProxy),
    /// Logging-only mode (logs all connections, never blocks)
    Logging(LoggingProxy),
    /// Full HTTP CONNECT proxy with TLS SNI inspection + DNS filtering
    Full(FullProxy),
}

impl StandaloneBackend {
    /// Create a new DNS-only standalone backend
    pub fn dns_only(proxy: DnsOnlyProxy) -> Self {
        Self::DnsOnly(proxy)
    }

    /// Create a DNS-only backend with default settings
    pub fn dns_only_default(policy: crate::config::Policy) -> Self {
        Self::DnsOnly(DnsOnlyProxy::new(policy))
    }

    /// Create a new logging-only standalone backend
    pub fn logging(proxy: LoggingProxy) -> Self {
        Self::Logging(proxy)
    }

    /// Create a logging-only backend with default settings
    ///
    /// This backend logs all connections but never blocks anything.
    /// Useful for auditing agent behavior without restricting network access.
    pub fn logging_only() -> Self {
        Self::Logging(LoggingProxy::new())
    }

    /// Create a new full proxy standalone backend
    pub fn full(proxy: FullProxy) -> Self {
        Self::Full(proxy)
    }

    /// Create a full proxy backend with default settings
    ///
    /// This backend provides complete HTTP CONNECT proxying with TLS SNI
    /// inspection for HTTPS connections and DNS filtering. It's the most
    /// comprehensive standalone option for controlling agent network access.
    pub fn full_proxy(policy: crate::config::Policy) -> Self {
        Self::Full(FullProxy::new(policy))
    }
}

#[async_trait]
impl ProxyBackend for StandaloneBackend {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        match self {
            StandaloneBackend::DnsOnly(proxy) => proxy.start(config).await,
            StandaloneBackend::Logging(proxy) => proxy.start(config).await,
            StandaloneBackend::Full(proxy) => proxy.start(config).await,
        }
    }

    async fn register_run(&self, run: &RunRegistration) -> Result<()> {
        match self {
            StandaloneBackend::DnsOnly(proxy) => proxy.register_run(run).await,
            StandaloneBackend::Logging(proxy) => proxy.register_run(run).await,
            StandaloneBackend::Full(proxy) => proxy.register_run(run).await,
        }
    }

    async fn unregister_run(&self, run_id: &str) -> Result<()> {
        match self {
            StandaloneBackend::DnsOnly(proxy) => proxy.unregister_run(run_id).await,
            StandaloneBackend::Logging(proxy) => proxy.unregister_run(run_id).await,
            StandaloneBackend::Full(proxy) => proxy.unregister_run(run_id).await,
        }
    }

    async fn health(&self) -> HealthStatus {
        match self {
            StandaloneBackend::DnsOnly(proxy) => proxy.health().await,
            StandaloneBackend::Logging(proxy) => proxy.health().await,
            StandaloneBackend::Full(proxy) => proxy.health().await,
        }
    }

    async fn connection_log(&self, limit: usize) -> Result<Vec<ConnectionLogEntry>> {
        match self {
            StandaloneBackend::DnsOnly(proxy) => proxy.connection_log(limit).await,
            StandaloneBackend::Logging(proxy) => proxy.connection_log(limit).await,
            StandaloneBackend::Full(proxy) => proxy.connection_log(limit).await,
        }
    }

    async fn shutdown(&self) -> Result<()> {
        match self {
            StandaloneBackend::DnsOnly(proxy) => proxy.shutdown().await,
            StandaloneBackend::Logging(proxy) => proxy.shutdown().await,
            StandaloneBackend::Full(proxy) => proxy.shutdown().await,
        }
    }

    fn name(&self) -> &'static str {
        match self {
            StandaloneBackend::DnsOnly(proxy) => proxy.name(),
            StandaloneBackend::Logging(proxy) => proxy.name(),
            StandaloneBackend::Full(proxy) => proxy.name(),
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;
    use crate::config::{EgressMode, EgressPolicy, Policy};
    use crate::proxy::error::ProxyError;

    fn test_policy() -> Policy {
        Policy {
            egress: EgressPolicy {
                mode: EgressMode::Allowlist,
                allowed_domains: vec!["github.com".to_string()],
                denied_domains: vec![],
            },
            ..Default::default()
        }
    }

    #[test]
    fn test_standalone_backend_dns_only() {
        let policy = test_policy();
        let backend = StandaloneBackend::dns_only_default(policy);

        assert_eq!(backend.name(), "dns-only");
    }

    #[tokio::test]
    async fn test_standalone_backend_as_proxy_backend() {
        let policy = test_policy();
        let backend: Arc<dyn ProxyBackend> =
            Arc::new(StandaloneBackend::dns_only_default(policy));

        assert_eq!(backend.name(), "dns-only");

        // Health should be unhealthy until started
        let health = backend.health().await;
        assert!(!health.is_healthy());
    }

    #[tokio::test]
    async fn test_standalone_backend_lifecycle() {
        let policy = test_policy();
        let backend = StandaloneBackend::dns_only_default(policy);

        let config = ProxyConfig {
            enabled: true,
            dns_listen: "127.0.0.1:0".to_string(),
            http_listen: "127.0.0.1:0".to_string(),
            upstream_dns: "8.8.8.8:53".to_string(),
            fail_closed_loopback_unattributed: true,
            record_allowed: false,
            record_denied: true,
        };

        // Start
        let endpoint = match backend.start(&config).await {
            Ok(endpoint) => endpoint,
            Err(ProxyError::BindFailed { source, .. })
                if source.kind() == std::io::ErrorKind::PermissionDenied =>
            {
                return;
            }
            Err(e) => panic!("Failed to start standalone DNS-only backend: {e:?}"),
        };
        assert!(endpoint.dns_server.is_some());

        // Give time for startup
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;

        // Register run
        let reg = RunRegistration::new("run-1", "default", "/workspace", "test");
        backend.register_run(&reg).await.unwrap();

        // Unregister run
        backend.unregister_run("run-1").await.unwrap();

        // Shutdown
        backend.shutdown().await.unwrap();
    }

    #[test]
    fn test_standalone_backend_full_proxy() {
        let policy = test_policy();
        let backend = StandaloneBackend::full_proxy(policy);

        assert_eq!(backend.name(), "full-proxy");
    }

    #[tokio::test]
    async fn test_standalone_backend_full_as_proxy_backend() {
        let policy = test_policy();
        let backend: Arc<dyn ProxyBackend> = Arc::new(StandaloneBackend::full_proxy(policy));

        assert_eq!(backend.name(), "full-proxy");

        // Health should be unhealthy until started
        let health = backend.health().await;
        assert!(!health.is_healthy());
    }

    #[tokio::test]
    async fn test_standalone_backend_full_lifecycle() {
        let policy = test_policy();
        let backend = StandaloneBackend::full_proxy(policy);

        let config = ProxyConfig {
            enabled: true,
            dns_listen: "127.0.0.1:0".to_string(),
            http_listen: "127.0.0.1:0".to_string(),
            upstream_dns: "8.8.8.8:53".to_string(),
            fail_closed_loopback_unattributed: true,
            record_allowed: false,
            record_denied: true,
        };

        // Start
        let endpoint = match backend.start(&config).await {
            Ok(endpoint) => endpoint,
            Err(ProxyError::BindFailed { source, .. })
                if source.kind() == std::io::ErrorKind::PermissionDenied =>
            {
                return;
            }
            Err(e) => panic!("Failed to start standalone full-proxy backend: {e:?}"),
        };
        assert!(endpoint.dns_server.is_some());
        assert!(endpoint.http_proxy.is_some());
        assert!(endpoint.https_proxy.is_some());

        // Give time for startup
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;

        // Health should be healthy
        let health = backend.health().await;
        assert!(health.is_healthy());

        // Register run
        let reg = RunRegistration::new("run-1", "default", "/workspace", "test");
        backend.register_run(&reg).await.unwrap();

        // Unregister run
        backend.unregister_run("run-1").await.unwrap();

        // Shutdown
        backend.shutdown().await.unwrap();
    }

    #[test]
    fn test_standalone_backend_logging() {
        let backend = StandaloneBackend::logging_only();
        assert_eq!(backend.name(), "logging");
    }

    #[tokio::test]
    async fn test_standalone_backend_logging_as_proxy_backend() {
        let backend: Arc<dyn ProxyBackend> = Arc::new(StandaloneBackend::logging_only());

        assert_eq!(backend.name(), "logging");

        // Health should be unhealthy until started
        let health = backend.health().await;
        assert!(!health.is_healthy());
    }

    #[tokio::test]
    async fn test_standalone_backend_logging_lifecycle() {
        let backend = StandaloneBackend::logging_only();

        let config = ProxyConfig {
            enabled: true,
            dns_listen: "127.0.0.1:0".to_string(),
            http_listen: "127.0.0.1:0".to_string(),
            upstream_dns: "8.8.8.8:53".to_string(),
            fail_closed_loopback_unattributed: true,
            record_allowed: false,
            record_denied: true,
        };

        // Start
        let endpoint = match backend.start(&config).await {
            Ok(endpoint) => endpoint,
            Err(ProxyError::BindFailed { source, .. })
                if source.kind() == std::io::ErrorKind::PermissionDenied =>
            {
                return;
            }
            Err(e) => panic!("Failed to start standalone logging backend: {e:?}"),
        };
        // Logging proxy provides both DNS and HTTP endpoints
        assert!(endpoint.dns_server.is_some());
        assert!(endpoint.http_proxy.is_some());
        assert!(endpoint.https_proxy.is_some());

        // Give time for startup
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;

        // Health should be healthy
        let health = backend.health().await;
        assert!(health.is_healthy());

        // Register run
        let reg = RunRegistration::new("run-1", "default", "/workspace", "test");
        backend.register_run(&reg).await.unwrap();

        // Unregister run
        backend.unregister_run("run-1").await.unwrap();

        // Shutdown
        backend.shutdown().await.unwrap();
    }
}

//! HTTP REST API client for aegis-daemon
//!
//! This module provides an HTTP-based client for connecting to the aegis-daemon
//! service. It implements the [`ProxyBackend`] trait to allow seamless integration
//! with the proxy manager.
//!
//! # Architecture
//!
//! ```text
//! ┌────────────────────┐     HTTP      ┌─────────────────┐
//! │  DaemonHttpClient  │──────────────>│   aegis-daemon  │
//! │  (aegis-shell)     │<──────────────│   (REST API)    │
//! └────────────────────┘               └─────────────────┘
//! ```
//!
//! # Usage
//!
//! ```ignore
//! use aegis_shell::proxy::daemon::DaemonHttpClient;
//!
//! let client = DaemonHttpClient::new("http://127.0.0.1:7890")?;
//! let endpoint = client.start(&config).await?;
//!
//! // Register a run
//! client.register_run(&registration).await?;
//! ```

use std::time::Duration;

use async_trait::async_trait;
use serde::{Deserialize, Serialize};
use tokio::sync::RwLock;
use tracing::{debug, info, trace, warn};

use crate::proxy::backend::{
    ConnectionLogEntry, HealthStatus, ProxyBackend, ProxyConfig, RunRegistration,
};
use crate::proxy::endpoint::ProxyEndpoint;
use crate::proxy::error::{ProxyError, Result};

/// Default timeout for daemon HTTP requests
const DEFAULT_TIMEOUT: Duration = Duration::from_secs(30);

/// Default health check timeout (shorter for quick probes)
const HEALTH_CHECK_TIMEOUT: Duration = Duration::from_secs(5);

/// Response from daemon's /proxy/info endpoint
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DaemonProxyInfo {
    /// HTTP proxy address (e.g., "127.0.0.1:8080")
    pub http_addr: String,
    /// DNS proxy address (e.g., "127.0.0.1:5353")
    pub dns_addr: String,
    /// Domains to bypass the proxy
    #[serde(default)]
    pub no_proxy: Vec<String>,
}

/// Response from daemon's /health endpoint
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthResponse {
    /// Health status (e.g., "healthy", "degraded", "unhealthy")
    pub status: String,
    /// Daemon version
    #[serde(default)]
    pub version: Option<String>,
    /// Uptime in seconds
    #[serde(default)]
    pub uptime_seconds: Option<u64>,
    /// Additional status message
    #[serde(default)]
    pub message: Option<String>,
}

/// Response from daemon's /runs/{run_id}/connections endpoint
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionLogResponse {
    /// List of connection entries
    pub connections: Vec<ConnectionLogEntry>,
    /// Total number of connections (may exceed returned entries)
    #[serde(default)]
    pub total_count: Option<usize>,
}

/// HTTP REST API client for connecting to aegis-daemon
///
/// This client communicates with an external aegis-daemon process over HTTP.
/// It caches the proxy endpoint after the first successful start to avoid
/// repeated calls to the daemon.
pub struct DaemonHttpClient {
    /// Base URL of the daemon (e.g., "http://127.0.0.1:7890")
    base_url: String,
    /// HTTP client for making requests
    client: reqwest::Client,
    /// Request timeout
    timeout: Duration,
    /// Cached proxy endpoint (set after successful start)
    cached_endpoint: RwLock<Option<ProxyEndpoint>>,
}

impl DaemonHttpClient {
    /// Create a new HTTP client for the daemon
    ///
    /// # Arguments
    ///
    /// * `base_url` - Base URL of the daemon (e.g., "http://127.0.0.1:7890")
    ///
    /// # Errors
    ///
    /// Returns an error if the HTTP client cannot be created.
    pub fn new(base_url: impl Into<String>) -> Result<Self> {
        Self::with_timeout(base_url, DEFAULT_TIMEOUT)
    }

    /// Create a new HTTP client with a custom timeout
    ///
    /// # Arguments
    ///
    /// * `base_url` - Base URL of the daemon
    /// * `timeout` - Request timeout duration
    pub fn with_timeout(base_url: impl Into<String>, timeout: Duration) -> Result<Self> {
        let client = reqwest::Client::builder()
            .timeout(timeout)
            .build()
            .map_err(ProxyError::Http)?;

        let base_url = base_url.into();

        // Normalize base URL (remove trailing slash)
        let base_url = if base_url.ends_with('/') {
            base_url.trim_end_matches('/').to_string()
        } else {
            base_url
        };

        Ok(Self {
            base_url,
            client,
            timeout,
            cached_endpoint: RwLock::new(None),
        })
    }

    /// Create a new HTTP client with a custom reqwest client
    ///
    /// This is useful for testing or when custom client configuration is needed.
    pub fn with_client(base_url: impl Into<String>, client: reqwest::Client) -> Self {
        let base_url = base_url.into();
        let base_url = if base_url.ends_with('/') {
            base_url.trim_end_matches('/').to_string()
        } else {
            base_url
        };

        Self {
            base_url,
            client,
            timeout: DEFAULT_TIMEOUT,
            cached_endpoint: RwLock::new(None),
        }
    }

    /// Get the base URL
    pub fn base_url(&self) -> &str {
        &self.base_url
    }

    /// Build a URL for the given path
    fn url(&self, path: &str) -> String {
        if path.starts_with('/') {
            format!("{}{}", self.base_url, path)
        } else {
            format!("{}/{}", self.base_url, path)
        }
    }

    /// Check daemon health with a shorter timeout
    async fn check_health(&self) -> Result<HealthResponse> {
        let url = self.url("/health");
        debug!(url = %url, "Checking daemon health");

        let response = self
            .client
            .get(&url)
            .timeout(HEALTH_CHECK_TIMEOUT)
            .send()
            .await
            .map_err(|e| self.map_request_error(e, &url))?;

        if !response.status().is_success() {
            return Err(ProxyError::DaemonUnavailable {
                url: url.clone(),
                reason: format!("HTTP status {}", response.status()),
            });
        }

        response.json().await.map_err(ProxyError::Http)
    }

    /// Get proxy info from daemon
    async fn get_proxy_info(&self) -> Result<DaemonProxyInfo> {
        let url = self.url("/proxy/info");
        debug!(url = %url, "Getting proxy info from daemon");

        let response = self
            .client
            .get(&url)
            .timeout(self.timeout)
            .send()
            .await
            .map_err(|e| self.map_request_error(e, &url))?;

        if !response.status().is_success() {
            return Err(ProxyError::DaemonUnavailable {
                url: url.clone(),
                reason: format!("HTTP status {}", response.status()),
            });
        }

        response.json().await.map_err(ProxyError::Http)
    }

    /// Map a reqwest error to a ProxyError
    fn map_request_error(&self, e: reqwest::Error, url: &str) -> ProxyError {
        if e.is_timeout() {
            ProxyError::DaemonUnavailable {
                url: url.to_string(),
                reason: "Request timed out".to_string(),
            }
        } else if e.is_connect() {
            ProxyError::DaemonUnavailable {
                url: url.to_string(),
                reason: "Connection refused".to_string(),
            }
        } else {
            ProxyError::Http(e)
        }
    }

    /// Parse a socket address string
    fn parse_socket_addr(addr: &str) -> Result<std::net::SocketAddr> {
        addr.parse()
            .map_err(|e| ProxyError::InvalidConfig(format!("Invalid socket address '{}': {}", addr, e)))
    }
}

#[async_trait]
impl ProxyBackend for DaemonHttpClient {
    async fn start(&self, _config: &ProxyConfig) -> Result<ProxyEndpoint> {
        // Check if we have a cached endpoint
        {
            let cached = self.cached_endpoint.read().await;
            if let Some(endpoint) = cached.as_ref() {
                debug!("Using cached daemon endpoint");
                return Ok(endpoint.clone());
            }
        }

        info!(base_url = %self.base_url, "Connecting to aegis-daemon");

        // Step 1: Check daemon health
        let health = self.check_health().await?;

        if health.status != "healthy" && health.status != "ok" {
            warn!(status = %health.status, "Daemon reported non-healthy status");
            if health.status == "unhealthy" {
                return Err(ProxyError::DaemonUnavailable {
                    url: self.base_url.clone(),
                    reason: health
                        .message
                        .unwrap_or_else(|| "Daemon is unhealthy".to_string()),
                });
            }
        }

        if let Some(version) = &health.version {
            info!(version = %version, "Connected to aegis-daemon");
        }

        // Step 2: Get proxy info
        let info = self.get_proxy_info().await?;

        trace!(?info, "Received proxy info from daemon");

        // Step 3: Build endpoint
        let http_addr = Self::parse_socket_addr(&info.http_addr)?;
        let dns_addr = Self::parse_socket_addr(&info.dns_addr)?;

        let endpoint = ProxyEndpoint {
            http_proxy: Some(http_addr),
            https_proxy: Some(http_addr),
            dns_server: Some(dns_addr),
            no_proxy: info.no_proxy,
        };

        // Cache the endpoint
        *self.cached_endpoint.write().await = Some(endpoint.clone());

        info!(%endpoint, "Daemon proxy endpoint configured");
        Ok(endpoint)
    }

    async fn register_run(&self, run: &RunRegistration) -> Result<()> {
        let url = self.url("/runs");
        debug!(url = %url, run_id = %run.run_id, "Registering run with daemon");

        let response = self
            .client
            .post(&url)
            .json(run)
            .timeout(self.timeout)
            .send()
            .await
            .map_err(|e| self.map_request_error(e, &url))?;

        if !response.status().is_success() {
            let status = response.status();
            let body = response.text().await.unwrap_or_default();
            return Err(ProxyError::RegistrationFailed(format!(
                "HTTP {} - {}",
                status, body
            )));
        }

        info!(run_id = %run.run_id, "Run registered with daemon");
        Ok(())
    }

    async fn unregister_run(&self, run_id: &str) -> Result<()> {
        let url = self.url(&format!("/runs/{}", run_id));
        debug!(url = %url, run_id = %run_id, "Unregistering run from daemon");

        let response = self
            .client
            .delete(&url)
            .timeout(self.timeout)
            .send()
            .await
            .map_err(|e| self.map_request_error(e, &url))?;

        if !response.status().is_success() {
            // 404 is OK - run might have already been unregistered
            if response.status() != reqwest::StatusCode::NOT_FOUND {
                let status = response.status();
                let body = response.text().await.unwrap_or_default();
                warn!(run_id = %run_id, status = %status, "Failed to unregister run: {}", body);
            }
        }

        debug!(run_id = %run_id, "Run unregistered from daemon");
        Ok(())
    }

    async fn health(&self) -> HealthStatus {
        match self.check_health().await {
            Ok(response) => match response.status.as_str() {
                "healthy" | "ok" => HealthStatus::Healthy,
                "degraded" => HealthStatus::Degraded {
                    reason: response
                        .message
                        .unwrap_or_else(|| "Unknown degradation".to_string()),
                },
                _ => HealthStatus::Unhealthy {
                    reason: response
                        .message
                        .unwrap_or_else(|| format!("Status: {}", response.status)),
                    since: chrono::Utc::now(),
                },
            },
            Err(e) => HealthStatus::Unhealthy {
                reason: e.to_string(),
                since: chrono::Utc::now(),
            },
        }
    }

    async fn connection_log(&self, limit: usize) -> Result<Vec<ConnectionLogEntry>> {
        // For daemon mode, we need to query the daemon for connections
        // The daemon tracks connections per-run, so we query a general endpoint
        let url = self.url(&format!("/connections?limit={}", limit));
        debug!(url = %url, limit = limit, "Getting connection log from daemon");

        let response = self
            .client
            .get(&url)
            .timeout(self.timeout)
            .send()
            .await
            .map_err(|e| self.map_request_error(e, &url))?;

        if !response.status().is_success() {
            // If the endpoint doesn't exist, return empty log
            if response.status() == reqwest::StatusCode::NOT_FOUND {
                return Ok(vec![]);
            }
            return Err(ProxyError::DaemonUnavailable {
                url,
                reason: format!("HTTP status {}", response.status()),
            });
        }

        let log: ConnectionLogResponse = response.json().await.map_err(ProxyError::Http)?;
        Ok(log.connections)
    }

    async fn shutdown(&self) -> Result<()> {
        // Daemon manages its own lifecycle - we just clear the cached endpoint
        info!("Disconnecting from aegis-daemon (daemon will continue running)");
        *self.cached_endpoint.write().await = None;
        Ok(())
    }

    fn name(&self) -> &'static str {
        "daemon-http"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;

    #[test]
    fn test_daemon_http_client_new() {
        let client = DaemonHttpClient::new("http://127.0.0.1:7890").unwrap();
        assert_eq!(client.base_url(), "http://127.0.0.1:7890");
    }

    #[test]
    fn test_daemon_http_client_normalizes_url() {
        let client = DaemonHttpClient::new("http://127.0.0.1:7890/").unwrap();
        assert_eq!(client.base_url(), "http://127.0.0.1:7890");
    }

    #[test]
    fn test_url_building() {
        let client = DaemonHttpClient::new("http://127.0.0.1:7890").unwrap();

        assert_eq!(client.url("/health"), "http://127.0.0.1:7890/health");
        assert_eq!(client.url("health"), "http://127.0.0.1:7890/health");
        assert_eq!(
            client.url("/runs/abc-123"),
            "http://127.0.0.1:7890/runs/abc-123"
        );
    }

    #[test]
    fn test_parse_socket_addr() {
        assert!(DaemonHttpClient::parse_socket_addr("127.0.0.1:8080").is_ok());
        assert!(DaemonHttpClient::parse_socket_addr("[::1]:8080").is_ok());
        assert!(DaemonHttpClient::parse_socket_addr("invalid").is_err());
        assert!(DaemonHttpClient::parse_socket_addr("127.0.0.1").is_err());
    }

    #[test]
    fn test_health_response_deserialization() {
        let json = r#"{
            "status": "healthy",
            "version": "1.0.0",
            "uptime_seconds": 3600,
            "message": "All systems operational"
        }"#;

        let response: HealthResponse = serde_json::from_str(json).unwrap();
        assert_eq!(response.status, "healthy");
        assert_eq!(response.version, Some("1.0.0".to_string()));
        assert_eq!(response.uptime_seconds, Some(3600));
        assert_eq!(response.message, Some("All systems operational".to_string()));
    }

    #[test]
    fn test_health_response_minimal() {
        let json = r#"{"status": "ok"}"#;

        let response: HealthResponse = serde_json::from_str(json).unwrap();
        assert_eq!(response.status, "ok");
        assert!(response.version.is_none());
        assert!(response.uptime_seconds.is_none());
    }

    #[test]
    fn test_daemon_proxy_info_deserialization() {
        let json = r#"{
            "http_addr": "127.0.0.1:8080",
            "dns_addr": "127.0.0.1:5353",
            "no_proxy": ["localhost", "127.0.0.1"]
        }"#;

        let info: DaemonProxyInfo = serde_json::from_str(json).unwrap();
        assert_eq!(info.http_addr, "127.0.0.1:8080");
        assert_eq!(info.dns_addr, "127.0.0.1:5353");
        assert_eq!(info.no_proxy, vec!["localhost", "127.0.0.1"]);
    }

    #[test]
    fn test_daemon_proxy_info_no_proxy_default() {
        let json = r#"{
            "http_addr": "127.0.0.1:8080",
            "dns_addr": "127.0.0.1:5353"
        }"#;

        let info: DaemonProxyInfo = serde_json::from_str(json).unwrap();
        assert!(info.no_proxy.is_empty());
    }

    #[test]
    fn test_connection_log_response_deserialization() {
        let json = r#"{
            "connections": [
                {
                    "timestamp": "2024-01-15T10:30:00Z",
                    "run_id": "run-123",
                    "host": "api.github.com",
                    "port": 443,
                    "allowed": true,
                    "matched_rule": "allowlist",
                    "bytes_transferred": 1024,
                    "duration_ms": 150
                }
            ],
            "total_count": 100
        }"#;

        let response: ConnectionLogResponse = serde_json::from_str(json).unwrap();
        assert_eq!(response.connections.len(), 1);
        assert_eq!(response.total_count, Some(100));

        let conn = &response.connections[0];
        assert_eq!(conn.run_id, "run-123");
        assert_eq!(conn.host, "api.github.com");
        assert!(conn.allowed);
    }

    #[test]
    fn test_run_registration_serialization() {
        let reg = RunRegistration::new("run-123", "default", "/workspace", "claude-code");

        let json = serde_json::to_string(&reg).unwrap();
        assert!(json.contains("run-123"));
        assert!(json.contains("default"));
        assert!(json.contains("/workspace"));
        assert!(json.contains("claude-code"));
    }

    #[tokio::test]
    async fn test_daemon_unavailable() {
        // Use a port that's unlikely to be in use
        let client = DaemonHttpClient::with_timeout(
            "http://127.0.0.1:65534",
            Duration::from_millis(100),
        )
        .unwrap();

        let config = ProxyConfig::default();
        let result = client.start(&config).await;

        assert!(result.is_err());
        match result {
            Err(ProxyError::DaemonUnavailable { url, reason }) => {
                assert!(url.contains("127.0.0.1:65534"));
                assert!(
                    reason.contains("refused") || reason.contains("timed out"),
                    "Unexpected reason: {}",
                    reason
                );
            }
            Err(ProxyError::Http(_)) => {
                // Also acceptable - connection error
            }
            other => panic!("Expected DaemonUnavailable or Http error, got {:?}", other),
        }
    }

    #[tokio::test]
    async fn test_health_when_unavailable() {
        let client = DaemonHttpClient::with_timeout(
            "http://127.0.0.1:65534",
            Duration::from_millis(100),
        )
        .unwrap();

        let health = client.health().await;
        assert!(!health.is_healthy());
        assert!(!health.is_operational());
    }

    #[tokio::test]
    async fn test_shutdown_clears_cache() {
        let client = DaemonHttpClient::new("http://127.0.0.1:7890").unwrap();

        // Manually set a cached endpoint
        {
            let mut cache = client.cached_endpoint.write().await;
            *cache = Some(ProxyEndpoint::with_http_proxy("127.0.0.1:8080".parse().unwrap()));
        }

        // Verify it's cached
        {
            let cache = client.cached_endpoint.read().await;
            assert!(cache.is_some());
        }

        // Shutdown
        client.shutdown().await.unwrap();

        // Verify cache is cleared
        {
            let cache = client.cached_endpoint.read().await;
            assert!(cache.is_none());
        }
    }

    #[test]
    fn test_backend_name() {
        let client = DaemonHttpClient::new("http://127.0.0.1:7890").unwrap();
        assert_eq!(client.name(), "daemon-http");
    }
}

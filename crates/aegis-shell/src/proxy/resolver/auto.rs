//! Auto-detection for daemon availability
//!
//! This module provides functionality to automatically detect whether
//! an aegis-daemon is running and available for use.

use std::time::Duration;

use serde::Deserialize;
use tracing::{debug, trace, warn};

use super::{DaemonInfo, ProxyError, Result};
use crate::proxy::config::{DaemonTransport, ProxyLevel};

/// Response from the daemon's /health endpoint
#[derive(Debug, Deserialize)]
struct HealthResponse {
    /// Status of the daemon
    status: String,
    /// Version of the daemon
    #[serde(default)]
    version: Option<String>,
    /// Supported proxy levels
    #[serde(default)]
    supported_levels: Option<Vec<String>>,
    /// Whether hot reload is supported
    #[serde(default)]
    supports_hot_reload: Option<bool>,
}

/// Auto-detector for daemon availability
pub struct AutoDetector {
    /// HTTP client for probing
    client: reqwest::Client,
}

impl AutoDetector {
    /// Create a new auto-detector
    pub fn new() -> Self {
        Self {
            client: reqwest::Client::new(),
        }
    }

    /// Create an auto-detector with a custom client
    pub fn with_client(client: reqwest::Client) -> Self {
        Self { client }
    }

    /// Probe for daemon availability at the given URL
    ///
    /// Makes a GET request to the /health endpoint and parses the response
    /// to determine daemon capabilities.
    ///
    /// # Arguments
    ///
    /// * `url` - The base URL of the daemon (e.g., "http://127.0.0.1:7890")
    /// * `timeout` - Maximum time to wait for a response
    ///
    /// # Returns
    ///
    /// Returns `DaemonInfo` on success, or an error if the daemon is unavailable.
    pub async fn probe_daemon(&self, url: &str, timeout: Duration) -> Result<DaemonInfo> {
        // Parse the URL to determine transport
        let (transport, health_url) = self.parse_url_and_health_endpoint(url)?;

        debug!(url = %health_url, ?timeout, "Probing daemon health endpoint");

        match transport {
            DaemonTransport::Http => self.probe_http(&health_url, timeout).await,
            DaemonTransport::UnixSocket => self.probe_unix_socket(url, timeout).await,
            DaemonTransport::File => self.probe_file(url).await,
        }
    }

    /// Parse URL and construct health endpoint
    fn parse_url_and_health_endpoint(&self, url: &str) -> Result<(DaemonTransport, String)> {
        if url.starts_with("http://") || url.starts_with("https://") {
            let health_url = if url.ends_with('/') {
                format!("{}health", url)
            } else {
                format!("{}/health", url)
            };
            Ok((DaemonTransport::Http, health_url))
        } else if url.starts_with("unix://") {
            Ok((DaemonTransport::UnixSocket, url.to_string()))
        } else if url.starts_with("file://") {
            Ok((DaemonTransport::File, url.to_string()))
        } else {
            // Assume HTTP if no scheme
            let full_url = format!("http://{}", url);
            let health_url = format!("{}/health", full_url);
            Ok((DaemonTransport::Http, health_url))
        }
    }

    /// Probe HTTP endpoint
    async fn probe_http(&self, health_url: &str, timeout: Duration) -> Result<DaemonInfo> {
        let response = self
            .client
            .get(health_url)
            .timeout(timeout)
            .send()
            .await
            .map_err(|e| {
                if e.is_timeout() {
                    debug!("Daemon probe timed out");
                    ProxyError::DaemonUnavailable {
                        url: health_url.to_string(),
                        reason: "Connection timed out".to_string(),
                    }
                } else if e.is_connect() {
                    debug!("Daemon connection refused");
                    ProxyError::DaemonUnavailable {
                        url: health_url.to_string(),
                        reason: "Connection refused".to_string(),
                    }
                } else {
                    debug!(error = %e, "Daemon probe failed");
                    ProxyError::DaemonUnavailable {
                        url: health_url.to_string(),
                        reason: e.to_string(),
                    }
                }
            })?;

        if !response.status().is_success() {
            return Err(ProxyError::DaemonUnavailable {
                url: health_url.to_string(),
                reason: format!("HTTP status {}", response.status()),
            });
        }

        // Try to parse health response for extended info
        let base_url = health_url
            .strip_suffix("/health")
            .unwrap_or(health_url)
            .to_string();

        match response.json::<HealthResponse>().await {
            Ok(health) => {
                trace!(?health, "Parsed health response");

                if health.status != "healthy" && health.status != "ok" {
                    warn!(status = %health.status, "Daemon reported non-healthy status");
                }

                let mut info = DaemonInfo::new(&base_url, DaemonTransport::Http);

                if let Some(version) = health.version {
                    info = info.with_version(version);
                }

                if let Some(levels) = health.supported_levels {
                    let parsed_levels: Vec<ProxyLevel> = levels
                        .iter()
                        .filter_map(|s| parse_proxy_level(s))
                        .collect();
                    if !parsed_levels.is_empty() {
                        info = info.with_supported_levels(parsed_levels);
                    }
                }

                if let Some(hot_reload) = health.supports_hot_reload {
                    info = info.with_hot_reload(hot_reload);
                }

                Ok(info)
            }
            Err(e) => {
                // Health endpoint responded but response wasn't parseable
                // Still consider daemon available with basic info
                debug!(error = %e, "Could not parse health response, using basic info");
                Ok(DaemonInfo::new(&base_url, DaemonTransport::Http))
            }
        }
    }

    /// Probe Unix socket endpoint
    async fn probe_unix_socket(&self, url: &str, timeout: Duration) -> Result<DaemonInfo> {
        use super::probe;

        let socket_path = url
            .strip_prefix("unix://")
            .ok_or_else(|| ProxyError::InvalidConfig("Invalid unix socket URL".to_string()))?;

        let path = std::path::Path::new(socket_path);

        if probe::probe_unix_socket(path, timeout).await? {
            Ok(DaemonInfo::new(url, DaemonTransport::UnixSocket))
        } else {
            Err(ProxyError::DaemonUnavailable {
                url: url.to_string(),
                reason: "Unix socket not responding".to_string(),
            })
        }
    }

    /// Probe file-based endpoint
    async fn probe_file(&self, url: &str) -> Result<DaemonInfo> {
        use super::probe;

        let file_path = url
            .strip_prefix("file://")
            .ok_or_else(|| ProxyError::InvalidConfig("Invalid file URL".to_string()))?;

        let path = std::path::Path::new(file_path);

        if probe::probe_file(path)? {
            Ok(DaemonInfo::new(url, DaemonTransport::File))
        } else {
            Err(ProxyError::DaemonUnavailable {
                url: url.to_string(),
                reason: "Communication file not found or stale".to_string(),
            })
        }
    }
}

impl Default for AutoDetector {
    fn default() -> Self {
        Self::new()
    }
}

/// Parse a proxy level string
fn parse_proxy_level(s: &str) -> Option<ProxyLevel> {
    match s.to_lowercase().as_str() {
        "dns_only" | "dnsonly" | "dns" => Some(ProxyLevel::DnsOnly),
        "full_proxy" | "fullproxy" | "full" => Some(ProxyLevel::FullProxy),
        "logging_only" | "loggingonly" | "logging" => Some(ProxyLevel::LoggingOnly),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_proxy_level() {
        assert_eq!(parse_proxy_level("dns_only"), Some(ProxyLevel::DnsOnly));
        assert_eq!(parse_proxy_level("dnsonly"), Some(ProxyLevel::DnsOnly));
        assert_eq!(parse_proxy_level("dns"), Some(ProxyLevel::DnsOnly));
        assert_eq!(parse_proxy_level("full_proxy"), Some(ProxyLevel::FullProxy));
        assert_eq!(parse_proxy_level("full"), Some(ProxyLevel::FullProxy));
        assert_eq!(
            parse_proxy_level("logging_only"),
            Some(ProxyLevel::LoggingOnly)
        );
        assert_eq!(parse_proxy_level("logging"), Some(ProxyLevel::LoggingOnly));
        assert_eq!(parse_proxy_level("invalid"), None);
    }

    #[test]
    fn test_parse_url_http() {
        let detector = AutoDetector::new();

        let (transport, url) = detector
            .parse_url_and_health_endpoint("http://localhost:7890")
            .unwrap();
        assert_eq!(transport, DaemonTransport::Http);
        assert_eq!(url, "http://localhost:7890/health");

        let (transport, url) = detector
            .parse_url_and_health_endpoint("http://localhost:7890/")
            .unwrap();
        assert_eq!(transport, DaemonTransport::Http);
        assert_eq!(url, "http://localhost:7890/health");
    }

    #[test]
    fn test_parse_url_https() {
        let detector = AutoDetector::new();

        let (transport, url) = detector
            .parse_url_and_health_endpoint("https://daemon.example.com")
            .unwrap();
        assert_eq!(transport, DaemonTransport::Http);
        assert_eq!(url, "https://daemon.example.com/health");
    }

    #[test]
    fn test_parse_url_unix() {
        let detector = AutoDetector::new();

        let (transport, url) = detector
            .parse_url_and_health_endpoint("unix:///var/run/aegis/daemon.sock")
            .unwrap();
        assert_eq!(transport, DaemonTransport::UnixSocket);
        assert_eq!(url, "unix:///var/run/aegis/daemon.sock");
    }

    #[test]
    fn test_parse_url_file() {
        let detector = AutoDetector::new();

        let (transport, url) = detector
            .parse_url_and_health_endpoint("file:///var/run/aegis/daemon.fifo")
            .unwrap();
        assert_eq!(transport, DaemonTransport::File);
        assert_eq!(url, "file:///var/run/aegis/daemon.fifo");
    }

    #[test]
    fn test_parse_url_no_scheme() {
        let detector = AutoDetector::new();

        let (transport, url) = detector
            .parse_url_and_health_endpoint("localhost:7890")
            .unwrap();
        assert_eq!(transport, DaemonTransport::Http);
        assert_eq!(url, "http://localhost:7890/health");
    }

    #[tokio::test]
    async fn test_probe_daemon_connection_refused() {
        let detector = AutoDetector::new();
        let timeout = Duration::from_millis(100);

        // Use a port that's unlikely to be in use
        let result = detector
            .probe_daemon("http://127.0.0.1:65534", timeout)
            .await;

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
            other => panic!("Expected DaemonUnavailable, got {:?}", other),
        }
    }

    #[tokio::test]
    async fn test_probe_daemon_timeout() {
        let detector = AutoDetector::new();
        // Very short timeout
        let timeout = Duration::from_millis(1);

        // Use a non-routable IP to force timeout
        let result = detector.probe_daemon("http://10.255.255.1:7890", timeout).await;

        assert!(result.is_err());
        match result {
            Err(ProxyError::DaemonUnavailable { url, reason }) => {
                assert!(url.contains("10.255.255.1"));
                // Could be timeout or connection error depending on system
                assert!(
                    reason.contains("timed out")
                        || reason.contains("refused")
                        || reason.contains("error"),
                    "Unexpected reason: {}",
                    reason
                );
            }
            other => panic!("Expected DaemonUnavailable, got {:?}", other),
        }
    }

    #[test]
    fn test_health_response_deserialization() {
        let json = r#"{
            "status": "healthy",
            "version": "1.0.0",
            "supported_levels": ["dns_only", "full_proxy"],
            "supports_hot_reload": true
        }"#;

        let response: HealthResponse = serde_json::from_str(json).unwrap();
        assert_eq!(response.status, "healthy");
        assert_eq!(response.version, Some("1.0.0".to_string()));
        assert_eq!(
            response.supported_levels,
            Some(vec!["dns_only".to_string(), "full_proxy".to_string()])
        );
        assert_eq!(response.supports_hot_reload, Some(true));
    }

    #[test]
    fn test_health_response_minimal() {
        let json = r#"{"status": "ok"}"#;

        let response: HealthResponse = serde_json::from_str(json).unwrap();
        assert_eq!(response.status, "ok");
        assert!(response.version.is_none());
        assert!(response.supported_levels.is_none());
        assert!(response.supports_hot_reload.is_none());
    }
}

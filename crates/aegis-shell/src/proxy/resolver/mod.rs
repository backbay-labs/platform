//! Mode resolution for proxy configuration
//!
//! This module handles auto-detection and resolution of the proxy operating mode.
//! It probes for daemon availability and determines whether to use standalone
//! or daemon mode based on configuration and runtime conditions.

pub mod auto;
pub mod probe;

use std::time::Duration;

use serde::{Deserialize, Serialize};
use tracing::{debug, info};

use super::config::{DaemonTransport, ProxyLevel, ProxyMode, ProxySettings};
use super::error::{ProxyError, Result};

/// Resolved mode after auto-detection
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ResolvedMode {
    /// Run proxy in standalone mode (embedded in shell process)
    Standalone(StandaloneLevel),
    /// Connect to external aegis-daemon
    Daemon(DaemonInfo),
}

impl ResolvedMode {
    /// Check if this is daemon mode
    pub fn is_daemon(&self) -> bool {
        matches!(self, ResolvedMode::Daemon(_))
    }

    /// Check if this is standalone mode
    pub fn is_standalone(&self) -> bool {
        matches!(self, ResolvedMode::Standalone(_))
    }

    /// Get the standalone level if in standalone mode
    pub fn standalone_level(&self) -> Option<&StandaloneLevel> {
        match self {
            ResolvedMode::Standalone(level) => Some(level),
            _ => None,
        }
    }

    /// Get the daemon info if in daemon mode
    pub fn daemon_info(&self) -> Option<&DaemonInfo> {
        match self {
            ResolvedMode::Daemon(info) => Some(info),
            _ => None,
        }
    }
}

/// Standalone proxy level mirroring ProxyLevel
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum StandaloneLevel {
    /// Only intercept DNS queries (lightweight)
    DnsOnly,
    /// Full HTTP/HTTPS proxy with TLS interception
    FullProxy,
    /// Log connections only, don't intercept
    LoggingOnly,
}

impl From<ProxyLevel> for StandaloneLevel {
    fn from(level: ProxyLevel) -> Self {
        match level {
            ProxyLevel::DnsOnly => StandaloneLevel::DnsOnly,
            ProxyLevel::FullProxy => StandaloneLevel::FullProxy,
            ProxyLevel::LoggingOnly => StandaloneLevel::LoggingOnly,
        }
    }
}

impl From<StandaloneLevel> for ProxyLevel {
    fn from(level: StandaloneLevel) -> Self {
        match level {
            StandaloneLevel::DnsOnly => ProxyLevel::DnsOnly,
            StandaloneLevel::FullProxy => ProxyLevel::FullProxy,
            StandaloneLevel::LoggingOnly => ProxyLevel::LoggingOnly,
        }
    }
}

/// Information about the available daemon
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct DaemonInfo {
    /// Daemon endpoint URL (HTTP or unix socket path)
    pub endpoint: String,

    /// Transport mechanism being used
    pub transport: DaemonTransport,

    /// Daemon version if available
    pub version: Option<String>,

    /// Supported proxy levels
    pub supported_levels: Vec<ProxyLevel>,

    /// Whether the daemon supports policy hot-reload
    pub supports_hot_reload: bool,
}

impl DaemonInfo {
    /// Create a new DaemonInfo with basic information
    pub fn new(endpoint: impl Into<String>, transport: DaemonTransport) -> Self {
        Self {
            endpoint: endpoint.into(),
            transport,
            version: None,
            supported_levels: vec![ProxyLevel::DnsOnly, ProxyLevel::FullProxy, ProxyLevel::LoggingOnly],
            supports_hot_reload: false,
        }
    }

    /// Set the daemon version
    pub fn with_version(mut self, version: impl Into<String>) -> Self {
        self.version = Some(version.into());
        self
    }

    /// Set supported levels
    pub fn with_supported_levels(mut self, levels: Vec<ProxyLevel>) -> Self {
        self.supported_levels = levels;
        self
    }

    /// Set hot-reload support
    pub fn with_hot_reload(mut self, supported: bool) -> Self {
        self.supports_hot_reload = supported;
        self
    }

    /// Check if a specific level is supported
    pub fn supports_level(&self, level: ProxyLevel) -> bool {
        self.supported_levels.contains(&level)
    }
}

/// Resolves the proxy operating mode based on configuration and runtime probing
pub struct ModeResolver {
    /// Configuration settings
    settings: ProxySettings,
}

impl ModeResolver {
    /// Create a new mode resolver with the given settings
    pub fn new(settings: ProxySettings) -> Self {
        Self { settings }
    }

    /// Resolve the operating mode
    ///
    /// This method probes for daemon availability when in auto mode and
    /// returns the effective mode to use.
    pub async fn resolve(&self) -> Result<ResolvedMode> {
        let config = &self.settings;
        let timeout = Duration::from_millis(config.daemon_probe_timeout_ms);

        match config.mode {
            ProxyMode::Standalone => {
                debug!("Mode explicitly set to standalone");
                Ok(ResolvedMode::Standalone(config.level.into()))
            }

            ProxyMode::Daemon => {
                // Daemon mode is required - fail if unavailable
                debug!("Mode explicitly set to daemon, probing...");
                let info = self.probe_daemon(timeout).await.map_err(|e| {
                    ProxyError::DaemonUnavailable {
                        url: self.daemon_endpoint().to_string(),
                        reason: e.to_string(),
                    }
                })?;
                info!(endpoint = %info.endpoint, "Daemon available");
                Ok(ResolvedMode::Daemon(info))
            }

            ProxyMode::Auto => {
                // Try daemon first, fall back to standalone
                debug!("Auto mode, probing for daemon...");
                match self.probe_daemon(timeout).await {
                    Ok(info) => {
                        info!(endpoint = %info.endpoint, "Daemon available, using daemon mode");
                        Ok(ResolvedMode::Daemon(info))
                    }
                    Err(e) => {
                        info!(
                            error = %e,
                            "Daemon unavailable, falling back to standalone mode"
                        );
                        Ok(ResolvedMode::Standalone(config.level.into()))
                    }
                }
            }
        }
    }

    /// Probe for daemon availability
    async fn probe_daemon(&self, timeout: Duration) -> Result<DaemonInfo> {
        use auto::AutoDetector;

        let detector = AutoDetector::new();
        detector.probe_daemon(&self.daemon_endpoint(), timeout).await
    }

    /// Get the daemon endpoint based on transport
    fn daemon_endpoint(&self) -> String {
        match self.settings.daemon_transport {
            DaemonTransport::Http => self.settings.daemon_http_url.clone(),
            DaemonTransport::UnixSocket => {
                format!("unix://{}", self.settings.daemon_unix_socket.display())
            }
            DaemonTransport::File => {
                format!("file://{}", self.settings.daemon_file_path.display())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    #[test]
    fn test_standalone_level_from_proxy_level() {
        assert_eq!(
            StandaloneLevel::from(ProxyLevel::DnsOnly),
            StandaloneLevel::DnsOnly
        );
        assert_eq!(
            StandaloneLevel::from(ProxyLevel::FullProxy),
            StandaloneLevel::FullProxy
        );
        assert_eq!(
            StandaloneLevel::from(ProxyLevel::LoggingOnly),
            StandaloneLevel::LoggingOnly
        );
    }

    #[test]
    fn test_proxy_level_from_standalone_level() {
        assert_eq!(
            ProxyLevel::from(StandaloneLevel::DnsOnly),
            ProxyLevel::DnsOnly
        );
        assert_eq!(
            ProxyLevel::from(StandaloneLevel::FullProxy),
            ProxyLevel::FullProxy
        );
        assert_eq!(
            ProxyLevel::from(StandaloneLevel::LoggingOnly),
            ProxyLevel::LoggingOnly
        );
    }

    #[test]
    fn test_resolved_mode_is_daemon() {
        let daemon_mode = ResolvedMode::Daemon(DaemonInfo::new(
            "http://localhost:7890",
            DaemonTransport::Http,
        ));
        assert!(daemon_mode.is_daemon());
        assert!(!daemon_mode.is_standalone());

        let standalone_mode = ResolvedMode::Standalone(StandaloneLevel::DnsOnly);
        assert!(!standalone_mode.is_daemon());
        assert!(standalone_mode.is_standalone());
    }

    #[test]
    fn test_resolved_mode_accessors() {
        let standalone = ResolvedMode::Standalone(StandaloneLevel::FullProxy);
        assert_eq!(
            standalone.standalone_level(),
            Some(&StandaloneLevel::FullProxy)
        );
        assert_eq!(standalone.daemon_info(), None);

        let daemon_info = DaemonInfo::new("http://localhost:7890", DaemonTransport::Http);
        let daemon = ResolvedMode::Daemon(daemon_info.clone());
        assert_eq!(daemon.standalone_level(), None);
        assert_eq!(daemon.daemon_info(), Some(&daemon_info));
    }

    #[test]
    fn test_daemon_info_new() {
        let info = DaemonInfo::new("http://localhost:7890", DaemonTransport::Http);
        assert_eq!(info.endpoint, "http://localhost:7890");
        assert_eq!(info.transport, DaemonTransport::Http);
        assert!(info.version.is_none());
        assert!(!info.supports_hot_reload);
        assert!(!info.supported_levels.is_empty());
    }

    #[test]
    fn test_daemon_info_builder_methods() {
        let info = DaemonInfo::new("http://localhost:7890", DaemonTransport::Http)
            .with_version("1.0.0")
            .with_hot_reload(true)
            .with_supported_levels(vec![ProxyLevel::FullProxy]);

        assert_eq!(info.version, Some("1.0.0".to_string()));
        assert!(info.supports_hot_reload);
        assert_eq!(info.supported_levels, vec![ProxyLevel::FullProxy]);
    }

    #[test]
    fn test_daemon_info_supports_level() {
        let info = DaemonInfo::new("http://localhost:7890", DaemonTransport::Http)
            .with_supported_levels(vec![ProxyLevel::DnsOnly, ProxyLevel::FullProxy]);

        assert!(info.supports_level(ProxyLevel::DnsOnly));
        assert!(info.supports_level(ProxyLevel::FullProxy));
        assert!(!info.supports_level(ProxyLevel::LoggingOnly));
    }

    #[tokio::test]
    async fn test_resolve_standalone_mode() {
        let mut settings = ProxySettings::default();
        settings.mode = ProxyMode::Standalone;
        settings.level = ProxyLevel::FullProxy;

        let resolver = ModeResolver::new(settings);
        let result = resolver.resolve().await.unwrap();

        assert!(result.is_standalone());
        assert_eq!(
            result.standalone_level(),
            Some(&StandaloneLevel::FullProxy)
        );
    }

    #[tokio::test]
    async fn test_resolve_daemon_mode_unavailable() {
        let mut settings = ProxySettings::default();
        settings.mode = ProxyMode::Daemon;
        settings.daemon_http_url = "http://127.0.0.1:65535".to_string(); // Unlikely to be running
        settings.daemon_probe_timeout_ms = 100; // Fast timeout

        let resolver = ModeResolver::new(settings);
        let result = resolver.resolve().await;

        // Should fail because daemon is required but unavailable
        assert!(result.is_err());
        match result {
            Err(ProxyError::DaemonUnavailable { url, .. }) => {
                assert!(url.contains("127.0.0.1:65535"));
            }
            _ => panic!("Expected DaemonUnavailable error"),
        }
    }

    #[tokio::test]
    async fn test_resolve_auto_mode_fallback() {
        let mut settings = ProxySettings::default();
        settings.mode = ProxyMode::Auto;
        settings.level = ProxyLevel::DnsOnly;
        settings.daemon_http_url = "http://127.0.0.1:65535".to_string(); // Unlikely to be running
        settings.daemon_probe_timeout_ms = 100; // Fast timeout

        let resolver = ModeResolver::new(settings);
        let result = resolver.resolve().await.unwrap();

        // Should fall back to standalone
        assert!(result.is_standalone());
        assert_eq!(result.standalone_level(), Some(&StandaloneLevel::DnsOnly));
    }

    #[test]
    fn test_daemon_endpoint_http() {
        let mut settings = ProxySettings::default();
        settings.daemon_transport = DaemonTransport::Http;
        settings.daemon_http_url = "http://localhost:7890".to_string();

        let resolver = ModeResolver::new(settings);
        assert_eq!(resolver.daemon_endpoint(), "http://localhost:7890");
    }

    #[test]
    fn test_daemon_endpoint_unix_socket() {
        let mut settings = ProxySettings::default();
        settings.daemon_transport = DaemonTransport::UnixSocket;
        settings.daemon_unix_socket = PathBuf::from("/var/run/aegis/daemon.sock");

        let resolver = ModeResolver::new(settings);
        assert_eq!(
            resolver.daemon_endpoint(),
            "unix:///var/run/aegis/daemon.sock"
        );
    }

    #[test]
    fn test_daemon_endpoint_file() {
        let mut settings = ProxySettings::default();
        settings.daemon_transport = DaemonTransport::File;
        settings.daemon_file_path = PathBuf::from("/var/run/aegis/daemon.fifo");

        let resolver = ModeResolver::new(settings);
        assert_eq!(
            resolver.daemon_endpoint(),
            "file:///var/run/aegis/daemon.fifo"
        );
    }
}

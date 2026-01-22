//! Proxy configuration module for Aegis Shell
//!
//! Provides configuration for network proxy settings including:
//! - Proxy levels (DNS-only, full proxy, logging only)
//! - Operating modes (auto, standalone, daemon)
//! - Daemon transport options (HTTP, Unix socket, file)
//! - Failure policies and injection strategies

use std::env;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::error::{Result, ShellError};

/// Proxy level determines the depth of network interception
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ProxyLevel {
    /// Only intercept DNS queries (lightweight)
    #[default]
    DnsOnly,
    /// Full HTTP/HTTPS proxy with TLS interception
    FullProxy,
    /// Log connections only, don't intercept
    LoggingOnly,
}

/// Proxy operating mode
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ProxyMode {
    /// Auto-detect: use daemon if available, fall back to standalone
    #[default]
    Auto,
    /// Run standalone proxy within the shell process
    Standalone,
    /// Connect to external aegis-daemon
    Daemon,
}

/// Transport mechanism for daemon communication
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum DaemonTransport {
    /// HTTP REST API
    #[default]
    Http,
    /// Unix domain socket
    UnixSocket,
    /// File-based communication (for restricted environments)
    File,
}

/// Strategy for injecting proxy into agent environment
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum InjectionStrategy {
    /// Standard environment variable injection (HTTP_PROXY, etc.)
    #[default]
    Standard,
    /// Override /etc/resolv.conf with custom DNS
    DnsOverride,
    /// Use network namespace isolation (Linux only)
    Namespace,
}

/// Policy when proxy/daemon is unavailable
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum FailurePolicy {
    /// Block all network access if proxy fails
    #[default]
    FailClosed,
    /// Allow network access without proxy (insecure)
    FailOpen,
    /// Pause execution and retry connection
    PauseRetry,
}

/// Raw proxy settings with serde support
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxySettings {
    /// Proxy interception level
    #[serde(default)]
    pub level: ProxyLevel,

    /// Operating mode
    #[serde(default)]
    pub mode: ProxyMode,

    /// Transport for daemon communication
    #[serde(default)]
    pub daemon_transport: DaemonTransport,

    /// HTTP URL for daemon (when using HTTP transport)
    #[serde(default = "default_daemon_http_url")]
    pub daemon_http_url: String,

    /// Unix socket path for daemon
    #[serde(default = "default_daemon_unix_socket")]
    pub daemon_unix_socket: PathBuf,

    /// File path for daemon communication
    #[serde(default = "default_daemon_file_path")]
    pub daemon_file_path: PathBuf,

    /// Timeout for daemon probe in milliseconds
    #[serde(default = "default_daemon_probe_timeout_ms")]
    pub daemon_probe_timeout_ms: u64,

    /// Number of retries for daemon probe
    #[serde(default = "default_daemon_probe_retries")]
    pub daemon_probe_retries: u32,

    /// Injection strategy for agent environment
    #[serde(default)]
    pub injection: InjectionStrategy,

    /// Policy on proxy/daemon failure
    #[serde(default)]
    pub on_failure: FailurePolicy,

    /// Timeout in seconds for pause_retry policy
    #[serde(default = "default_pause_retry_timeout_seconds")]
    pub pause_retry_timeout_seconds: u64,

    /// Port for standalone DNS proxy
    #[serde(default = "default_standalone_dns_port")]
    pub standalone_dns_port: u16,

    /// Port for standalone HTTP proxy
    #[serde(default = "default_standalone_http_port")]
    pub standalone_http_port: u16,

    /// Bind address for standalone proxy
    #[serde(default = "default_standalone_bind_address")]
    pub standalone_bind_address: String,

    /// Health check interval in seconds
    #[serde(default = "default_health_check_interval_seconds")]
    pub health_check_interval_seconds: u64,

    /// Log all connections
    #[serde(default)]
    pub log_connections: bool,

    /// Log only blocked connections
    #[serde(default = "default_log_blocked_only")]
    pub log_blocked_only: bool,
}

// Default value functions
fn default_daemon_http_url() -> String {
    "http://127.0.0.1:7890".to_string()
}

fn default_daemon_unix_socket() -> PathBuf {
    PathBuf::from("/var/run/aegis/daemon.sock")
}

fn default_daemon_file_path() -> PathBuf {
    PathBuf::from("/var/run/aegis/daemon.fifo")
}

fn default_daemon_probe_timeout_ms() -> u64 {
    1000
}

fn default_daemon_probe_retries() -> u32 {
    3
}

fn default_pause_retry_timeout_seconds() -> u64 {
    30
}

fn default_standalone_dns_port() -> u16 {
    15353
}

fn default_standalone_http_port() -> u16 {
    18080
}

fn default_standalone_bind_address() -> String {
    "127.0.0.1".to_string()
}

fn default_health_check_interval_seconds() -> u64 {
    10
}

fn default_log_blocked_only() -> bool {
    true
}

impl Default for ProxySettings {
    fn default() -> Self {
        Self {
            level: ProxyLevel::DnsOnly,
            mode: ProxyMode::Auto,
            daemon_transport: DaemonTransport::Http,
            daemon_http_url: default_daemon_http_url(),
            daemon_unix_socket: default_daemon_unix_socket(),
            daemon_file_path: default_daemon_file_path(),
            daemon_probe_timeout_ms: default_daemon_probe_timeout_ms(),
            daemon_probe_retries: default_daemon_probe_retries(),
            injection: InjectionStrategy::Standard,
            on_failure: FailurePolicy::FailClosed,
            pause_retry_timeout_seconds: default_pause_retry_timeout_seconds(),
            standalone_dns_port: default_standalone_dns_port(),
            standalone_http_port: default_standalone_http_port(),
            standalone_bind_address: default_standalone_bind_address(),
            health_check_interval_seconds: default_health_check_interval_seconds(),
            log_connections: false,
            log_blocked_only: default_log_blocked_only(),
        }
    }
}

impl ProxySettings {
    /// Create settings with random available ports for testing.
    ///
    /// This is useful for integration tests that run concurrently,
    /// avoiding "Address already in use" errors from fixed ports.
    pub fn with_random_ports() -> Self {
        use std::net::TcpListener;

        // Find available ports by binding to port 0 and reading the assigned port.
        // The ports are released after the TcpListener is dropped, so there's a small
        // race window, but it's acceptable for testing purposes.
        let dns_port = match TcpListener::bind("127.0.0.1:0")
            .and_then(|l| l.local_addr())
            .map(|a| a.port())
        {
            Ok(p) => p,
            Err(_) => return Self::default(),
        };

        let http_port = match TcpListener::bind("127.0.0.1:0")
            .and_then(|l| l.local_addr())
            .map(|a| a.port())
        {
            Ok(p) => p,
            Err(_) => return Self::default(),
        };

        Self {
            standalone_dns_port: dns_port,
            standalone_http_port: http_port,
            ..Default::default()
        }
    }
}

/// Resolved proxy configuration with computed values
#[derive(Debug, Clone)]
pub struct ProxyConfig {
    /// Base settings
    pub settings: ProxySettings,

    /// Resolved daemon endpoint based on transport
    pub resolved_daemon_endpoint: String,

    /// Whether daemon is available (set after probe)
    pub daemon_available: bool,

    /// Effective mode after auto-detection
    pub effective_mode: ProxyMode,
}

impl ProxyConfig {
    /// Create a new ProxyConfig from settings
    pub fn new(settings: ProxySettings) -> Self {
        let resolved_daemon_endpoint = match settings.daemon_transport {
            DaemonTransport::Http => settings.daemon_http_url.clone(),
            DaemonTransport::UnixSocket => {
                format!("unix://{}", settings.daemon_unix_socket.display())
            }
            DaemonTransport::File => {
                format!("file://{}", settings.daemon_file_path.display())
            }
        };

        Self {
            settings,
            resolved_daemon_endpoint,
            daemon_available: false,
            effective_mode: ProxyMode::Auto, // Will be resolved later
        }
    }

    /// Get the proxy URL for injection into environment
    pub fn proxy_url(&self) -> String {
        match self.effective_mode {
            ProxyMode::Daemon => self.settings.daemon_http_url.clone(),
            ProxyMode::Standalone | ProxyMode::Auto => {
                format!(
                    "http://{}:{}",
                    self.settings.standalone_bind_address, self.settings.standalone_http_port
                )
            }
        }
    }
}

/// Configuration loader that merges settings from multiple sources
pub struct ProxyConfigLoader {
    /// Config file paths to try (in order of precedence, later wins)
    config_paths: Vec<PathBuf>,
}

impl ProxyConfigLoader {
    /// Create a new loader with default config paths
    pub fn new() -> Self {
        let mut config_paths = vec![];

        // System-wide config (lowest precedence)
        config_paths.push(PathBuf::from("/etc/aegis/config.yaml"));

        // User config
        if let Some(home) = env::var_os("HOME") {
            config_paths.push(PathBuf::from(home).join(".aegis/config.yaml"));
        }

        // Project-local config (highest precedence)
        config_paths.push(PathBuf::from(".aegis/config.yaml"));

        Self { config_paths }
    }

    /// Add a custom config path
    pub fn with_config_path(mut self, path: PathBuf) -> Self {
        self.config_paths.push(path);
        self
    }

    /// Load and merge configuration from all sources
    pub fn load(&self) -> Result<ProxySettings> {
        let mut settings = ProxySettings::default();

        // Load from config files (later files override earlier ones)
        for path in &self.config_paths {
            if path.exists() {
                if let Ok(file_settings) = self.load_from_file(path) {
                    settings = self.merge_settings(settings, file_settings);
                }
            }
        }

        // Apply environment variable overrides
        settings = self.apply_env_overrides(settings)?;

        Ok(settings)
    }

    /// Load settings from a YAML file
    fn load_from_file(&self, path: &Path) -> Result<PartialProxySettings> {
        let content = std::fs::read_to_string(path)?;

        // Parse the file and look for the proxy section
        let yaml: serde_yaml::Value = serde_yaml::from_str(&content)?;

        if let Some(proxy) = yaml.get("proxy") {
            let settings: PartialProxySettings = serde_yaml::from_value(proxy.clone())?;
            Ok(settings)
        } else {
            // Try parsing the whole file as proxy settings
            let settings: PartialProxySettings = serde_yaml::from_str(&content)?;
            Ok(settings)
        }
    }

    /// Merge two settings, with `overlay` taking precedence
    fn merge_settings(
        &self,
        base: ProxySettings,
        overlay: PartialProxySettings,
    ) -> ProxySettings {
        ProxySettings {
            level: overlay.level.unwrap_or(base.level),
            mode: overlay.mode.unwrap_or(base.mode),
            daemon_transport: overlay.daemon_transport.unwrap_or(base.daemon_transport),
            daemon_http_url: overlay.daemon_http_url.unwrap_or(base.daemon_http_url),
            daemon_unix_socket: overlay.daemon_unix_socket.unwrap_or(base.daemon_unix_socket),
            daemon_file_path: overlay.daemon_file_path.unwrap_or(base.daemon_file_path),
            daemon_probe_timeout_ms: overlay
                .daemon_probe_timeout_ms
                .unwrap_or(base.daemon_probe_timeout_ms),
            daemon_probe_retries: overlay
                .daemon_probe_retries
                .unwrap_or(base.daemon_probe_retries),
            injection: overlay.injection.unwrap_or(base.injection),
            on_failure: overlay.on_failure.unwrap_or(base.on_failure),
            pause_retry_timeout_seconds: overlay
                .pause_retry_timeout_seconds
                .unwrap_or(base.pause_retry_timeout_seconds),
            standalone_dns_port: overlay.standalone_dns_port.unwrap_or(base.standalone_dns_port),
            standalone_http_port: overlay
                .standalone_http_port
                .unwrap_or(base.standalone_http_port),
            standalone_bind_address: overlay
                .standalone_bind_address
                .unwrap_or(base.standalone_bind_address),
            health_check_interval_seconds: overlay
                .health_check_interval_seconds
                .unwrap_or(base.health_check_interval_seconds),
            log_connections: overlay.log_connections.unwrap_or(base.log_connections),
            log_blocked_only: overlay.log_blocked_only.unwrap_or(base.log_blocked_only),
        }
    }

    /// Apply environment variable overrides
    fn apply_env_overrides(&self, mut settings: ProxySettings) -> Result<ProxySettings> {
        if let Ok(val) = env::var("AEGIS_PROXY_LEVEL") {
            settings.level = parse_proxy_level(&val)?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_MODE") {
            settings.mode = parse_proxy_mode(&val)?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_DAEMON_TRANSPORT") {
            settings.daemon_transport = parse_daemon_transport(&val)?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_DAEMON_HTTP_URL") {
            settings.daemon_http_url = val;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_DAEMON_UNIX_SOCKET") {
            settings.daemon_unix_socket = PathBuf::from(val);
        }

        if let Ok(val) = env::var("AEGIS_PROXY_DAEMON_FILE_PATH") {
            settings.daemon_file_path = PathBuf::from(val);
        }

        if let Ok(val) = env::var("AEGIS_PROXY_DAEMON_PROBE_TIMEOUT_MS") {
            settings.daemon_probe_timeout_ms = val
                .parse()
                .map_err(|_| ShellError::Config(format!("Invalid timeout value: {}", val)))?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_DAEMON_PROBE_RETRIES") {
            settings.daemon_probe_retries = val
                .parse()
                .map_err(|_| ShellError::Config(format!("Invalid retries value: {}", val)))?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_INJECTION") {
            settings.injection = parse_injection_strategy(&val)?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_ON_FAILURE") {
            settings.on_failure = parse_failure_policy(&val)?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_PAUSE_RETRY_TIMEOUT_SECONDS") {
            settings.pause_retry_timeout_seconds = val
                .parse()
                .map_err(|_| ShellError::Config(format!("Invalid timeout value: {}", val)))?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_STANDALONE_DNS_PORT") {
            settings.standalone_dns_port = val
                .parse()
                .map_err(|_| ShellError::Config(format!("Invalid port value: {}", val)))?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_STANDALONE_HTTP_PORT") {
            settings.standalone_http_port = val
                .parse()
                .map_err(|_| ShellError::Config(format!("Invalid port value: {}", val)))?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_STANDALONE_BIND_ADDRESS") {
            settings.standalone_bind_address = val;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_HEALTH_CHECK_INTERVAL_SECONDS") {
            settings.health_check_interval_seconds = val
                .parse()
                .map_err(|_| ShellError::Config(format!("Invalid interval value: {}", val)))?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_LOG_CONNECTIONS") {
            settings.log_connections = parse_bool(&val)?;
        }

        if let Ok(val) = env::var("AEGIS_PROXY_LOG_BLOCKED_ONLY") {
            settings.log_blocked_only = parse_bool(&val)?;
        }

        Ok(settings)
    }
}

impl Default for ProxyConfigLoader {
    fn default() -> Self {
        Self::new()
    }
}

/// Partial settings for merging (all fields optional)
#[derive(Debug, Clone, Default, Deserialize)]
struct PartialProxySettings {
    level: Option<ProxyLevel>,
    mode: Option<ProxyMode>,
    daemon_transport: Option<DaemonTransport>,
    daemon_http_url: Option<String>,
    daemon_unix_socket: Option<PathBuf>,
    daemon_file_path: Option<PathBuf>,
    daemon_probe_timeout_ms: Option<u64>,
    daemon_probe_retries: Option<u32>,
    injection: Option<InjectionStrategy>,
    on_failure: Option<FailurePolicy>,
    pause_retry_timeout_seconds: Option<u64>,
    standalone_dns_port: Option<u16>,
    standalone_http_port: Option<u16>,
    standalone_bind_address: Option<String>,
    health_check_interval_seconds: Option<u64>,
    log_connections: Option<bool>,
    log_blocked_only: Option<bool>,
}

// Parsing helper functions
fn parse_proxy_level(s: &str) -> Result<ProxyLevel> {
    match s.to_lowercase().as_str() {
        "dns_only" | "dnsonly" => Ok(ProxyLevel::DnsOnly),
        "full_proxy" | "fullproxy" | "full" => Ok(ProxyLevel::FullProxy),
        "logging_only" | "loggingonly" | "logging" => Ok(ProxyLevel::LoggingOnly),
        _ => Err(ShellError::Config(format!(
            "Invalid proxy level: {}. Expected: dns_only, full_proxy, or logging_only",
            s
        ))),
    }
}

fn parse_proxy_mode(s: &str) -> Result<ProxyMode> {
    match s.to_lowercase().as_str() {
        "auto" => Ok(ProxyMode::Auto),
        "standalone" => Ok(ProxyMode::Standalone),
        "daemon" => Ok(ProxyMode::Daemon),
        _ => Err(ShellError::Config(format!(
            "Invalid proxy mode: {}. Expected: auto, standalone, or daemon",
            s
        ))),
    }
}

fn parse_daemon_transport(s: &str) -> Result<DaemonTransport> {
    match s.to_lowercase().as_str() {
        "http" => Ok(DaemonTransport::Http),
        "unix_socket" | "unixsocket" | "unix" => Ok(DaemonTransport::UnixSocket),
        "file" => Ok(DaemonTransport::File),
        _ => Err(ShellError::Config(format!(
            "Invalid daemon transport: {}. Expected: http, unix_socket, or file",
            s
        ))),
    }
}

fn parse_injection_strategy(s: &str) -> Result<InjectionStrategy> {
    match s.to_lowercase().as_str() {
        "standard" => Ok(InjectionStrategy::Standard),
        "dns_override" | "dnsoverride" | "dns" => Ok(InjectionStrategy::DnsOverride),
        "namespace" | "netns" => Ok(InjectionStrategy::Namespace),
        _ => Err(ShellError::Config(format!(
            "Invalid injection strategy: {}. Expected: standard, dns_override, or namespace",
            s
        ))),
    }
}

fn parse_failure_policy(s: &str) -> Result<FailurePolicy> {
    match s.to_lowercase().as_str() {
        "fail_closed" | "failclosed" | "closed" => Ok(FailurePolicy::FailClosed),
        "fail_open" | "failopen" | "open" => Ok(FailurePolicy::FailOpen),
        "pause_retry" | "pauseretry" | "pause" | "retry" => Ok(FailurePolicy::PauseRetry),
        _ => Err(ShellError::Config(format!(
            "Invalid failure policy: {}. Expected: fail_closed, fail_open, or pause_retry",
            s
        ))),
    }
}

fn parse_bool(s: &str) -> Result<bool> {
    match s.to_lowercase().as_str() {
        "true" | "1" | "yes" | "on" => Ok(true),
        "false" | "0" | "no" | "off" => Ok(false),
        _ => Err(ShellError::Config(format!(
            "Invalid boolean value: {}. Expected: true/false, 1/0, yes/no, or on/off",
            s
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    #[test]
    fn test_default_values() {
        let settings = ProxySettings::default();

        assert_eq!(settings.level, ProxyLevel::DnsOnly);
        assert_eq!(settings.mode, ProxyMode::Auto);
        assert_eq!(settings.daemon_transport, DaemonTransport::Http);
        assert_eq!(settings.daemon_http_url, "http://127.0.0.1:7890");
        assert_eq!(settings.injection, InjectionStrategy::Standard);
        assert_eq!(settings.on_failure, FailurePolicy::FailClosed);
        assert_eq!(settings.standalone_dns_port, 15353);
        assert_eq!(settings.standalone_http_port, 18080);
        assert_eq!(settings.standalone_bind_address, "127.0.0.1");
        assert_eq!(settings.daemon_probe_timeout_ms, 1000);
        assert_eq!(settings.daemon_probe_retries, 3);
        assert!(!settings.log_connections);
        assert!(settings.log_blocked_only);
    }

    #[test]
    fn test_proxy_level_parsing() {
        assert_eq!(parse_proxy_level("dns_only").unwrap(), ProxyLevel::DnsOnly);
        assert_eq!(parse_proxy_level("dnsonly").unwrap(), ProxyLevel::DnsOnly);
        assert_eq!(
            parse_proxy_level("full_proxy").unwrap(),
            ProxyLevel::FullProxy
        );
        assert_eq!(parse_proxy_level("full").unwrap(), ProxyLevel::FullProxy);
        assert_eq!(
            parse_proxy_level("logging_only").unwrap(),
            ProxyLevel::LoggingOnly
        );
        assert_eq!(
            parse_proxy_level("logging").unwrap(),
            ProxyLevel::LoggingOnly
        );
        assert!(parse_proxy_level("invalid").is_err());
    }

    #[test]
    fn test_proxy_mode_parsing() {
        assert_eq!(parse_proxy_mode("auto").unwrap(), ProxyMode::Auto);
        assert_eq!(parse_proxy_mode("standalone").unwrap(), ProxyMode::Standalone);
        assert_eq!(parse_proxy_mode("daemon").unwrap(), ProxyMode::Daemon);
        assert!(parse_proxy_mode("invalid").is_err());
    }

    #[test]
    fn test_daemon_transport_parsing() {
        assert_eq!(parse_daemon_transport("http").unwrap(), DaemonTransport::Http);
        assert_eq!(
            parse_daemon_transport("unix_socket").unwrap(),
            DaemonTransport::UnixSocket
        );
        assert_eq!(
            parse_daemon_transport("unix").unwrap(),
            DaemonTransport::UnixSocket
        );
        assert_eq!(parse_daemon_transport("file").unwrap(), DaemonTransport::File);
        assert!(parse_daemon_transport("invalid").is_err());
    }

    #[test]
    fn test_injection_strategy_parsing() {
        assert_eq!(
            parse_injection_strategy("standard").unwrap(),
            InjectionStrategy::Standard
        );
        assert_eq!(
            parse_injection_strategy("dns_override").unwrap(),
            InjectionStrategy::DnsOverride
        );
        assert_eq!(
            parse_injection_strategy("namespace").unwrap(),
            InjectionStrategy::Namespace
        );
        assert!(parse_injection_strategy("invalid").is_err());
    }

    #[test]
    fn test_failure_policy_parsing() {
        assert_eq!(
            parse_failure_policy("fail_closed").unwrap(),
            FailurePolicy::FailClosed
        );
        assert_eq!(
            parse_failure_policy("fail_open").unwrap(),
            FailurePolicy::FailOpen
        );
        assert_eq!(
            parse_failure_policy("pause_retry").unwrap(),
            FailurePolicy::PauseRetry
        );
        assert!(parse_failure_policy("invalid").is_err());
    }

    #[test]
    fn test_bool_parsing() {
        assert!(parse_bool("true").unwrap());
        assert!(parse_bool("1").unwrap());
        assert!(parse_bool("yes").unwrap());
        assert!(parse_bool("on").unwrap());
        assert!(!parse_bool("false").unwrap());
        assert!(!parse_bool("0").unwrap());
        assert!(!parse_bool("no").unwrap());
        assert!(!parse_bool("off").unwrap());
        assert!(parse_bool("invalid").is_err());
    }

    #[test]
    fn test_env_var_override_level() {
        // Save original value
        let original = env::var("AEGIS_PROXY_LEVEL").ok();

        env::set_var("AEGIS_PROXY_LEVEL", "full_proxy");

        let loader = ProxyConfigLoader::new();
        let mut settings = ProxySettings::default();
        settings = loader.apply_env_overrides(settings).unwrap();

        assert_eq!(settings.level, ProxyLevel::FullProxy);

        // Restore original value
        match original {
            Some(val) => env::set_var("AEGIS_PROXY_LEVEL", val),
            None => env::remove_var("AEGIS_PROXY_LEVEL"),
        }
    }

    #[test]
    fn test_env_var_override_ports() {
        let original_dns = env::var("AEGIS_PROXY_STANDALONE_DNS_PORT").ok();
        let original_http = env::var("AEGIS_PROXY_STANDALONE_HTTP_PORT").ok();

        env::set_var("AEGIS_PROXY_STANDALONE_DNS_PORT", "53535");
        env::set_var("AEGIS_PROXY_STANDALONE_HTTP_PORT", "8888");

        let loader = ProxyConfigLoader::new();
        let mut settings = ProxySettings::default();
        settings = loader.apply_env_overrides(settings).unwrap();

        assert_eq!(settings.standalone_dns_port, 53535);
        assert_eq!(settings.standalone_http_port, 8888);

        // Restore original values
        match original_dns {
            Some(val) => env::set_var("AEGIS_PROXY_STANDALONE_DNS_PORT", val),
            None => env::remove_var("AEGIS_PROXY_STANDALONE_DNS_PORT"),
        }
        match original_http {
            Some(val) => env::set_var("AEGIS_PROXY_STANDALONE_HTTP_PORT", val),
            None => env::remove_var("AEGIS_PROXY_STANDALONE_HTTP_PORT"),
        }
    }

    #[test]
    fn test_env_var_override_booleans() {
        let original_conn = env::var("AEGIS_PROXY_LOG_CONNECTIONS").ok();
        let original_blocked = env::var("AEGIS_PROXY_LOG_BLOCKED_ONLY").ok();

        env::set_var("AEGIS_PROXY_LOG_CONNECTIONS", "true");
        env::set_var("AEGIS_PROXY_LOG_BLOCKED_ONLY", "false");

        let loader = ProxyConfigLoader::new();
        let mut settings = ProxySettings::default();
        settings = loader.apply_env_overrides(settings).unwrap();

        assert!(settings.log_connections);
        assert!(!settings.log_blocked_only);

        // Restore original values
        match original_conn {
            Some(val) => env::set_var("AEGIS_PROXY_LOG_CONNECTIONS", val),
            None => env::remove_var("AEGIS_PROXY_LOG_CONNECTIONS"),
        }
        match original_blocked {
            Some(val) => env::set_var("AEGIS_PROXY_LOG_BLOCKED_ONLY", val),
            None => env::remove_var("AEGIS_PROXY_LOG_BLOCKED_ONLY"),
        }
    }

    #[test]
    fn test_proxy_config_resolved_endpoint() {
        let mut settings = ProxySettings::default();

        // Test HTTP transport
        settings.daemon_transport = DaemonTransport::Http;
        let config = ProxyConfig::new(settings.clone());
        assert_eq!(config.resolved_daemon_endpoint, "http://127.0.0.1:7890");

        // Test Unix socket transport
        settings.daemon_transport = DaemonTransport::UnixSocket;
        let config = ProxyConfig::new(settings.clone());
        assert!(config.resolved_daemon_endpoint.starts_with("unix://"));

        // Test file transport
        settings.daemon_transport = DaemonTransport::File;
        let config = ProxyConfig::new(settings);
        assert!(config.resolved_daemon_endpoint.starts_with("file://"));
    }

    #[test]
    fn test_proxy_config_proxy_url() {
        let settings = ProxySettings::default();
        let mut config = ProxyConfig::new(settings);

        config.effective_mode = ProxyMode::Standalone;
        assert_eq!(config.proxy_url(), "http://127.0.0.1:18080");

        config.effective_mode = ProxyMode::Daemon;
        assert_eq!(config.proxy_url(), "http://127.0.0.1:7890");
    }

    #[test]
    fn test_settings_serialization() {
        let settings = ProxySettings::default();
        let yaml = serde_yaml::to_string(&settings).unwrap();

        assert!(yaml.contains("level:"));
        assert!(yaml.contains("mode:"));
        assert!(yaml.contains("daemon_http_url:"));

        let parsed: ProxySettings = serde_yaml::from_str(&yaml).unwrap();
        assert_eq!(parsed.level, settings.level);
        assert_eq!(parsed.mode, settings.mode);
        assert_eq!(parsed.daemon_http_url, settings.daemon_http_url);
    }

    #[test]
    fn test_config_loader_default_paths() {
        let loader = ProxyConfigLoader::new();

        // Should have at least system, user, and local paths
        assert!(loader.config_paths.len() >= 2);
        assert!(loader.config_paths.iter().any(|p| p == Path::new("/etc/aegis/config.yaml")));
        assert!(loader.config_paths.iter().any(|p| p == Path::new(".aegis/config.yaml")));
    }

    #[test]
    fn test_config_loader_with_custom_path() {
        let loader = ProxyConfigLoader::new()
            .with_config_path(PathBuf::from("/custom/path.yaml"));

        assert!(loader.config_paths.iter().any(|p| p == Path::new("/custom/path.yaml")));
    }

    #[test]
    fn test_loader_loads_defaults_when_no_files() {
        // Clear any environment variables that might affect the test
        let env_vars = [
            "AEGIS_PROXY_LEVEL",
            "AEGIS_PROXY_MODE",
            "AEGIS_PROXY_STANDALONE_DNS_PORT",
        ];
        let originals: Vec<_> = env_vars
            .iter()
            .map(|k| (k, env::var(k).ok()))
            .collect();

        for var in &env_vars {
            env::remove_var(var);
        }

        // Create loader with non-existent paths only
        let loader = ProxyConfigLoader {
            config_paths: vec![
                PathBuf::from("/nonexistent/path1.yaml"),
                PathBuf::from("/nonexistent/path2.yaml"),
            ],
        };

        let settings = loader.load().unwrap();

        // Should have default values
        assert_eq!(settings.level, ProxyLevel::DnsOnly);
        assert_eq!(settings.mode, ProxyMode::Auto);
        assert_eq!(settings.standalone_dns_port, 15353);

        // Restore environment variables
        for (key, value) in originals {
            match value {
                Some(val) => env::set_var(key, val),
                None => env::remove_var(key),
            }
        }
    }

    #[test]
    fn test_with_random_ports() {
        let settings1 = ProxySettings::with_random_ports();
        let settings2 = ProxySettings::with_random_ports();

        // Some execution environments forbid binding sockets (e.g. sandboxed CI).
        // In that case we fall back to defaults and skip the randomness assertions.
        if settings1.standalone_dns_port == default_standalone_dns_port()
            || settings1.standalone_http_port == default_standalone_http_port()
        {
            return;
        }

        // Ports should be non-zero (valid ports)
        assert_ne!(settings1.standalone_dns_port, 0);
        assert_ne!(settings1.standalone_http_port, 0);
        assert_ne!(settings2.standalone_dns_port, 0);
        assert_ne!(settings2.standalone_http_port, 0);

        // DNS and HTTP ports should be different from each other
        assert_ne!(settings1.standalone_dns_port, settings1.standalone_http_port);
        assert_ne!(settings2.standalone_dns_port, settings2.standalone_http_port);

        // Ports should be different from defaults
        assert_ne!(settings1.standalone_dns_port, 15353);
        assert_ne!(settings1.standalone_http_port, 18080);

        // Other settings should have default values
        assert_eq!(settings1.level, ProxyLevel::DnsOnly);
        assert_eq!(settings1.mode, ProxyMode::Auto);
        assert_eq!(settings1.standalone_bind_address, "127.0.0.1");
    }
}

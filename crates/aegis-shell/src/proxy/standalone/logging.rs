//! Logging-only proxy backend
//!
//! Provides transparent pass-through with full connection logging. This backend
//! never blocks any traffic - it simply logs all connections for auditing purposes.
//!
//! # Architecture
//!
//! ```text
//! ┌──────────────────┐
//! │   Agent Process  │
//! └────────┬─────────┘
//!          │ All Traffic
//!          ▼
//! ┌──────────────────┐    ┌─────────────────┐
//! │   LoggingProxy   │───>│   Upstream      │
//! │   (Log + Allow)  │<───│   (DNS/HTTP)    │
//! └────────┬─────────┘    └─────────────────┘
//!          │
//!          ▼
//!   All connections: Forward + Log (Action::Logged)
//! ```
//!
//! # Usage
//!
//! ```ignore
//! use aegis_shell::proxy::standalone::LoggingProxy;
//!
//! let proxy = LoggingProxy::new();
//! let endpoint = proxy.start(&config).await?;
//!
//! // Agent uses endpoint for traffic - nothing is blocked
//! // All connections are logged for later review
//! ```

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;

use async_trait::async_trait;
use chrono::Utc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream, UdpSocket};
use tokio::sync::{broadcast, RwLock};
use tracing::{debug, error, info, trace, warn};

use aegis_proxy_core::dns::parse_dns_query;
use aegis_proxy_core::log::{Action, Protocol};
use aegis_proxy_core::sni::{extract_sni, is_tls_client_hello};

use crate::proxy::backend::{HealthStatus, ProxyBackend, ProxyConfig, RunRegistration};
use crate::proxy::endpoint::ProxyEndpoint;
use crate::proxy::error::{ProxyError, Result};

/// Default upstream DNS server (Google Public DNS)
pub const DEFAULT_UPSTREAM_DNS: &str = "8.8.8.8:53";

/// Default bind address for DNS proxy
pub const DEFAULT_DNS_BIND: &str = "127.0.0.1:5353";

/// Default bind address for HTTP proxy
pub const DEFAULT_HTTP_BIND: &str = "127.0.0.1:8080";

/// Maximum DNS packet size (RFC 1035 recommends 512 for UDP)
const DNS_MAX_SIZE: usize = 512;

/// Buffer size for TCP connections
const TCP_BUFFER_SIZE: usize = 8192;

/// A log entry for connections (local type)
#[derive(Debug, Clone)]
pub struct ConnectionLogEntry {
    /// Timestamp of the connection
    pub timestamp: chrono::DateTime<Utc>,
    /// Run ID that made the connection (if known)
    pub run_id: String,
    /// Target host
    pub host: String,
    /// Target port
    pub port: u16,
    /// Protocol used
    pub protocol: Protocol,
    /// Action taken (always Logged for this proxy)
    pub action: Action,
    /// Reason for action
    pub reason: String,
    /// Bytes transferred (if tracked)
    pub bytes_transferred: Option<u64>,
    /// Connection duration in milliseconds
    pub duration_ms: Option<u64>,
}

/// Logging-only proxy backend
///
/// This proxy logs all connections but never blocks anything. It's useful for
/// auditing agent behavior without restricting network access.
pub struct LoggingProxy {
    /// Address to bind the HTTP/HTTPS proxy to
    http_bind: SocketAddr,
    /// Address to bind the DNS proxy to
    dns_bind: SocketAddr,
    /// Upstream DNS server for forwarding queries
    upstream_dns: SocketAddr,
    /// Connection log entries
    log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
    /// Registered runs (for attribution)
    runs: Arc<RwLock<HashMap<String, RunRegistration>>>,
    /// Shutdown signal sender
    shutdown_tx: Arc<RwLock<Option<broadcast::Sender<()>>>>,
    /// Health status
    health: Arc<RwLock<HealthStatus>>,
}

impl LoggingProxy {
    /// Create a new logging proxy with default addresses
    pub fn new() -> Self {
        Self::with_addresses(
            DEFAULT_HTTP_BIND.parse().expect("valid default HTTP bind"),
            DEFAULT_DNS_BIND.parse().expect("valid default DNS bind"),
            DEFAULT_UPSTREAM_DNS.parse().expect("valid default upstream DNS"),
        )
    }

    /// Create a new logging proxy with custom addresses
    pub fn with_addresses(
        http_bind: SocketAddr,
        dns_bind: SocketAddr,
        upstream_dns: SocketAddr,
    ) -> Self {
        Self {
            http_bind,
            dns_bind,
            upstream_dns,
            log: Arc::new(RwLock::new(Vec::new())),
            runs: Arc::new(RwLock::new(HashMap::new())),
            shutdown_tx: Arc::new(RwLock::new(None)),
            health: Arc::new(RwLock::new(HealthStatus::Unhealthy {
                reason: "Not started".to_string(),
                since: Utc::now(),
            })),
        }
    }

    /// Get the HTTP bind address
    pub fn http_bind(&self) -> SocketAddr {
        self.http_bind
    }

    /// Get the DNS bind address
    pub fn dns_bind(&self) -> SocketAddr {
        self.dns_bind
    }

    /// Get the upstream DNS address
    pub fn upstream_dns(&self) -> SocketAddr {
        self.upstream_dns
    }

    /// Add a log entry
    async fn add_log_entry(log: &Arc<RwLock<Vec<ConnectionLogEntry>>>, entry: ConnectionLogEntry) {
        let mut log_guard = log.write().await;
        log_guard.push(entry);

        // Keep log size bounded
        if log_guard.len() > 10000 {
            log_guard.drain(0..1000);
        }
    }

    /// Spawn the DNS handler task
    async fn spawn_dns_handler(
        socket: Arc<UdpSocket>,
        upstream_dns: SocketAddr,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
        health: Arc<RwLock<HealthStatus>>,
        mut shutdown_rx: broadcast::Receiver<()>,
    ) {
        let mut buf = [0u8; DNS_MAX_SIZE];

        // Create upstream socket
        let upstream_socket = match UdpSocket::bind("0.0.0.0:0").await {
            Ok(s) => Arc::new(s),
            Err(e) => {
                error!("Failed to create upstream socket: {}", e);
                *health.write().await = HealthStatus::Unhealthy {
                    reason: format!("Upstream socket failed: {}", e),
                    since: Utc::now(),
                };
                return;
            }
        };

        info!("DNS handler started (logging mode - no blocking)");

        loop {
            tokio::select! {
                // Shutdown signal
                _ = shutdown_rx.recv() => {
                    info!("DNS handler received shutdown signal");
                    break;
                }

                // Incoming DNS query
                result = socket.recv_from(&mut buf) => {
                    match result {
                        Ok((len, src)) => {
                            let query = buf[..len].to_vec();
                            let socket_clone = Arc::clone(&socket);
                            let upstream_clone = Arc::clone(&upstream_socket);
                            let log_clone = Arc::clone(&log);

                            // Handle query in a separate task
                            tokio::spawn(async move {
                                Self::handle_dns_query(
                                    query,
                                    src,
                                    upstream_dns,
                                    socket_clone,
                                    upstream_clone,
                                    log_clone,
                                ).await;
                            });
                        }
                        Err(e) => {
                            warn!("Error receiving DNS query: {}", e);
                        }
                    }
                }
            }
        }

        info!("DNS handler stopped");
    }

    /// Handle a single DNS query - always forward, always log
    async fn handle_dns_query(
        query: Vec<u8>,
        src: SocketAddr,
        upstream_dns: SocketAddr,
        socket: Arc<UdpSocket>,
        upstream_socket: Arc<UdpSocket>,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
    ) {
        let start = std::time::Instant::now();

        // Parse the domain from the query (for logging)
        let domain = parse_dns_query(&query).unwrap_or_else(|| "<unparseable>".to_string());

        debug!(domain = %domain, src = %src, "DNS query received (logging mode)");

        // Always forward to upstream - never block
        match Self::forward_dns(&query, src, upstream_dns, &socket, &upstream_socket).await {
            Ok(_) => {
                let duration = start.elapsed();

                // Log the query with Action::Logged
                let entry = ConnectionLogEntry {
                    timestamp: Utc::now(),
                    run_id: "unknown".to_string(),
                    host: domain.clone(),
                    port: 53,
                    protocol: Protocol::Dns,
                    action: Action::Logged,
                    reason: "Audit mode".to_string(),
                    bytes_transferred: Some(query.len() as u64),
                    duration_ms: Some(duration.as_millis() as u64),
                };

                Self::add_log_entry(&log, entry).await;
                trace!(domain = %domain, "DNS query forwarded and logged");
            }
            Err(e) => {
                warn!(domain = %domain, error = %e, "Failed to forward DNS query");
            }
        }
    }

    /// Forward a DNS query to upstream and relay the response
    async fn forward_dns(
        query: &[u8],
        src: SocketAddr,
        upstream_dns: SocketAddr,
        client_socket: &UdpSocket,
        upstream_socket: &UdpSocket,
    ) -> std::io::Result<()> {
        // Send to upstream
        upstream_socket.send_to(query, upstream_dns).await?;

        // Receive response (with timeout)
        let mut response_buf = [0u8; DNS_MAX_SIZE];
        let response_future = upstream_socket.recv_from(&mut response_buf);

        match tokio::time::timeout(std::time::Duration::from_secs(5), response_future).await {
            Ok(Ok((len, _))) => {
                // Relay response to client
                client_socket.send_to(&response_buf[..len], src).await?;
                Ok(())
            }
            Ok(Err(e)) => Err(e),
            Err(_) => Err(std::io::Error::new(
                std::io::ErrorKind::TimedOut,
                "DNS upstream timeout",
            )),
        }
    }

    /// Spawn the HTTP/HTTPS handler task
    async fn spawn_http_handler(
        listener: TcpListener,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
        health: Arc<RwLock<HealthStatus>>,
        mut shutdown_rx: broadcast::Receiver<()>,
    ) {
        info!("HTTP handler started (logging mode - no blocking)");

        loop {
            tokio::select! {
                // Shutdown signal
                _ = shutdown_rx.recv() => {
                    info!("HTTP handler received shutdown signal");
                    break;
                }

                // Incoming connection
                result = listener.accept() => {
                    match result {
                        Ok((stream, src)) => {
                            let log_clone = Arc::clone(&log);

                            // Handle connection in a separate task
                            tokio::spawn(async move {
                                if let Err(e) = Self::handle_http_connection(
                                    stream,
                                    src,
                                    log_clone,
                                ).await {
                                    debug!(src = %src, error = %e, "Connection handling error");
                                }
                            });
                        }
                        Err(e) => {
                            warn!("Error accepting connection: {}", e);
                        }
                    }
                }
            }
        }

        // Update health on shutdown
        *health.write().await = HealthStatus::Unhealthy {
            reason: "Shutdown".to_string(),
            since: Utc::now(),
        };

        info!("HTTP handler stopped");
    }

    /// Handle an HTTP/HTTPS connection - always forward, always log
    async fn handle_http_connection(
        mut client: TcpStream,
        src: SocketAddr,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
    ) -> std::io::Result<()> {
        let start = std::time::Instant::now();

        // Peek at the first bytes to determine protocol
        let mut peek_buf = [0u8; TCP_BUFFER_SIZE];
        let peek_len = client.peek(&mut peek_buf).await?;

        if peek_len == 0 {
            return Ok(());
        }

        let data = &peek_buf[..peek_len];

        // Determine destination and protocol
        let (destination, port, protocol) = if is_tls_client_hello(data) {
            // TLS/HTTPS - extract SNI
            let sni = extract_sni(data).unwrap_or_else(|| "<no-sni>".to_string());
            (sni, 443u16, Protocol::Https)
        } else if data.starts_with(b"CONNECT ") {
            // HTTP CONNECT method (explicit proxy)
            Self::parse_connect_request(data)?
        } else {
            // Plain HTTP - extract Host header
            Self::parse_http_host(data)?
        };

        debug!(
            src = %src,
            destination = %destination,
            port = %port,
            protocol = %protocol,
            "Connection received (logging mode)"
        );

        // Log the connection with Action::Logged
        let entry = ConnectionLogEntry {
            timestamp: Utc::now(),
            run_id: "unknown".to_string(),
            host: destination.clone(),
            port,
            protocol,
            action: Action::Logged,
            reason: "Audit mode".to_string(),
            bytes_transferred: None, // Will be updated after transfer
            duration_ms: None,
        };

        // Always forward the connection
        let transfer_result = if protocol == Protocol::Https && data.starts_with(b"CONNECT ") {
            // HTTP CONNECT tunnel
            Self::handle_connect_tunnel(&mut client, &destination, port).await
        } else if is_tls_client_hello(data) {
            // Direct TLS connection (transparent proxy)
            Self::handle_transparent_tls(&mut client, &destination, port).await
        } else {
            // Plain HTTP
            Self::handle_plain_http(&mut client, &destination, port).await
        };

        let duration = start.elapsed();
        let bytes = transfer_result.unwrap_or(0);

        // Update log entry with final stats
        let final_entry = ConnectionLogEntry {
            bytes_transferred: Some(bytes),
            duration_ms: Some(duration.as_millis() as u64),
            ..entry
        };

        Self::add_log_entry(&log, final_entry).await;

        Ok(())
    }

    /// Parse CONNECT request to extract destination
    fn parse_connect_request(data: &[u8]) -> std::io::Result<(String, u16, Protocol)> {
        let request = String::from_utf8_lossy(data);
        let first_line = request.lines().next().unwrap_or("");

        // CONNECT host:port HTTP/1.1
        let parts: Vec<&str> = first_line.split_whitespace().collect();
        if parts.len() >= 2 {
            let host_port = parts[1];
            if let Some((host, port_str)) = host_port.rsplit_once(':') {
                let port = port_str.parse().unwrap_or(443);
                return Ok((host.to_string(), port, Protocol::from_port(port)));
            }
        }

        Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            "Invalid CONNECT request",
        ))
    }

    /// Parse HTTP Host header to extract destination
    fn parse_http_host(data: &[u8]) -> std::io::Result<(String, u16, Protocol)> {
        let request = String::from_utf8_lossy(data);

        for line in request.lines() {
            let line_lower = line.to_lowercase();
            if line_lower.starts_with("host:") {
                let host_value = line[5..].trim();
                if let Some((host, port_str)) = host_value.rsplit_once(':') {
                    let port = port_str.parse().unwrap_or(80);
                    return Ok((host.to_string(), port, Protocol::Http));
                } else {
                    return Ok((host_value.to_string(), 80, Protocol::Http));
                }
            }
        }

        Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            "No Host header found",
        ))
    }

    /// Handle HTTP CONNECT tunnel
    async fn handle_connect_tunnel(
        client: &mut TcpStream,
        destination: &str,
        port: u16,
    ) -> std::io::Result<u64> {
        // Connect to upstream
        let target = format!("{}:{}", destination, port);
        let mut upstream = TcpStream::connect(&target).await?;

        // Read and discard the CONNECT request from client
        let mut request_buf = vec![0u8; TCP_BUFFER_SIZE];
        let mut total_read = 0;
        loop {
            let n = client.read(&mut request_buf).await?;
            total_read += n;
            // Look for end of HTTP headers
            if request_buf[..n].windows(4).any(|w| w == b"\r\n\r\n") {
                break;
            }
            if n == 0 || total_read > 65536 {
                break;
            }
        }

        // Send 200 Connection Established
        client
            .write_all(b"HTTP/1.1 200 Connection Established\r\n\r\n")
            .await?;

        // Bidirectional copy
        let (mut client_read, mut client_write) = client.split();
        let (mut upstream_read, mut upstream_write) = upstream.split();

        let client_to_upstream = tokio::io::copy(&mut client_read, &mut upstream_write);
        let upstream_to_client = tokio::io::copy(&mut upstream_read, &mut client_write);

        let (c2u, u2c) = tokio::join!(client_to_upstream, upstream_to_client);

        Ok(c2u.unwrap_or(0) + u2c.unwrap_or(0))
    }

    /// Handle transparent TLS connection
    async fn handle_transparent_tls(
        client: &mut TcpStream,
        destination: &str,
        port: u16,
    ) -> std::io::Result<u64> {
        // Connect to upstream
        let target = format!("{}:{}", destination, port);
        let mut upstream = TcpStream::connect(&target).await?;

        // Bidirectional copy (pass through TLS unchanged)
        let (mut client_read, mut client_write) = client.split();
        let (mut upstream_read, mut upstream_write) = upstream.split();

        let client_to_upstream = tokio::io::copy(&mut client_read, &mut upstream_write);
        let upstream_to_client = tokio::io::copy(&mut upstream_read, &mut client_write);

        let (c2u, u2c) = tokio::join!(client_to_upstream, upstream_to_client);

        Ok(c2u.unwrap_or(0) + u2c.unwrap_or(0))
    }

    /// Handle plain HTTP connection
    async fn handle_plain_http(
        client: &mut TcpStream,
        destination: &str,
        port: u16,
    ) -> std::io::Result<u64> {
        // Connect to upstream
        let target = format!("{}:{}", destination, port);
        let mut upstream = TcpStream::connect(&target).await?;

        // Bidirectional copy
        let (mut client_read, mut client_write) = client.split();
        let (mut upstream_read, mut upstream_write) = upstream.split();

        let client_to_upstream = tokio::io::copy(&mut client_read, &mut upstream_write);
        let upstream_to_client = tokio::io::copy(&mut upstream_read, &mut client_write);

        let (c2u, u2c) = tokio::join!(client_to_upstream, upstream_to_client);

        Ok(c2u.unwrap_or(0) + u2c.unwrap_or(0))
    }
}

impl Default for LoggingProxy {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl ProxyBackend for LoggingProxy {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        // Parse addresses from config if provided
        let http_bind = config
            .http_listen
            .parse::<SocketAddr>()
            .unwrap_or(self.http_bind);

        let dns_bind = config
            .dns_listen
            .parse::<SocketAddr>()
            .unwrap_or(self.dns_bind);

        let upstream_dns = config
            .upstream_dns
            .parse::<SocketAddr>()
            .unwrap_or(self.upstream_dns);

        info!(
            http = %http_bind,
            dns = %dns_bind,
            upstream_dns = %upstream_dns,
            "Starting logging proxy (audit mode - no blocking)"
        );

        // Bind UDP socket for DNS
        let dns_socket = UdpSocket::bind(dns_bind).await.map_err(|e| {
            ProxyError::BindFailed {
                addr: dns_bind,
                source: e,
            }
        })?;
        let dns_socket = Arc::new(dns_socket);
        let dns_local_addr = dns_socket.local_addr().map_err(ProxyError::Io)?;

        // Bind TCP listener for HTTP/HTTPS
        let http_listener = TcpListener::bind(http_bind).await.map_err(|e| {
            ProxyError::BindFailed {
                addr: http_bind,
                source: e,
            }
        })?;
        let http_local_addr = http_listener.local_addr().map_err(ProxyError::Io)?;

        info!(
            dns = %dns_local_addr,
            http = %http_local_addr,
            "Logging proxy bound successfully"
        );

        // Create shutdown channel
        let (shutdown_tx, shutdown_rx1) = broadcast::channel(1);
        let shutdown_rx2 = shutdown_tx.subscribe();
        *self.shutdown_tx.write().await = Some(shutdown_tx);

        // Update health to healthy
        *self.health.write().await = HealthStatus::Healthy;

        // Spawn DNS handler
        let log_dns = Arc::clone(&self.log);
        let health_dns = Arc::clone(&self.health);
        tokio::spawn(async move {
            Self::spawn_dns_handler(dns_socket, upstream_dns, log_dns, health_dns, shutdown_rx1)
                .await;
        });

        // Spawn HTTP handler
        let log_http = Arc::clone(&self.log);
        let health_http = Arc::clone(&self.health);
        tokio::spawn(async move {
            Self::spawn_http_handler(http_listener, log_http, health_http, shutdown_rx2).await;
        });

        // Return endpoint with both DNS and HTTP proxy configured
        Ok(ProxyEndpoint {
            http_proxy: Some(http_local_addr),
            https_proxy: Some(http_local_addr),
            dns_server: Some(dns_local_addr),
            no_proxy: vec![],
        })
    }

    async fn register_run(&self, run: &RunRegistration) -> Result<()> {
        let mut runs = self.runs.write().await;
        runs.insert(run.run_id.clone(), run.clone());
        debug!(run_id = %run.run_id, "Registered run with logging proxy");
        Ok(())
    }

    async fn unregister_run(&self, run_id: &str) -> Result<()> {
        let mut runs = self.runs.write().await;
        runs.remove(run_id);
        debug!(run_id = %run_id, "Unregistered run from logging proxy");
        Ok(())
    }

    async fn health(&self) -> HealthStatus {
        self.health.read().await.clone()
    }

    async fn connection_log(
        &self,
        limit: usize,
    ) -> Result<Vec<crate::proxy::backend::ConnectionLogEntry>> {
        let log = self.log.read().await;
        let entries: Vec<_> = log
            .iter()
            .rev()
            .take(limit)
            .map(|e| crate::proxy::backend::ConnectionLogEntry {
                timestamp: e.timestamp,
                run_id: e.run_id.clone(),
                host: e.host.clone(),
                port: e.port,
                allowed: true, // Always allowed in logging mode
                matched_rule: Some(e.reason.clone()),
                bytes_transferred: e.bytes_transferred,
                duration_ms: e.duration_ms,
            })
            .collect();
        Ok(entries)
    }

    async fn shutdown(&self) -> Result<()> {
        info!("Shutting down logging proxy");

        if let Some(tx) = self.shutdown_tx.write().await.take() {
            let _ = tx.send(());
        }

        // Update health status
        *self.health.write().await = HealthStatus::Unhealthy {
            reason: "Shutdown".to_string(),
            since: Utc::now(),
        };

        Ok(())
    }

    fn name(&self) -> &'static str {
        "logging"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[tokio::test]
    async fn test_logging_proxy_creation() {
        let proxy = LoggingProxy::new();

        assert_eq!(proxy.name(), "logging");
        assert_eq!(
            proxy.http_bind(),
            DEFAULT_HTTP_BIND.parse::<SocketAddr>().unwrap()
        );
        assert_eq!(
            proxy.dns_bind(),
            DEFAULT_DNS_BIND.parse::<SocketAddr>().unwrap()
        );
        assert_eq!(
            proxy.upstream_dns(),
            DEFAULT_UPSTREAM_DNS.parse::<SocketAddr>().unwrap()
        );
    }

    #[tokio::test]
    async fn test_logging_proxy_custom_addresses() {
        let http_bind: SocketAddr = "127.0.0.1:18080".parse().unwrap();
        let dns_bind: SocketAddr = "127.0.0.1:15353".parse().unwrap();
        let upstream: SocketAddr = "1.1.1.1:53".parse().unwrap();

        let proxy = LoggingProxy::with_addresses(http_bind, dns_bind, upstream);

        assert_eq!(proxy.http_bind(), http_bind);
        assert_eq!(proxy.dns_bind(), dns_bind);
        assert_eq!(proxy.upstream_dns(), upstream);
    }

    #[tokio::test]
    async fn test_logging_proxy_start_and_shutdown() {
        let proxy = LoggingProxy::new();

        let config = ProxyConfig {
            enabled: true,
            dns_listen: "127.0.0.1:0".to_string(),
            http_listen: "127.0.0.1:0".to_string(),
            upstream_dns: DEFAULT_UPSTREAM_DNS.to_string(),
            fail_closed_loopback_unattributed: true,
            record_allowed: false,
            record_denied: true,
        };

        let endpoint = match proxy.start(&config).await {
            Ok(endpoint) => endpoint,
            Err(ProxyError::BindFailed { source, .. })
                if source.kind() == std::io::ErrorKind::PermissionDenied =>
            {
                return;
            }
            Err(e) => panic!("Failed to start logging proxy: {e:?}"),
        };

        // Should have both DNS and HTTP endpoints set
        assert!(endpoint.dns_server.is_some());
        assert!(endpoint.http_proxy.is_some());
        assert!(endpoint.https_proxy.is_some());

        // Give time for handlers to start
        tokio::time::sleep(Duration::from_millis(50)).await;

        // Health should be healthy
        let health = proxy.health().await;
        assert!(health.is_healthy());

        // Shutdown
        proxy.shutdown().await.unwrap();

        // Give time for shutdown
        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    #[tokio::test]
    async fn test_logging_proxy_register_run() {
        let proxy = LoggingProxy::new();

        let reg = RunRegistration::new("run-123", "default", "/workspace", "test");

        proxy.register_run(&reg).await.unwrap();
        proxy.unregister_run("run-123").await.unwrap();
    }

    #[tokio::test]
    async fn test_logging_proxy_connection_log() {
        let proxy = LoggingProxy::new();

        // Add some test entries
        {
            let mut log = proxy.log.write().await;
            log.push(ConnectionLogEntry {
                timestamp: Utc::now(),
                run_id: "run-1".to_string(),
                host: "github.com".to_string(),
                port: 443,
                protocol: Protocol::Https,
                action: Action::Logged,
                reason: "Audit mode".to_string(),
                bytes_transferred: Some(1024),
                duration_ms: Some(50),
            });
            log.push(ConnectionLogEntry {
                timestamp: Utc::now(),
                run_id: "run-2".to_string(),
                host: "api.anthropic.com".to_string(),
                port: 443,
                protocol: Protocol::Https,
                action: Action::Logged,
                reason: "Audit mode".to_string(),
                bytes_transferred: Some(2048),
                duration_ms: Some(100),
            });
        }

        let entries = proxy.connection_log(10).await.unwrap();
        assert_eq!(entries.len(), 2);

        // All entries should be allowed (logging mode never blocks)
        assert!(entries.iter().all(|e| e.allowed));

        // Most recent first
        assert_eq!(entries[0].host, "api.anthropic.com");
        assert_eq!(entries[1].host, "github.com");
    }

    #[tokio::test]
    async fn test_parse_connect_request() {
        let request = b"CONNECT api.github.com:443 HTTP/1.1\r\nHost: api.github.com:443\r\n\r\n";
        let (host, port, protocol) = LoggingProxy::parse_connect_request(request).unwrap();

        assert_eq!(host, "api.github.com");
        assert_eq!(port, 443);
        assert_eq!(protocol, Protocol::Https);
    }

    #[tokio::test]
    async fn test_parse_http_host() {
        let request = b"GET / HTTP/1.1\r\nHost: example.com\r\n\r\n";
        let (host, port, protocol) = LoggingProxy::parse_http_host(request).unwrap();

        assert_eq!(host, "example.com");
        assert_eq!(port, 80);
        assert_eq!(protocol, Protocol::Http);
    }

    #[tokio::test]
    async fn test_parse_http_host_with_port() {
        let request = b"GET / HTTP/1.1\r\nHost: example.com:8080\r\n\r\n";
        let (host, port, protocol) = LoggingProxy::parse_http_host(request).unwrap();

        assert_eq!(host, "example.com");
        assert_eq!(port, 8080);
        assert_eq!(protocol, Protocol::Http);
    }

    // Integration test with actual DNS query
    #[tokio::test]
    async fn test_logging_proxy_dns_forwarding() {
        let proxy = LoggingProxy::new();

        let config = ProxyConfig {
            enabled: true,
            dns_listen: "127.0.0.1:0".to_string(),
            http_listen: "127.0.0.1:0".to_string(),
            upstream_dns: DEFAULT_UPSTREAM_DNS.to_string(),
            fail_closed_loopback_unattributed: true,
            record_allowed: false,
            record_denied: true,
        };

        let endpoint = match proxy.start(&config).await {
            Ok(endpoint) => endpoint,
            Err(ProxyError::BindFailed { source, .. })
                if source.kind() == std::io::ErrorKind::PermissionDenied =>
            {
                return;
            }
            Err(e) => panic!("Failed to start logging proxy: {e:?}"),
        };
        let dns_addr = endpoint.dns_server.unwrap();

        // Give time for handler to start
        tokio::time::sleep(Duration::from_millis(100)).await;

        // Create a DNS query for a domain that would normally be blocked
        // In logging mode, it should be forwarded anyway
        let query = build_dns_query("example.com");

        // Create client socket
        let client = match UdpSocket::bind("127.0.0.1:0").await {
            Ok(client) => client,
            Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => {
                proxy.shutdown().await.unwrap();
                return;
            }
            Err(e) => panic!("Failed to bind DNS client socket: {e:?}"),
        };

        // Send query (may fail in locked-down CI/sandboxes)
        if let Err(e) = client.send_to(&query, dns_addr).await {
            eprintln!("DNS send error (acceptable in CI): {}", e);
            proxy.shutdown().await.unwrap();
            return;
        }

        // Wait for response (should get actual DNS response, not NXDOMAIN)
        let mut buf = [0u8; 512];
        let recv_future = client.recv_from(&mut buf);

        match tokio::time::timeout(Duration::from_secs(5), recv_future).await {
            Ok(Ok((len, _))) => {
                // Should receive a response (not NXDOMAIN because logging mode forwards everything)
                let response = &buf[..len];

                // Check it's a valid DNS response (QR bit set)
                assert_eq!(response[2] & 0x80, 0x80, "Should be a response (QR=1)");
            }
            Ok(Err(e)) => {
                // May fail if no network, which is OK for unit tests
                eprintln!("Network error (acceptable in CI): {}", e);
            }
            Err(_) => {
                // Timeout is acceptable if upstream DNS is unreachable
                eprintln!("DNS timeout (acceptable in CI without network)");
            }
        }

        // Check that the query was logged
        tokio::time::sleep(Duration::from_millis(100)).await;
        let entries = proxy.connection_log(10).await.unwrap();

        // Entry should exist and be allowed (audit mode)
        if !entries.is_empty() {
            assert!(entries[0].allowed);
        }

        // Cleanup
        proxy.shutdown().await.unwrap();
    }

    /// Build a simple DNS query for testing
    fn build_dns_query(domain: &str) -> Vec<u8> {
        let mut query = Vec::new();

        // Header (12 bytes)
        query.extend_from_slice(&[
            0x12, 0x34, // Transaction ID
            0x01, 0x00, // Flags (standard query)
            0x00, 0x01, // Questions: 1
            0x00, 0x00, // Answers: 0
            0x00, 0x00, // Authority: 0
            0x00, 0x00, // Additional: 0
        ]);

        // Question section (domain name)
        for part in domain.split('.') {
            query.push(part.len() as u8);
            query.extend_from_slice(part.as_bytes());
        }
        query.push(0x00); // Root label

        // QTYPE (A record) and QCLASS (IN)
        query.extend_from_slice(&[0x00, 0x01, 0x00, 0x01]);

        query
    }
}

//! Full HTTP/HTTPS proxy backend with TLS SNI inspection
//!
//! Provides complete HTTP CONNECT proxy functionality with:
//! - TLS SNI extraction for HTTPS connections (port 443)
//! - Host header parsing for HTTP connections (port 80)
//! - DNS-layer filtering (integrated)
//! - Bidirectional connection proxying
//!
//! # Architecture
//!
//! ```text
//! ┌──────────────────┐
//! │   Agent Process  │
//! └────────┬─────────┘
//!          │ HTTP CONNECT (TCP) + DNS (UDP)
//!          ▼
//! ┌──────────────────┐
//! │    FullProxy     │
//! │                  │
//! │  ┌─────────────┐ │    ┌─────────────────┐
//! │  │ DNS Handler │─┼───>│  Upstream DNS   │
//! │  └─────────────┘ │    └─────────────────┘
//! │                  │
//! │  ┌─────────────┐ │    ┌─────────────────┐
//! │  │HTTP Handler │─┼───>│  Target Server  │
//! │  │ (CONNECT)   │ │    └─────────────────┘
//! │  └─────────────┘ │
//! └──────────────────┘
//!
//! HTTPS flow:
//! 1. Client: CONNECT example.com:443 HTTP/1.1
//! 2. Proxy: Extract SNI from ClientHello peek
//! 3. Proxy: Check policy for SNI hostname
//! 4. If allowed: 200 Connection established + bidirectional copy
//! 5. If blocked: 403 Forbidden
//!
//! HTTP flow:
//! 1. Client: GET http://example.com/path HTTP/1.1
//! 2. Proxy: Parse Host header
//! 3. Proxy: Check policy
//! 4. If allowed: Forward request, relay response
//! 5. If blocked: 403 Forbidden
//! ```
//!
//! # Usage
//!
//! ```ignore
//! use aegis_shell::proxy::standalone::FullProxy;
//!
//! let policy = Policy::default();
//! let proxy = FullProxy::new(policy);
//! let endpoint = proxy.start(&config).await?;
//!
//! // Agent uses:
//! // - endpoint.http_proxy for HTTP_PROXY/HTTPS_PROXY
//! // - endpoint.dns_server for DNS resolution
//! ```

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;

use async_trait::async_trait;
use chrono::Utc;
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream, UdpSocket};
use tokio::sync::{broadcast, RwLock};
use tracing::{debug, error, info, trace, warn};

use aegis_proxy_core::dns::{build_nxdomain_response, parse_dns_query};
use aegis_proxy_core::policy::is_host_allowed;
use aegis_proxy_core::sni::{extract_sni, is_tls_client_hello};

use crate::config::Policy;
use crate::proxy::backend::{HealthStatus, ProxyBackend, ProxyConfig, RunRegistration};
use crate::proxy::endpoint::ProxyEndpoint;
use crate::proxy::error::{ProxyError, Result};
use crate::proxy::standalone::dns::ConnectionLogEntry;

/// Default upstream DNS server (Google Public DNS)
pub const DEFAULT_UPSTREAM_DNS: &str = "8.8.8.8:53";

/// Default bind address for HTTP proxy
pub const DEFAULT_HTTP_BIND: &str = "127.0.0.1:8080";

/// Default bind address for DNS proxy
pub const DEFAULT_DNS_BIND: &str = "127.0.0.1:5353";

/// Maximum DNS packet size (RFC 1035)
const DNS_MAX_SIZE: usize = 512;

/// Maximum size to peek for TLS ClientHello (enough for SNI extraction)
const TLS_PEEK_SIZE: usize = 1024;

/// HTTP 200 Connection established response
const HTTP_200_ESTABLISHED: &[u8] = b"HTTP/1.1 200 Connection established\r\n\r\n";

/// HTTP 403 Forbidden response
const HTTP_403_FORBIDDEN: &[u8] = b"HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\nContent-Length: 31\r\n\r\nBlocked by Aegis security proxy";

/// HTTP 400 Bad Request response
const HTTP_400_BAD_REQUEST: &[u8] =
    b"HTTP/1.1 400 Bad Request\r\nContent-Type: text/plain\r\nContent-Length: 15\r\n\r\nMalformed request";

/// Full HTTP/HTTPS proxy backend with TLS SNI inspection
///
/// This proxy provides:
/// - DNS filtering (returns NXDOMAIN for blocked domains)
/// - HTTP CONNECT proxy for HTTPS with SNI inspection
/// - HTTP proxy for plain HTTP with Host header parsing
pub struct FullProxy {
    /// Address to bind the HTTP proxy to
    http_bind: SocketAddr,
    /// Address to bind the DNS server to
    dns_bind: SocketAddr,
    /// Upstream DNS server for allowed queries
    upstream_dns: SocketAddr,
    /// Security policy for domain filtering
    policy: Arc<RwLock<Policy>>,
    /// Connection log entries
    log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
    /// Registered runs (for per-run policy if needed)
    runs: Arc<RwLock<HashMap<String, RunRegistration>>>,
    /// Shutdown signal sender
    shutdown_tx: Arc<RwLock<Option<broadcast::Sender<()>>>>,
    /// Health status
    health: Arc<RwLock<HealthStatus>>,
}

impl FullProxy {
    /// Create a new full proxy with the given policy
    pub fn new(policy: Policy) -> Self {
        Self::with_addresses(
            DEFAULT_HTTP_BIND.parse().expect("valid default HTTP bind"),
            DEFAULT_DNS_BIND.parse().expect("valid default DNS bind"),
            DEFAULT_UPSTREAM_DNS
                .parse()
                .expect("valid default upstream DNS"),
            policy,
        )
    }

    /// Create a new full proxy with custom addresses
    pub fn with_addresses(
        http_bind: SocketAddr,
        dns_bind: SocketAddr,
        upstream_dns: SocketAddr,
        policy: Policy,
    ) -> Self {
        Self {
            http_bind,
            dns_bind,
            upstream_dns,
            policy: Arc::new(RwLock::new(policy)),
            log: Arc::new(RwLock::new(Vec::new())),
            runs: Arc::new(RwLock::new(HashMap::new())),
            shutdown_tx: Arc::new(RwLock::new(None)),
            health: Arc::new(RwLock::new(HealthStatus::Unhealthy {
                reason: "Not started".to_string(),
                since: Utc::now(),
            })),
        }
    }

    /// Update the policy at runtime
    pub async fn update_policy(&self, policy: Policy) {
        let mut guard = self.policy.write().await;
        *guard = policy;
        info!("Full proxy policy updated");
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

    /// Spawn the DNS handler task (same logic as DnsOnlyProxy)
    async fn spawn_dns_handler(
        socket: Arc<UdpSocket>,
        upstream_dns: SocketAddr,
        policy: Arc<RwLock<Policy>>,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
        mut shutdown_rx: broadcast::Receiver<()>,
    ) {
        let mut buf = [0u8; DNS_MAX_SIZE];

        // Create upstream socket
        let upstream_socket = match UdpSocket::bind("0.0.0.0:0").await {
            Ok(s) => Arc::new(s),
            Err(e) => {
                error!("Failed to create upstream DNS socket: {}", e);
                return;
            }
        };

        info!("DNS handler started");

        loop {
            tokio::select! {
                _ = shutdown_rx.recv() => {
                    info!("DNS handler received shutdown signal");
                    break;
                }

                result = socket.recv_from(&mut buf) => {
                    match result {
                        Ok((len, src)) => {
                            let query = buf[..len].to_vec();
                            let socket_clone = Arc::clone(&socket);
                            let upstream_clone = Arc::clone(&upstream_socket);
                            let policy_clone = Arc::clone(&policy);
                            let log_clone = Arc::clone(&log);

                            tokio::spawn(async move {
                                Self::handle_dns_query(
                                    query,
                                    src,
                                    upstream_dns,
                                    socket_clone,
                                    upstream_clone,
                                    policy_clone,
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

    /// Handle a single DNS query
    async fn handle_dns_query(
        query: Vec<u8>,
        src: SocketAddr,
        upstream_dns: SocketAddr,
        socket: Arc<UdpSocket>,
        upstream_socket: Arc<UdpSocket>,
        policy: Arc<RwLock<Policy>>,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
    ) {
        let start = std::time::Instant::now();

        let domain = match parse_dns_query(&query) {
            Some(d) => d,
            None => {
                trace!("Could not parse DNS query, forwarding as-is");
                if let Err(e) =
                    Self::forward_dns(&query, src, upstream_dns, &socket, &upstream_socket).await
                {
                    warn!("Failed to forward unparseable DNS query: {}", e);
                }
                return;
            }
        };

        debug!(domain = %domain, src = %src, "DNS query received");

        let policy_guard = policy.read().await;
        let allowed = is_host_allowed(
            &domain,
            &policy_guard.egress.allowed_domains,
            &policy_guard.egress.denied_domains,
        );
        drop(policy_guard);

        let log_entry = ConnectionLogEntry {
            timestamp: Utc::now(),
            run_id: "unknown".to_string(),
            host: domain.clone(),
            port: 53,
            allowed,
            matched_rule: if allowed {
                Some("allowlist".to_string())
            } else {
                Some("not in allowlist".to_string())
            },
            bytes_transferred: Some(query.len() as u64),
            duration_ms: None,
        };

        if allowed {
            debug!(domain = %domain, "Forwarding DNS query to upstream");
            match Self::forward_dns(&query, src, upstream_dns, &socket, &upstream_socket).await {
                Ok(_) => {
                    let duration = start.elapsed();
                    let mut entry = log_entry;
                    entry.duration_ms = Some(duration.as_millis() as u64);
                    Self::add_log_entry(&log, entry).await;
                }
                Err(e) => {
                    warn!(domain = %domain, error = %e, "Failed to forward DNS query");
                }
            }
        } else {
            info!(domain = %domain, "Blocking DNS query (not in allowlist)");
            let nxdomain = build_nxdomain_response(&query);
            if let Err(e) = socket.send_to(&nxdomain, src).await {
                warn!(domain = %domain, error = %e, "Failed to send NXDOMAIN response");
            }

            let duration = start.elapsed();
            let mut entry = log_entry;
            entry.duration_ms = Some(duration.as_millis() as u64);
            Self::add_log_entry(&log, entry).await;
        }
    }

    /// Forward DNS query to upstream and relay response
    async fn forward_dns(
        query: &[u8],
        src: SocketAddr,
        upstream_dns: SocketAddr,
        client_socket: &UdpSocket,
        upstream_socket: &UdpSocket,
    ) -> std::io::Result<()> {
        upstream_socket.send_to(query, upstream_dns).await?;

        let mut response_buf = [0u8; DNS_MAX_SIZE];
        let response_future = upstream_socket.recv_from(&mut response_buf);

        match tokio::time::timeout(std::time::Duration::from_secs(5), response_future).await {
            Ok(Ok((len, _))) => {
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

    /// Spawn the HTTP CONNECT handler task
    async fn spawn_http_handler(
        listener: TcpListener,
        policy: Arc<RwLock<Policy>>,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
        mut shutdown_rx: broadcast::Receiver<()>,
    ) {
        info!("HTTP CONNECT handler started");

        loop {
            tokio::select! {
                _ = shutdown_rx.recv() => {
                    info!("HTTP handler received shutdown signal");
                    break;
                }

                result = listener.accept() => {
                    match result {
                        Ok((stream, peer_addr)) => {
                            let policy_clone = Arc::clone(&policy);
                            let log_clone = Arc::clone(&log);

                            tokio::spawn(async move {
                                if let Err(e) = Self::handle_http_connection(
                                    stream,
                                    peer_addr,
                                    policy_clone,
                                    log_clone,
                                ).await {
                                    debug!(peer = %peer_addr, error = %e, "HTTP connection error");
                                }
                            });
                        }
                        Err(e) => {
                            warn!("Error accepting HTTP connection: {}", e);
                        }
                    }
                }
            }
        }

        info!("HTTP handler stopped");
    }

    /// Handle a single HTTP connection (CONNECT or regular HTTP proxy)
    async fn handle_http_connection(
        stream: TcpStream,
        peer_addr: SocketAddr,
        policy: Arc<RwLock<Policy>>,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
    ) -> std::io::Result<()> {
        let start = std::time::Instant::now();

        // Wrap stream in BufReader for efficient line reading
        let mut reader = BufReader::new(stream);

        // Read the initial request line
        let mut request_line = String::new();
        reader.read_line(&mut request_line).await?;

        let request_line_trimmed = request_line.trim().to_string();
        debug!(peer = %peer_addr, request = %request_line_trimmed, "Received HTTP request");

        // Parse request: METHOD host:port HTTP/1.x
        let parts: Vec<&str> = request_line_trimmed.split_whitespace().collect();
        if parts.len() < 3 {
            let mut stream = reader.into_inner();
            stream.write_all(HTTP_400_BAD_REQUEST).await?;
            return Ok(());
        }

        let method = parts[0].to_string();
        let target = parts[1].to_string();

        if method.eq_ignore_ascii_case("CONNECT") {
            // HTTPS CONNECT tunnel
            Self::handle_connect(reader, &target, peer_addr, policy, log, start).await
        } else {
            // Regular HTTP proxy request
            Self::handle_http_request(reader, &method, &target, peer_addr, policy, log, start).await
        }
    }

    /// Handle HTTP CONNECT request (for HTTPS tunneling)
    ///
    /// SECURITY: For HTTPS (port 443), we verify the TLS SNI BEFORE sending 200 OK
    /// to prevent TOCTOU attacks where a client could:
    /// 1. Send CONNECT for allowed domain (github.com)
    /// 2. Receive 200 OK
    /// 3. Send TLS ClientHello with blocked domain SNI
    ///
    /// The fix: Read ClientHello and verify SNI BEFORE responding with 200 OK.
    async fn handle_connect(
        mut reader: BufReader<TcpStream>,
        target: &str,
        peer_addr: SocketAddr,
        policy: Arc<RwLock<Policy>>,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
        start: std::time::Instant,
    ) -> std::io::Result<()> {
        // Parse host:port from CONNECT target
        let (host, port) = Self::parse_host_port(target, 443)?;

        debug!(peer = %peer_addr, host = %host, port = %port, "CONNECT request");

        // Read remaining headers until empty line
        loop {
            let mut header = String::new();
            reader.read_line(&mut header).await?;
            if header.trim().is_empty() {
                break;
            }
        }

        // Get the underlying stream back for bidirectional copy
        let mut stream = reader.into_inner();

        // Initial hostname from CONNECT target
        let mut hostname = host.clone();

        // Check policy for CONNECT target first (early rejection for obviously blocked domains)
        let policy_guard = policy.read().await;
        let connect_allowed = is_host_allowed(
            &hostname,
            &policy_guard.egress.allowed_domains,
            &policy_guard.egress.denied_domains,
        );
        drop(policy_guard);

        let mut log_entry = ConnectionLogEntry {
            timestamp: Utc::now(),
            run_id: "unknown".to_string(),
            host: hostname.clone(),
            port,
            allowed: connect_allowed,
            matched_rule: if connect_allowed {
                Some("allowlist".to_string())
            } else {
                Some("not in allowlist".to_string())
            },
            bytes_transferred: None,
            duration_ms: None,
        };

        if !connect_allowed {
            info!(host = %hostname, port = %port, "Blocking CONNECT (not in allowlist)");
            stream.write_all(HTTP_403_FORBIDDEN).await?;
            log_entry.duration_ms = Some(start.elapsed().as_millis() as u64);
            Self::add_log_entry(&log, log_entry).await;
            return Ok(());
        }

        // For HTTPS (port 443), we MUST verify SNI BEFORE sending 200 OK
        // This prevents TOCTOU attacks where client sends CONNECT for allowed domain
        // but then sends TLS ClientHello with blocked domain SNI
        if port == 443 {
            // Read the TLS ClientHello from client BEFORE responding
            let mut peek_buf = [0u8; TLS_PEEK_SIZE];

            // Wait for data to be available
            stream.readable().await?;

            // Read the ClientHello
            match stream.try_read(&mut peek_buf) {
                Ok(0) => {
                    // Connection closed before sending ClientHello
                    debug!(peer = %peer_addr, "Connection closed before TLS ClientHello");
                    return Ok(());
                }
                Ok(n) => {
                    let client_hello = &peek_buf[..n];

                    // Verify this is a TLS ClientHello and extract SNI
                    if is_tls_client_hello(client_hello) {
                        if let Some(sni) = extract_sni(client_hello) {
                            debug!(sni = %sni, connect_host = %hostname, "Extracted SNI from ClientHello");

                            // CRITICAL: Verify SNI against policy BEFORE sending 200 OK
                            let policy_guard = policy.read().await;
                            let sni_allowed = is_host_allowed(
                                &sni,
                                &policy_guard.egress.allowed_domains,
                                &policy_guard.egress.denied_domains,
                            );
                            drop(policy_guard);

                            if !sni_allowed {
                                // SNI domain is blocked - reject connection
                                info!(sni = %sni, connect_host = %hostname, "Blocking connection (SNI not in allowlist)");
                                stream.write_all(HTTP_403_FORBIDDEN).await?;
                                log_entry.host = sni;
                                log_entry.allowed = false;
                                log_entry.matched_rule = Some("SNI not in allowlist".to_string());
                                log_entry.duration_ms = Some(start.elapsed().as_millis() as u64);
                                Self::add_log_entry(&log, log_entry).await;
                                return Ok(());
                            }

                            // Update hostname to use SNI for logging
                            hostname = sni;
                            log_entry.host = hostname.clone();
                        }
                        // If we couldn't extract SNI, we still have the CONNECT host check
                    } else {
                        // Not a TLS ClientHello on port 443 - suspicious, but allow
                        // if CONNECT target was allowed (could be non-standard protocol)
                        debug!(peer = %peer_addr, "Non-TLS data on port 443");
                    }

                    // SNI verified (or no SNI to verify) - now connect to target
                    let target_addr = format!("{}:{}", host, port);
                    let target_stream = match TcpStream::connect(&target_addr).await {
                        Ok(s) => s,
                        Err(e) => {
                            warn!(target = %target_addr, error = %e, "Failed to connect to target");
                            let response = format!(
                                "HTTP/1.1 502 Bad Gateway\r\nContent-Type: text/plain\r\nContent-Length: {}\r\n\r\n{}",
                                e.to_string().len(),
                                e
                            );
                            stream.write_all(response.as_bytes()).await?;
                            return Ok(());
                        }
                    };

                    // NOW send 200 OK (after SNI verification passed)
                    stream.write_all(HTTP_200_ESTABLISHED).await?;
                    debug!(target = %target_addr, hostname = %hostname, "CONNECT tunnel established (SNI verified)");

                    // Forward the already-read ClientHello to target
                    let (mut target_read, mut target_write) = target_stream.into_split();
                    target_write.write_all(&peek_buf[..n]).await?;

                    // Now do bidirectional copy for the rest
                    let (mut client_read, mut client_write) = stream.into_split();

                    let client_to_target = async {
                        tokio::io::copy(&mut client_read, &mut target_write).await
                    };
                    let target_to_client = async {
                        tokio::io::copy(&mut target_read, &mut client_write).await
                    };

                    let (c2t, t2c) = tokio::join!(client_to_target, target_to_client);

                    let bytes = c2t.unwrap_or(0) + t2c.unwrap_or(0);
                    log_entry.bytes_transferred = Some(bytes + n as u64);
                    log_entry.allowed = true;
                    log_entry.duration_ms = Some(start.elapsed().as_millis() as u64);
                    Self::add_log_entry(&log, log_entry).await;

                    return Ok(());
                }
                Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                    // No data available yet - wait a bit and retry
                    // This shouldn't normally happen after readable() returns
                    tokio::time::sleep(std::time::Duration::from_millis(10)).await;

                    // Try once more
                    stream.readable().await?;
                    match stream.try_read(&mut peek_buf) {
                        Ok(0) => {
                            return Ok(());
                        }
                        Ok(n) => {
                            // Process as above - recursion would be cleaner but let's keep it flat
                            let client_hello = &peek_buf[..n];

                            if is_tls_client_hello(client_hello) {
                                if let Some(sni) = extract_sni(client_hello) {
                                    let policy_guard = policy.read().await;
                                    let sni_allowed = is_host_allowed(
                                        &sni,
                                        &policy_guard.egress.allowed_domains,
                                        &policy_guard.egress.denied_domains,
                                    );
                                    drop(policy_guard);

                                    if !sni_allowed {
                                        info!(sni = %sni, "Blocking connection (SNI not in allowlist)");
                                        stream.write_all(HTTP_403_FORBIDDEN).await?;
                                        log_entry.host = sni;
                                        log_entry.allowed = false;
                                        log_entry.matched_rule = Some("SNI not in allowlist".to_string());
                                        log_entry.duration_ms = Some(start.elapsed().as_millis() as u64);
                                        Self::add_log_entry(&log, log_entry).await;
                                        return Ok(());
                                    }
                                    hostname = sni;
                                    log_entry.host = hostname.clone();
                                }
                            }

                            let target_addr = format!("{}:{}", host, port);
                            let target_stream = match TcpStream::connect(&target_addr).await {
                                Ok(s) => s,
                                Err(e) => {
                                    let response = format!(
                                        "HTTP/1.1 502 Bad Gateway\r\nContent-Type: text/plain\r\nContent-Length: {}\r\n\r\n{}",
                                        e.to_string().len(),
                                        e
                                    );
                                    stream.write_all(response.as_bytes()).await?;
                                    return Ok(());
                                }
                            };

                            stream.write_all(HTTP_200_ESTABLISHED).await?;

                            let (mut target_read, mut target_write) = target_stream.into_split();
                            target_write.write_all(&peek_buf[..n]).await?;

                            let (mut client_read, mut client_write) = stream.into_split();

                            let (c2t, t2c) = tokio::join!(
                                tokio::io::copy(&mut client_read, &mut target_write),
                                tokio::io::copy(&mut target_read, &mut client_write)
                            );

                            let bytes = c2t.unwrap_or(0) + t2c.unwrap_or(0);
                            log_entry.bytes_transferred = Some(bytes + n as u64);
                            log_entry.allowed = true;
                            log_entry.duration_ms = Some(start.elapsed().as_millis() as u64);
                            Self::add_log_entry(&log, log_entry).await;

                            return Ok(());
                        }
                        Err(e) => {
                            return Err(e);
                        }
                    }
                }
                Err(e) => {
                    return Err(e);
                }
            }
        }

        // Non-HTTPS (non-443) - connect and proxy without SNI check
        let target_addr = format!("{}:{}", host, port);
        let target_stream = match TcpStream::connect(&target_addr).await {
            Ok(s) => s,
            Err(e) => {
                warn!(target = %target_addr, error = %e, "Failed to connect to target");
                let response = format!(
                    "HTTP/1.1 502 Bad Gateway\r\nContent-Type: text/plain\r\nContent-Length: {}\r\n\r\n{}",
                    e.to_string().len(),
                    e
                );
                stream.write_all(response.as_bytes()).await?;
                return Ok(());
            }
        };

        // Send 200 Connection established
        stream.write_all(HTTP_200_ESTABLISHED).await?;
        debug!(target = %target_addr, "CONNECT tunnel established (non-HTTPS)");

        // Bidirectional copy (non-HTTPS)
        let mut target = target_stream;
        let (a_to_b, b_to_a) = tokio::io::copy_bidirectional(&mut stream, &mut target).await?;

        log_entry.bytes_transferred = Some(a_to_b + b_to_a);
        log_entry.duration_ms = Some(start.elapsed().as_millis() as u64);
        Self::add_log_entry(&log, log_entry).await;

        Ok(())
    }

    /// Handle regular HTTP proxy request (non-CONNECT)
    async fn handle_http_request(
        mut reader: BufReader<TcpStream>,
        method: &str,
        target: &str,
        peer_addr: SocketAddr,
        policy: Arc<RwLock<Policy>>,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
        start: std::time::Instant,
    ) -> std::io::Result<()> {
        // Parse URL to extract host
        let url = if target.starts_with("http://") {
            target.to_string()
        } else {
            format!("http://{}", target)
        };

        // Extract host from URL
        let host = if let Some(host_start) = url.find("://") {
            let after_scheme = &url[host_start + 3..];
            let host_end = after_scheme.find('/').unwrap_or(after_scheme.len());
            &after_scheme[..host_end]
        } else {
            target
        };

        let (hostname, port) = Self::parse_host_port(host, 80)?;

        debug!(peer = %peer_addr, method = %method, host = %hostname, "HTTP proxy request");

        // Check policy
        let policy_guard = policy.read().await;
        let allowed = is_host_allowed(
            &hostname,
            &policy_guard.egress.allowed_domains,
            &policy_guard.egress.denied_domains,
        );
        drop(policy_guard);

        let log_entry = ConnectionLogEntry {
            timestamp: Utc::now(),
            run_id: "unknown".to_string(),
            host: hostname.clone(),
            port,
            allowed,
            matched_rule: if allowed {
                Some("allowlist".to_string())
            } else {
                Some("not in allowlist".to_string())
            },
            bytes_transferred: None,
            duration_ms: None,
        };

        if !allowed {
            info!(host = %hostname, "Blocking HTTP request (not in allowlist)");
            let mut stream = reader.into_inner();
            stream.write_all(HTTP_403_FORBIDDEN).await?;
            let mut entry = log_entry;
            entry.duration_ms = Some(start.elapsed().as_millis() as u64);
            Self::add_log_entry(&log, entry).await;
            return Ok(());
        }

        // For HTTP proxy, we need to:
        // 1. Read the full request (headers)
        // 2. Connect to target
        // 3. Forward request with modified path (relative instead of absolute)
        // 4. Relay response

        // Read remaining headers
        let mut headers = Vec::new();
        loop {
            let mut line = String::new();
            reader.read_line(&mut line).await?;
            if line.trim().is_empty() {
                break;
            }
            headers.push(line);
        }

        // Get the underlying stream back
        let mut stream = reader.into_inner();

        // Connect to target
        let target_addr = format!("{}:{}", hostname, port);
        let mut target_stream = match TcpStream::connect(&target_addr).await {
            Ok(s) => s,
            Err(e) => {
                warn!(target = %target_addr, error = %e, "Failed to connect to HTTP target");
                let response = format!(
                    "HTTP/1.1 502 Bad Gateway\r\nContent-Type: text/plain\r\nContent-Length: {}\r\n\r\n{}",
                    e.to_string().len(),
                    e
                );
                stream.write_all(response.as_bytes()).await?;
                return Ok(());
            }
        };

        // Extract path from URL
        let path = if let Some(path_start) = url.find(&format!("://{}", host)) {
            let after_host = &url[path_start + 3 + host.len()..];
            if after_host.is_empty() {
                "/"
            } else {
                after_host
            }
        } else {
            "/"
        };

        // Build request to forward
        let request_line = format!("{} {} HTTP/1.1\r\n", method, path);
        target_stream.write_all(request_line.as_bytes()).await?;

        // Forward headers (filtering hop-by-hop headers)
        for header in &headers {
            let lower = header.to_lowercase();
            if !lower.starts_with("proxy-")
                && !lower.starts_with("connection:")
                && !lower.starts_with("keep-alive:")
            {
                target_stream.write_all(header.as_bytes()).await?;
            }
        }
        target_stream.write_all(b"\r\n").await?;

        // Bidirectional copy for request body and response
        let (a_to_b, b_to_a) =
            tokio::io::copy_bidirectional(&mut stream, &mut target_stream).await?;

        let mut entry = log_entry;
        entry.bytes_transferred = Some(a_to_b + b_to_a);
        entry.duration_ms = Some(start.elapsed().as_millis() as u64);
        Self::add_log_entry(&log, entry).await;

        Ok(())
    }

    /// Parse host:port string, with default port
    fn parse_host_port(target: &str, default_port: u16) -> std::io::Result<(String, u16)> {
        if let Some(colon_pos) = target.rfind(':') {
            let host = &target[..colon_pos];
            let port_str = &target[colon_pos + 1..];
            let port = port_str.parse::<u16>().map_err(|_| {
                std::io::Error::new(std::io::ErrorKind::InvalidInput, "Invalid port number")
            })?;
            Ok((host.to_string(), port))
        } else {
            Ok((target.to_string(), default_port))
        }
    }

    /// Add a log entry with bounds checking
    async fn add_log_entry(log: &Arc<RwLock<Vec<ConnectionLogEntry>>>, entry: ConnectionLogEntry) {
        let mut log_guard = log.write().await;
        log_guard.push(entry);
        if log_guard.len() > 10000 {
            log_guard.drain(0..1000);
        }
    }
}

#[async_trait]
impl ProxyBackend for FullProxy {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        // Parse addresses from config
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
            upstream = %upstream_dns,
            "Starting full HTTP/DNS proxy"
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

        // Bind TCP socket for HTTP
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
            "Full proxy bound successfully"
        );

        // Create shutdown channel
        let (shutdown_tx, dns_shutdown_rx) = broadcast::channel(1);
        let http_shutdown_rx = shutdown_tx.subscribe();
        *self.shutdown_tx.write().await = Some(shutdown_tx);

        // Mark as healthy
        *self.health.write().await = HealthStatus::Healthy;

        // Spawn DNS handler
        let dns_policy = Arc::clone(&self.policy);
        let dns_log = Arc::clone(&self.log);
        tokio::spawn(async move {
            Self::spawn_dns_handler(
                dns_socket,
                upstream_dns,
                dns_policy,
                dns_log,
                dns_shutdown_rx,
            )
            .await;
        });

        // Spawn HTTP handler
        let http_policy = Arc::clone(&self.policy);
        let http_log = Arc::clone(&self.log);
        tokio::spawn(async move {
            Self::spawn_http_handler(http_listener, http_policy, http_log, http_shutdown_rx).await;
        });

        // Return endpoint with both HTTP proxy and DNS configured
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
        debug!(run_id = %run.run_id, "Registered run with full proxy");
        Ok(())
    }

    async fn unregister_run(&self, run_id: &str) -> Result<()> {
        let mut runs = self.runs.write().await;
        runs.remove(run_id);
        debug!(run_id = %run_id, "Unregistered run from full proxy");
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
                allowed: e.allowed,
                matched_rule: e.matched_rule.clone(),
                bytes_transferred: e.bytes_transferred,
                duration_ms: e.duration_ms,
            })
            .collect();
        Ok(entries)
    }

    async fn shutdown(&self) -> Result<()> {
        info!("Shutting down full proxy");

        if let Some(tx) = self.shutdown_tx.write().await.take() {
            let _ = tx.send(());
        }

        *self.health.write().await = HealthStatus::Unhealthy {
            reason: "Shutdown".to_string(),
            since: Utc::now(),
        };

        Ok(())
    }

    fn name(&self) -> &'static str {
        "full-proxy"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{EgressMode, EgressPolicy};
    use std::time::Duration;
    use tokio::io::AsyncReadExt;

    fn test_policy() -> Policy {
        Policy {
            egress: EgressPolicy {
                mode: EgressMode::Allowlist,
                allowed_domains: vec![
                    "github.com".to_string(),
                    "*.github.com".to_string(),
                    "api.anthropic.com".to_string(),
                    "example.com".to_string(),
                ],
                denied_domains: vec!["evil.com".to_string()],
            },
            ..Default::default()
        }
    }

    #[tokio::test]
    async fn test_full_proxy_creation() {
        let policy = test_policy();
        let proxy = FullProxy::new(policy);

        assert_eq!(proxy.name(), "full-proxy");
        assert_eq!(
            proxy.http_bind(),
            DEFAULT_HTTP_BIND.parse::<SocketAddr>().unwrap()
        );
        assert_eq!(
            proxy.dns_bind(),
            DEFAULT_DNS_BIND.parse::<SocketAddr>().unwrap()
        );
    }

    #[tokio::test]
    async fn test_full_proxy_custom_addresses() {
        let policy = test_policy();
        let http: SocketAddr = "127.0.0.1:18080".parse().unwrap();
        let dns: SocketAddr = "127.0.0.1:15353".parse().unwrap();
        let upstream: SocketAddr = "1.1.1.1:53".parse().unwrap();

        let proxy = FullProxy::with_addresses(http, dns, upstream, policy);

        assert_eq!(proxy.http_bind(), http);
        assert_eq!(proxy.dns_bind(), dns);
        assert_eq!(proxy.upstream_dns(), upstream);
    }

    #[tokio::test]
    async fn test_full_proxy_start_and_shutdown() {
        let policy = test_policy();
        let proxy = FullProxy::with_addresses(
            "127.0.0.1:0".parse().unwrap(),
            "127.0.0.1:0".parse().unwrap(),
            DEFAULT_UPSTREAM_DNS.parse().unwrap(),
            policy,
        );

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
            Err(e) => panic!("Failed to start full proxy: {e:?}"),
        };

        // Should have all endpoints set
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

        tokio::time::sleep(Duration::from_millis(50)).await;
    }

    #[tokio::test]
    async fn test_parse_host_port() {
        // With port
        let (host, port) = FullProxy::parse_host_port("example.com:8080", 80).unwrap();
        assert_eq!(host, "example.com");
        assert_eq!(port, 8080);

        // Without port (default)
        let (host, port) = FullProxy::parse_host_port("example.com", 443).unwrap();
        assert_eq!(host, "example.com");
        assert_eq!(port, 443);

        // IPv6 with port
        let (host, port) = FullProxy::parse_host_port("[::1]:8080", 80).unwrap();
        assert_eq!(host, "[::1]");
        assert_eq!(port, 8080);
    }

    #[tokio::test]
    async fn test_full_proxy_register_run() {
        let policy = test_policy();
        let proxy = FullProxy::new(policy);

        let reg = RunRegistration::new("run-123", "default", "/workspace", "test");

        proxy.register_run(&reg).await.unwrap();
        proxy.unregister_run("run-123").await.unwrap();
    }

    #[tokio::test]
    async fn test_full_proxy_policy_update() {
        let policy = test_policy();
        let proxy = FullProxy::new(policy);

        let new_policy = Policy {
            egress: EgressPolicy {
                mode: EgressMode::Allowlist,
                allowed_domains: vec!["new-domain.com".to_string()],
                denied_domains: vec![],
            },
            ..Default::default()
        };

        proxy.update_policy(new_policy).await;

        let current = proxy.policy.read().await;
        assert_eq!(
            current.egress.allowed_domains,
            vec!["new-domain.com".to_string()]
        );
    }

    // Test SNI extraction with the aegis_proxy_core functions
    #[test]
    fn test_sni_extraction_functions() {
        // Valid TLS ClientHello header
        let tls_hello = [0x16, 0x03, 0x01, 0x00, 0x05, 0x01];
        assert!(is_tls_client_hello(&tls_hello));

        // HTTP request
        let http = b"GET / HTTP/1.1\r\n";
        assert!(!is_tls_client_hello(http));

        // Short data returns None for SNI
        let short = [0x16, 0x03, 0x03];
        assert_eq!(extract_sni(&short), None);
    }

    #[tokio::test]
    async fn test_http_connect_blocked_domain() {
        let policy = test_policy();
        let proxy = FullProxy::with_addresses(
            "127.0.0.1:0".parse().unwrap(),
            "127.0.0.1:0".parse().unwrap(),
            DEFAULT_UPSTREAM_DNS.parse().unwrap(),
            policy,
        );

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
            Err(e) => panic!("Failed to start full proxy: {e:?}"),
        };
        let http_addr = endpoint.http_proxy.unwrap();

        // Give time for handler to start
        tokio::time::sleep(Duration::from_millis(100)).await;

        // Connect to proxy and send CONNECT request for blocked domain
        let mut client = TcpStream::connect(http_addr).await.unwrap();
        client
            .write_all(b"CONNECT evil.com:443 HTTP/1.1\r\nHost: evil.com\r\n\r\n")
            .await
            .unwrap();

        // Read response with timeout
        let mut response = vec![0u8; 1024];
        let read_result =
            tokio::time::timeout(Duration::from_secs(2), client.read(&mut response)).await;

        match read_result {
            Ok(Ok(n)) if n > 0 => {
                let response_str = String::from_utf8_lossy(&response[..n]);
                // Should be 403 Forbidden
                assert!(
                    response_str.contains("403"),
                    "Expected 403, got: {}",
                    response_str
                );
            }
            Ok(Ok(_)) => {
                panic!("Connection closed without response");
            }
            Ok(Err(e)) => {
                panic!("Read error: {}", e);
            }
            Err(_) => {
                panic!("Timeout waiting for response");
            }
        }

        proxy.shutdown().await.unwrap();
    }

    #[tokio::test]
    async fn test_http_connect_allowed_domain() {
        let policy = test_policy();
        let proxy = FullProxy::with_addresses(
            "127.0.0.1:0".parse().unwrap(),
            "127.0.0.1:0".parse().unwrap(),
            DEFAULT_UPSTREAM_DNS.parse().unwrap(),
            policy,
        );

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
            Err(e) => panic!("Failed to start full proxy: {e:?}"),
        };
        let http_addr = endpoint.http_proxy.unwrap();

        tokio::time::sleep(Duration::from_millis(100)).await;

        // Connect to proxy and send CONNECT request for allowed domain
        // Note: This will fail to connect to example.com:443 in a test environment,
        // but we're testing the policy check, not actual connection
        let mut client = TcpStream::connect(http_addr).await.unwrap();
        client
            .write_all(b"CONNECT example.com:443 HTTP/1.1\r\nHost: example.com\r\n\r\n")
            .await
            .unwrap();

        // Read response
        let mut response = vec![0u8; 1024];

        // Use timeout since the proxy will try to connect to the actual target
        match tokio::time::timeout(Duration::from_millis(500), client.read(&mut response)).await {
            Ok(Ok(n)) if n > 0 => {
                let response_str = String::from_utf8_lossy(&response[..n]);
                // Should either be 200 (if it could connect) or 502 (if target unreachable)
                // Not 403 (blocked)
                assert!(
                    !response_str.contains("403"),
                    "Should not be blocked: {}",
                    response_str
                );
            }
            _ => {
                // Timeout or error is acceptable - it means policy check passed
                // and proxy tried to connect to target
            }
        }

        proxy.shutdown().await.unwrap();
    }

    #[tokio::test]
    async fn test_connection_log() {
        let policy = test_policy();
        let proxy = FullProxy::new(policy);

        // Add test entries directly
        {
            let mut log = proxy.log.write().await;
            log.push(ConnectionLogEntry {
                timestamp: Utc::now(),
                run_id: "run-1".to_string(),
                host: "github.com".to_string(),
                port: 443,
                allowed: true,
                matched_rule: Some("allowlist".to_string()),
                bytes_transferred: Some(1024),
                duration_ms: Some(100),
            });
            log.push(ConnectionLogEntry {
                timestamp: Utc::now(),
                run_id: "run-2".to_string(),
                host: "evil.com".to_string(),
                port: 443,
                allowed: false,
                matched_rule: Some("denylist".to_string()),
                bytes_transferred: None,
                duration_ms: Some(5),
            });
        }

        let entries = proxy.connection_log(10).await.unwrap();
        assert_eq!(entries.len(), 2);

        // Most recent first
        assert_eq!(entries[0].host, "evil.com");
        assert_eq!(entries[1].host, "github.com");
    }
}

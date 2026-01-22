//! DNS-only proxy backend
//!
//! Provides DNS-layer filtering for agent egress control. This is the lightest-weight
//! proxy option - it only intercepts DNS queries and returns NXDOMAIN for blocked
//! domains, allowing HTTP/HTTPS traffic to proceed directly.
//!
//! # Architecture
//!
//! ```text
//! ┌──────────────────┐
//! │   Agent Process  │
//! └────────┬─────────┘
//!          │ DNS Query (UDP)
//!          ▼
//! ┌──────────────────┐    ┌─────────────────┐
//! │   DnsOnlyProxy   │───>│  Upstream DNS   │
//! │   (Policy Check) │<───│   (8.8.8.8:53)  │
//! └────────┬─────────┘    └─────────────────┘
//!          │
//!          ▼
//!   Allowed: Forward response
//!   Blocked: Return NXDOMAIN
//! ```
//!
//! # Usage
//!
//! ```ignore
//! use aegis_shell::proxy::standalone::DnsOnlyProxy;
//!
//! let policy = Policy::default();
//! let proxy = DnsOnlyProxy::new(policy);
//! let endpoint = proxy.start(&config).await?;
//!
//! // Agent uses endpoint.dns_server for resolution
//! ```

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Instant;

use async_trait::async_trait;
use chrono::Utc;
use tokio::net::UdpSocket;
use tokio::sync::{broadcast, RwLock};
use tracing::{debug, error, info, trace, warn};

use aegis_proxy_core::dns::{build_nxdomain_response, parse_dns_query};
// Note: Action and Protocol are available for future use when we add richer logging
#[allow(unused_imports)]
use aegis_proxy_core::log::{Action, Protocol};
use aegis_proxy_core::policy::is_host_allowed;

use crate::config::Policy;
use crate::proxy::backend::{HealthStatus, ProxyBackend, ProxyConfig, RunRegistration};
use crate::proxy::endpoint::ProxyEndpoint;
use crate::proxy::error::{ProxyError, Result};

/// Default upstream DNS server (Google Public DNS)
pub const DEFAULT_UPSTREAM_DNS: &str = "8.8.8.8:53";

/// Default bind address for DNS proxy
pub const DEFAULT_DNS_BIND: &str = "127.0.0.1:5353";

/// Maximum DNS packet size (RFC 1035 recommends 512 for UDP)
const DNS_MAX_SIZE: usize = 512;

/// DNS-only proxy backend
///
/// This proxy filters at the DNS layer only, returning NXDOMAIN for blocked
/// domains. HTTP/HTTPS traffic flows directly without interception.
pub struct DnsOnlyProxy {
    /// Address to bind the DNS server to
    bind_addr: SocketAddr,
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

/// A log entry for DNS connections (mirroring backend::ConnectionLogEntry)
#[derive(Debug, Clone)]
pub struct ConnectionLogEntry {
    /// Timestamp of the query
    pub timestamp: chrono::DateTime<Utc>,
    /// Run ID that made the query (if known)
    pub run_id: String,
    /// Queried domain
    pub host: String,
    /// Port (always 53 for DNS)
    pub port: u16,
    /// Whether the query was allowed
    pub allowed: bool,
    /// Policy rule that matched
    pub matched_rule: Option<String>,
    /// Bytes transferred (query size)
    pub bytes_transferred: Option<u64>,
    /// Query duration in milliseconds
    pub duration_ms: Option<u64>,
}

impl DnsOnlyProxy {
    /// Create a new DNS-only proxy with the given policy
    pub fn new(policy: Policy) -> Self {
        Self::with_addresses(
            DEFAULT_DNS_BIND.parse().expect("valid default bind address"),
            DEFAULT_UPSTREAM_DNS.parse().expect("valid default upstream DNS"),
            policy,
        )
    }

    /// Create a new DNS-only proxy with custom addresses
    pub fn with_addresses(bind_addr: SocketAddr, upstream_dns: SocketAddr, policy: Policy) -> Self {
        Self {
            bind_addr,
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
        info!("DNS proxy policy updated");
    }

    /// Get the current bind address
    pub fn bind_addr(&self) -> SocketAddr {
        self.bind_addr
    }

    /// Get the upstream DNS address
    pub fn upstream_dns(&self) -> SocketAddr {
        self.upstream_dns
    }

    /// Spawn the DNS handler task
    async fn spawn_dns_handler(
        socket: Arc<UdpSocket>,
        upstream_dns: SocketAddr,
        policy: Arc<RwLock<Policy>>,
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

        // Mark as healthy
        *health.write().await = HealthStatus::Healthy;
        info!("DNS handler started");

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
                            let policy_clone = Arc::clone(&policy);
                            let log_clone = Arc::clone(&log);

                            // Handle query in a separate task
                            tokio::spawn(async move {
                                Self::handle_query(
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
    async fn handle_query(
        query: Vec<u8>,
        src: SocketAddr,
        upstream_dns: SocketAddr,
        socket: Arc<UdpSocket>,
        upstream_socket: Arc<UdpSocket>,
        policy: Arc<RwLock<Policy>>,
        log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
    ) {
        let start = std::time::Instant::now();

        // Parse the domain from the query
        let domain = match parse_dns_query(&query) {
            Some(d) => d,
            None => {
                trace!("Could not parse DNS query, forwarding as-is");
                // Forward unparseable queries (might be legitimate DNS traffic)
                if let Err(e) = Self::forward_and_relay(
                    &query,
                    src,
                    upstream_dns,
                    &socket,
                    &upstream_socket,
                )
                .await
                {
                    warn!("Failed to forward unparseable query: {}", e);
                }
                return;
            }
        };

        debug!(domain = %domain, src = %src, "DNS query received");

        // Check policy
        let policy_guard = policy.read().await;
        let allowed = is_host_allowed(
            &domain,
            &policy_guard.egress.allowed_domains,
            &policy_guard.egress.denied_domains,
        );
        drop(policy_guard);

        // Log the query
        let log_entry = ConnectionLogEntry {
            timestamp: Utc::now(),
            run_id: "unknown".to_string(), // TODO: Derive from src or other context
            host: domain.clone(),
            port: 53,
            allowed,
            matched_rule: if allowed {
                Some("allowlist".to_string())
            } else {
                Some("not in allowlist".to_string())
            },
            bytes_transferred: Some(query.len() as u64),
            duration_ms: None, // Will be updated
        };

        if allowed {
            // Forward to upstream DNS
            debug!(domain = %domain, "Forwarding DNS query to upstream");

            match Self::forward_and_relay(&query, src, upstream_dns, &socket, &upstream_socket)
                .await
            {
                Ok(_) => {
                    let duration = start.elapsed();
                    let mut entry = log_entry;
                    entry.duration_ms = Some(duration.as_millis() as u64);

                    let mut log_guard = log.write().await;
                    log_guard.push(entry);

                    // Keep log size bounded
                    if log_guard.len() > 10000 {
                        log_guard.drain(0..1000);
                    }
                }
                Err(e) => {
                    warn!(domain = %domain, error = %e, "Failed to forward DNS query");
                }
            }
        } else {
            // Return NXDOMAIN
            info!(domain = %domain, "Blocking DNS query (not in allowlist)");

            let nxdomain = build_nxdomain_response(&query);

            if let Err(e) = socket.send_to(&nxdomain, src).await {
                warn!(domain = %domain, error = %e, "Failed to send NXDOMAIN response");
            }

            let duration = start.elapsed();
            let mut entry = log_entry;
            entry.duration_ms = Some(duration.as_millis() as u64);

            let mut log_guard = log.write().await;
            log_guard.push(entry);

            // Keep log size bounded
            if log_guard.len() > 10000 {
                log_guard.drain(0..1000);
            }
        }
    }

    /// Forward a query to upstream DNS and relay the response
    async fn forward_and_relay(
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
}

#[async_trait]
impl ProxyBackend for DnsOnlyProxy {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        // Parse bind address from config if provided
        let bind_addr = config
            .dns_listen
            .parse::<SocketAddr>()
            .unwrap_or(self.bind_addr);

        // Parse upstream DNS from config if provided
        let upstream_dns = config
            .upstream_dns
            .parse::<SocketAddr>()
            .unwrap_or(self.upstream_dns);

        info!(bind = %bind_addr, upstream = %upstream_dns, "Starting DNS-only proxy");

        // Bind UDP socket
        let socket = UdpSocket::bind(bind_addr).await.map_err(|e| {
            ProxyError::BindFailed {
                addr: bind_addr,
                source: e,
            }
        })?;

        let socket = Arc::new(socket);
        let local_addr = socket.local_addr().map_err(ProxyError::Io)?;

        info!(addr = %local_addr, "DNS proxy bound successfully");

        // Create shutdown channel
        let (shutdown_tx, shutdown_rx) = broadcast::channel(1);
        *self.shutdown_tx.write().await = Some(shutdown_tx);

        // Spawn handler task
        let policy = Arc::clone(&self.policy);
        let log = Arc::clone(&self.log);
        let health = Arc::clone(&self.health);

        tokio::spawn(async move {
            Self::spawn_dns_handler(socket, upstream_dns, policy, log, health, shutdown_rx).await;
        });

        // Return endpoint with DNS server configured
        Ok(ProxyEndpoint {
            http_proxy: None,
            https_proxy: None,
            dns_server: Some(local_addr),
            no_proxy: vec![],
        })
    }

    async fn register_run(&self, run: &RunRegistration) -> Result<()> {
        let mut runs = self.runs.write().await;
        runs.insert(run.run_id.clone(), run.clone());
        debug!(run_id = %run.run_id, "Registered run with DNS proxy");
        Ok(())
    }

    async fn unregister_run(&self, run_id: &str) -> Result<()> {
        let mut runs = self.runs.write().await;
        runs.remove(run_id);
        debug!(run_id = %run_id, "Unregistered run from DNS proxy");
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
        info!("Shutting down DNS-only proxy");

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
        "dns-only"
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{EgressMode, EgressPolicy};
    use std::time::Duration;

    fn test_policy() -> Policy {
        Policy {
            egress: EgressPolicy {
                mode: EgressMode::Allowlist,
                allowed_domains: vec![
                    "github.com".to_string(),
                    "*.github.com".to_string(),
                    "api.anthropic.com".to_string(),
                ],
                denied_domains: vec!["evil.com".to_string()],
            },
            ..Default::default()
        }
    }

    #[tokio::test]
    async fn test_dns_proxy_creation() {
        let policy = test_policy();
        let proxy = DnsOnlyProxy::new(policy);

        assert_eq!(proxy.name(), "dns-only");
        assert_eq!(
            proxy.bind_addr(),
            DEFAULT_DNS_BIND.parse::<SocketAddr>().unwrap()
        );
        assert_eq!(
            proxy.upstream_dns(),
            DEFAULT_UPSTREAM_DNS.parse::<SocketAddr>().unwrap()
        );
    }

    #[tokio::test]
    async fn test_dns_proxy_custom_addresses() {
        let policy = test_policy();
        let bind: SocketAddr = "127.0.0.1:15353".parse().unwrap();
        let upstream: SocketAddr = "1.1.1.1:53".parse().unwrap();

        let proxy = DnsOnlyProxy::with_addresses(bind, upstream, policy);

        assert_eq!(proxy.bind_addr(), bind);
        assert_eq!(proxy.upstream_dns(), upstream);
    }

    #[tokio::test]
    async fn test_dns_proxy_start_and_shutdown() {
        let policy = test_policy();
        // Use a random high port to avoid conflicts
        let bind: SocketAddr = "127.0.0.1:0".parse().unwrap();
        let proxy = DnsOnlyProxy::with_addresses(
            bind,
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
            Err(e) => panic!("Failed to start DNS proxy: {e:?}"),
        };

        // Should have DNS endpoint set
        assert!(endpoint.dns_server.is_some());
        assert!(endpoint.http_proxy.is_none());
        assert!(endpoint.https_proxy.is_none());

        // Give time for handler to start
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
    async fn test_dns_proxy_register_run() {
        let policy = test_policy();
        let proxy = DnsOnlyProxy::new(policy);

        let reg = RunRegistration::new("run-123", "default", "/workspace", "test");

        proxy.register_run(&reg).await.unwrap();
        proxy.unregister_run("run-123").await.unwrap();
    }

    #[tokio::test]
    async fn test_dns_proxy_policy_update() {
        let policy = test_policy();
        let proxy = DnsOnlyProxy::new(policy);

        let new_policy = Policy {
            egress: EgressPolicy {
                mode: EgressMode::Allowlist,
                allowed_domains: vec!["new-domain.com".to_string()],
                denied_domains: vec![],
            },
            ..Default::default()
        };

        proxy.update_policy(new_policy).await;

        // Verify policy was updated
        let current = proxy.policy.read().await;
        assert_eq!(current.egress.allowed_domains, vec!["new-domain.com".to_string()]);
    }

    #[tokio::test]
    async fn test_dns_proxy_connection_log() {
        let policy = test_policy();
        let proxy = DnsOnlyProxy::new(policy);

        // Add some test entries
        {
            let mut log = proxy.log.write().await;
            log.push(ConnectionLogEntry {
                timestamp: Utc::now(),
                run_id: "run-1".to_string(),
                host: "github.com".to_string(),
                port: 53,
                allowed: true,
                matched_rule: Some("allowlist".to_string()),
                bytes_transferred: Some(64),
                duration_ms: Some(10),
            });
            log.push(ConnectionLogEntry {
                timestamp: Utc::now(),
                run_id: "run-2".to_string(),
                host: "evil.com".to_string(),
                port: 53,
                allowed: false,
                matched_rule: Some("denylist".to_string()),
                bytes_transferred: Some(64),
                duration_ms: Some(5),
            });
        }

        let entries = proxy.connection_log(10).await.unwrap();
        assert_eq!(entries.len(), 2);

        // Most recent first
        assert_eq!(entries[0].host, "evil.com");
        assert_eq!(entries[1].host, "github.com");
    }

    // Integration test with mock UDP client
    #[tokio::test]
    async fn test_dns_proxy_query_handling() {
        let policy = test_policy();
        let bind: SocketAddr = "127.0.0.1:0".parse().unwrap();
        let proxy = Arc::new(DnsOnlyProxy::with_addresses(
            bind,
            DEFAULT_UPSTREAM_DNS.parse().unwrap(),
            policy,
        ));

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
            Err(e) => panic!("Failed to start DNS proxy: {e:?}"),
        };
        let dns_addr = endpoint.dns_server.unwrap();

        // Give time for handler to start
        tokio::time::sleep(Duration::from_millis(100)).await;

        // Create a mock DNS query for "evil.com" (should be blocked)
        let blocked_query = build_dns_query("evil.com");

        // Create client socket
        let client = UdpSocket::bind("127.0.0.1:0").await.unwrap();

        // Send query
        client.send_to(&blocked_query, dns_addr).await.unwrap();

        // Wait for response
        let mut buf = [0u8; 512];
        let recv_future = client.recv_from(&mut buf);

        match tokio::time::timeout(Duration::from_secs(2), recv_future).await {
            Ok(Ok((len, _))) => {
                // Should receive NXDOMAIN response
                let response = &buf[..len];

                // Check response flags (byte 3 should have RCODE=3 for NXDOMAIN)
                assert_eq!(response[2], 0x81, "QR=1, RD=1");
                assert_eq!(response[3], 0x83, "RA=1, RCODE=3 (NXDOMAIN)");
            }
            Ok(Err(e)) => {
                panic!("Failed to receive response: {}", e);
            }
            Err(_) => {
                panic!("Timeout waiting for DNS response");
            }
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

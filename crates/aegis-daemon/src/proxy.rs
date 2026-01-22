//! Network Egress Proxy
//!
//! Transparent proxy for workcell network traffic that enforces egress policies.
//! Intercepts DNS queries and TLS SNI to enforce domain allowlists.
//! 
//! Supports per-run policy mapping via source IP/vsock CID attribution.

use std::collections::HashMap;
use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};
#[cfg(target_os = "linux")]
use std::os::unix::io::AsRawFd;
use std::sync::Arc;
#[cfg(target_os = "linux")]
use std::sync::{Mutex, OnceLock};
#[cfg(target_os = "linux")]
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use globset::Glob;
use ipnet::IpNet;
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream, UdpSocket};
use tokio::sync::{Mutex as TokioMutex, RwLock};
use tokio::task::JoinHandle;
use tracing::{debug, info, warn};
use uuid::Uuid;

use crate::config::PolicyConfig;
use crate::error::Result;
use crate::error::Severity;
use crate::guards::{EventData, EventType, ExecutionEvent, GuardResult, NetworkEventData};
use crate::ledger::Ledger;
use crate::policy::EgressMode;
use crate::telemetry::CgroupMapper;

/// Per-run policy mapping for egress filtering
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunMapping {
    /// Run ID
    pub run_id: String,
    /// Source IP address (for local/microVM runs)
    pub source_ip: Option<String>,
    /// Vsock CID (for microVM runs)
    pub vsock_cid: Option<u32>,
    /// Run-specific allowed domains (overrides global)
    pub allowed_domains: Vec<String>,
    /// Run-specific denied domains (overrides global)
    pub deny_domains: Vec<String>,
    /// Run-specific allowed IP CIDRs (overrides global)
    pub allowed_ip_cidrs: Vec<String>,
    /// Run-specific egress mode
    pub egress_mode: EgressMode,
    /// When mapping was created
    pub created_at: DateTime<Utc>,
}

/// Per-run mapping store
pub struct RunMappingStore {
    /// Mappings by source IP
    by_ip: RwLock<HashMap<String, RunMapping>>,
    /// Mappings by vsock CID
    by_vsock: RwLock<HashMap<u32, RunMapping>>,
    /// Mappings by run_id
    by_run_id: RwLock<HashMap<String, RunMapping>>,
}

impl RunMappingStore {
    /// Create a new mapping store
    pub fn new() -> Self {
        Self {
            by_ip: RwLock::new(HashMap::new()),
            by_vsock: RwLock::new(HashMap::new()),
            by_run_id: RwLock::new(HashMap::new()),
        }
    }

    /// Register a run mapping
    pub async fn register(&self, mapping: RunMapping) {
        if let Some(ip) = &mapping.source_ip {
            self.by_ip.write().await.insert(ip.clone(), mapping.clone());
        }
        if let Some(cid) = mapping.vsock_cid {
            self.by_vsock.write().await.insert(cid, mapping.clone());
        }
        self.by_run_id.write().await.insert(mapping.run_id.clone(), mapping);
    }

    /// Unregister a run mapping
    pub async fn unregister(&self, run_id: &str) {
        let mapping = self.by_run_id.write().await.remove(run_id);
        if let Some(mapping) = mapping {
            if let Some(ip) = &mapping.source_ip {
                self.by_ip.write().await.remove(ip);
            }
            if let Some(cid) = mapping.vsock_cid {
                self.by_vsock.write().await.remove(&cid);
            }
        }
    }

    /// Get mapping for a source IP
    pub async fn get_by_ip(&self, ip: &str) -> Option<RunMapping> {
        self.by_ip.read().await.get(ip).cloned()
    }

    /// Get mapping for a vsock CID
    pub async fn get_by_vsock(&self, cid: u32) -> Option<RunMapping> {
        self.by_vsock.read().await.get(&cid).cloned()
    }

    /// Get mapping for a run ID
    pub async fn get_by_run_id(&self, run_id: &str) -> Option<RunMapping> {
        self.by_run_id.read().await.get(run_id).cloned()
    }
}

impl Default for RunMappingStore {
    fn default() -> Self {
        Self::new()
    }
}

/// Egress proxy for network filtering
pub struct EgressProxy {
    /// Default policy configuration (used when no run mapping found)
    policy: Arc<RwLock<PolicyConfig>>,
    /// Per-run mapping store
    run_mappings: Arc<RunMappingStore>,
    /// Optional Linux PID→run_id attribution via cgroups
    cgroup_mapper: Option<Arc<CgroupMapper>>,
    /// Fail closed for loopback-sourced traffic when run attribution fails.
    fail_closed_loopback_unattributed: bool,
    /// DNS proxy listen address
    dns_listen: SocketAddr,
    /// HTTP/HTTPS proxy listen address
    http_listen: SocketAddr,
    /// Upstream DNS server for allowed queries
    upstream_dns: SocketAddr,
    /// Blocked connection log
    blocked_log: Arc<RwLock<Vec<BlockedConnection>>>,
    /// Optional ledger for recording proxy network decisions
    ledger: Option<Arc<Ledger>>,
    /// Record allowed proxy decisions into the ledger
    record_allowed: bool,
    /// Record denied proxy decisions into the ledger
    record_denied: bool,
    /// Proxy health status
    health_status: Arc<RwLock<ProxyHealthStatus>>,
    /// Per-run DNS listeners keyed by run_id (used to avoid best-effort UDP attribution).
    per_run_dns_listeners: TokioMutex<HashMap<String, PerRunDnsListener>>,
    /// Per-run HTTP listeners keyed by run_id (used to avoid best-effort TCP attribution).
    per_run_http_listeners: TokioMutex<HashMap<String, PerRunHttpListener>>,
}

struct PerRunDnsListener {
    addr: SocketAddr,
    task: JoinHandle<()>,
}

struct PerRunHttpListener {
    addr: SocketAddr,
    task: JoinHandle<()>,
}

/// Proxy health status (for fail-closed behavior - spec §12.3)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyHealthStatus {
    /// Whether the proxy is healthy
    pub healthy: bool,
    /// DNS proxy is listening
    pub dns_listening: bool,
    /// HTTP proxy is listening  
    pub http_listening: bool,
    /// Total requests handled
    pub requests_handled: u64,
    /// Total requests blocked
    pub requests_blocked: u64,
    /// Last health check time
    pub last_check: DateTime<Utc>,
    /// Last error message
    pub last_error: Option<String>,
}

impl Default for ProxyHealthStatus {
    fn default() -> Self {
        Self {
            healthy: false,
            dns_listening: false,
            http_listening: false,
            requests_handled: 0,
            requests_blocked: 0,
            last_check: Utc::now(),
            last_error: None,
        }
    }
}

/// Record of a blocked connection
#[derive(Debug, Clone, serde::Serialize)]
pub struct BlockedConnection {
    pub timestamp: chrono::DateTime<chrono::Utc>,
    pub source: String,
    pub destination: String,
    pub port: u16,
    pub reason: String,
}

impl EgressProxy {
    /// Create a new egress proxy
    pub fn new(
        policy: Arc<RwLock<PolicyConfig>>,
        dns_listen: SocketAddr,
        http_listen: SocketAddr,
        upstream_dns: SocketAddr,
    ) -> Self {
        Self {
            policy,
            run_mappings: Arc::new(RunMappingStore::new()),
            cgroup_mapper: None,
            fail_closed_loopback_unattributed: false,
            dns_listen,
            http_listen,
            upstream_dns,
            blocked_log: Arc::new(RwLock::new(Vec::new())),
            ledger: None,
            record_allowed: false,
            record_denied: true,
            health_status: Arc::new(RwLock::new(ProxyHealthStatus::default())),
            per_run_dns_listeners: TokioMutex::new(HashMap::new()),
            per_run_http_listeners: TokioMutex::new(HashMap::new()),
        }
    }

    /// Create a new egress proxy with run mapping store
    pub fn with_mappings(
        policy: Arc<RwLock<PolicyConfig>>,
        run_mappings: Arc<RunMappingStore>,
        dns_listen: SocketAddr,
        http_listen: SocketAddr,
        upstream_dns: SocketAddr,
    ) -> Self {
        Self {
            policy,
            run_mappings,
            cgroup_mapper: None,
            fail_closed_loopback_unattributed: false,
            dns_listen,
            http_listen,
            upstream_dns,
            blocked_log: Arc::new(RwLock::new(Vec::new())),
            ledger: None,
            record_allowed: false,
            record_denied: true,
            health_status: Arc::new(RwLock::new(ProxyHealthStatus::default())),
            per_run_dns_listeners: TokioMutex::new(HashMap::new()),
            per_run_http_listeners: TokioMutex::new(HashMap::new()),
        }
    }

    /// Create a new egress proxy with run mappings and cgroup attribution (Linux).
    pub fn with_mappings_and_cgroup_mapper(
        policy: Arc<RwLock<PolicyConfig>>,
        run_mappings: Arc<RunMappingStore>,
        cgroup_mapper: Arc<CgroupMapper>,
        dns_listen: SocketAddr,
        http_listen: SocketAddr,
        upstream_dns: SocketAddr,
        fail_closed_loopback_unattributed: bool,
        ledger: Option<Arc<Ledger>>,
        record_allowed: bool,
        record_denied: bool,
    ) -> Self {
        Self {
            policy,
            run_mappings,
            cgroup_mapper: Some(cgroup_mapper),
            fail_closed_loopback_unattributed,
            dns_listen,
            http_listen,
            upstream_dns,
            blocked_log: Arc::new(RwLock::new(Vec::new())),
            ledger,
            record_allowed,
            record_denied,
            health_status: Arc::new(RwLock::new(ProxyHealthStatus::default())),
            per_run_dns_listeners: TokioMutex::new(HashMap::new()),
            per_run_http_listeners: TokioMutex::new(HashMap::new()),
        }
    }

    /// Ensure a dedicated per-run DNS listener exists and return its bound address.
    ///
    /// When runs use cgroup-scoped nftables redirect, redirecting DNS to a unique local port
    /// makes run attribution kernel-authoritative (no /proc inode scanning needed).
    pub async fn ensure_run_dns_listener(&self, run_id: &str) -> Result<SocketAddr> {
        let mut listeners = self.per_run_dns_listeners.lock().await;
        if let Some(existing) = listeners.get(run_id) {
            return Ok(existing.addr);
        }

        // Always bind per-run listeners to loopback to avoid widening the proxy surface.
        let bind_ip = match self.dns_listen.ip() {
            IpAddr::V4(_) => IpAddr::V4(Ipv4Addr::LOCALHOST),
            IpAddr::V6(_) => IpAddr::V6(Ipv6Addr::LOCALHOST),
        };
        let bind_addr = SocketAddr::new(bind_ip, 0);
        let udp_socket = UdpSocket::bind(bind_addr).await?;
        let udp_local = udp_socket.local_addr()?;
        let tcp_listener = TcpListener::bind(udp_local).await?;

        let run_mappings = Arc::clone(&self.run_mappings);
        let upstream_dns = self.upstream_dns;
        let ledger = self.ledger.as_ref().map(Arc::clone);
        let record_allowed = self.record_allowed;
        let record_denied = self.record_denied;
        let blocked_log = Arc::clone(&self.blocked_log);
        let health = Arc::clone(&self.health_status);
        let run_id_owned = run_id.to_string();

        let task = tokio::spawn(async move {
            if let Err(e) = run_dns_proxy_loop(
                run_id_owned.clone(),
                udp_socket,
                tcp_listener,
                run_mappings,
                upstream_dns,
                ledger,
                record_allowed,
                record_denied,
                blocked_log,
                health,
            )
            .await
            {
                warn!("Per-run DNS proxy stopped for run_id={} err={}", run_id_owned, e);
            }
        });

        listeners.insert(
            run_id.to_string(),
            PerRunDnsListener {
                addr: udp_local,
                task,
            },
        );

        info!("Per-run DNS proxy listening run_id={} addr={}", run_id, udp_local);
        Ok(udp_local)
    }

    /// Stop a per-run DNS listener (best-effort).
    pub async fn stop_run_dns_listener(&self, run_id: &str) {
        let mut listeners = self.per_run_dns_listeners.lock().await;
        if let Some(listener) = listeners.remove(run_id) {
            listener.task.abort();
        }
    }

    /// Ensure a dedicated per-run HTTP listener exists and return its bound address.
    ///
    /// When runs use cgroup-scoped nftables redirect, redirecting HTTP(S) to a unique local port
    /// makes run attribution kernel-authoritative (no /proc inode mapping needed).
    pub async fn ensure_run_http_listener(&self, run_id: &str) -> Result<SocketAddr> {
        let mut listeners = self.per_run_http_listeners.lock().await;
        if let Some(existing) = listeners.get(run_id) {
            return Ok(existing.addr);
        }

        // Always bind per-run listeners to loopback to avoid widening the proxy surface.
        let bind_ip = match self.http_listen.ip() {
            IpAddr::V4(_) => IpAddr::V4(Ipv4Addr::LOCALHOST),
            IpAddr::V6(_) => IpAddr::V6(Ipv6Addr::LOCALHOST),
        };
        let listener = TcpListener::bind(SocketAddr::new(bind_ip, 0)).await?;
        let local = listener.local_addr()?;

        let run_mappings = Arc::clone(&self.run_mappings);
        let ledger = self.ledger.as_ref().map(Arc::clone);
        let record_allowed = self.record_allowed;
        let record_denied = self.record_denied;
        let blocked_log = Arc::clone(&self.blocked_log);
        let health = Arc::clone(&self.health_status);
        let run_id_owned = run_id.to_string();

        let task = tokio::spawn(async move {
            if let Err(e) = run_http_proxy_loop(
                run_id_owned.clone(),
                listener,
                run_mappings,
                ledger,
                record_allowed,
                record_denied,
                blocked_log,
                health,
            )
            .await
            {
                warn!("Per-run HTTP proxy stopped for run_id={} err={}", run_id_owned, e);
            }
        });

        listeners.insert(
            run_id.to_string(),
            PerRunHttpListener { addr: local, task },
        );

        info!("Per-run HTTP proxy listening run_id={} addr={}", run_id, local);
        Ok(local)
    }

    /// Stop a per-run HTTP listener (best-effort).
    pub async fn stop_run_http_listener(&self, run_id: &str) {
        let mut listeners = self.per_run_http_listeners.lock().await;
        if let Some(listener) = listeners.remove(run_id) {
            listener.task.abort();
        }
    }

    /// Check if proxy is healthy (spec §12.3 - fail-closed behavior)
    pub async fn is_healthy(&self) -> bool {
        self.health_status.read().await.healthy
    }

    /// Get full health status
    pub async fn health_status(&self) -> ProxyHealthStatus {
        self.health_status.read().await.clone()
    }

    /// Update health status
    async fn update_health(&self, healthy: bool, error: Option<String>) {
        let mut status = self.health_status.write().await;
        status.healthy = healthy;
        status.last_check = Utc::now();
        status.last_error = error;
    }

    /// Mark DNS as listening
    async fn set_dns_listening(&self, listening: bool) {
        let mut status = self.health_status.write().await;
        status.dns_listening = listening;
        status.healthy = status.dns_listening && status.http_listening;
    }

    /// Mark HTTP as listening
    async fn set_http_listening(&self, listening: bool) {
        let mut status = self.health_status.write().await;
        status.http_listening = listening;
        status.healthy = status.dns_listening && status.http_listening;
    }

    /// Increment request counters
    async fn record_request(&self, blocked: bool) {
        let mut status = self.health_status.write().await;
        status.requests_handled += 1;
        if blocked {
            status.requests_blocked += 1;
        }
    }

    /// Register a run mapping
    pub async fn register_run(&self, mapping: RunMapping) {
        self.run_mappings.register(mapping).await;
    }

    /// Unregister a run mapping
    pub async fn unregister_run(&self, run_id: &str) {
        self.run_mappings.unregister(run_id).await;
    }

    /// Get the run mappings store
    pub fn run_mappings(&self) -> Arc<RunMappingStore> {
        Arc::clone(&self.run_mappings)
    }

    /// Start the proxy server
    pub async fn start(&self) -> Result<()> {
        info!("Starting egress proxy on DNS:{}, HTTP:{}", self.dns_listen, self.http_listen);

        // Clone health status for the tasks
        let dns_health = Arc::clone(&self.health_status);
        let http_health = Arc::clone(&self.health_status);

        let dns_handle = self.start_dns_proxy(dns_health);
        let http_handle = self.start_http_proxy(http_health);

        info!("Egress proxy started on DNS:{}, HTTP:{}", self.dns_listen, self.http_listen);

        tokio::select! {
            result = dns_handle => {
                self.update_health(false, Some("DNS proxy stopped".into())).await;
                result?
            },
            result = http_handle => {
                self.update_health(false, Some("HTTP proxy stopped".into())).await;
                result?
            },
        }

        Ok(())
    }

    /// Start DNS proxy
	    async fn start_dns_proxy(&self, health: Arc<RwLock<ProxyHealthStatus>>) -> Result<()> {
	        let udp_socket = UdpSocket::bind(&self.dns_listen).await?;
	        let udp_local = udp_socket.local_addr()?;
	        let tcp_listener = TcpListener::bind(&self.dns_listen).await?;
	        let cgroup_mapper = self.cgroup_mapper.as_ref().map(Arc::clone);
	        let ledger = self.ledger.as_ref().map(Arc::clone);
	        let record_allowed = self.record_allowed;
	        let record_denied = self.record_denied;
	        let upstream_dns = self.upstream_dns;
	        let fail_closed = self.fail_closed_loopback_unattributed;
	        let policy = Arc::clone(&self.policy);
	        let run_mappings = Arc::clone(&self.run_mappings);
	        let blocked_log = Arc::clone(&self.blocked_log);
	        let mut buf = [0u8; 512];

        // Mark DNS as listening
        {
            let mut status = health.write().await;
            status.dns_listening = true;
            status.healthy = status.dns_listening && status.http_listening;
        }
        info!("DNS proxy listening on UDP:{} TCP:{}", udp_local, self.dns_listen);

        loop {
            tokio::select! {
                res = udp_socket.recv_from(&mut buf) => {
                    let (len, src) = res?;
                    let query = &buf[..len];

                    // Parse DNS query to extract domain
                    if let Some(domain) = parse_dns_query(query) {
                        let effective = effective_egress_policy_for_dns_packet(
                            src,
                            udp_local,
                            Arc::clone(&policy),
                            Arc::clone(&run_mappings),
                            cgroup_mapper.as_ref().map(Arc::clone),
                            fail_closed,
                        )
                        .await;

                        // Track request
                        {
                            let mut status = health.write().await;
                            status.requests_handled += 1;
                        }

	                        if is_domain_allowed(&domain, &effective) {
	                            record_proxy_network_decision(
	                                &ledger,
	                                record_allowed,
	                                record_denied,
	                                effective.run_id.clone(),
	                                Some(src.to_string()),
	                                domain.clone(),
	                                53,
	                                Some("udp".to_string()),
	                                "allow",
	                                None,
	                            )
	                            .await;
	                            // Forward to upstream DNS
	                            let upstream = UdpSocket::bind("0.0.0.0:0").await?;
	                            upstream.send_to(query, upstream_dns).await?;

                            let (rlen, _) = upstream.recv_from(&mut buf).await?;
                            udp_socket.send_to(&buf[..rlen], &src).await?;

                            debug!(
                                "DNS: Allowed query for {} (run_id={:?})",
                                domain, effective.run_id
                            );
	                        } else {
	                            let deny_reason = dns_deny_reason(
	                                &domain,
	                                &effective,
	                                fail_closed,
	                                src,
	                            );
	                            record_proxy_network_decision(
	                                &ledger,
	                                record_allowed,
	                                record_denied,
	                                effective.run_id.clone(),
	                                Some(src.to_string()),
	                                domain.clone(),
	                                53,
	                                Some("udp".to_string()),
	                                "deny",
	                                Some(deny_reason.clone()),
	                            )
	                            .await;
	                            // Return NXDOMAIN (fail-closed: deny unknown)
	                            let response = build_nxdomain_response(query);
	                            udp_socket.send_to(&response, &src).await?;

                            // Track blocked request
                            {
                                let mut status = health.write().await;
                                status.requests_blocked += 1;
                            }

	                            warn!(
	                                "DNS: Blocked query for {} (run_id={:?})",
	                                domain, effective.run_id
	                            );
	                            self.log_blocked(src.to_string(), domain, 53, &deny_reason).await;
	                        }
	                    }
	                }

                res = tcp_listener.accept() => {
                    let (stream, src) = res?;
	                    let policy = Arc::clone(&policy);
	                    let run_mappings = Arc::clone(&run_mappings);
	                    let cgroup_mapper = cgroup_mapper.as_ref().map(Arc::clone);
	                    let ledger = ledger.as_ref().map(Arc::clone);
	                    let blocked_log = Arc::clone(&blocked_log);
	                    let health_clone = Arc::clone(&health);
	                    tokio::spawn(async move {
	                        if let Err(e) = handle_dns_tcp_connection(
	                            stream,
	                            src,
	                            policy,
	                            run_mappings,
	                            cgroup_mapper,
	                            fail_closed,
	                            upstream_dns,
	                            ledger,
	                            record_allowed,
	                            record_denied,
	                            blocked_log,
	                            health_clone,
	                        )
	                        .await
	                        {
                            debug!("DNS TCP proxy connection error: {}", e);
                        }
                    });
                }
            }
        }
    }

    /// Start HTTP/HTTPS transparent proxy
	    async fn start_http_proxy(&self, health: Arc<RwLock<ProxyHealthStatus>>) -> Result<()> {
	        let listener = TcpListener::bind(&self.http_listen).await?;
	        let fail_closed = self.fail_closed_loopback_unattributed;
	        let ledger = self.ledger.as_ref().map(Arc::clone);
	        let record_allowed = self.record_allowed;
	        let record_denied = self.record_denied;

        // Mark HTTP as listening
        {
            let mut status = health.write().await;
            status.http_listening = true;
            status.healthy = status.dns_listening && status.http_listening;
        }
        info!("HTTP proxy listening on {}", self.http_listen);

        loop {
            let (stream, src) = listener.accept().await?;
	            let policy = Arc::clone(&self.policy);
	            let run_mappings = Arc::clone(&self.run_mappings);
	            let cgroup_mapper = self.cgroup_mapper.as_ref().map(Arc::clone);
	            let ledger = ledger.as_ref().map(Arc::clone);
	            let blocked_log = Arc::clone(&self.blocked_log);
	            let health_clone = Arc::clone(&health);
	            
	            tokio::spawn(async move {
                // Track request
                {
                    let mut status = health_clone.write().await;
                    status.requests_handled += 1;
                }
                
	                if let Err(e) = handle_http_connection(
	                    stream,
	                    src,
	                    policy,
	                    run_mappings,
	                    cgroup_mapper,
	                    fail_closed,
	                    ledger,
	                    record_allowed,
	                    record_denied,
	                    blocked_log,
	                    health_clone,
	                )
	                .await
	                {
                    debug!("HTTP proxy connection error: {}", e);
                }
            });
        }
    }

    // Note: per-run policy resolution is implemented in the free function
    // `effective_egress_policy_for_source` below to keep `handle_http_connection` testable.

    /// Log a blocked connection
    async fn log_blocked(&self, source: String, destination: String, port: u16, reason: &str) {
        let record = BlockedConnection {
            timestamp: chrono::Utc::now(),
            source,
            destination,
            port,
            reason: reason.to_string(),
        };

        let mut log = self.blocked_log.write().await;
        log.push(record);

        // Keep only last 1000 entries
        if log.len() > 1000 {
            log.drain(0..100);
        }
    }

    /// Get blocked connection log
    pub async fn get_blocked_log(&self) -> Vec<BlockedConnection> {
        self.blocked_log.read().await.clone()
    }
}

async fn effective_egress_policy_for_run_id(
    run_id: &str,
    run_mappings: Arc<RunMappingStore>,
) -> EffectiveEgressPolicy {
    if let Some(mapping) = run_mappings.get_by_run_id(run_id).await {
        return EffectiveEgressPolicy {
            run_id: Some(mapping.run_id),
            egress_mode: mapping.egress_mode,
            allowed_domains: mapping.allowed_domains,
            deny_domains: mapping.deny_domains,
            allowed_ip_cidrs: mapping.allowed_ip_cidrs,
        };
    }

    warn!(
        "No per-run mapping found for run_id={} in dedicated DNS listener; failing closed",
        run_id
    );
    EffectiveEgressPolicy {
        run_id: Some(run_id.to_string()),
        egress_mode: EgressMode::DenyAll,
        allowed_domains: vec![],
        deny_domains: vec![],
        allowed_ip_cidrs: vec![],
    }
}

async fn run_dns_proxy_loop(
    run_id: String,
    udp_socket: UdpSocket,
    tcp_listener: TcpListener,
    run_mappings: Arc<RunMappingStore>,
    upstream_dns: SocketAddr,
    ledger: Option<Arc<Ledger>>,
    record_allowed: bool,
    record_denied: bool,
    blocked_log: Arc<RwLock<Vec<BlockedConnection>>>,
    health: Arc<RwLock<ProxyHealthStatus>>,
) -> Result<()> {
    let udp_local = udp_socket.local_addr()?;
    let mut buf = [0u8; 512];

    loop {
        tokio::select! {
            res = udp_socket.recv_from(&mut buf) => {
                let (len, src) = res?;
                let query = &buf[..len];

                if let Some(domain) = parse_dns_query(query) {
                    let effective = effective_egress_policy_for_run_id(
                        &run_id,
                        Arc::clone(&run_mappings),
                    ).await;

                    // Track request
                    {
                        let mut status = health.write().await;
                        status.requests_handled += 1;
                    }

                    if is_domain_allowed(&domain, &effective) {
                        record_proxy_network_decision(
                            &ledger,
                            record_allowed,
                            record_denied,
                            effective.run_id.clone(),
                            Some(src.to_string()),
                            domain.clone(),
                            53,
                            Some("udp".to_string()),
                            "allow",
                            None,
                        ).await;

                        let upstream = UdpSocket::bind("0.0.0.0:0").await?;
                        upstream.send_to(query, upstream_dns).await?;
                        let (rlen, _) = upstream.recv_from(&mut buf).await?;
                        udp_socket.send_to(&buf[..rlen], &src).await?;

                        debug!(
                            "DNS(run): Allowed query for {} (run_id={}, local={})",
                            domain, run_id, udp_local
                        );
                    } else {
                        let deny_reason = dns_deny_reason(&domain, &effective, false, src);
                        record_proxy_network_decision(
                            &ledger,
                            record_allowed,
                            record_denied,
                            effective.run_id.clone(),
                            Some(src.to_string()),
                            domain.clone(),
                            53,
                            Some("udp".to_string()),
                            "deny",
                            Some(deny_reason.clone()),
                        ).await;

                        let response = build_nxdomain_response(query);
                        udp_socket.send_to(&response, &src).await?;

                        // Track blocked request
                        {
                            let mut status = health.write().await;
                            status.requests_blocked += 1;
                        }

                        warn!(
                            "DNS(run): Blocked query for {} (run_id={}, local={})",
                            domain, run_id, udp_local
                        );

                        let record = BlockedConnection {
                            timestamp: chrono::Utc::now(),
                            source: src.to_string(),
                            destination: domain,
                            port: 53,
                            reason: deny_reason,
                        };
                        let mut log = blocked_log.write().await;
                        log.push(record);
                        if log.len() > 1000 {
                            log.drain(0..100);
                        }
                    }
                }
            }

            res = tcp_listener.accept() => {
                let (stream, src) = res?;
                let run_mappings = Arc::clone(&run_mappings);
                let ledger = ledger.as_ref().map(Arc::clone);
                let blocked_log = Arc::clone(&blocked_log);
                let health_clone = Arc::clone(&health);
                let run_id_clone = run_id.clone();
                tokio::spawn(async move {
                    if let Err(e) = handle_dns_tcp_connection_for_run(
                        stream,
                        src,
                        run_id_clone,
                        run_mappings,
                        upstream_dns,
                        ledger,
                        record_allowed,
                        record_denied,
                        blocked_log,
                        health_clone,
                    ).await {
                        debug!("DNS TCP per-run connection error: {}", e);
                    }
                });
            }
        }
    }
}

async fn run_http_proxy_loop(
    run_id: String,
    listener: TcpListener,
    run_mappings: Arc<RunMappingStore>,
    ledger: Option<Arc<Ledger>>,
    record_allowed: bool,
    record_denied: bool,
    blocked_log: Arc<RwLock<Vec<BlockedConnection>>>,
    health: Arc<RwLock<ProxyHealthStatus>>,
) -> Result<()> {
    loop {
        let (stream, src) = listener.accept().await?;
        let run_mappings = Arc::clone(&run_mappings);
        let ledger = ledger.as_ref().map(Arc::clone);
        let blocked_log = Arc::clone(&blocked_log);
        let health_clone = Arc::clone(&health);
        let run_id_clone = run_id.clone();

        tokio::spawn(async move {
            // Track request
            {
                let mut status = health_clone.write().await;
                status.requests_handled += 1;
            }

            if let Err(e) = handle_http_connection_for_run(
                stream,
                src,
                run_id_clone,
                run_mappings,
                ledger,
                record_allowed,
                record_denied,
                blocked_log,
                health_clone,
            )
            .await
            {
                debug!("HTTP per-run proxy connection error: {}", e);
            }
        });
    }
}

#[cfg(target_os = "linux")]
fn original_destination_for_transparent_tcp(stream: &TcpStream) -> Option<SocketAddr> {
    // Linux netfilter redirect/NAT supports SO_ORIGINAL_DST for retrieving the
    // pre-redirect destination of a connection (used for transparent proxies).
    const SO_ORIGINAL_DST: libc::c_int = 80;

    let fd = stream.as_raw_fd();
    let local = stream.local_addr().ok()?;

    match local {
        SocketAddr::V4(_) => {
            let mut addr: libc::sockaddr_in = unsafe { std::mem::zeroed() };
            let mut len = std::mem::size_of::<libc::sockaddr_in>() as libc::socklen_t;
            let ret = unsafe {
                libc::getsockopt(
                    fd,
                    libc::SOL_IP,
                    SO_ORIGINAL_DST,
                    (&mut addr as *mut libc::sockaddr_in).cast(),
                    &mut len as *mut libc::socklen_t,
                )
            };
            if ret != 0 {
                return None;
            }
            let ip = Ipv4Addr::from(addr.sin_addr.s_addr.to_ne_bytes());
            let port = u16::from_be(addr.sin_port);
            Some(SocketAddr::new(IpAddr::V4(ip), port))
        }
        SocketAddr::V6(_) => {
            let mut addr: libc::sockaddr_in6 = unsafe { std::mem::zeroed() };
            let mut len = std::mem::size_of::<libc::sockaddr_in6>() as libc::socklen_t;
            let ret = unsafe {
                libc::getsockopt(
                    fd,
                    libc::SOL_IPV6,
                    SO_ORIGINAL_DST,
                    (&mut addr as *mut libc::sockaddr_in6).cast(),
                    &mut len as *mut libc::socklen_t,
                )
            };
            if ret != 0 {
                return None;
            }
            let ip = Ipv6Addr::from(addr.sin6_addr.s6_addr);
            let port = u16::from_be(addr.sin6_port);
            Some(SocketAddr::new(IpAddr::V6(ip), port))
        }
    }
}

#[cfg(not(target_os = "linux"))]
fn original_destination_for_transparent_tcp(_stream: &TcpStream) -> Option<SocketAddr> {
    None
}

/// Handle an HTTP/HTTPS connection
async fn handle_http_connection(
    mut stream: TcpStream,
    src: SocketAddr,
    policy: Arc<RwLock<PolicyConfig>>,
    run_mappings: Arc<RunMappingStore>,
    cgroup_mapper: Option<Arc<CgroupMapper>>,
    fail_closed_loopback_unattributed: bool,
    ledger: Option<Arc<Ledger>>,
    record_allowed: bool,
    record_denied: bool,
    blocked_log: Arc<RwLock<Vec<BlockedConnection>>>,
    health: Arc<RwLock<ProxyHealthStatus>>,
) -> Result<()> {
    let local = stream.local_addr().unwrap_or_else(|_| "0.0.0.0:0".parse().unwrap());
    let original_dst = original_destination_for_transparent_tcp(&stream);
    let mut buf = [0u8; 4096];
    let n = stream.peek(&mut buf).await?;
    
    if n == 0 {
        return Ok(());
    }

    let data = &buf[..n];
    
    // Prefer the kernel's view of destination when available (transparent redirect).
    let inferred_port = if is_tls_client_hello(data) { 443u16 } else { 80u16 };
    let port = original_dst.map(|a| a.port()).unwrap_or(inferred_port);

    // Best-effort hostname extraction; enforcement may fall back to the original IP when no hostname is present.
    let mut host = if is_tls_client_hello(data) {
        extract_sni(data).unwrap_or_default()
    } else {
        extract_http_host(data).unwrap_or_default()
    };
    if host.is_empty() {
        if let Some(dst) = original_dst {
            host = dst.ip().to_string();
        }
    }

    let effective = effective_egress_policy_for_connection(
        src,
        local,
        policy,
        run_mappings,
        cgroup_mapper,
        fail_closed_loopback_unattributed,
    )
    .await;

    if host.is_empty() {
        // Can't determine destination, block
        record_proxy_network_decision(
            &ledger,
            record_allowed,
            record_denied,
            effective.run_id.clone(),
            Some(src.to_string()),
            "<unknown>".to_string(),
            port,
            Some("tcp".to_string()),
            "deny",
            Some("Unable to determine destination host".to_string()),
        )
        .await;
        stream.shutdown().await?;
        return Ok(());
    }

    let (allowed, deny_reason, connect_addr) = match original_dst {
        Some(dst) => {
            // If the client presented a hostname, require that it matches the original destination
            // IP to prevent SNI/Host spoofing from selecting arbitrary IP targets.
            if host.parse::<std::net::IpAddr>().is_ok() {
                is_connection_allowed(&host, port, &effective).await
            } else {
                is_connection_allowed_with_original_destination(&host, dst, &effective).await
            }
        }
        None => is_connection_allowed(&host, port, &effective).await,
    };

    if allowed {
        let Some(connect_addr) = connect_addr else {
            warn!("Allowed connection but no connect_addr was selected (host={host} port={port})");
            stream.shutdown().await?;
            return Ok(());
        };
        record_proxy_network_decision(
            &ledger,
            record_allowed,
            record_denied,
            effective.run_id.clone(),
            Some(src.to_string()),
            host.clone(),
            port,
            Some("tcp".to_string()),
            "allow",
            None,
        )
        .await;
        // Forward to destination (connect by resolved IP to avoid DNS-rebinding TOCTOU).
        let dest = format!("{}:{}", host, port);
        match TcpStream::connect(connect_addr).await {
            Ok(upstream) => {
                debug!("Proxying connection to {} via {}", dest, connect_addr);
                
                // Bidirectional copy
                let (mut client_read, mut client_write) = stream.into_split();
                let (mut server_read, mut server_write) = upstream.into_split();

                tokio::select! {
                    _ = tokio::io::copy(&mut client_read, &mut server_write) => {}
                    _ = tokio::io::copy(&mut server_read, &mut client_write) => {}
                }
            }
            Err(e) => {
                warn!("Failed to connect to {}: {}", dest, e);
            }
        }
    } else {
        record_proxy_network_decision(
            &ledger,
            record_allowed,
            record_denied,
            effective.run_id.clone(),
            Some(src.to_string()),
            host.clone(),
            port,
            Some("tcp".to_string()),
            "deny",
            deny_reason.clone(),
        )
        .await;
        // Block and log
        warn!(
            "Blocked connection to {} (run_id={:?})",
            host, effective.run_id
        );
        
        // Track blocked request in health status
        {
            let mut status = health.write().await;
            status.requests_blocked += 1;
        }
        
        let record = BlockedConnection {
            timestamp: chrono::Utc::now(),
            source: src.to_string(),
            destination: host,
            port,
            reason: deny_reason.unwrap_or_else(|| "Blocked by policy".to_string()),
        };
        blocked_log.write().await.push(record);

        // Send TLS alert or HTTP 403
        if port == 443 {
            // TLS fatal alert (access_denied)
            let alert = [0x15, 0x03, 0x03, 0x00, 0x02, 0x02, 0x31];
            let _ = stream.write_all(&alert).await;
        } else {
            let response = "HTTP/1.1 403 Forbidden\r\n\
                          Content-Type: text/plain\r\n\
                          Content-Length: 33\r\n\
                          \r\n\
                          Blocked by Aegis egress policy";
            let _ = stream.write_all(response.as_bytes()).await;
        }
        
        stream.shutdown().await?;
    }

    Ok(())
}

/// Handle an HTTP/HTTPS connection where the run_id is already known (per-run listener).
async fn handle_http_connection_for_run(
    mut stream: TcpStream,
    src: SocketAddr,
    run_id: String,
    run_mappings: Arc<RunMappingStore>,
    ledger: Option<Arc<Ledger>>,
    record_allowed: bool,
    record_denied: bool,
    blocked_log: Arc<RwLock<Vec<BlockedConnection>>>,
    health: Arc<RwLock<ProxyHealthStatus>>,
) -> Result<()> {
    let local = stream
        .local_addr()
        .unwrap_or_else(|_| "0.0.0.0:0".parse().unwrap());
    let original_dst = original_destination_for_transparent_tcp(&stream);
    let mut buf = [0u8; 4096];
    let n = stream.peek(&mut buf).await?;

    if n == 0 {
        return Ok(());
    }

    let data = &buf[..n];

    let inferred_port = if is_tls_client_hello(data) { 443u16 } else { 80u16 };
    let port = original_dst.map(|a| a.port()).unwrap_or(inferred_port);

    let mut host = if is_tls_client_hello(data) {
        extract_sni(data).unwrap_or_default()
    } else {
        extract_http_host(data).unwrap_or_default()
    };
    if host.is_empty() {
        if let Some(dst) = original_dst {
            host = dst.ip().to_string();
        }
    }

    let effective =
        effective_egress_policy_for_run_id(&run_id, Arc::clone(&run_mappings)).await;

    if host.is_empty() {
        record_proxy_network_decision(
            &ledger,
            record_allowed,
            record_denied,
            effective.run_id.clone(),
            Some(src.to_string()),
            "<unknown>".to_string(),
            port,
            Some("tcp".to_string()),
            "deny",
            Some("Unable to determine destination host".to_string()),
        )
        .await;
        stream.shutdown().await?;
        return Ok(());
    }

    let (allowed, deny_reason, connect_addr) = match original_dst {
        Some(dst) => {
            if host.parse::<std::net::IpAddr>().is_ok() {
                is_connection_allowed(&host, port, &effective).await
            } else {
                is_connection_allowed_with_original_destination(&host, dst, &effective).await
            }
        }
        None => is_connection_allowed(&host, port, &effective).await,
    };

    if allowed {
        let Some(connect_addr) = connect_addr else {
            warn!("Allowed connection but no connect_addr was selected (host={host} port={port})");
            stream.shutdown().await?;
            return Ok(());
        };
        record_proxy_network_decision(
            &ledger,
            record_allowed,
            record_denied,
            effective.run_id.clone(),
            Some(src.to_string()),
            host.clone(),
            port,
            Some("tcp".to_string()),
            "allow",
            None,
        )
        .await;
        let dest = format!("{}:{}", host, port);
        match TcpStream::connect(connect_addr).await {
            Ok(upstream) => {
                debug!(
                    "Proxying connection to {} via {} (run_id={}, local={})",
                    dest, connect_addr, run_id, local
                );

                let (mut client_read, mut client_write) = stream.into_split();
                let (mut server_read, mut server_write) = upstream.into_split();

                tokio::select! {
                    _ = tokio::io::copy(&mut client_read, &mut server_write) => {}
                    _ = tokio::io::copy(&mut server_read, &mut client_write) => {}
                }
            }
            Err(e) => {
                warn!("Failed to connect to {}: {}", dest, e);
            }
        }
    } else {
        record_proxy_network_decision(
            &ledger,
            record_allowed,
            record_denied,
            effective.run_id.clone(),
            Some(src.to_string()),
            host.clone(),
            port,
            Some("tcp".to_string()),
            "deny",
            deny_reason.clone(),
        )
        .await;
        warn!(
            "Blocked connection to {} (run_id={}, local={})",
            host, run_id, local
        );

        {
            let mut status = health.write().await;
            status.requests_blocked += 1;
        }

        let record = BlockedConnection {
            timestamp: chrono::Utc::now(),
            source: src.to_string(),
            destination: host,
            port,
            reason: deny_reason.unwrap_or_else(|| "Blocked by policy".to_string()),
        };
        blocked_log.write().await.push(record);

        if port == 443 {
            let alert = [0x15, 0x03, 0x03, 0x00, 0x02, 0x02, 0x31];
            let _ = stream.write_all(&alert).await;
        } else {
            let response = "HTTP/1.1 403 Forbidden\r\n\
                          Content-Type: text/plain\r\n\
                          Content-Length: 33\r\n\
                          \r\n\
                          Blocked by Aegis egress policy";
            let _ = stream.write_all(response.as_bytes()).await;
        }

        stream.shutdown().await?;
    }

    Ok(())
}

/// Handle a DNS-over-TCP connection (RFC 7766 framing).
async fn handle_dns_tcp_connection(
    mut stream: TcpStream,
    src: SocketAddr,
    policy: Arc<RwLock<PolicyConfig>>,
    run_mappings: Arc<RunMappingStore>,
    cgroup_mapper: Option<Arc<CgroupMapper>>,
    fail_closed_loopback_unattributed: bool,
    upstream_dns: SocketAddr,
    ledger: Option<Arc<Ledger>>,
    record_allowed: bool,
    record_denied: bool,
    blocked_log: Arc<RwLock<Vec<BlockedConnection>>>,
    health: Arc<RwLock<ProxyHealthStatus>>,
) -> Result<()> {
    let local = stream
        .local_addr()
        .unwrap_or_else(|_| "0.0.0.0:0".parse().unwrap());

    // Read length-prefixed DNS message (single query per connection; close afterwards).
    let mut len_buf = [0u8; 2];
    if stream.read_exact(&mut len_buf).await.is_err() {
        return Ok(());
    }

    let msg_len = u16::from_be_bytes(len_buf) as usize;
    if msg_len == 0 || msg_len > 4096 {
        return Ok(());
    }

    let mut query = vec![0u8; msg_len];
    stream.read_exact(&mut query).await?;

    let domain = match parse_dns_query(&query) {
        Some(d) => d,
        None => return Ok(()),
    };

    let effective = effective_egress_policy_for_connection(
        src,
        local,
        policy,
        run_mappings,
        cgroup_mapper,
        fail_closed_loopback_unattributed,
    )
    .await;

    // Track request
    {
        let mut status = health.write().await;
        status.requests_handled += 1;
    }

    if is_domain_allowed(&domain, &effective) {
        record_proxy_network_decision(
            &ledger,
            record_allowed,
            record_denied,
            effective.run_id.clone(),
            Some(src.to_string()),
            domain.clone(),
            53,
            Some("tcp".to_string()),
            "allow",
            None,
        )
        .await;
        // Forward to upstream DNS via TCP.
        let mut upstream = TcpStream::connect(upstream_dns).await?;
        upstream.write_all(&len_buf).await?;
        upstream.write_all(&query).await?;

        let mut resp_len_buf = [0u8; 2];
        upstream.read_exact(&mut resp_len_buf).await?;
        let resp_len = u16::from_be_bytes(resp_len_buf) as usize;
        if resp_len == 0 {
            return Ok(());
        }

        let mut response = vec![0u8; resp_len];
        upstream.read_exact(&mut response).await?;

        stream.write_all(&resp_len_buf).await?;
        stream.write_all(&response).await?;

        debug!(
            "DNS(TCP): Allowed query for {} (run_id={:?})",
            domain, effective.run_id
        );
	    } else {
	        let deny_reason =
	            dns_deny_reason(&domain, &effective, fail_closed_loopback_unattributed, src);
	        record_proxy_network_decision(
	            &ledger,
	            record_allowed,
	            record_denied,
	            effective.run_id.clone(),
	            Some(src.to_string()),
	            domain.clone(),
	            53,
	            Some("tcp".to_string()),
	            "deny",
	            Some(deny_reason.clone()),
	        )
	        .await;
        // Return NXDOMAIN (fail-closed).
        let response = build_nxdomain_response(&query);
        let resp_len = (response.len() as u16).to_be_bytes();
        stream.write_all(&resp_len).await?;
        stream.write_all(&response).await?;

        // Track blocked request
        {
            let mut status = health.write().await;
            status.requests_blocked += 1;
        }

        warn!(
            "DNS(TCP): Blocked query for {} (run_id={:?})",
            domain, effective.run_id
        );

	        let record = BlockedConnection {
	            timestamp: chrono::Utc::now(),
	            source: src.to_string(),
	            destination: domain,
	            port: 53,
	            reason: deny_reason,
	        };
        let mut log = blocked_log.write().await;
        log.push(record);
        if log.len() > 1000 {
            log.drain(0..100);
        }
    }

    Ok(())
}

/// Handle a DNS-over-TCP connection where the run_id is already known (per-run listener).
async fn handle_dns_tcp_connection_for_run(
    mut stream: TcpStream,
    src: SocketAddr,
    run_id: String,
    run_mappings: Arc<RunMappingStore>,
    upstream_dns: SocketAddr,
    ledger: Option<Arc<Ledger>>,
    record_allowed: bool,
    record_denied: bool,
    blocked_log: Arc<RwLock<Vec<BlockedConnection>>>,
    health: Arc<RwLock<ProxyHealthStatus>>,
) -> Result<()> {
    let local = stream
        .local_addr()
        .unwrap_or_else(|_| "0.0.0.0:0".parse().unwrap());

    // Read length-prefixed DNS message (single query per connection; close afterwards).
    let mut len_buf = [0u8; 2];
    if stream.read_exact(&mut len_buf).await.is_err() {
        return Ok(());
    }

    let msg_len = u16::from_be_bytes(len_buf) as usize;
    if msg_len == 0 || msg_len > 4096 {
        return Ok(());
    }

    let mut query = vec![0u8; msg_len];
    stream.read_exact(&mut query).await?;

    let domain = match parse_dns_query(&query) {
        Some(d) => d,
        None => return Ok(()),
    };

    let effective = effective_egress_policy_for_run_id(&run_id, run_mappings).await;

    // Track request
    {
        let mut status = health.write().await;
        status.requests_handled += 1;
    }

    if is_domain_allowed(&domain, &effective) {
        record_proxy_network_decision(
            &ledger,
            record_allowed,
            record_denied,
            effective.run_id.clone(),
            Some(src.to_string()),
            domain.clone(),
            53,
            Some("tcp".to_string()),
            "allow",
            None,
        )
        .await;
        // Forward to upstream DNS via TCP.
        let mut upstream = TcpStream::connect(upstream_dns).await?;
        upstream.write_all(&len_buf).await?;
        upstream.write_all(&query).await?;

        let mut resp_len_buf = [0u8; 2];
        upstream.read_exact(&mut resp_len_buf).await?;
        let resp_len = u16::from_be_bytes(resp_len_buf) as usize;
        if resp_len == 0 {
            return Ok(());
        }

        let mut response = vec![0u8; resp_len];
        upstream.read_exact(&mut response).await?;

        stream.write_all(&resp_len_buf).await?;
        stream.write_all(&response).await?;

        debug!(
            "DNS(TCP,run): Allowed query for {} (run_id={}, local={})",
            domain, run_id, local
        );
    } else {
        let deny_reason = dns_deny_reason(&domain, &effective, false, src);
        record_proxy_network_decision(
            &ledger,
            record_allowed,
            record_denied,
            effective.run_id.clone(),
            Some(src.to_string()),
            domain.clone(),
            53,
            Some("tcp".to_string()),
            "deny",
            Some(deny_reason.clone()),
        )
        .await;
        // Return NXDOMAIN (fail-closed).
        let response = build_nxdomain_response(&query);
        let resp_len = (response.len() as u16).to_be_bytes();
        stream.write_all(&resp_len).await?;
        stream.write_all(&response).await?;

        // Track blocked request
        {
            let mut status = health.write().await;
            status.requests_blocked += 1;
        }

        warn!(
            "DNS(TCP,run): Blocked query for {} (run_id={}, local={})",
            domain, run_id, local
        );

        let record = BlockedConnection {
            timestamp: chrono::Utc::now(),
            source: src.to_string(),
            destination: domain,
            port: 53,
            reason: deny_reason,
        };
        let mut log = blocked_log.write().await;
        log.push(record);
        if log.len() > 1000 {
            log.drain(0..100);
        }
    }

    Ok(())
}

#[derive(Debug, Clone)]
pub(crate) struct EffectiveEgressPolicy {
    pub(crate) run_id: Option<String>,
    pub(crate) egress_mode: EgressMode,
    pub(crate) allowed_domains: Vec<String>,
    pub(crate) deny_domains: Vec<String>,
    pub(crate) allowed_ip_cidrs: Vec<String>,
}

async fn record_proxy_network_decision(
    ledger: &Option<Arc<Ledger>>,
    record_allowed: bool,
    record_denied: bool,
    run_id: Option<String>,
    source: Option<String>,
    host: String,
    port: u16,
    protocol: Option<String>,
    decision: &str,
    reason: Option<String>,
) {
    let should_record = match decision {
        "allow" => record_allowed,
        "deny" => record_denied,
        _ => false,
    };
    if !should_record {
        return;
    }

    let Some(ledger) = ledger.as_ref() else {
        return;
    };

    let reason_text = reason
        .clone()
        .unwrap_or_else(|| "Blocked by proxy policy".to_string());

    let event = ExecutionEvent {
        event_id: Uuid::new_v4().to_string(),
        event_type: EventType::NetworkEgress,
        timestamp: Utc::now(),
        run_id,
        data: EventData::Network(NetworkEventData {
            host,
            port,
            protocol,
            decision: Some(decision.to_string()),
            reason,
            source,
            ..Default::default()
        }),
    };

    if let Err(e) = ledger.record_event(&event).await {
        debug!("Failed to record proxy network event: {}", e);
        return;
    }

    let guard_name = "egress_proxy".to_string();
    let guard_result = if decision == "deny" {
        GuardResult::Deny {
            reason: reason_text.clone(),
            severity: Severity::Medium,
        }
    } else {
        GuardResult::Allow
    };

    let results = vec![(guard_name.clone(), guard_result)];
    let _ = ledger.record_guard_results(&event.event_id, &results).await;

    if decision == "deny" {
        let _ = ledger
            .record_violation(
                &event.event_id,
                &guard_name,
                &reason_text,
                Severity::Medium,
                "Deny",
            )
            .await;
    }
}

fn normalize_domain_for_match(domain: &str) -> String {
    domain.trim().trim_end_matches('.').to_ascii_lowercase()
}

fn normalize_domain_pattern(pattern: &str) -> String {
    normalize_domain_for_match(pattern).trim_start_matches('.').to_string()
}

fn has_glob_meta(pattern: &str) -> bool {
    pattern.chars().any(|c| matches!(c, '*' | '?' | '['))
}

fn pattern_matches_domain(domain: &str, pattern: &str) -> bool {
    if domain.is_empty() {
        return false;
    }
    let pattern = normalize_domain_pattern(pattern);
    if pattern.is_empty() {
        return false;
    }

    if has_glob_meta(&pattern) {
        Glob::new(&pattern)
            .ok()
            .map(|g| g.compile_matcher().is_match(domain))
            .unwrap_or(false)
    } else {
        domain == pattern || domain.ends_with(&format!(".{pattern}"))
    }
}

fn dns_deny_reason(
    domain: &str,
    policy: &EffectiveEgressPolicy,
    fail_closed_loopback_unattributed: bool,
    src: SocketAddr,
) -> String {
    let domain_norm = normalize_domain_for_match(domain);

    if policy.egress_mode == EgressMode::DenyAll {
        if fail_closed_loopback_unattributed && policy.run_id.is_none() && src.ip().is_loopback() {
            return "DNS query blocked (missing run attribution; fail-closed)".to_string();
        }
        return "All network egress is blocked".to_string();
    }

    for deny in &policy.deny_domains {
        if pattern_matches_domain(&domain_norm, deny) {
            return format!("Domain '{}' is explicitly blocked", domain_norm);
        }
    }

    format!("Domain '{}' is not allowed by policy", domain_norm)
}

fn is_domain_allowed(domain: &str, policy: &EffectiveEgressPolicy) -> bool {
    let domain_norm = normalize_domain_for_match(domain);
    if domain_norm.is_empty() {
        return false;
    }

    // Deny list takes precedence.
    for deny in &policy.deny_domains {
        if pattern_matches_domain(&domain_norm, deny) {
            return false;
        }
    }

    match policy.egress_mode {
        EgressMode::Open => true,
        EgressMode::DenyAll => false,
        EgressMode::Allowlist => policy
            .allowed_domains
            .iter()
            .any(|allowed| pattern_matches_domain(&domain_norm, allowed)),
    }
}

fn ip_allowed_by_cidrs(ip: std::net::IpAddr, cidrs: &[String]) -> bool {
    for cidr_str in cidrs {
        if let Ok(net) = cidr_str.parse::<IpNet>() {
            if net.contains(&ip) {
                return true;
            }
            continue;
        }
        if let Ok(single) = cidr_str.parse::<std::net::IpAddr>() {
            if single == ip {
                return true;
            }
            continue;
        }
    }
    false
}

fn is_private_or_local_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(v4) => {
            if v4.is_private() || v4.is_loopback() || v4.is_link_local() || v4.is_multicast() || v4.is_unspecified() {
                return true;
            }
            // Carrier-grade NAT: 100.64.0.0/10
            let octets = v4.octets();
            if octets[0] == 100 && (octets[1] & 0b1100_0000) == 0b0100_0000 {
                return true;
            }
            false
        }
        std::net::IpAddr::V6(v6) => {
            v6.is_loopback()
                || v6.is_unique_local()
                || v6.is_unicast_link_local()
                || v6.is_multicast()
                || v6.is_unspecified()
        }
    }
}

async fn effective_egress_policy_for_source(
    src: SocketAddr,
    policy: Arc<RwLock<PolicyConfig>>,
    run_mappings: Arc<RunMappingStore>,
) -> EffectiveEgressPolicy {
    let src_ip = src.ip().to_string();
    if let Some(mapping) = run_mappings.get_by_ip(&src_ip).await {
        return EffectiveEgressPolicy {
            run_id: Some(mapping.run_id),
            egress_mode: mapping.egress_mode,
            allowed_domains: mapping.allowed_domains,
            deny_domains: mapping.deny_domains,
            allowed_ip_cidrs: mapping.allowed_ip_cidrs,
        };
    }

    let global = policy.read().await.clone();
    EffectiveEgressPolicy {
        run_id: None,
        egress_mode: global.egress_mode,
        allowed_domains: global.allowed_domains,
        deny_domains: global.deny_domains,
        allowed_ip_cidrs: global.allowed_ip_cidrs,
    }
}

async fn effective_egress_policy_for_connection(
    src: SocketAddr,
    local: SocketAddr,
    policy: Arc<RwLock<PolicyConfig>>,
    run_mappings: Arc<RunMappingStore>,
    cgroup_mapper: Option<Arc<CgroupMapper>>,
    fail_closed_loopback_unattributed: bool,
) -> EffectiveEgressPolicy {
    if let Some(mapper) = cgroup_mapper {
        if let Some(run_id) = infer_run_id_for_tcp_connection(src, local, &mapper).await {
            if let Some(mapping) = run_mappings.get_by_run_id(&run_id).await {
                return EffectiveEgressPolicy {
                    run_id: Some(mapping.run_id),
                    egress_mode: mapping.egress_mode,
                    allowed_domains: mapping.allowed_domains,
                    deny_domains: mapping.deny_domains,
                    allowed_ip_cidrs: mapping.allowed_ip_cidrs,
                };
            }
        }

        if fail_closed_loopback_unattributed && src.ip().is_loopback() {
            return EffectiveEgressPolicy {
                run_id: None,
                egress_mode: EgressMode::DenyAll,
                allowed_domains: vec![],
                deny_domains: vec![],
                allowed_ip_cidrs: vec![],
            };
        }
    }

    effective_egress_policy_for_source(src, policy, run_mappings).await
}

async fn effective_egress_policy_for_dns_packet(
    src: SocketAddr,
    local: SocketAddr,
    policy: Arc<RwLock<PolicyConfig>>,
    run_mappings: Arc<RunMappingStore>,
    cgroup_mapper: Option<Arc<CgroupMapper>>,
    fail_closed_loopback_unattributed: bool,
) -> EffectiveEgressPolicy {
    if let Some(mapper) = cgroup_mapper {
        if let Some(run_id) = infer_run_id_for_udp_datagram(src, local, &mapper).await {
            if let Some(mapping) = run_mappings.get_by_run_id(&run_id).await {
                return EffectiveEgressPolicy {
                    run_id: Some(mapping.run_id),
                    egress_mode: mapping.egress_mode,
                    allowed_domains: mapping.allowed_domains,
                    deny_domains: mapping.deny_domains,
                    allowed_ip_cidrs: mapping.allowed_ip_cidrs,
                };
            }
        }

        if fail_closed_loopback_unattributed && src.ip().is_loopback() {
            return EffectiveEgressPolicy {
                run_id: None,
                egress_mode: EgressMode::DenyAll,
                allowed_domains: vec![],
                deny_domains: vec![],
                allowed_ip_cidrs: vec![],
            };
        }
    }

    effective_egress_policy_for_source(src, policy, run_mappings).await
}

#[cfg(target_os = "linux")]
#[derive(Debug, Clone)]
struct UdpPidCacheEntry {
    pid: u32,
    cached_at: Instant,
}

#[cfg(target_os = "linux")]
const UDP_PID_CACHE_TTL: Duration = Duration::from_secs(2);

#[cfg(target_os = "linux")]
static UDP_PID_CACHE: OnceLock<Mutex<HashMap<String, UdpPidCacheEntry>>> = OnceLock::new();

#[cfg(target_os = "linux")]
fn udp_pid_cache() -> &'static Mutex<HashMap<String, UdpPidCacheEntry>> {
    UDP_PID_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

#[cfg(target_os = "linux")]
fn cached_udp_pid(src: &SocketAddr) -> Option<u32> {
    let key = src.to_string();
    let cache = udp_pid_cache().lock().ok()?;
    let entry = cache.get(&key)?;
    if entry.cached_at.elapsed() <= UDP_PID_CACHE_TTL {
        Some(entry.pid)
    } else {
        None
    }
}

#[cfg(target_os = "linux")]
fn store_udp_pid(src: &SocketAddr, pid: u32) {
    let key = src.to_string();
    let mut cache = match udp_pid_cache().lock() {
        Ok(c) => c,
        Err(_) => return,
    };
    if cache.len() > 2048 {
        cache.clear();
    }
    cache.insert(
        key,
        UdpPidCacheEntry {
            pid,
            cached_at: Instant::now(),
        },
    );
}

#[cfg(target_os = "linux")]
fn invalidate_udp_pid(src: &SocketAddr) {
    let key = src.to_string();
    if let Ok(mut cache) = udp_pid_cache().lock() {
        cache.remove(&key);
    }
}

#[cfg(target_os = "linux")]
async fn infer_run_id_for_tcp_connection(
    src: SocketAddr,
    local: SocketAddr,
    cgroup_mapper: &CgroupMapper,
) -> Option<String> {
    let pid = tokio::task::spawn_blocking(move || pid_for_tcp_connection(src, local))
        .await
        .ok()
        .flatten()?;
    cgroup_mapper.get_run_id(pid).await
}

#[cfg(not(target_os = "linux"))]
async fn infer_run_id_for_tcp_connection(
    _src: SocketAddr,
    _local: SocketAddr,
    _cgroup_mapper: &CgroupMapper,
) -> Option<String> {
    None
}

#[cfg(target_os = "linux")]
async fn infer_run_id_for_udp_datagram(
    src: SocketAddr,
    local: SocketAddr,
    cgroup_mapper: &CgroupMapper,
) -> Option<String> {
    if let Some(pid) = cached_udp_pid(&src) {
        if let Some(run_id) = cgroup_mapper.get_run_id(pid).await {
            return Some(run_id);
        }
        invalidate_udp_pid(&src);
    }

    let pid = tokio::task::spawn_blocking(move || pid_for_udp_datagram(src, local))
        .await
        .ok()
        .flatten()?;

    let run_id = cgroup_mapper.get_run_id(pid).await;
    if run_id.is_some() {
        store_udp_pid(&src, pid);
    }
    run_id
}

#[cfg(not(target_os = "linux"))]
async fn infer_run_id_for_udp_datagram(
    _src: SocketAddr,
    _local: SocketAddr,
    _cgroup_mapper: &CgroupMapper,
) -> Option<String> {
    None
}

#[cfg(target_os = "linux")]
fn pid_for_tcp_connection(src: SocketAddr, local: SocketAddr) -> Option<u32> {
    match (src, local) {
        (SocketAddr::V4(s), SocketAddr::V4(l)) => {
            let local_hex = socket_addr_v4_to_proc_hex(std::net::SocketAddrV4::new(*s.ip(), s.port()));
            let rem_hex = socket_addr_v4_to_proc_hex(std::net::SocketAddrV4::new(*l.ip(), l.port()));
            let inode = find_inode_in_proc_net("/proc/net/tcp", &local_hex, Some(&rem_hex), None)?;
            find_pid_by_socket_inode(inode)
        }
        (SocketAddr::V6(s), SocketAddr::V6(l)) => {
            let local_hex = socket_addr_v6_to_proc_hex(s);
            let rem_hex = socket_addr_v6_to_proc_hex(l);
            let inode = find_inode_in_proc_net("/proc/net/tcp6", &local_hex, Some(&rem_hex), None)?;
            find_pid_by_socket_inode(inode)
        }
        _ => None,
    }
}

#[cfg(target_os = "linux")]
fn pid_for_udp_datagram(src: SocketAddr, local: SocketAddr) -> Option<u32> {
    match src {
        SocketAddr::V4(s) => {
            let local_hex = socket_addr_v4_to_proc_hex(std::net::SocketAddrV4::new(*s.ip(), s.port()));
            let inode = find_inode_in_proc_net_udp_v4(&local_hex, local)?;
            find_pid_by_socket_inode(inode)
        }
        SocketAddr::V6(s) => {
            let local_hex = socket_addr_v6_to_proc_hex(s);
            let inode = find_inode_in_proc_net_udp_v6(&local_hex, local)?;
            find_pid_by_socket_inode(inode)
        }
    }
}

#[cfg(target_os = "linux")]
fn socket_addr_v4_to_proc_hex(addr: std::net::SocketAddrV4) -> String {
    let ip = addr.ip().octets();
    let ip_hex = format!("{:02X}{:02X}{:02X}{:02X}", ip[3], ip[2], ip[1], ip[0]);
    let port_hex = format!("{:04X}", addr.port());
    format!("{}:{}", ip_hex, port_hex)
}

#[cfg(target_os = "linux")]
fn socket_addr_v6_to_proc_hex(addr: std::net::SocketAddrV6) -> String {
    use std::fmt::Write;

    let ip = addr.ip().octets();
    let mut ip_hex = String::with_capacity(32);
    for chunk in ip.chunks_exact(4) {
        // /proc/net/*6 renders the address as 4 little-endian u32 words.
        let _ = write!(
            &mut ip_hex,
            "{:02X}{:02X}{:02X}{:02X}",
            chunk[3], chunk[2], chunk[1], chunk[0]
        );
    }
    let port_hex = format!("{:04X}", addr.port());
    format!("{}:{}", ip_hex, port_hex)
}

#[cfg(target_os = "linux")]
fn find_inode_in_proc_net(
    proc_path: &str,
    local_hex: &str,
    remote_preferred: Option<&str>,
    remote_any: Option<&str>,
) -> Option<u64> {
    let content = std::fs::read_to_string(proc_path).ok()?;
    let mut lines = content.lines();
    let header = lines.next()?;

    let cols: Vec<&str> = header.split_whitespace().collect();
    let local_idx = cols.iter().position(|c| *c == "local_address")?;
    let remote_idx = cols.iter().position(|c| *c == "rem_address")?;
    let inode_idx = cols.iter().position(|c| *c == "inode")?;

    let mut fallback_inode: Option<u64> = None;
    let mut any_inode: Option<u64> = None;

    for line in lines {
        let parts: Vec<&str> = line.split_whitespace().collect();
        if parts.len() <= inode_idx || parts.len() <= remote_idx || parts.len() <= local_idx {
            continue;
        }
        if parts[local_idx] != local_hex {
            continue;
        }

        let inode = match parts[inode_idx].parse::<u64>() {
            Ok(v) => v,
            Err(_) => continue,
        };
        let remote = parts[remote_idx];

        if let Some(preferred) = remote_preferred {
            if remote == preferred {
                return Some(inode);
            }
        }

        if let Some(any_remote) = remote_any {
            if remote == any_remote {
                fallback_inode = Some(inode);
            }
        }

        if any_inode.is_none() {
            any_inode = Some(inode);
        }
    }

    fallback_inode.or(any_inode)
}

#[cfg(target_os = "linux")]
fn find_inode_in_proc_net_udp_v4(local_hex: &str, local: SocketAddr) -> Option<u64> {
    let remote_any = "00000000:0000";
    let remote_preferred = match local {
        SocketAddr::V4(v4) => Some(socket_addr_v4_to_proc_hex(std::net::SocketAddrV4::new(
            *v4.ip(),
            v4.port(),
        ))),
        _ => None,
    };

    find_inode_in_proc_net(
        "/proc/net/udp",
        local_hex,
        remote_preferred.as_deref(),
        Some(remote_any),
    )
}

#[cfg(target_os = "linux")]
fn find_inode_in_proc_net_udp_v6(local_hex: &str, local: SocketAddr) -> Option<u64> {
    let remote_any = "00000000000000000000000000000000:0000";
    let remote_preferred = match local {
        SocketAddr::V6(v6) => Some(socket_addr_v6_to_proc_hex(v6)),
        _ => None,
    };

    find_inode_in_proc_net(
        "/proc/net/udp6",
        local_hex,
        remote_preferred.as_deref(),
        Some(remote_any),
    )
}

#[cfg(target_os = "linux")]
fn find_pid_by_socket_inode(inode: u64) -> Option<u32> {
    let needle = format!("socket:[{}]", inode);
    let proc = std::fs::read_dir("/proc").ok()?;
    for entry in proc.flatten() {
        let file_name = entry.file_name();
        let pid: u32 = match file_name.to_string_lossy().parse() {
            Ok(p) => p,
            Err(_) => continue,
        };

        let fd_dir = entry.path().join("fd");
        let fds = match std::fs::read_dir(fd_dir) {
            Ok(it) => it,
            Err(_) => continue,
        };
        for fd in fds.flatten() {
            if let Ok(target) = std::fs::read_link(fd.path()) {
                if target.to_string_lossy() == needle {
                    return Some(pid);
                }
            }
        }
    }
    None
}

pub(crate) async fn is_connection_allowed(
    host: &str,
    port: u16,
    policy: &EffectiveEgressPolicy,
) -> (bool, Option<String>, Option<SocketAddr>) {
    let host = host.split(':').next().unwrap_or(host);

    // EgressMode::DenyAll is absolute.
    if policy.egress_mode == EgressMode::DenyAll {
        return (false, Some("All network egress is blocked".to_string()), None);
    }

    // Direct IP connects: allow only if explicitly permitted in allowlist mode.
    if let Ok(ip) = host.parse::<std::net::IpAddr>() {
        // Deny list can block explicit IP strings too.
        for deny in &policy.deny_domains {
            if host == deny {
                return (
                    false,
                    Some(format!("Host '{}' is explicitly blocked", host)),
                    None,
                );
            }
        }

        match policy.egress_mode {
            EgressMode::Open => return (true, None, Some(SocketAddr::new(ip, port))),
            EgressMode::Allowlist => {
                if ip_allowed_by_cidrs(ip, &policy.allowed_ip_cidrs) {
                    return (true, None, Some(SocketAddr::new(ip, port)));
                }
                return (
                    false,
                    Some(format!("IP '{}' is not in any allowed CIDR range", ip)),
                    None,
                );
            }
            EgressMode::DenyAll => unreachable!(),
        }
    }

    // Domain allow/deny
    if !is_domain_allowed(host, policy) {
        return (
            false,
            Some(format!("Domain '{}' is not allowed by policy", host)),
            None,
        );
    }

    // DNS rebinding / SSRF protection: resolve once and connect by IP (no hostname TOCTOU).
    let resolved = match tokio::net::lookup_host((host, port)).await {
        Ok(it) => it.collect::<Vec<_>>(),
        Err(_) => {
            return (
                false,
                Some("Failed to resolve destination host".to_string()),
                None,
            )
        }
    };

    let mut blocked_private: Option<std::net::IpAddr> = None;
    for addr in resolved {
        let ip = addr.ip();
        if is_private_or_local_ip(ip) && !ip_allowed_by_cidrs(ip, &policy.allowed_ip_cidrs) {
            if blocked_private.is_none() {
                blocked_private = Some(ip);
            }
            continue;
        }
        return (true, None, Some(addr));
    }

    if let Some(ip) = blocked_private {
        return (
            false,
            Some(format!(
                "Domain '{}' resolved to private/local IP '{}' (blocked; allow via allowed_ip_cidrs)",
                host, ip
            )),
            None,
        );
    }

    (
        false,
        Some("Failed to resolve destination host".to_string()),
        None,
    )
}

pub(crate) async fn is_connection_allowed_with_original_destination(
    host: &str,
    original_dst: SocketAddr,
    policy: &EffectiveEgressPolicy,
) -> (bool, Option<String>, Option<SocketAddr>) {
    let host = host.split(':').next().unwrap_or(host);

    // EgressMode::DenyAll is absolute.
    if policy.egress_mode == EgressMode::DenyAll {
        return (false, Some("All network egress is blocked".to_string()), None);
    }

    // Direct IP connects are handled by the normal helper.
    if host.parse::<std::net::IpAddr>().is_ok() {
        return is_connection_allowed(host, original_dst.port(), policy).await;
    }

    // Domain allow/deny
    if !is_domain_allowed(host, policy) {
        return (
            false,
            Some(format!("Domain '{}' is not allowed by policy", host)),
            None,
        );
    }

    // Resolve and require the original destination IP to appear in the answer set.
    let resolved = match tokio::net::lookup_host((host, original_dst.port())).await {
        Ok(it) => it.collect::<Vec<_>>(),
        Err(_) => {
            return (
                false,
                Some("Failed to resolve destination host".to_string()),
                None,
            )
        }
    };

    for addr in resolved {
        if addr.ip() != original_dst.ip() {
            continue;
        }
        if is_private_or_local_ip(addr.ip()) && !ip_allowed_by_cidrs(addr.ip(), &policy.allowed_ip_cidrs)
        {
            return (
                false,
                Some(format!(
                    "Domain '{}' resolved to private/local IP '{}' (blocked; allow via allowed_ip_cidrs)",
                    host,
                    addr.ip()
                )),
                None,
            );
        }
        return (true, None, Some(original_dst));
    }

    (
        false,
        Some(format!(
            "Original destination '{}' does not match DNS resolution for '{}'",
            original_dst, host
        )),
        None,
    )
}

/// Check if data is a TLS ClientHello
fn is_tls_client_hello(data: &[u8]) -> bool {
    data.len() > 5 
        && data[0] == 0x16  // Handshake
        && data[1] == 0x03  // TLS version
        && data[5] == 0x01  // ClientHello
}

/// Extract SNI from TLS ClientHello
fn extract_sni(data: &[u8]) -> Option<String> {
    if data.len() < 43 {
        return None;
    }

    // Skip: record header (5) + handshake header (4) + version (2) + random (32)
    let mut pos = 43;

    // Session ID
    if pos >= data.len() { return None; }
    let session_len = data[pos] as usize;
    pos += 1 + session_len;

    // Cipher suites
    if pos + 2 > data.len() { return None; }
    let cipher_len = u16::from_be_bytes([data[pos], data[pos + 1]]) as usize;
    pos += 2 + cipher_len;

    // Compression methods
    if pos >= data.len() { return None; }
    let comp_len = data[pos] as usize;
    pos += 1 + comp_len;

    // Extensions
    if pos + 2 > data.len() { return None; }
    let ext_len = u16::from_be_bytes([data[pos], data[pos + 1]]) as usize;
    pos += 2;

    let ext_end = pos + ext_len;
    while pos + 4 <= ext_end && pos + 4 <= data.len() {
        let ext_type = u16::from_be_bytes([data[pos], data[pos + 1]]);
        let ext_size = u16::from_be_bytes([data[pos + 2], data[pos + 3]]) as usize;
        pos += 4;

        if ext_type == 0 {
            // SNI extension
            if pos + 5 > data.len() { return None; }
            // Skip SNI list length (2) + name type (1)
            pos += 3;
            let name_len = u16::from_be_bytes([data[pos], data[pos + 1]]) as usize;
            pos += 2;
            
            if pos + name_len <= data.len() {
                return String::from_utf8(data[pos..pos + name_len].to_vec()).ok();
            }
            return None;
        }

        pos += ext_size;
    }

    None
}

/// Extract Host header from HTTP request
fn extract_http_host(data: &[u8]) -> Option<String> {
    let text = std::str::from_utf8(data).ok()?;
    
    for line in text.lines() {
        if line.to_lowercase().starts_with("host:") {
            return Some(line[5..].trim().to_string());
        }
    }

    None
}

/// Parse a DNS query to extract the queried domain
fn parse_dns_query(data: &[u8]) -> Option<String> {
    if data.len() < 12 {
        return None;
    }

    // Skip header (12 bytes)
    let mut pos = 12;
    let mut domain_parts = Vec::new();

    while pos < data.len() {
        let len = data[pos] as usize;
        if len == 0 {
            break;
        }
        pos += 1;
        
        if pos + len > data.len() {
            return None;
        }

        domain_parts.push(String::from_utf8_lossy(&data[pos..pos + len]).to_string());
        pos += len;
    }

    if domain_parts.is_empty() {
        None
    } else {
        Some(domain_parts.join("."))
    }
}

#[cfg(test)]
mod parsing_tests {
    use super::*;

    #[tokio::test]
    async fn test_dns_rebinding_blocks_localhost_without_allowed_cidrs() {
        let policy = EffectiveEgressPolicy {
            run_id: Some("test-run".to_string()),
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec!["localhost".to_string()],
            deny_domains: vec![],
            allowed_ip_cidrs: vec![],
        };

        let (ok, reason, _connect_addr) = is_connection_allowed("localhost", 80, &policy).await;
        assert!(!ok, "expected localhost to be blocked without allowed_ip_cidrs");
        assert!(
            reason
                .unwrap_or_default()
                .contains("resolved to private/local IP"),
            "expected DNS rebinding reason"
        );
    }

    #[tokio::test]
    async fn test_dns_rebinding_allows_localhost_when_explicitly_allowed() {
        let policy = EffectiveEgressPolicy {
            run_id: Some("test-run".to_string()),
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec!["localhost".to_string()],
            deny_domains: vec![],
            allowed_ip_cidrs: vec!["127.0.0.0/8".to_string(), "::1/128".to_string()],
        };

        let (ok, reason, _connect_addr) = is_connection_allowed("localhost", 80, &policy).await;
        assert!(ok, "expected localhost to be allowed; reason={:?}", reason);
    }
}

#[cfg(test)]
mod egress_policy_tests {
    use super::*;

    #[tokio::test]
    async fn test_is_connection_allowed_blocks_direct_ip_not_in_cidrs() {
        let policy = EffectiveEgressPolicy {
            run_id: None,
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec![],
            deny_domains: vec![],
            allowed_ip_cidrs: vec![],
        };

        let (allowed, _reason, _connect_addr) = is_connection_allowed("1.2.3.4", 443, &policy).await;
        assert!(!allowed);
    }

    #[tokio::test]
    async fn test_is_connection_allowed_blocks_dns_rebinding_to_localhost() {
        let policy = EffectiveEgressPolicy {
            run_id: None,
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec!["localhost".to_string()],
            deny_domains: vec![],
            allowed_ip_cidrs: vec![],
        };

        let (allowed, reason, _connect_addr) = is_connection_allowed("localhost", 80, &policy).await;
        assert!(!allowed);
        let reason = reason.unwrap_or_default();
        assert!(reason.contains("private/local IP") || reason.contains("resolve"));
    }

    #[tokio::test]
    async fn test_is_connection_allowed_allows_localhost_when_explicitly_permitted() {
        let policy = EffectiveEgressPolicy {
            run_id: None,
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec!["localhost".to_string()],
            deny_domains: vec![],
            allowed_ip_cidrs: vec!["127.0.0.0/8".to_string(), "::1".to_string()],
        };

        let (allowed, reason, _connect_addr) = is_connection_allowed("localhost", 80, &policy).await;
        assert!(
            allowed,
            "Expected localhost to be allowed when 127.0.0.0/8 and ::1 are explicitly allowed; reason={:?}",
            reason
        );
    }
}

#[cfg(test)]
mod domain_matching_tests {
    use super::*;

    #[test]
    fn test_is_domain_allowed_is_case_insensitive_and_suffix_matches() {
        let policy = EffectiveEgressPolicy {
            run_id: None,
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec!["Example.COM".to_string()],
            deny_domains: vec![],
            allowed_ip_cidrs: vec![],
        };

        assert!(is_domain_allowed("example.com", &policy));
        assert!(is_domain_allowed("Sub.Example.COM", &policy));
        assert!(is_domain_allowed("sub.example.com.", &policy));
    }

    #[test]
    fn test_is_domain_allowed_supports_globs() {
        let policy = EffectiveEgressPolicy {
            run_id: None,
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec!["*.onion".to_string()],
            deny_domains: vec![],
            allowed_ip_cidrs: vec![],
        };

        assert!(is_domain_allowed("example.onion", &policy));
        assert!(is_domain_allowed("a.b.onion", &policy));
        assert!(!is_domain_allowed("onion", &policy));
    }

    #[test]
    fn test_deny_domains_override_allowlist() {
        let policy = EffectiveEgressPolicy {
            run_id: None,
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec!["*.onion".to_string()],
            deny_domains: vec!["bad.onion".to_string()],
            allowed_ip_cidrs: vec![],
        };

        assert!(!is_domain_allowed("bad.onion", &policy));
        assert!(is_domain_allowed("good.onion", &policy));
    }

    #[test]
    fn test_deny_glob_can_block_subdomains_only() {
        let policy = EffectiveEgressPolicy {
            run_id: None,
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec!["example.com".to_string()],
            deny_domains: vec!["*.example.com".to_string()],
            allowed_ip_cidrs: vec![],
        };

        assert!(is_domain_allowed("example.com", &policy));
        assert!(!is_domain_allowed("sub.example.com", &policy));
    }
}

#[cfg(test)]
mod ledger_capture_tests {
    use super::*;

    #[tokio::test]
    async fn test_proxy_records_denied_decision_as_violation() {
        let dir = tempfile::tempdir().unwrap();
        let ledger = Arc::new(crate::ledger::Ledger::open(dir.path().to_str().unwrap()).await.unwrap());
        let run_id = "proxy-ledger-test";
        ledger.start_run(run_id).await.unwrap();

        record_proxy_network_decision(
            &Some(Arc::clone(&ledger)),
            false,
            true,
            Some(run_id.to_string()),
            Some("127.0.0.1:12345".to_string()),
            "example.com".to_string(),
            443,
            Some("tcp".to_string()),
            "deny",
            Some("Blocked by policy".to_string()),
        )
        .await;

        let root = ledger.complete_run(run_id, "completed").await.unwrap();
        assert_eq!(root.event_count, 1);
        assert_eq!(root.violation_count, 1);
    }
}

#[cfg(test)]
mod per_run_dns_listener_tests {
    use super::*;
    use tokio::time::{timeout, Duration};

    async fn local_sockets_available() -> bool {
        match UdpSocket::bind("127.0.0.1:0").await {
            Ok(sock) => drop(sock),
            Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => return false,
            Err(e) => panic!("udp bind probe failed: {}", e),
        }

        match TcpListener::bind("127.0.0.1:0").await {
            Ok(listener) => drop(listener),
            Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => return false,
            Err(e) => panic!("tcp bind probe failed: {}", e),
        }

        true
    }

    fn build_query_for(domain: &str) -> Vec<u8> {
        let mut out = vec![
            0x00, 0x00, // Transaction ID
            0x01, 0x00, // Flags
            0x00, 0x01, // Questions
            0x00, 0x00, // Answers
            0x00, 0x00, // Authority
            0x00, 0x00, // Additional
        ];
        for part in domain.split('.') {
            out.push(part.len() as u8);
            out.extend_from_slice(part.as_bytes());
        }
        out.push(0x00); // Root
        out
    }

    #[tokio::test]
    async fn test_per_run_dns_listener_denies_using_run_mapping_without_udp_pid_inference() {
        if !local_sockets_available().await {
            return;
        }

        let policy = Arc::new(RwLock::new(PolicyConfig::default()));
        let run_mappings = Arc::new(RunMappingStore::new());

        run_mappings
            .register(RunMapping {
                run_id: "run-1".to_string(),
                source_ip: None,
                vsock_cid: None,
                allowed_domains: vec!["allowed.example".to_string()],
                deny_domains: vec![],
                allowed_ip_cidrs: vec![],
                egress_mode: EgressMode::Allowlist,
                created_at: chrono::Utc::now(),
            })
            .await;

        let proxy = EgressProxy::with_mappings(
            policy,
            Arc::clone(&run_mappings),
            "127.0.0.1:0".parse().unwrap(),
            "127.0.0.1:0".parse().unwrap(),
            "127.0.0.1:0".parse().unwrap(), // unused for deny case
        );

        let addr = proxy.ensure_run_dns_listener("run-1").await.unwrap();
        let addr2 = proxy.ensure_run_dns_listener("run-1").await.unwrap();
        assert_eq!(addr, addr2);

        let query = build_query_for("blocked.example");
        let client = UdpSocket::bind("127.0.0.1:0").await.unwrap();
        client.send_to(&query, addr).await.unwrap();

        let mut buf = [0u8; 512];
        let (len, _) = timeout(Duration::from_secs(2), client.recv_from(&mut buf))
            .await
            .unwrap()
            .unwrap();
        assert!(len >= 4);
        assert_eq!(buf[3] & 0x0F, 3, "expected NXDOMAIN");

        proxy.stop_run_dns_listener("run-1").await;
    }

    #[tokio::test]
    async fn test_per_run_dns_listener_ports_are_distinct_across_runs() {
        if !local_sockets_available().await {
            return;
        }

        let policy = Arc::new(RwLock::new(PolicyConfig::default()));
        let run_mappings = Arc::new(RunMappingStore::new());

        for run_id in ["run-a", "run-b"] {
            run_mappings
                .register(RunMapping {
                    run_id: run_id.to_string(),
                    source_ip: None,
                    vsock_cid: None,
                    allowed_domains: vec![],
                    deny_domains: vec![],
                    allowed_ip_cidrs: vec![],
                    egress_mode: EgressMode::Allowlist,
                    created_at: chrono::Utc::now(),
                })
                .await;
        }

        let proxy = EgressProxy::with_mappings(
            policy,
            Arc::clone(&run_mappings),
            "127.0.0.1:0".parse().unwrap(),
            "127.0.0.1:0".parse().unwrap(),
            "127.0.0.1:0".parse().unwrap(),
        );

        let a = proxy.ensure_run_dns_listener("run-a").await.unwrap();
        let b = proxy.ensure_run_dns_listener("run-b").await.unwrap();
        assert_ne!(a, b, "expected distinct per-run DNS ports");

        proxy.stop_run_dns_listener("run-a").await;
        proxy.stop_run_dns_listener("run-b").await;
    }
}

/// Build an NXDOMAIN response
fn build_nxdomain_response(query: &[u8]) -> Vec<u8> {
    let mut response = query.to_vec();
    
    if response.len() >= 12 {
        // Set response flags
        response[2] = 0x81; // QR=1, Opcode=0, AA=0, TC=0, RD=1
        response[3] = 0x83; // RA=1, Z=0, RCODE=3 (NXDOMAIN)
        
        // Set answer/authority/additional counts to 0
        response[6] = 0;
        response[7] = 0;
        response[8] = 0;
        response[9] = 0;
        response[10] = 0;
        response[11] = 0;
    }

    response
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_is_tls_client_hello() {
        // Valid TLS ClientHello start
        let valid = [0x16, 0x03, 0x01, 0x00, 0x05, 0x01];
        assert!(is_tls_client_hello(&valid));

        // Not TLS
        let invalid = [0x47, 0x45, 0x54, 0x20, 0x2f]; // "GET /"
        assert!(!is_tls_client_hello(&invalid));
    }

    #[test]
    fn test_extract_http_host() {
        let request = b"GET / HTTP/1.1\r\nHost: example.com\r\nConnection: close\r\n\r\n";
        assert_eq!(extract_http_host(request), Some("example.com".to_string()));
    }

    #[test]
    fn test_parse_dns_query() {
        // Simplified DNS query for example.com
        let query = [
            0x00, 0x00, // Transaction ID
            0x01, 0x00, // Flags
            0x00, 0x01, // Questions
            0x00, 0x00, // Answers
            0x00, 0x00, // Authority
            0x00, 0x00, // Additional
            0x07, b'e', b'x', b'a', b'm', b'p', b'l', b'e', // "example"
            0x03, b'c', b'o', b'm', // "com"
            0x00, // Root
        ];
        
        assert_eq!(parse_dns_query(&query), Some("example.com".to_string()));
    }
}

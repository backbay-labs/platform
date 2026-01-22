//! Network Egress Proxy
//!
//! Transparent proxy for workcell network traffic that enforces egress policies.
//! Intercepts DNS queries and TLS SNI to enforce domain allowlists.
//! 
//! Supports per-run policy mapping via source IP/vsock CID attribution.

use std::collections::HashMap;
use std::net::SocketAddr;
use std::sync::Arc;

use chrono::{DateTime, Utc};
use ipnet::IpNet;
use serde::{Deserialize, Serialize};
use tokio::io::AsyncWriteExt;
use tokio::net::{TcpListener, TcpStream, UdpSocket};
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

use crate::config::PolicyConfig;
use crate::error::Result;
use crate::policy::EgressMode;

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
    /// DNS proxy listen address
    dns_listen: SocketAddr,
    /// HTTP/HTTPS proxy listen address
    http_listen: SocketAddr,
    /// Upstream DNS server for allowed queries
    upstream_dns: SocketAddr,
    /// Blocked connection log
    blocked_log: Arc<RwLock<Vec<BlockedConnection>>>,
    /// Proxy health status
    health_status: Arc<RwLock<ProxyHealthStatus>>,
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
            dns_listen,
            http_listen,
            upstream_dns,
            blocked_log: Arc::new(RwLock::new(Vec::new())),
            health_status: Arc::new(RwLock::new(ProxyHealthStatus::default())),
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
            dns_listen,
            http_listen,
            upstream_dns,
            blocked_log: Arc::new(RwLock::new(Vec::new())),
            health_status: Arc::new(RwLock::new(ProxyHealthStatus::default())),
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
        let socket = UdpSocket::bind(&self.dns_listen).await?;
        let mut buf = [0u8; 512];

        // Mark DNS as listening
        {
            let mut status = health.write().await;
            status.dns_listening = true;
            status.healthy = status.dns_listening && status.http_listening;
        }
        info!("DNS proxy listening on {}", self.dns_listen);

        loop {
            let (len, src) = socket.recv_from(&mut buf).await?;
            let query = &buf[..len];

            // Parse DNS query to extract domain
            if let Some(domain) = parse_dns_query(query) {
                let effective = effective_egress_policy_for_source(
                    src,
                    Arc::clone(&self.policy),
                    Arc::clone(&self.run_mappings),
                )
                .await;
                
                // Track request
                {
                    let mut status = health.write().await;
                    status.requests_handled += 1;
                }

                if is_domain_allowed(&domain, &effective) {
                    // Forward to upstream DNS
                    let upstream = UdpSocket::bind("0.0.0.0:0").await?;
                    upstream.send_to(query, self.upstream_dns).await?;
                    
                    let (rlen, _) = upstream.recv_from(&mut buf).await?;
                    socket.send_to(&buf[..rlen], &src).await?;
                    
                    debug!(
                        "DNS: Allowed query for {} (run_id={:?})",
                        domain, effective.run_id
                    );
                } else {
                    // Return NXDOMAIN (fail-closed: deny unknown)
                    let response = build_nxdomain_response(query);
                    socket.send_to(&response, &src).await?;
                    
                    // Track blocked request
                    {
                        let mut status = health.write().await;
                        status.requests_blocked += 1;
                    }
                    
                    warn!(
                        "DNS: Blocked query for {} (run_id={:?})",
                        domain, effective.run_id
                    );
                    self.log_blocked(src.to_string(), domain, 53, "DNS query blocked by policy").await;
                }
            }
        }
    }

    /// Start HTTP/HTTPS transparent proxy
    async fn start_http_proxy(&self, health: Arc<RwLock<ProxyHealthStatus>>) -> Result<()> {
        let listener = TcpListener::bind(&self.http_listen).await?;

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
            let blocked_log = Arc::clone(&self.blocked_log);
            let health_clone = Arc::clone(&health);
            
            tokio::spawn(async move {
                // Track request
                {
                    let mut status = health_clone.write().await;
                    status.requests_handled += 1;
                }
                
                if let Err(e) = handle_http_connection(stream, src, policy, run_mappings, blocked_log, health_clone).await {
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

/// Handle an HTTP/HTTPS connection
async fn handle_http_connection(
    mut stream: TcpStream,
    src: SocketAddr,
    policy: Arc<RwLock<PolicyConfig>>,
    run_mappings: Arc<RunMappingStore>,
    blocked_log: Arc<RwLock<Vec<BlockedConnection>>>,
    health: Arc<RwLock<ProxyHealthStatus>>,
) -> Result<()> {
    let mut buf = [0u8; 4096];
    let n = stream.peek(&mut buf).await?;
    
    if n == 0 {
        return Ok(());
    }

    let data = &buf[..n];
    
    // Try to extract destination from TLS SNI or HTTP Host header
    let (host, port) = if is_tls_client_hello(data) {
        // Extract SNI from TLS ClientHello
        let sni = extract_sni(data).unwrap_or_default();
        (sni, 443u16)
    } else {
        // Try HTTP Host header
        let host = extract_http_host(data).unwrap_or_default();
        (host, 80u16)
    };

    if host.is_empty() {
        // Can't determine destination, block
        stream.shutdown().await?;
        return Ok(());
    }

    let effective = effective_egress_policy_for_source(src, policy, run_mappings).await;
    let (allowed, deny_reason) = is_connection_allowed(&host, port, &effective).await;

    if allowed {
        // Forward to destination
        let dest = format!("{}:{}", host, port);
        match TcpStream::connect(&dest).await {
            Ok(upstream) => {
                debug!("Proxying connection to {}", dest);
                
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

#[derive(Debug, Clone)]
struct EffectiveEgressPolicy {
    run_id: Option<String>,
    egress_mode: EgressMode,
    allowed_domains: Vec<String>,
    deny_domains: Vec<String>,
    allowed_ip_cidrs: Vec<String>,
}

fn is_domain_allowed(domain: &str, policy: &EffectiveEgressPolicy) -> bool {
    // Deny list takes precedence
    for deny in &policy.deny_domains {
        if domain == deny || domain.ends_with(&format!(".{}", deny)) {
            return false;
        }
    }

    match policy.egress_mode {
        EgressMode::Open => true,
        EgressMode::DenyAll => false,
        EgressMode::Allowlist => policy.allowed_domains.iter().any(|allowed| {
            domain == allowed || domain.ends_with(&format!(".{}", allowed))
        }),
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

async fn is_connection_allowed(host: &str, port: u16, policy: &EffectiveEgressPolicy) -> (bool, Option<String>) {
    let host = host.split(':').next().unwrap_or(host);

    // EgressMode::DenyAll is absolute.
    if policy.egress_mode == EgressMode::DenyAll {
        return (false, Some("All network egress is blocked".to_string()));
    }

    // Direct IP connects: allow only if explicitly permitted in allowlist mode.
    if let Ok(ip) = host.parse::<std::net::IpAddr>() {
        // Deny list can block explicit IP strings too.
        for deny in &policy.deny_domains {
            if host == deny {
                return (false, Some(format!("Host '{}' is explicitly blocked", host)));
            }
        }

        match policy.egress_mode {
            EgressMode::Open => return (true, None),
            EgressMode::Allowlist => {
                if ip_allowed_by_cidrs(ip, &policy.allowed_ip_cidrs) {
                    return (true, None);
                }
                return (false, Some(format!("IP '{}' is not in any allowed CIDR range", ip)));
            }
            EgressMode::DenyAll => unreachable!(),
        }
    }

    // Domain allow/deny
    if !is_domain_allowed(host, policy) {
        return (false, Some(format!("Domain '{}' is not allowed by policy", host)));
    }

    // DNS rebinding / SSRF protection: if a domain resolves to private/local IPs, deny unless explicitly allowed.
    let resolved = match tokio::net::lookup_host((host, port)).await {
        Ok(it) => it.collect::<Vec<_>>(),
        Err(_) => return (false, Some("Failed to resolve destination host".to_string())),
    };

    for addr in resolved {
        let ip = addr.ip();
        if is_private_or_local_ip(ip) && !ip_allowed_by_cidrs(ip, &policy.allowed_ip_cidrs) {
            return (
                false,
                Some(format!(
                    "Domain '{}' resolved to private/local IP '{}' (blocked; allow via allowed_ip_cidrs)",
                    host, ip
                )),
            );
        }
    }

    (true, None)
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

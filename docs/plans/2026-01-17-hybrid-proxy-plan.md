# Hybrid Proxy Integration Plan for Aegis Shell

**Status:** Draft
**Author:** Claude (Design Session)
**Date:** 2026-01-17
**Version:** 1.0.0
**Parent:** [Aegis Wasm Integration Plan](./2026-01-17-aegis-wasm-integration-plan.md)

---

## Executive Summary

This document specifies the **hybrid proxy integration** for aegis-shell, enabling network egress control in both standalone mode (no daemon) and daemon-connected mode. The design provides three filtering levels, three daemon connection methods, three environment injection strategies, and three failure policies—all user-configurable with sensible defaults.

**Key Decisions:**
- **Default filtering:** DNS-only (lightweight, effective for HTTPS-only agents)
- **Default mode:** Auto-detect daemon, fallback to standalone
- **Default transport:** HTTP API when using daemon
- **Default injection:** Standard HTTP_PROXY/HTTPS_PROXY environment variables
- **Default failure policy:** Fail-closed (security-first)

---

## 1. Configuration Model

### 1.1 Configuration Schema

```yaml
# ~/.aegis/config.yaml
proxy:
  # Filtering level: dns_only | full_proxy | logging_only
  # - dns_only: Block disallowed domains at DNS resolution (default)
  # - full_proxy: HTTP CONNECT proxy with TLS SNI inspection
  # - logging_only: Pass-through, log all connections for audit
  level: dns_only

  # Mode: auto | standalone | daemon
  # - auto: Probe daemon, fallback to standalone if unavailable (default)
  # - standalone: Always use embedded proxy
  # - daemon: Require daemon, fail if unavailable
  mode: auto

  # Daemon connection transport: http | unix_socket | file
  # Only used when mode resolves to daemon
  daemon_transport: http
  daemon_http_url: "http://127.0.0.1:7890"
  daemon_unix_socket: "/var/run/aegis/daemon.sock"
  daemon_file_path: "~/.aegis/active-runs.json"

  # Daemon probe settings (for auto mode)
  daemon_probe_timeout_ms: 500
  daemon_probe_retries: 2

  # Environment injection: standard | dns_override | namespace
  # - standard: Set HTTP_PROXY, HTTPS_PROXY, NO_PROXY env vars (default)
  # - dns_override: Standard + custom DNS resolver
  # - namespace: Full Linux network namespace isolation (requires privileges)
  injection: standard

  # Failure handling: fail_closed | fail_open | pause_retry
  # - fail_closed: Terminate agent immediately on proxy failure (default)
  # - fail_open: Continue with warning, mark receipt degraded
  # - pause_retry: SIGSTOP agent, attempt recovery, fail after timeout
  on_failure: fail_closed
  pause_retry_timeout_seconds: 30

  # Standalone proxy ports (when not using daemon)
  standalone_dns_port: 15353
  standalone_http_port: 18080
  standalone_bind_address: "127.0.0.1"

  # Health monitoring
  health_check_interval_seconds: 5
  health_check_timeout_ms: 1000

  # Logging
  log_connections: true
  log_blocked_only: false
  max_connection_log_entries: 10000
```

### 1.2 CLI Overrides

```bash
# Full flag names
aegis-shell \
  --proxy-level full_proxy \
  --proxy-mode daemon \
  --proxy-transport unix_socket \
  --proxy-injection standard \
  --proxy-on-failure fail_closed \
  -- claude-code

# Short forms for common options
aegis-shell --proxy standalone -- claude-code  # Force standalone
aegis-shell --proxy daemon -- claude-code      # Require daemon
aegis-shell --proxy-level logging -- claude-code  # Audit mode
```

### 1.3 Environment Variable Overrides

```bash
AEGIS_PROXY_LEVEL=full_proxy
AEGIS_PROXY_MODE=standalone
AEGIS_PROXY_ON_FAILURE=fail_open
```

### 1.4 Configuration Precedence

Resolution order (later overrides earlier):
1. Compiled defaults
2. `/etc/aegis/config.yaml` (system-wide)
3. `~/.aegis/config.yaml` (user)
4. `.aegis/config.yaml` (project)
5. Environment variables (`AEGIS_PROXY_*`)
6. CLI flags (`--proxy-*`)

---

## 2. Architecture

### 2.1 Component Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│  aegis-shell                                                            │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  ProxyManager                                                    │   │
│  │  ┌──────────────┐  ┌──────────────┐  ┌────────────────────────┐ │   │
│  │  │ ModeResolver │  │ ProxyBackend │  │ EnvironmentInjector    │ │   │
│  │  │              │  │   (trait)    │  │                        │ │   │
│  │  │ • auto-detect│  │              │  │ • standard vars        │ │   │
│  │  │ • config     │  │ ┌──────────┐ │  │ • dns override         │ │   │
│  │  │ • cli flag   │  │ │Standalone│ │  │ • namespace            │ │   │
│  │  └──────────────┘  │ │ DnsOnly  │ │  └────────────────────────┘ │   │
│  │         │          │ │ FullProxy│ │             │               │   │
│  │         │          │ │ LogOnly  │ │             │               │   │
│  │         ▼          │ ├──────────┤ │             ▼               │   │
│  │  ┌──────────────┐  │ │ Daemon   │ │  ┌────────────────────────┐ │   │
│  │  │HealthMonitor│  │ │ HttpApi  │ │  │ SubprocessRunner       │ │   │
│  │  │              │  │ │ UnixSock │ │  │                        │ │   │
│  │  │ • fail_closed│  │ │ FileSync │ │  │ HTTP_PROXY=...         │ │   │
│  │  │ • fail_open  │  │ └──────────┘ │  │ HTTPS_PROXY=...        │ │   │
│  │  │ • pause_retry│  └──────────────┘  │                        │ │   │
│  │  └──────────────┘         │          │ ➜ claude-code          │ │   │
│  │         │                 │          └────────────────────────┘ │   │
│  │         └────────────────►│◄─────────────────┘                  │   │
│  └─────────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Component Responsibilities

| Component | Responsibility |
|-----------|----------------|
| **ProxyManager** | Orchestrates proxy lifecycle: init → run → shutdown |
| **ModeResolver** | Determines final mode from config + daemon probe |
| **ProxyBackend** | Trait for all proxy implementations (6 total) |
| **EnvironmentInjector** | Prepares subprocess environment for proxy routing |
| **HealthMonitor** | Polls backend health, executes failure policy |
| **SubprocessRunner** | Existing runner, extended with proxy integration |

---

## 3. ProxyBackend Trait and Implementations

### 3.1 Core Trait

```rust
// crates/aegis-shell/src/proxy/mod.rs

use async_trait::async_trait;
use chrono::{DateTime, Utc};
use std::net::SocketAddr;

/// Endpoint information returned by proxy backend
#[derive(Debug, Clone)]
pub struct ProxyEndpoint {
    /// HTTP proxy address (for HTTP_PROXY env var)
    pub http_proxy: Option<SocketAddr>,
    /// HTTPS proxy address (for HTTPS_PROXY env var)
    pub https_proxy: Option<SocketAddr>,
    /// DNS server address (for dns_override injection)
    pub dns_server: Option<SocketAddr>,
    /// Domains to bypass proxy (for NO_PROXY env var)
    pub no_proxy: Vec<String>,
}

/// Run registration for per-run policy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunRegistration {
    pub run_id: String,
    pub policy: Policy,
    pub workdir: PathBuf,
    pub agent_command: String,
    pub started_at: DateTime<Utc>,
}

/// Health status of proxy backend
#[derive(Debug, Clone, PartialEq)]
pub enum HealthStatus {
    Healthy,
    Degraded { reason: String },
    Unhealthy { reason: String, since: DateTime<Utc> },
}

/// Backend trait implemented by all proxy types
#[async_trait]
pub trait ProxyBackend: Send + Sync {
    /// Start the proxy backend, return endpoint for subprocess
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint>;

    /// Register a run for per-run policy enforcement
    async fn register_run(&self, run: &RunRegistration) -> Result<()>;

    /// Unregister a run when complete
    async fn unregister_run(&self, run_id: &str) -> Result<()>;

    /// Check backend health
    async fn health(&self) -> HealthStatus;

    /// Get connection log entries
    async fn connection_log(&self, limit: usize) -> Result<Vec<ConnectionLogEntry>>;

    /// Shutdown the backend
    async fn shutdown(&self) -> Result<()>;

    /// Backend name for logging
    fn name(&self) -> &'static str;
}

/// Connection log entry for audit
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionLogEntry {
    pub timestamp: DateTime<Utc>,
    pub run_id: String,
    pub destination: String,
    pub port: u16,
    pub protocol: Protocol,
    pub action: Action,
    pub reason: Option<String>,
    pub bytes_sent: Option<u64>,
    pub bytes_received: Option<u64>,
    pub duration_ms: Option<u64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Protocol {
    Dns,
    Http,
    Https,
    Other(String),
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Action {
    Allowed,
    Blocked,
    Logged,
}
```

### 3.2 Standalone Implementations

#### 3.2.1 DnsOnlyProxy

```rust
// crates/aegis-shell/src/proxy/standalone/dns.rs

/// DNS-only filtering proxy (default)
///
/// Binds a UDP DNS server that:
/// - Checks domain against policy allowlist/denylist
/// - Forwards allowed queries to upstream DNS
/// - Returns NXDOMAIN for blocked domains
/// - Logs all queries
pub struct DnsOnlyProxy {
    bind_addr: SocketAddr,
    upstream_dns: SocketAddr,
    policy: Arc<RwLock<Policy>>,
    log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
    running: AtomicBool,
    shutdown_tx: Option<broadcast::Sender<()>>,
}

impl DnsOnlyProxy {
    pub fn new(config: &ProxyConfig) -> Self { ... }
}

#[async_trait]
impl ProxyBackend for DnsOnlyProxy {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        let socket = UdpSocket::bind(&self.bind_addr).await?;

        // Spawn DNS handler task
        let (shutdown_tx, shutdown_rx) = broadcast::channel(1);
        tokio::spawn(self.run_dns_server(socket, shutdown_rx));

        Ok(ProxyEndpoint {
            http_proxy: None,  // No HTTP proxy in DNS-only mode
            https_proxy: None,
            dns_server: Some(self.bind_addr),
            no_proxy: vec!["localhost".into(), "127.0.0.1".into()],
        })
    }

    fn name(&self) -> &'static str { "standalone:dns_only" }
}
```

#### 3.2.2 FullProxy

```rust
// crates/aegis-shell/src/proxy/standalone/full.rs

/// Full HTTP/HTTPS proxy with TLS SNI inspection
///
/// Implements:
/// - HTTP CONNECT method for HTTPS tunneling
/// - TLS ClientHello parsing to extract SNI
/// - Domain policy enforcement at connection time
/// - Bidirectional stream proxying for allowed connections
pub struct FullProxy {
    http_bind: SocketAddr,
    dns_bind: SocketAddr,
    upstream_dns: SocketAddr,
    policy: Arc<RwLock<Policy>>,
    log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
    // ... similar fields to DnsOnlyProxy
}

#[async_trait]
impl ProxyBackend for FullProxy {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        // Start both DNS and HTTP proxy
        let dns_socket = UdpSocket::bind(&self.dns_bind).await?;
        let http_listener = TcpListener::bind(&self.http_bind).await?;

        tokio::spawn(self.run_dns_server(dns_socket, shutdown_rx.resubscribe()));
        tokio::spawn(self.run_http_proxy(http_listener, shutdown_rx));

        Ok(ProxyEndpoint {
            http_proxy: Some(self.http_bind),
            https_proxy: Some(self.http_bind),
            dns_server: Some(self.dns_bind),
            no_proxy: vec!["localhost".into(), "127.0.0.1".into()],
        })
    }

    fn name(&self) -> &'static str { "standalone:full_proxy" }
}
```

#### 3.2.3 LoggingProxy

```rust
// crates/aegis-shell/src/proxy/standalone/logging.rs

/// Transparent logging proxy (no blocking)
///
/// Passes all traffic through but logs:
/// - DNS queries and responses
/// - HTTP/HTTPS connection destinations
/// - Bytes transferred, duration
///
/// Useful for audit/discovery before enforcing policy.
pub struct LoggingProxy {
    http_bind: SocketAddr,
    dns_bind: SocketAddr,
    upstream_dns: SocketAddr,
    log: Arc<RwLock<Vec<ConnectionLogEntry>>>,
}

#[async_trait]
impl ProxyBackend for LoggingProxy {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        // Similar to FullProxy but always allows connections
        ...
    }

    fn name(&self) -> &'static str { "standalone:logging_only" }
}
```

### 3.3 Daemon Implementations

#### 3.3.1 DaemonHttpClient

```rust
// crates/aegis-shell/src/proxy/daemon/http.rs

/// HTTP REST API client for aegis-daemon
///
/// Endpoints:
/// - GET  /health           - Health check
/// - POST /runs             - Register run
/// - DELETE /runs/{run_id}  - Unregister run
/// - GET  /runs/{run_id}/log - Get connection log
pub struct DaemonHttpClient {
    base_url: Url,
    client: reqwest::Client,
    timeout: Duration,
}

#[async_trait]
impl ProxyBackend for DaemonHttpClient {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        // Verify daemon is healthy
        let health = self.health().await;
        if matches!(health, HealthStatus::Unhealthy { .. }) {
            return Err(ProxyError::DaemonUnavailable);
        }

        // Get proxy endpoint from daemon
        let resp: DaemonInfo = self.client
            .get(self.base_url.join("/info")?)
            .send().await?
            .json().await?;

        Ok(ProxyEndpoint {
            http_proxy: Some(resp.proxy_addr),
            https_proxy: Some(resp.proxy_addr),
            dns_server: Some(resp.dns_addr),
            no_proxy: resp.no_proxy,
        })
    }

    async fn register_run(&self, run: &RunRegistration) -> Result<()> {
        self.client
            .post(self.base_url.join("/runs")?)
            .json(run)
            .send().await?
            .error_for_status()?;
        Ok(())
    }

    async fn health(&self) -> HealthStatus {
        match self.client.get(self.base_url.join("/health").unwrap())
            .timeout(self.timeout)
            .send().await
        {
            Ok(resp) if resp.status().is_success() => HealthStatus::Healthy,
            Ok(resp) => HealthStatus::Degraded {
                reason: format!("HTTP {}", resp.status())
            },
            Err(e) => HealthStatus::Unhealthy {
                reason: e.to_string(),
                since: Utc::now(),
            },
        }
    }

    fn name(&self) -> &'static str { "daemon:http" }
}
```

#### 3.3.2 DaemonUnixSocket

```rust
// crates/aegis-shell/src/proxy/daemon/unix.rs

/// Unix socket JSON-RPC client for aegis-daemon
///
/// Methods:
/// - health() -> HealthStatus
/// - register_run(RunRegistration) -> ProxyEndpoint
/// - unregister_run(run_id) -> ()
/// - connection_log(run_id, limit) -> Vec<ConnectionLogEntry>
pub struct DaemonUnixSocket {
    socket_path: PathBuf,
    timeout: Duration,
}

#[async_trait]
impl ProxyBackend for DaemonUnixSocket {
    async fn start(&self, config: &ProxyConfig) -> Result<ProxyEndpoint> {
        let stream = UnixStream::connect(&self.socket_path).await?;
        // JSON-RPC: {"method": "get_info", "params": {}}
        ...
    }

    fn name(&self) -> &'static str { "daemon:unix_socket" }
}
```

#### 3.3.3 DaemonFileSync

```rust
// crates/aegis-shell/src/proxy/daemon/file.rs

/// File-based synchronization with aegis-daemon
///
/// Writes run registration to shared JSON file.
/// Daemon watches file with inotify/FSEvents.
///
/// File format:
/// {
///   "runs": {
///     "run-123": { "policy": {...}, "started_at": "..." },
///     ...
///   }
/// }
pub struct DaemonFileSync {
    file_path: PathBuf,
    daemon_proxy_addr: SocketAddr,  // Read from daemon config
}

#[async_trait]
impl ProxyBackend for DaemonFileSync {
    async fn register_run(&self, run: &RunRegistration) -> Result<()> {
        // Atomic write: write to .tmp, rename
        let mut runs = self.read_runs().await?;
        runs.insert(run.run_id.clone(), run.clone());
        self.write_runs(&runs).await?;
        Ok(())
    }

    fn name(&self) -> &'static str { "daemon:file_sync" }
}
```

---

## 4. Environment Injection

### 4.1 Injector Trait

```rust
// crates/aegis-shell/src/proxy/injection/mod.rs

#[async_trait]
pub trait EnvironmentInjector: Send + Sync {
    /// Prepare subprocess command with proxy configuration
    async fn prepare(
        &self,
        cmd: &mut Command,
        endpoint: &ProxyEndpoint,
        run_id: &str,
    ) -> Result<()>;

    /// Cleanup after subprocess exits
    async fn cleanup(&self, run_id: &str) -> Result<()>;

    /// Injector name for logging
    fn name(&self) -> &'static str;
}
```

### 4.2 Standard Injection

```rust
// crates/aegis-shell/src/proxy/injection/standard.rs

/// Standard HTTP proxy environment variables
///
/// Sets:
/// - HTTP_PROXY / http_proxy
/// - HTTPS_PROXY / https_proxy
/// - NO_PROXY / no_proxy
///
/// Works with curl, wget, Python requests, Node fetch, etc.
pub struct StandardInjector;

#[async_trait]
impl EnvironmentInjector for StandardInjector {
    async fn prepare(
        &self,
        cmd: &mut Command,
        endpoint: &ProxyEndpoint,
        _run_id: &str,
    ) -> Result<()> {
        if let Some(http) = endpoint.http_proxy {
            let proxy_url = format!("http://{}", http);
            cmd.env("HTTP_PROXY", &proxy_url);
            cmd.env("http_proxy", &proxy_url);  // Some tools use lowercase
        }

        if let Some(https) = endpoint.https_proxy {
            let proxy_url = format!("http://{}", https);
            cmd.env("HTTPS_PROXY", &proxy_url);
            cmd.env("https_proxy", &proxy_url);
        }

        if !endpoint.no_proxy.is_empty() {
            let no_proxy = endpoint.no_proxy.join(",");
            cmd.env("NO_PROXY", &no_proxy);
            cmd.env("no_proxy", &no_proxy);
        }

        Ok(())
    }

    async fn cleanup(&self, _run_id: &str) -> Result<()> {
        // Nothing to clean up
        Ok(())
    }

    fn name(&self) -> &'static str { "standard" }
}
```

### 4.3 DNS Override Injection

```rust
// crates/aegis-shell/src/proxy/injection/dns_override.rs

/// DNS override injection
///
/// In addition to standard proxy vars, overrides DNS resolution:
/// - Creates temporary /tmp/aegis-resolv-{run_id}.conf
/// - Sets LOCALDOMAIN and RES_OPTIONS
/// - On Linux with glibc: uses NSS_WRAPPER or LD_PRELOAD
///
/// Requires: write access to /tmp
pub struct DnsOverrideInjector {
    temp_dir: PathBuf,
}

#[async_trait]
impl EnvironmentInjector for DnsOverrideInjector {
    async fn prepare(
        &self,
        cmd: &mut Command,
        endpoint: &ProxyEndpoint,
        run_id: &str,
    ) -> Result<()> {
        // First apply standard injection
        StandardInjector.prepare(cmd, endpoint, run_id).await?;

        // Create custom resolv.conf
        if let Some(dns) = endpoint.dns_server {
            let resolv_path = self.temp_dir.join(format!("aegis-resolv-{}.conf", run_id));
            let content = format!(
                "# Aegis DNS override for run {}\nnameserver {}\noptions timeout:2 attempts:1\n",
                run_id, dns.ip()
            );
            tokio::fs::write(&resolv_path, content).await?;

            // Platform-specific DNS override
            #[cfg(target_os = "linux")]
            {
                cmd.env("RESOLV_CONF", &resolv_path);
                // For Go programs
                cmd.env("GODEBUG", "netdns=cgo");
            }

            #[cfg(target_os = "macos")]
            {
                // macOS doesn't respect RESOLV_CONF easily
                // Use dns_server in proxy endpoint for filtering
                cmd.env("AEGIS_DNS_SERVER", dns.to_string());
            }
        }

        Ok(())
    }

    async fn cleanup(&self, run_id: &str) -> Result<()> {
        let resolv_path = self.temp_dir.join(format!("aegis-resolv-{}.conf", run_id));
        let _ = tokio::fs::remove_file(resolv_path).await;
        Ok(())
    }

    fn name(&self) -> &'static str { "dns_override" }
}
```

### 4.4 Namespace Injection

```rust
// crates/aegis-shell/src/proxy/injection/namespace.rs

/// Linux network namespace isolation
///
/// Creates isolated network namespace where:
/// - Only loopback and veth to host exist
/// - All traffic forced through proxy via iptables
/// - Complete network isolation from host
///
/// Requires: Linux, CAP_NET_ADMIN or root
#[cfg(target_os = "linux")]
pub struct NamespaceInjector {
    veth_prefix: String,
}

#[cfg(target_os = "linux")]
#[async_trait]
impl EnvironmentInjector for NamespaceInjector {
    async fn prepare(
        &self,
        cmd: &mut Command,
        endpoint: &ProxyEndpoint,
        run_id: &str,
    ) -> Result<()> {
        use nix::sched::{unshare, CloneFlags};
        use nix::unistd::Uid;

        if !Uid::effective().is_root() {
            return Err(ProxyError::PrivilegesRequired(
                "Namespace injection requires root or CAP_NET_ADMIN".into()
            ));
        }

        // This is complex - spawn a helper process that:
        // 1. Creates new network namespace
        // 2. Creates veth pair
        // 3. Moves one end into namespace
        // 4. Configures iptables rules
        // 5. Exec's the actual command

        let helper = format!(
            "aegis-ns-helper --run-id {} --proxy {} --dns {}",
            run_id,
            endpoint.http_proxy.unwrap(),
            endpoint.dns_server.unwrap()
        );

        // Replace command with helper
        // Helper will exec the original command inside namespace

        Ok(())
    }

    fn name(&self) -> &'static str { "namespace" }
}

#[cfg(not(target_os = "linux"))]
pub struct NamespaceInjector;

#[cfg(not(target_os = "linux"))]
#[async_trait]
impl EnvironmentInjector for NamespaceInjector {
    async fn prepare(&self, _: &mut Command, _: &ProxyEndpoint, _: &str) -> Result<()> {
        Err(ProxyError::UnsupportedPlatform(
            "Namespace injection is only available on Linux".into()
        ))
    }

    fn name(&self) -> &'static str { "namespace" }
}
```

---

## 5. Health Monitoring and Failure Handling

### 5.1 Health Monitor

```rust
// crates/aegis-shell/src/proxy/health.rs

pub struct HealthMonitor {
    backend: Arc<dyn ProxyBackend>,
    policy: FailurePolicy,
    check_interval: Duration,
    status_tx: watch::Sender<HealthStatus>,
    subprocess_handle: Arc<RwLock<Option<Child>>>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub enum FailurePolicy {
    /// Terminate immediately on proxy failure
    FailClosed,
    /// Continue with warning, mark receipt degraded
    FailOpen { log_level: tracing::Level },
    /// Pause subprocess, attempt recovery
    PauseRetry { timeout: Duration },
}

impl HealthMonitor {
    pub fn new(
        backend: Arc<dyn ProxyBackend>,
        policy: FailurePolicy,
        check_interval: Duration,
    ) -> (Self, watch::Receiver<HealthStatus>) {
        let (tx, rx) = watch::channel(HealthStatus::Healthy);
        (Self {
            backend,
            policy,
            check_interval,
            status_tx: tx,
            subprocess_handle: Arc::new(RwLock::new(None)),
        }, rx)
    }

    pub fn set_subprocess(&self, child: Child) {
        *self.subprocess_handle.blocking_write() = Some(child);
    }

    pub async fn run(&self, mut shutdown: broadcast::Receiver<()>) {
        let mut interval = tokio::time::interval(self.check_interval);
        let mut last_healthy = Utc::now();

        loop {
            tokio::select! {
                _ = interval.tick() => {
                    let status = self.backend.health().await;
                    let _ = self.status_tx.send(status.clone());

                    match &status {
                        HealthStatus::Healthy => {
                            last_healthy = Utc::now();
                        }
                        HealthStatus::Degraded { reason } => {
                            warn!("Proxy degraded: {}", reason);
                        }
                        HealthStatus::Unhealthy { reason, since } => {
                            error!("Proxy unhealthy since {:?}: {}", since, reason);
                            self.handle_failure(&status).await;
                        }
                    }
                }
                _ = shutdown.recv() => {
                    info!("Health monitor shutting down");
                    break;
                }
            }
        }
    }

    async fn handle_failure(&self, status: &HealthStatus) {
        match &self.policy {
            FailurePolicy::FailClosed => {
                error!("Proxy failure with fail_closed policy, terminating subprocess");
                self.terminate_subprocess().await;
            }
            FailurePolicy::FailOpen { log_level } => {
                // Log at specified level, continue running
                match log_level {
                    tracing::Level::ERROR => error!("Proxy failure (fail_open): {:?}", status),
                    tracing::Level::WARN => warn!("Proxy failure (fail_open): {:?}", status),
                    _ => info!("Proxy failure (fail_open): {:?}", status),
                }
                // Receipt will be marked with proxy_degraded = true
            }
            FailurePolicy::PauseRetry { timeout } => {
                warn!("Proxy failure, pausing subprocess for {:?}", timeout);
                self.pause_subprocess().await;

                // Attempt recovery
                let deadline = Instant::now() + *timeout;
                while Instant::now() < deadline {
                    tokio::time::sleep(Duration::from_secs(1)).await;
                    if matches!(self.backend.health().await, HealthStatus::Healthy) {
                        info!("Proxy recovered, resuming subprocess");
                        self.resume_subprocess().await;
                        return;
                    }
                }

                error!("Proxy recovery timeout, terminating subprocess");
                self.terminate_subprocess().await;
            }
        }
    }

    #[cfg(unix)]
    async fn pause_subprocess(&self) {
        use nix::sys::signal::{kill, Signal};
        use nix::unistd::Pid;

        if let Some(child) = self.subprocess_handle.read().await.as_ref() {
            if let Some(pid) = child.id() {
                let _ = kill(Pid::from_raw(pid as i32), Signal::SIGSTOP);
            }
        }
    }

    #[cfg(unix)]
    async fn resume_subprocess(&self) {
        use nix::sys::signal::{kill, Signal};
        use nix::unistd::Pid;

        if let Some(child) = self.subprocess_handle.read().await.as_ref() {
            if let Some(pid) = child.id() {
                let _ = kill(Pid::from_raw(pid as i32), Signal::SIGCONT);
            }
        }
    }

    async fn terminate_subprocess(&self) {
        if let Some(mut child) = self.subprocess_handle.write().await.take() {
            let _ = child.kill().await;
        }
    }
}
```

### 5.2 Health Events in Receipt

```rust
// Added to RunReceipt provenance

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyProvenance {
    /// Proxy backend used
    pub backend: String,
    /// Whether proxy was degraded during run
    pub degraded: bool,
    /// Health events during run
    pub health_events: Vec<HealthEvent>,
    /// Total connections logged
    pub connections_logged: u64,
    /// Connections blocked
    pub connections_blocked: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthEvent {
    pub timestamp: DateTime<Utc>,
    pub status: HealthStatus,
    pub action_taken: Option<String>,
}
```

---

## 6. Data Flow

### 6.1 Run Lifecycle

```
┌─────────────────────────────────────────────────────────────────────────┐
│  aegis-shell -- claude-code                                             │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │
    ┌───────────────────────────▼───────────────────────────┐
    │  1. CONFIGURATION RESOLUTION                           │
    │                                                        │
    │  ConfigLoader::load()                                  │
    │    ├─ Read /etc/aegis/config.yaml (if exists)          │
    │    ├─ Merge ~/.aegis/config.yaml                       │
    │    ├─ Merge .aegis/config.yaml                         │
    │    ├─ Apply AEGIS_PROXY_* environment variables        │
    │    └─ Apply --proxy-* CLI flags                        │
    │                                                        │
    │  Result: ResolvedProxyConfig                           │
    │    { level: dns_only, mode: auto, ... }                │
    └───────────────────────────┬───────────────────────────┘
                                │
    ┌───────────────────────────▼───────────────────────────┐
    │  2. MODE RESOLUTION                                    │
    │                                                        │
    │  ModeResolver::resolve(config)                         │
    │    ├─ If mode == standalone → return Standalone        │
    │    ├─ If mode == daemon → probe, fail if unavailable   │
    │    └─ If mode == auto:                                 │
    │         ├─ Probe daemon (HTTP/Unix/File based on cfg)  │
    │         │   GET http://127.0.0.1:7890/health           │
    │         │   timeout: 500ms, retries: 2                 │
    │         ├─ If healthy → return Daemon                  │
    │         └─ Else → return Standalone (log warning)      │
    │                                                        │
    │  Result: ResolvedMode::Standalone | ResolvedMode::Daemon│
    └───────────────────────────┬───────────────────────────┘
                                │
    ┌───────────────────────────▼───────────────────────────┐
    │  3. BACKEND INITIALIZATION                             │
    │                                                        │
    │  ProxyManager::create_backend(mode, level, config)     │
    │    ├─ Standalone + dns_only → DnsOnlyProxy::new()      │
    │    ├─ Standalone + full_proxy → FullProxy::new()       │
    │    ├─ Standalone + logging_only → LoggingProxy::new()  │
    │    ├─ Daemon + http → DaemonHttpClient::new()          │
    │    ├─ Daemon + unix_socket → DaemonUnixSocket::new()   │
    │    └─ Daemon + file → DaemonFileSync::new()            │
    │                                                        │
    │  backend.start(config) → ProxyEndpoint                 │
    │    Standalone: bind ports, start servers               │
    │    Daemon: get endpoint from daemon API                │
    └───────────────────────────┬───────────────────────────┘
                                │
    ┌───────────────────────────▼───────────────────────────┐
    │  4. RUN REGISTRATION                                   │
    │                                                        │
    │  backend.register_run(RunRegistration {                │
    │    run_id: "run-abc123",                               │
    │    policy: <from config>,                              │
    │    workdir: "/path/to/project",                        │
    │    agent_command: "claude-code",                       │
    │    started_at: now(),                                  │
    │  })                                                    │
    │                                                        │
    │  Standalone: store in memory                           │
    │  Daemon HTTP: POST /runs                               │
    │  Daemon Unix: JSON-RPC register_run                    │
    │  Daemon File: append to active-runs.json               │
    └───────────────────────────┬───────────────────────────┘
                                │
    ┌───────────────────────────▼───────────────────────────┐
    │  5. ENVIRONMENT INJECTION                              │
    │                                                        │
    │  injector = match config.injection:                    │
    │    standard → StandardInjector                         │
    │    dns_override → DnsOverrideInjector                  │
    │    namespace → NamespaceInjector                       │
    │                                                        │
    │  let mut cmd = Command::new("claude-code");            │
    │  injector.prepare(&mut cmd, &endpoint, run_id)?;       │
    │                                                        │
    │  Result: Command with env vars set                     │
    │    HTTP_PROXY=http://127.0.0.1:18080                   │
    │    HTTPS_PROXY=http://127.0.0.1:18080                  │
    │    NO_PROXY=localhost,127.0.0.1                        │
    └───────────────────────────┬───────────────────────────┘
                                │
    ┌───────────────────────────▼───────────────────────────┐
    │  6. HEALTH MONITOR START                               │
    │                                                        │
    │  let (monitor, health_rx) = HealthMonitor::new(        │
    │    backend.clone(),                                    │
    │    config.on_failure,                                  │
    │    Duration::from_secs(5),                             │
    │  );                                                    │
    │  tokio::spawn(monitor.run(shutdown_rx));               │
    └───────────────────────────┬───────────────────────────┘
                                │
    ┌───────────────────────────▼───────────────────────────┐
    │  7. SUBPROCESS EXECUTION                               │
    │                                                        │
    │  let child = cmd.spawn()?;                             │
    │  monitor.set_subprocess(child);                        │
    │                                                        │
    │  // Agent runs, makes network requests                 │
    │  // Proxy intercepts and filters                       │
    │  // Health monitor watches in background               │
    │                                                        │
    │  let status = child.wait().await?;                     │
    └───────────────────────────┬───────────────────────────┘
                                │
    ┌───────────────────────────▼───────────────────────────┐
    │  8. SHUTDOWN & CLEANUP                                 │
    │                                                        │
    │  shutdown_tx.send(())?;  // Stop health monitor        │
    │                                                        │
    │  injector.cleanup(run_id)?;                            │
    │    // Remove temp resolv.conf, cleanup namespace       │
    │                                                        │
    │  let log = backend.connection_log(10000).await?;       │
    │  backend.unregister_run(run_id).await?;                │
    │                                                        │
    │  if standalone {                                       │
    │    backend.shutdown().await?;                          │
    │  }                                                     │
    └───────────────────────────┬───────────────────────────┘
                                │
    ┌───────────────────────────▼───────────────────────────┐
    │  9. RECEIPT GENERATION                                 │
    │                                                        │
    │  RunReceipt {                                          │
    │    ...existing fields...,                              │
    │    provenance: Provenance {                            │
    │      proxy: Some(ProxyProvenance {                     │
    │        backend: "standalone:dns_only",                 │
    │        degraded: false,                                │
    │        health_events: [...],                           │
    │        connections_logged: 42,                         │
    │        connections_blocked: 3,                         │
    │      }),                                               │
    │      ...                                               │
    │    },                                                  │
    │  }                                                     │
    └─────────────────────────────────────────────────────────┘
```

---

## 7. File Structure

### 7.1 New Files in aegis-shell

```
crates/aegis-shell/src/
├── proxy/
│   ├── mod.rs                 # ProxyManager, ProxyBackend trait, exports
│   ├── config.rs              # ProxyConfig, ProxySettings structs
│   ├── endpoint.rs            # ProxyEndpoint, address handling
│   ├── error.rs               # ProxyError enum
│   ├── health.rs              # HealthMonitor, HealthStatus, FailurePolicy
│   │
│   ├── resolver/
│   │   ├── mod.rs             # ModeResolver, ResolvedMode
│   │   ├── auto.rs            # Auto-detection with daemon probe
│   │   ├── config.rs          # Config file parsing
│   │   └── cli.rs             # CLI argument parsing
│   │
│   ├── standalone/
│   │   ├── mod.rs             # StandaloneBackend dispatcher
│   │   ├── dns.rs             # DnsOnlyProxy (~200 lines)
│   │   ├── full.rs            # FullProxy (~350 lines)
│   │   ├── logging.rs         # LoggingProxy (~150 lines)
│   │   └── common.rs          # Shared DNS/SNI parsing (from aegis-proxy-core)
│   │
│   ├── daemon/
│   │   ├── mod.rs             # DaemonBackend dispatcher
│   │   ├── http.rs            # DaemonHttpClient (~150 lines)
│   │   ├── unix.rs            # DaemonUnixSocket (~120 lines)
│   │   └── file.rs            # DaemonFileSync (~100 lines)
│   │
│   └── injection/
│       ├── mod.rs             # EnvironmentInjector trait
│       ├── standard.rs        # StandardInjector (~50 lines)
│       ├── dns_override.rs    # DnsOverrideInjector (~100 lines)
│       └── namespace.rs       # NamespaceInjector (~200 lines, Linux only)
│
├── runner/
│   ├── mod.rs                 # Update: integrate ProxyManager
│   └── local.rs               # Update: use ProxyHandle
│
├── config.rs                  # Update: add proxy section
└── main.rs                    # Update: add --proxy-* flags
```

### 7.2 Shared Crate (Extract from aegis-daemon)

```
crates/aegis-proxy-core/
├── Cargo.toml
└── src/
    ├── lib.rs
    ├── dns.rs                 # DNS query parsing, NXDOMAIN response builder
    ├── sni.rs                 # TLS ClientHello parsing, SNI extraction
    ├── policy.rs              # Domain matching (exact, wildcard, IP range)
    └── log.rs                 # ConnectionLogEntry, shared types
```

### 7.3 Estimated Line Counts

| Component | Lines | Notes |
|-----------|-------|-------|
| `proxy/mod.rs` + config + error | ~200 | Core types and ProxyManager |
| `proxy/resolver/*` | ~250 | Mode resolution logic |
| `proxy/standalone/*` | ~750 | Three proxy implementations |
| `proxy/daemon/*` | ~400 | Three daemon client implementations |
| `proxy/injection/*` | ~400 | Three injection strategies |
| `proxy/health.rs` | ~200 | Health monitoring |
| `aegis-proxy-core` | ~400 | Shared DNS/SNI/policy code |
| Updates to existing files | ~150 | runner, config, main |
| **Total** | **~2750** | |

---

## 8. Error Handling

### 8.1 Error Types

```rust
// crates/aegis-shell/src/proxy/error.rs

use thiserror::Error;

#[derive(Error, Debug)]
pub enum ProxyError {
    #[error("Proxy bind failed on {addr}: {source}")]
    BindFailed {
        addr: SocketAddr,
        #[source]
        source: std::io::Error,
    },

    #[error("Daemon unavailable at {url}: {reason}")]
    DaemonUnavailable {
        url: String,
        reason: String,
    },

    #[error("Daemon mode required but daemon not running")]
    DaemonRequired,

    #[error("Invalid configuration: {0}")]
    InvalidConfig(String),

    #[error("Proxy unhealthy: {reason}")]
    Unhealthy {
        reason: String,
        #[source]
        source: Option<Box<dyn std::error::Error + Send + Sync>>,
    },

    #[error("Run registration failed: {0}")]
    RegistrationFailed(String),

    #[error("Privileges required: {0}")]
    PrivilegesRequired(String),

    #[error("Unsupported platform: {0}")]
    UnsupportedPlatform(String),

    #[error("DNS resolution failed for {domain}: {reason}")]
    DnsResolutionFailed {
        domain: String,
        reason: String,
    },

    #[error("Connection to {host}:{port} blocked by policy")]
    ConnectionBlocked {
        host: String,
        port: u16,
    },

    #[error(transparent)]
    Io(#[from] std::io::Error),

    #[error(transparent)]
    Http(#[from] reqwest::Error),

    #[error(transparent)]
    Json(#[from] serde_json::Error),
}
```

### 8.2 Error Recovery

| Error | Recovery Strategy |
|-------|-------------------|
| `BindFailed` | Try alternate port, or fail with clear message |
| `DaemonUnavailable` (auto mode) | Fall back to standalone |
| `DaemonUnavailable` (daemon mode) | Fail immediately with instructions |
| `Unhealthy` | Depends on FailurePolicy |
| `PrivilegesRequired` | Suggest running with sudo or using different injection |
| `UnsupportedPlatform` | Fall back to standard injection |

---

## 9. Testing Strategy

### 9.1 Unit Tests

```rust
// Per-module tests

#[cfg(test)]
mod tests {
    // proxy/standalone/dns.rs
    #[tokio::test]
    async fn test_dns_allowed_domain() { ... }

    #[tokio::test]
    async fn test_dns_blocked_domain() { ... }

    #[tokio::test]
    async fn test_dns_wildcard_matching() { ... }

    // proxy/resolver/auto.rs
    #[tokio::test]
    async fn test_auto_detect_daemon_available() { ... }

    #[tokio::test]
    async fn test_auto_detect_fallback_standalone() { ... }

    // proxy/health.rs
    #[tokio::test]
    async fn test_fail_closed_terminates() { ... }

    #[tokio::test]
    async fn test_fail_open_continues() { ... }

    #[tokio::test]
    async fn test_pause_retry_recovers() { ... }
}
```

### 9.2 Integration Tests

```rust
// crates/aegis-shell/tests/proxy_integration.rs

#[tokio::test]
async fn test_standalone_dns_blocks_disallowed() {
    let proxy = DnsOnlyProxy::new(test_config());
    let endpoint = proxy.start(&config).await.unwrap();

    // Spawn test client that tries to resolve blocked domain
    let result = resolve_domain("evil.com", endpoint.dns_server).await;
    assert!(result.is_err());  // NXDOMAIN
}

#[tokio::test]
async fn test_full_proxy_blocks_https() {
    let proxy = FullProxy::new(test_config());
    let endpoint = proxy.start(&config).await.unwrap();

    // Try HTTPS connection through proxy
    let client = reqwest::Client::builder()
        .proxy(reqwest::Proxy::all(format!("http://{}", endpoint.https_proxy.unwrap())).unwrap())
        .build().unwrap();

    let result = client.get("https://blocked.example.com").send().await;
    assert!(result.is_err());
}

#[tokio::test]
async fn test_daemon_http_registration() {
    // Start mock daemon server
    let mock = MockDaemon::start().await;

    let client = DaemonHttpClient::new(mock.url());
    client.register_run(&test_run()).await.unwrap();

    assert!(mock.has_run("test-run-id"));
}
```

### 9.3 End-to-End Tests

```bash
# tests/e2e/proxy_e2e.sh

# Test 1: DNS-only blocks curl to disallowed domain
aegis-shell --proxy-level dns_only -- curl https://evil.example.com
# Expected: DNS resolution fails

# Test 2: Full proxy blocks HTTPS
aegis-shell --proxy-level full_proxy -- curl https://blocked.example.com
# Expected: Connection refused/blocked

# Test 3: Allowed domain works
aegis-shell -- curl https://api.github.com/zen
# Expected: Success

# Test 4: Daemon mode with daemon running
aegis-daemon &
aegis-shell --proxy-mode daemon -- echo "hello"
# Expected: Registers with daemon, uses daemon proxy

# Test 5: Auto mode falls back when daemon not running
aegis-shell --proxy-mode auto -- echo "hello"
# Expected: Falls back to standalone, logs warning
```

---

## 10. Implementation Phases

### Phase 1: Core Infrastructure (Week 1)

| Task | Description | Files |
|------|-------------|-------|
| 1.1 | Create `aegis-proxy-core` crate with shared code | New crate |
| 1.2 | Define `ProxyBackend` trait and types | `proxy/mod.rs`, `proxy/endpoint.rs` |
| 1.3 | Implement `ProxyConfig` with YAML/CLI/env parsing | `proxy/config.rs` |
| 1.4 | Add `--proxy-*` flags to CLI | `main.rs` |
| 1.5 | Implement `ModeResolver` with auto-detect | `proxy/resolver/*` |

### Phase 2: Standalone Backends (Week 1-2)

| Task | Description | Files |
|------|-------------|-------|
| 2.1 | Implement `DnsOnlyProxy` | `proxy/standalone/dns.rs` |
| 2.2 | Implement `FullProxy` | `proxy/standalone/full.rs` |
| 2.3 | Implement `LoggingProxy` | `proxy/standalone/logging.rs` |
| 2.4 | Unit tests for all three | Tests in each file |

### Phase 3: Daemon Backends (Week 2)

| Task | Description | Files |
|------|-------------|-------|
| 3.1 | Add `/runs` endpoints to aegis-daemon | `aegis-daemon/src/server.rs` |
| 3.2 | Implement `DaemonHttpClient` | `proxy/daemon/http.rs` |
| 3.3 | Implement `DaemonUnixSocket` | `proxy/daemon/unix.rs` |
| 3.4 | Implement `DaemonFileSync` | `proxy/daemon/file.rs` |

### Phase 4: Injection & Health (Week 2-3)

| Task | Description | Files |
|------|-------------|-------|
| 4.1 | Implement `StandardInjector` | `proxy/injection/standard.rs` |
| 4.2 | Implement `DnsOverrideInjector` | `proxy/injection/dns_override.rs` |
| 4.3 | Implement `NamespaceInjector` (Linux) | `proxy/injection/namespace.rs` |
| 4.4 | Implement `HealthMonitor` | `proxy/health.rs` |
| 4.5 | Integrate with `LocalRunner` | `runner/local.rs` |

### Phase 5: Polish & Testing (Week 3)

| Task | Description | Files |
|------|-------------|-------|
| 5.1 | Integration tests | `tests/proxy_integration.rs` |
| 5.2 | E2E test script | `tests/e2e/proxy_e2e.sh` |
| 5.3 | Update receipt with ProxyProvenance | `cyntra-trust` |
| 5.4 | Documentation | README, --help text |
| 5.5 | Demo recording | |

---

## 11. Dependencies

### 11.1 New Dependencies

```toml
# crates/aegis-shell/Cargo.toml additions

[dependencies]
# Already present, verify versions
tokio = { version = "1", features = ["full", "process", "signal"] }
reqwest = { version = "0.11", features = ["json"] }

# New
trust-dns-resolver = "0.23"      # DNS query/response handling
rustls = "0.21"                  # TLS parsing for SNI
tokio-rustls = "0.24"            # Async TLS
notify = "6"                     # File watching for daemon file sync

# Linux-only
[target.'cfg(target_os = "linux")'.dependencies]
nix = { version = "0.27", features = ["signal", "sched", "net"] }
```

### 11.2 Feature Flags

```toml
[features]
default = ["proxy-standalone"]
proxy-standalone = []
proxy-daemon = ["reqwest"]
proxy-namespace = ["nix"]       # Linux network namespace support
proxy-full = ["proxy-standalone", "proxy-daemon", "proxy-namespace"]
```

---

## 12. Security Considerations

### 12.1 Threat Mitigations

| Threat | Mitigation |
|--------|------------|
| Proxy bypass via direct IP | DNS-only mode doesn't prevent; use full_proxy for complete coverage |
| Proxy bypass via /etc/hosts | dns_override injection doesn't cover; use namespace for full isolation |
| Local proxy tampering | Proxy binds to 127.0.0.1 only; no external access |
| Daemon impersonation | Verify daemon identity via signed health response (future) |
| Log tampering | Connection log included in signed receipt |

### 12.2 Privilege Requirements

| Feature | Privileges Needed |
|---------|-------------------|
| Standard injection | None |
| DNS override | Write to /tmp |
| Namespace isolation | CAP_NET_ADMIN or root |
| Bind to ports < 1024 | CAP_NET_BIND_SERVICE or root |

### 12.3 Fail-Safe Defaults

- Default mode: `auto` (works without daemon)
- Default level: `dns_only` (lightweight but effective)
- Default failure: `fail_closed` (security over availability)
- Default bind: `127.0.0.1` (localhost only)

---

## 13. CLI Help Text

```
$ aegis-shell --help

Aegis Shell - Secure your Claude coworkers

Run AI coding agents in provably sandboxed environments with policy enforcement,
tamper-evident logging, and cryptographic receipts.

USAGE:
    aegis-shell [OPTIONS] [-- <COMMAND>...]

OPTIONS:
    -p, --policy <FILE>           Path to policy file (YAML)
    -m, --mode <MODE>             Execution mode [default: wasm]
                                  [possible values: wasm, microvm, local]

    PROXY OPTIONS:
        --proxy <MODE>            Proxy mode [default: auto]
                                  [possible values: auto, standalone, daemon]
        --proxy-level <LEVEL>     Filtering level [default: dns_only]
                                  [possible values: dns_only, full_proxy, logging_only]
        --proxy-transport <T>     Daemon transport [default: http]
                                  [possible values: http, unix_socket, file]
        --proxy-injection <I>     Environment injection [default: standard]
                                  [possible values: standard, dns_override, namespace]
        --proxy-on-failure <F>    Failure policy [default: fail_closed]
                                  [possible values: fail_closed, fail_open, pause_retry]

    -v, --verbose                 Verbose output (-v, -vv, -vvv)
        --json                    JSON output for receipts and events
    -h, --help                    Print help
    -V, --version                 Print version

SUBCOMMANDS:
    run           Run an agent command (default if -- is used)
    receipts      Manage and view receipts
    violations    Manage and view violations
    policy        Policy management
    status        Show shell status and configuration
    init          Initialize a new policy file

EXAMPLES:
    # Run Claude Code with default settings (DNS-only proxy, auto-detect daemon)
    aegis-shell -- claude-code

    # Force standalone mode with full proxy
    aegis-shell --proxy standalone --proxy-level full_proxy -- claude-code

    # Require daemon connection
    aegis-shell --proxy daemon -- claude-code

    # Audit mode (log only, no blocking)
    aegis-shell --proxy-level logging_only -- claude-code

    # Maximum isolation (Linux only, requires privileges)
    sudo aegis-shell --proxy-injection namespace -- claude-code
```

---

## 14. Open Questions

| Question | Current Assumption | Action |
|----------|-------------------|--------|
| Should full_proxy do MITM for deep inspection? | No, SNI-only | Revisit if needed |
| Certificate handling for HTTPS proxy? | Use CONNECT tunnel, no MITM | May add later |
| Windows support for namespace injection? | Not supported | Document limitation |
| Daemon authentication? | None initially | Add API key auth in Phase 2 |

---

## 15. Success Criteria

### MVP (Phase 1-4)

- [ ] `aegis-shell -- curl https://api.github.com/zen` works
- [ ] `aegis-shell -- curl https://evil.example.com` blocked
- [ ] Auto-detect falls back to standalone when daemon not running
- [ ] Health monitor terminates on proxy failure (fail_closed)
- [ ] Receipt includes proxy provenance

### Complete (Phase 5)

- [ ] All three proxy levels work
- [ ] All three daemon transports work
- [ ] All three injection strategies work
- [ ] All three failure policies work
- [ ] Integration tests pass
- [ ] E2E tests pass
- [ ] Documentation complete

---

**Document End**

*This plan provides a complete specification for hybrid proxy integration in aegis-shell, enabling flexible network egress control in both standalone and daemon-connected modes.*

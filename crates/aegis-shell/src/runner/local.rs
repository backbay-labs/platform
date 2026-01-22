//! Local execution runner (development mode)
//!
//! Runs agents as direct subprocesses with guard checks.
//! NOT recommended for production - use Wasm or MicroVM mode instead.

use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use async_trait::async_trait;
use chrono::Utc;
use regex::Regex;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::{broadcast, RwLock};
use tracing::{debug, info, warn};

use cyntra_trust::Hash;
use cyntra_trust::receipt::{
    AegisLedgerRef, Artifacts, Provenance, RunReceipt, RunRef, SystemAttestation, UniverseRef,
    Verdict, WorldRef,
};
use crate::error::{Result, ShellError};
use crate::irm::{IrmEvent, PolicyDecision};
use crate::proxy::{
    create_injector, DaemonBackend, EnvironmentInjector, HealthMonitor, HealthMonitorPolicy,
    InjectorKind, ModeResolver, ProxyBackend, ProxyConfig as DaemonProxyConfig, ProxyEndpoint,
    ProxyManager, ResolvedMode, RunRegistration, StandaloneBackend,
};

use super::{ExecutionResult, Runner, RunnerConfig};

/// Local subprocess runner
pub struct LocalRunner {
    config: RunnerConfig,
    running: AtomicBool,
    event_count: AtomicUsize,
    violation_count: AtomicUsize,
    events: Arc<RwLock<Vec<IrmEvent>>>,
    /// Proxy manager for network egress control
    proxy_manager: Option<Arc<ProxyManager>>,
    /// Proxy endpoint configuration (set after proxy starts)
    proxy_endpoint: RwLock<Option<ProxyEndpoint>>,
    /// Environment injector for proxy configuration
    injector: Option<Arc<dyn EnvironmentInjector>>,
    /// Health monitor shutdown channel
    health_monitor_shutdown: RwLock<Option<broadcast::Sender<()>>>,
}

impl LocalRunner {
    /// Create a new local runner
    pub fn new(config: RunnerConfig) -> Result<Self> {
        warn!(
            "LocalRunner is for development only. Use Wasm or MicroVM mode for production."
        );

        // Initialize proxy if configured
        let (proxy_manager, injector) = if let Some(ref proxy_config) = config.proxy_config {
            // Create injector based on injection strategy
            let injector_kind = InjectorKind::from_config(proxy_config.settings.injection);
            let injector = create_injector(injector_kind);

            // Note: Proxy backend will be created and started in run()
            // since we need async resolution. We just store the injector here.
            info!(
                level = ?proxy_config.settings.level,
                mode = ?proxy_config.settings.mode,
                injection = ?proxy_config.settings.injection,
                "Proxy configured for LocalRunner"
            );

            (None, Some(injector))
        } else {
            (None, None)
        };

        Ok(Self {
            config,
            running: AtomicBool::new(false),
            event_count: AtomicUsize::new(0),
            violation_count: AtomicUsize::new(0),
            events: Arc::new(RwLock::new(Vec::new())),
            proxy_manager,
            proxy_endpoint: RwLock::new(None),
            injector,
            health_monitor_shutdown: RwLock::new(None),
        })
    }

    /// Initialize and start the proxy backend
    ///
    /// This is called at the start of run() when proxy_config is set.
    async fn init_proxy(&self) -> Result<ProxyEndpoint> {
        let proxy_config = self.config.proxy_config.as_ref().ok_or_else(|| {
            ShellError::Config("No proxy configuration available".to_string())
        })?;

        // Resolve mode (auto-detect daemon or use standalone)
        let resolver = ModeResolver::new(proxy_config.settings.clone());
        let resolved_mode = resolver.resolve().await.map_err(|e| {
            ShellError::Config(format!("Failed to resolve proxy mode: {}", e))
        })?;

        // Create the appropriate backend
        let backend: Arc<dyn ProxyBackend> = match resolved_mode {
            ResolvedMode::Standalone(level) => {
                info!(level = ?level, "Using standalone proxy backend");
                Arc::new(Self::create_standalone_backend(level, &self.config.policy))
            }
            ResolvedMode::Daemon(info) => {
                info!(endpoint = %info.endpoint, "Using daemon proxy backend");
                Arc::new(DaemonBackend::http(&info.endpoint).map_err(|e| {
                    ShellError::Config(format!("Failed to create daemon backend: {}", e))
                })?)
            }
        };

        // Create proxy manager and start
        let manager = ProxyManager::new(backend);
	        let daemon_config = DaemonProxyConfig {
	            enabled: true,
	            dns_listen: format!(
	                "{}:{}",
	                proxy_config.settings.standalone_bind_address,
	                proxy_config.settings.standalone_dns_port
	            ),
	            http_listen: format!(
	                "{}:{}",
	                proxy_config.settings.standalone_bind_address,
	                proxy_config.settings.standalone_http_port
	            ),
	            upstream_dns: "8.8.8.8:53".to_string(),
	            fail_closed_loopback_unattributed: true,
	            record_allowed: false,
	            record_denied: true,
	        };

        let endpoint = manager.start(&daemon_config).await.map_err(|e| {
            ShellError::Execution(format!("Failed to start proxy: {}", e))
        })?;

        info!(%endpoint, "Proxy started successfully");

        // Store endpoint
        *self.proxy_endpoint.write().await = Some(endpoint.clone());

        Ok(endpoint)
    }

    /// Create a standalone backend based on the resolved level
    fn create_standalone_backend(
        level: crate::proxy::StandaloneLevel,
        policy: &crate::config::Policy,
    ) -> StandaloneBackend {
        use crate::proxy::StandaloneLevel;

        match level {
            StandaloneLevel::DnsOnly => StandaloneBackend::dns_only_default(policy.clone()),
            StandaloneLevel::FullProxy => StandaloneBackend::full_proxy(policy.clone()),
            StandaloneLevel::LoggingOnly => StandaloneBackend::logging_only(),
        }
    }

    /// Start the health monitor for the proxy
    fn start_health_monitor(
        &self,
        backend: Arc<dyn ProxyBackend>,
        policy: HealthMonitorPolicy,
        check_interval: Duration,
    ) -> broadcast::Sender<()> {
        let (shutdown_tx, shutdown_rx) = broadcast::channel(1);
        let (monitor, _health_rx) = HealthMonitor::new(backend, policy, check_interval);

        tokio::spawn(async move {
            monitor.run(shutdown_rx).await;
        });

        shutdown_tx
    }

    /// Convert failure policy from config to health monitor policy
    fn convert_failure_policy(
        &self,
        on_failure: crate::proxy::FailurePolicy,
        pause_retry_timeout: u64,
    ) -> HealthMonitorPolicy {
        use crate::proxy::FailurePolicy;

        match on_failure {
            FailurePolicy::FailClosed => HealthMonitorPolicy::FailClosed,
            FailurePolicy::FailOpen => HealthMonitorPolicy::fail_open(),
            FailurePolicy::PauseRetry => {
                HealthMonitorPolicy::pause_retry(Duration::from_secs(pause_retry_timeout))
            }
        }
    }

    /// Record an event
    async fn record_event(&self, event: IrmEvent) {
        self.event_count.fetch_add(1, Ordering::SeqCst);
        if matches!(event.decision, PolicyDecision::Deny { .. }) {
            self.violation_count.fetch_add(1, Ordering::SeqCst);
        }
        self.events.write().await.push(event);
    }

    /// Check command against policy
    fn check_command(&self, command: &str, args: &[String]) -> PolicyDecision {
        let full_command = format!("{} {}", command, args.join(" "));

        // Check denied patterns
        for pattern in &self.config.policy.execution.denied_patterns {
            let matches = match Regex::new(pattern) {
                Ok(re) => re.is_match(&full_command),
                Err(_) => full_command.contains(pattern),
            };
            if matches {
                return PolicyDecision::Deny {
                    reason: format!("Command matches denied pattern: {}", pattern),
                    guard: "execution_policy".to_string(),
                };
            }
        }

        // Check allowed commands (if specified)
        if !self.config.policy.execution.allowed_commands.is_empty() {
            let allowed = self.config.policy.execution.allowed_commands.iter()
                .any(|c| command.starts_with(c));
            if !allowed {
                return PolicyDecision::Deny {
                    reason: format!("Command not in allowlist: {}", command),
                    guard: "execution_policy".to_string(),
                };
            }
        }

        PolicyDecision::Allow
    }
}

#[async_trait]
impl Runner for LocalRunner {
    async fn run(&self, command: &str, args: &[String]) -> Result<ExecutionResult> {
        info!("LocalRunner executing: {} {:?}", command, args);

        // Pre-flight policy check
        let decision = self.check_command(command, args);
        self.record_event(IrmEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event_type: crate::irm::EventType::CommandExec,
            timestamp: Utc::now(),
            run_id: self.config.run_id.clone(),
            data: serde_json::json!({
                "command": command,
                "args": args,
            }),
            decision: decision.clone(),
        }).await;

        if let PolicyDecision::Deny { reason, .. } = decision {
            return Ok(ExecutionResult {
                exit_code: 1,
                stdout: String::new(),
                stderr: format!("Policy violation: {}", reason),
                duration_ms: 0,
                terminated: true,
                termination_reason: Some(reason),
            });
        }

        // Initialize proxy if configured
        let proxy_endpoint = if self.config.proxy_config.is_some() {
            match self.init_proxy().await {
                Ok(endpoint) => Some(endpoint),
                Err(e) => {
                    // Check failure policy
                    let proxy_config = self.config.proxy_config.as_ref().unwrap();
                    match proxy_config.settings.on_failure {
                        crate::proxy::FailurePolicy::FailClosed => {
                            return Ok(ExecutionResult {
                                exit_code: 1,
                                stdout: String::new(),
                                stderr: format!("Proxy initialization failed (fail-closed): {}", e),
                                duration_ms: 0,
                                terminated: true,
                                termination_reason: Some(format!("Proxy failure: {}", e)),
                            });
                        }
                        crate::proxy::FailurePolicy::FailOpen => {
                            warn!("Proxy initialization failed (fail-open), continuing without proxy: {}", e);
                            None
                        }
                        crate::proxy::FailurePolicy::PauseRetry => {
                            // For now, treat pause-retry as fail-closed at init time
                            return Ok(ExecutionResult {
                                exit_code: 1,
                                stdout: String::new(),
                                stderr: format!("Proxy initialization failed: {}", e),
                                duration_ms: 0,
                                terminated: true,
                                termination_reason: Some(format!("Proxy failure: {}", e)),
                            });
                        }
                    }
                }
            }
        } else {
            None
        };

        // Register run with proxy manager if proxy is active
        if let Some(ref manager) = self.proxy_manager {
            let registration = RunRegistration::new(
                &self.config.run_id,
                "default",
                &self.config.workdir,
                format!("{} {}", command, args.join(" ")),
            );
            if let Err(e) = manager.register_run(&registration).await {
                warn!("Failed to register run with proxy: {}", e);
            }
        }

        self.running.store(true, Ordering::SeqCst);
        let start = Instant::now();

        // Build command with proxy environment if configured
        let mut cmd = Command::new(command);
        cmd.args(args)
            .current_dir(&self.config.workdir)
            .envs(&self.config.env)
            .stdin(Stdio::inherit())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped());

        // Inject proxy environment variables if proxy is active
        if let Some(ref endpoint) = proxy_endpoint {
            if let Some(ref injector) = self.injector {
                if let Err(e) = injector.prepare(&mut cmd, endpoint, &self.config.run_id).await {
                    warn!("Failed to inject proxy environment: {}", e);
                }
            }
        }

        // Spawn the command
        let mut child = cmd
            .spawn()
            .map_err(|e| ShellError::Execution(format!("Failed to spawn process: {}", e)))?;

        // Set subprocess PID on health monitor if we have one
        // Note: Health monitor would need to be stored in self for this to work
        // For now, we log the PID for debugging
        if let Some(pid) = child.id() {
            debug!(pid, "Subprocess started");
        }

        // Capture output
        let stdout = child.stdout.take().expect("stdout capture failed");
        let stderr = child.stderr.take().expect("stderr capture failed");

        let mut stdout_reader = BufReader::new(stdout).lines();
        let mut stderr_reader = BufReader::new(stderr).lines();

        let mut stdout_buf = String::new();
        let mut stderr_buf = String::new();

        // Read output with timeout
        let timeout = tokio::time::Duration::from_secs(self.config.policy.limits.max_execution_seconds);

        let result = tokio::select! {
            status = child.wait() => {
                // Process completed
                while let Ok(Some(line)) = stdout_reader.next_line().await {
                    stdout_buf.push_str(&line);
                    stdout_buf.push('\n');
                }
                while let Ok(Some(line)) = stderr_reader.next_line().await {
                    stderr_buf.push_str(&line);
                    stderr_buf.push('\n');
                }

                let status = status.map_err(|e| ShellError::Execution(e.to_string()))?;
                let exit_code = status.code().unwrap_or(-1);

                ExecutionResult {
                    exit_code,
                    stdout: stdout_buf,
                    stderr: stderr_buf,
                    duration_ms: start.elapsed().as_millis() as u64,
                    terminated: false,
                    termination_reason: None,
                }
            }
            _ = tokio::time::sleep(timeout) => {
                // Timeout
                let _ = child.kill().await;
                ExecutionResult {
                    exit_code: -1,
                    stdout: stdout_buf,
                    stderr: stderr_buf,
                    duration_ms: start.elapsed().as_millis() as u64,
                    terminated: true,
                    termination_reason: Some(format!("Timeout after {} seconds", self.config.policy.limits.max_execution_seconds)),
                }
            }
        };

        self.running.store(false, Ordering::SeqCst);

        // Cleanup proxy resources
        if proxy_endpoint.is_some() {
            // Unregister run from proxy
            if let Some(ref manager) = self.proxy_manager {
                if let Err(e) = manager.unregister_run(&self.config.run_id).await {
                    warn!("Failed to unregister run from proxy: {}", e);
                }
            }

            // Cleanup injector resources
            if let Some(ref injector) = self.injector {
                if let Err(e) = injector.cleanup(&self.config.run_id).await {
                    warn!("Failed to cleanup proxy injector: {}", e);
                }
            }

            // Shutdown health monitor
            if let Some(shutdown_tx) = self.health_monitor_shutdown.write().await.take() {
                let _ = shutdown_tx.send(());
            }

            // Shutdown proxy manager
            if let Some(ref manager) = self.proxy_manager {
                if let Err(e) = manager.shutdown().await {
                    warn!("Failed to shutdown proxy: {}", e);
                }
            }
        }

        // Record completion event
        self.record_event(IrmEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event_type: crate::irm::EventType::ModuleExit,
            timestamp: Utc::now(),
            run_id: self.config.run_id.clone(),
            data: serde_json::json!({
                "exit_code": result.exit_code,
                "duration_ms": result.duration_ms,
                "terminated": result.terminated,
                "proxy_used": proxy_endpoint.is_some(),
            }),
            decision: PolicyDecision::Allow,
        }).await;

        debug!(
            "Execution completed: exit_code={}, duration={}ms, proxy_used={}",
            result.exit_code, result.duration_ms, proxy_endpoint.is_some()
        );

        Ok(result)
    }

    async fn receipt(&self) -> Result<RunReceipt> {
        let events = self.events.read().await;
        let violation_count = events.iter()
            .filter(|e| matches!(e.decision, PolicyDecision::Deny { .. }))
            .count();

        // Build proxy-aware provenance
        let proxy_endpoint = self.proxy_endpoint.read().await;
        let proxy_provider = if proxy_endpoint.is_some() {
            if let Some(ref manager) = self.proxy_manager {
                Some(manager.backend_name().to_string())
            } else {
                Some("standalone".to_string())
            }
        } else {
            None
        };

        // Build system attestation if proxy was used
        let system_attestation = if proxy_endpoint.is_some() {
            Some(SystemAttestation {
                nixos_system_hash: None,
                nixos_config_hash: None,
                kernel_version: std::env::consts::OS.to_string(),
                aegis_daemon_version: env!("CARGO_PKG_VERSION").to_string(),
                boot_timestamp: None,
                hardware_id: None,
                cpu_model: None,
                attested_at: Utc::now().to_rfc3339(),
            })
        } else {
            None
        };

        // Build aegis ledger reference
        let aegis_ledger = Some(AegisLedgerRef {
            ledger_root: format!("local-{}", self.config.run_id),
            event_count: events.len(),
            violation_count,
        });

        // Determine provider string
        let provider = match &proxy_provider {
            Some(p) => format!("local+proxy:{}", p),
            None => "local".to_string(),
        };

        Ok(RunReceipt {
            version: "2.0.0".to_string(),
            receipt_id: Some(format!("receipt-{}", self.config.run_id)),
            universe: UniverseRef {
                id: "aegis-shell".to_string(),
                name: "Aegis Shell".to_string(),
            },
            world: WorldRef {
                id: "local".to_string(),
                name: "Local Execution".to_string(),
                version: Some(env!("CARGO_PKG_VERSION").to_string()),
            },
            run: RunRef {
                id: self.config.run_id.clone(),
                timestamp: Utc::now().to_rfc3339(),
                git_sha: "local".to_string(),
                toolchain: "local".to_string(),
            },
            artifacts: Artifacts {
                manifest_hash: Hash::zero(),
                proof_hash: None,
                primary_asset_hash: None,
                ledger_root: None,
                bundle_hash: None,
                bundle_uri: None,
                bundle_size_bytes: None,
                bundle_sig: None,
                ipfs_cid: None,
            },
            verdict: Verdict {
                passed: violation_count == 0,
                gate_id: Some("aegis-shell".to_string()),
                scores: None,
                threshold: None,
                risk_classification: None,
            },
            play: None,
            provenance: Some(Provenance {
                kernel_version: Some(env!("CARGO_PKG_VERSION").to_string()),
                provider: Some(provider),
                provider_attestation: None,
                policy_hash: None,
                lease_hash: None,
                violations: vec![],
                system_attestation,
                aegis_ledger,
            }),
        })
    }

    async fn event_count(&self) -> usize {
        self.event_count.load(Ordering::SeqCst)
    }

    async fn violation_count(&self) -> Option<usize> {
        Some(self.violation_count.load(Ordering::SeqCst))
    }

    async fn terminate(&self, reason: &str) -> Result<()> {
        warn!("Terminating local runner: {}", reason);
        self.running.store(false, Ordering::SeqCst);
        // In a real implementation, we'd send SIGTERM to the child process
        Ok(())
    }

    fn is_running(&self) -> bool {
        self.running.load(Ordering::SeqCst)
    }

    fn run_id(&self) -> &str {
        &self.config.run_id
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::Policy;

    #[tokio::test]
    async fn test_local_runner_echo() {
        let config = RunnerConfig {
            mode: super::super::ExecutionMode::Local,
            run_id: "test-run".to_string(),
            workdir: std::env::current_dir().unwrap(),
            policy: Policy::default(),
            env: std::env::vars().collect(),
            proxy_config: None,
        };

        let runner = LocalRunner::new(config).unwrap();
        let result = runner.run("echo", &["hello".to_string()]).await.unwrap();

        assert_eq!(result.exit_code, 0);
        assert!(result.stdout.contains("hello"));
        assert!(!result.terminated);
    }

    #[tokio::test]
    async fn test_local_runner_denied_command() {
        let mut policy = Policy::default();
        policy.execution.denied_patterns.push("rm".to_string());

        let config = RunnerConfig {
            mode: super::super::ExecutionMode::Local,
            run_id: "test-run".to_string(),
            workdir: std::env::current_dir().unwrap(),
            policy,
            env: std::env::vars().collect(),
            proxy_config: None,
        };

        let runner = LocalRunner::new(config).unwrap();
        let result = runner.run("rm", &["-rf".to_string(), "/".to_string()]).await.unwrap();

        assert_eq!(result.exit_code, 1);
        assert!(result.terminated);
        assert!(result.termination_reason.is_some());
    }
}

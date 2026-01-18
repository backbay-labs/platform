//! Local execution runner (development mode)
//!
//! Runs agents as direct subprocesses with guard checks.
//! NOT recommended for production - use Wasm or MicroVM mode instead.

use std::process::Stdio;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Instant;

use async_trait::async_trait;
use chrono::Utc;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

use cyntra_trust::Hash;
use cyntra_trust::receipt::{
    Artifacts, Provenance, RunReceipt, RunRef, UniverseRef, Verdict, WorldRef,
};
use crate::error::{Result, ShellError};
use crate::irm::{IrmEvent, PolicyDecision};

use super::{ExecutionResult, Runner, RunnerConfig};

/// Local subprocess runner
pub struct LocalRunner {
    config: RunnerConfig,
    running: AtomicBool,
    event_count: AtomicUsize,
    violation_count: AtomicUsize,
    events: Arc<RwLock<Vec<IrmEvent>>>,
}

impl LocalRunner {
    /// Create a new local runner
    pub fn new(config: RunnerConfig) -> Result<Self> {
        warn!(
            "LocalRunner is for development only. Use Wasm or MicroVM mode for production."
        );

        Ok(Self {
            config,
            running: AtomicBool::new(false),
            event_count: AtomicUsize::new(0),
            violation_count: AtomicUsize::new(0),
            events: Arc::new(RwLock::new(Vec::new())),
        })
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
            if full_command.contains(pattern) {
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

        self.running.store(true, Ordering::SeqCst);
        let start = Instant::now();

        // Spawn the command
        let mut child = Command::new(command)
            .args(args)
            .current_dir(&self.config.workdir)
            .envs(&self.config.env)
            .stdin(Stdio::inherit())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| ShellError::Execution(format!("Failed to spawn process: {}", e)))?;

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
            }),
            decision: PolicyDecision::Allow,
        }).await;

        debug!(
            "Execution completed: exit_code={}, duration={}ms",
            result.exit_code, result.duration_ms
        );

        Ok(result)
    }

    async fn receipt(&self) -> Result<RunReceipt> {
        let events = self.events.read().await;
        let violation_count = events.iter()
            .filter(|e| matches!(e.decision, PolicyDecision::Deny { .. }))
            .count();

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
            provenance: Some(Provenance {
                kernel_version: Some(env!("CARGO_PKG_VERSION").to_string()),
                provider: Some("local".to_string()),
                provider_attestation: None,
                policy_hash: None,
                lease_hash: None,
                violations: vec![],
                system_attestation: None,
                aegis_ledger: None,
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
        };

        let runner = LocalRunner::new(config).unwrap();
        let result = runner.run("rm", &["-rf".to_string(), "/".to_string()]).await.unwrap();

        assert_eq!(result.exit_code, 1);
        assert!(result.terminated);
        assert!(result.termination_reason.is_some());
    }
}

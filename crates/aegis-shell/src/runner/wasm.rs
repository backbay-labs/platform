//! Wasm execution runner
//!
//! Runs agents with inline reference monitors for policy enforcement.
//!
//! # Architecture
//!
//! ```text
//! ┌─────────────────────────────────────────────────────────────┐
//! │  Agent Command (CLI or Wasm module)                         │
//! └──────────────────────────┬──────────────────────────────────┘
//!                            │
//!                            ▼
//! ┌─────────────────────────────────────────────────────────────┐
//! │  Inline Reference Monitor (IRM)                             │
//! │  - Pre-flight policy checks                                 │
//! │  - Runtime monitoring                                       │
//! │  - Telemetry emission                                       │
//! └──────────────────────────┬──────────────────────────────────┘
//!                            │
//!                            ▼
//! ┌─────────────────────────────────────────────────────────────┐
//! │  Execution Backend                                          │
//! │  - Local subprocess (current)                               │
//! │  - Wasmtime component (Phase 2)                             │
//! └─────────────────────────────────────────────────────────────┘
//! ```
//!
//! # Current Status
//!
//! - IRM policy enforcement: ✅ Implemented
//! - Local subprocess execution: ✅ Implemented
//! - Wasmtime component support: 🚧 Phase 2 (requires Wasm Component Model)
//!
//! The key security value comes from the IRM layer which enforces policy
//! checks before and during execution, regardless of the backend.

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::sync::Once;

use async_trait::async_trait;
use chrono::Utc;
use sha2::{Sha256, Digest};
use tokio::sync::RwLock;
use tracing::{debug, info, warn};

use cyntra_trust::Hash;
use cyntra_trust::receipt::{
    Artifacts, Provenance, RunReceipt, RunRef, UniverseRef, Verdict, WorldRef,
};

use crate::error::{Result, ShellError};
use crate::irm::{IrmEvent, IrmRouter, HostCall, HostCallMetadata, PolicyDecision};

use super::{ExecutionResult, Runner, RunnerConfig};

/// Wasm sandbox runner with IRM policy enforcement
///
/// Currently uses local subprocess execution with IRM policy checks.
/// Wasmtime Component Model support planned for Phase 2.
pub struct WasmRunner {
    config: RunnerConfig,
    running: AtomicBool,
    event_count: AtomicUsize,
    violation_count: AtomicUsize,
    events: Arc<RwLock<Vec<IrmEvent>>>,
    irm_router: Arc<IrmRouter>,
    /// Local runner for subprocess execution
    local_fallback: super::local::LocalRunner,
}

impl WasmRunner {
    /// Create a new Wasm runner
    pub fn new(config: RunnerConfig) -> Result<Self> {
        info!("Creating WasmRunner with IRM policy enforcement");

        // Create IRM router with policy
        let irm_router = Arc::new(IrmRouter::new(config.policy.clone()));

        // Create a local runner for subprocess execution
        let local_fallback = super::local::LocalRunner::new(config.clone())?;

        Ok(Self {
            config,
            running: AtomicBool::new(false),
            event_count: AtomicUsize::new(0),
            violation_count: AtomicUsize::new(0),
            events: Arc::new(RwLock::new(Vec::new())),
            irm_router,
            local_fallback,
        })
    }

    /// Record an IRM event
    async fn record_event(&self, event: IrmEvent) {
        self.event_count.fetch_add(1, Ordering::SeqCst);
        if matches!(event.decision, PolicyDecision::Deny { .. }) {
            self.violation_count.fetch_add(1, Ordering::SeqCst);
        }
        self.events.write().await.push(event);
    }

    /// Check if a command is a Wasm module
    fn is_wasm_module(&self, command: &str) -> bool {
        command.ends_with(".wasm") || command.ends_with(".wat")
    }

    /// Check if an environment variable is allowed to pass through
    #[allow(dead_code)]
    fn is_env_allowed(&self, key: &str) -> bool {
        // Block sensitive environment variables
        let blocked = [
            "SSH_AUTH_SOCK", "AWS_SECRET_ACCESS_KEY", "GITHUB_TOKEN",
            "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GOOGLE_APPLICATION_CREDENTIALS",
        ];
        !blocked.contains(&key)
    }
}

#[async_trait]
impl Runner for WasmRunner {
    async fn run(&self, command: &str, args: &[String]) -> Result<ExecutionResult> {
        info!("WasmRunner executing: {} {:?}", command, args);

        // Determine execution mode
        let is_wasm = self.is_wasm_module(command);
        let mode = if is_wasm { "wasm" } else { "subprocess" };
        if !is_wasm {
            static WARN_ONCE: Once = Once::new();
            WARN_ONCE.call_once(|| {
                warn!(
                    "Wasm mode currently uses a subprocess backend (not a full sandbox). \
Use --mode microvm for strong isolation."
                );
            });
        }

        // Record module start event
        self.record_event(IrmEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event_type: crate::irm::EventType::ModuleStart,
            timestamp: Utc::now(),
            run_id: self.config.run_id.clone(),
            data: serde_json::json!({
                "command": command,
                "args": args,
                "mode": mode,
            }),
            decision: PolicyDecision::Allow,
        }).await;

        self.running.store(true, Ordering::SeqCst);

        // Handle Wasm modules differently (Phase 2)
        if is_wasm {
            warn!(
                "Direct Wasm execution not yet implemented. \
                Wasm Component Model support coming in Phase 2."
            );
            return Err(ShellError::NotImplemented(
                "Wasm Component Model execution. Use native CLI for now.".to_string()
            ));
        }

        // Pre-flight policy check via IRM
        let call = HostCall {
            function: "command_exec".to_string(),
            args: vec![
                serde_json::json!(command),
                serde_json::json!(args),
            ],
            metadata: HostCallMetadata {
                timestamp: Utc::now(),
                ..Default::default()
            },
        };

        let (decision, monitors) = self.irm_router.evaluate(&call).await;
        debug!("IRM pre-flight check: {:?} (monitors: {:?})", decision, monitors);

        // Record the pre-flight check
        let event = self.irm_router.create_event(&call, decision.clone(), &self.config.run_id);
        self.record_event(event).await;

        // Execute based on IRM decision
        let result = match decision {
            PolicyDecision::Deny { reason, guard } => {
                warn!("Command blocked by IRM: {} (guard: {})", reason, guard);

                // Record command execution event with denial
                self.record_event(IrmEvent {
                    event_id: uuid::Uuid::new_v4().to_string(),
                    event_type: crate::irm::EventType::CommandExec,
                    timestamp: Utc::now(),
                    run_id: self.config.run_id.clone(),
                    data: serde_json::json!({
                        "command": command,
                        "args": args,
                        "blocked": true,
                        "guard": guard,
                        "reason": reason,
                    }),
                    decision: PolicyDecision::Deny { reason: reason.clone(), guard: guard.clone() },
                }).await;

                Err(ShellError::PolicyViolation(format!(
                    "Command blocked by {}: {}", guard, reason
                )))
            }
            PolicyDecision::Warn { message } => {
                warn!("IRM warning: {}", message);
                self.local_fallback.run(command, args).await
            }
            PolicyDecision::Allow => {
                self.local_fallback.run(command, args).await
            }
        };

        self.running.store(false, Ordering::SeqCst);

        // Record module exit event
        let (exit_code, duration_ms, terminated) = match &result {
            Ok(r) => (r.exit_code, r.duration_ms, r.terminated),
            Err(_) => (-1, 0, true),
        };

        self.record_event(IrmEvent {
            event_id: uuid::Uuid::new_v4().to_string(),
            event_type: crate::irm::EventType::ModuleExit,
            timestamp: Utc::now(),
            run_id: self.config.run_id.clone(),
            data: serde_json::json!({
                "exit_code": exit_code,
                "duration_ms": duration_ms,
                "terminated": terminated,
            }),
            decision: PolicyDecision::Allow,
        }).await;

        result
    }

    async fn receipt(&self) -> Result<RunReceipt> {
        let events = self.events.read().await;
        let violation_count = events.iter()
            .filter(|e| matches!(e.decision, PolicyDecision::Deny { .. }))
            .count();

        // Also include events from fallback runner
        let fallback_violations = self.local_fallback.violation_count().await.unwrap_or(0);
        let total_violations = violation_count + fallback_violations;

        // Compute ledger root from events
        let ledger_root: Option<Hash> = if !events.is_empty() {
            let mut hasher = Sha256::new();
            for event in events.iter() {
                hasher.update(event.event_id.as_bytes());
            }
            let hash_bytes: [u8; 32] = hasher.finalize().into();
            Some(Hash::from_bytes(hash_bytes))
        } else {
            None
        };

        Ok(RunReceipt {
            version: "2.0.0".to_string(),
            receipt_id: Some(format!("receipt-{}", self.config.run_id)),
            universe: UniverseRef {
                id: "aegis-shell".to_string(),
                name: "Aegis Shell".to_string(),
            },
            world: WorldRef {
                id: "wasm".to_string(),
                name: "Wasm Sandbox".to_string(),
                version: Some(env!("CARGO_PKG_VERSION").to_string()),
            },
            run: RunRef {
                id: self.config.run_id.clone(),
                timestamp: Utc::now().to_rfc3339(),
                git_sha: "irm".to_string(),
                toolchain: "aegis-shell".to_string(),
            },
            artifacts: Artifacts {
                manifest_hash: Hash::zero(),
                proof_hash: None,
                primary_asset_hash: None,
                ledger_root,
                bundle_hash: None,
                bundle_uri: None,
                bundle_size_bytes: None,
                bundle_sig: None,
                ipfs_cid: None,
            },
            verdict: Verdict {
                passed: total_violations == 0,
                gate_id: Some("aegis-shell-irm".to_string()),
                scores: None,
                threshold: None,
                risk_classification: None,
            },
            play: None,
            provenance: Some(Provenance {
                kernel_version: Some(env!("CARGO_PKG_VERSION").to_string()),
                provider: Some("aegis-shell".to_string()),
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
        self.event_count.load(Ordering::SeqCst) + self.local_fallback.event_count().await
    }

    async fn violation_count(&self) -> Option<usize> {
        let wasm_violations = self.violation_count.load(Ordering::SeqCst);
        let local_violations = self.local_fallback.violation_count().await.unwrap_or(0);
        Some(wasm_violations + local_violations)
    }

    async fn terminate(&self, reason: &str) -> Result<()> {
        warn!("Terminating Wasm runner: {}", reason);
        self.running.store(false, Ordering::SeqCst);
        self.local_fallback.terminate(reason).await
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
    async fn test_wasm_runner_with_irm() {
        let config = RunnerConfig {
            mode: super::super::ExecutionMode::Wasm,
            run_id: "test-run".to_string(),
            workdir: std::env::current_dir().unwrap(),
            policy: Policy::default(),
            env: std::env::vars().collect(),
            proxy_config: None,
        };

        let runner = WasmRunner::new(config).unwrap();
        let result = runner.run("echo", &["irm-test".to_string()]).await.unwrap();

        assert_eq!(result.exit_code, 0);
        assert!(result.stdout.contains("irm-test"));

        // Verify events were recorded
        let event_count = runner.event_count().await;
        assert!(event_count >= 2, "Should have at least start and exit events");
    }

    #[test]
    fn test_is_wasm_module() {
        let config = RunnerConfig {
            mode: super::super::ExecutionMode::Wasm,
            run_id: "test".to_string(),
            workdir: std::env::current_dir().unwrap(),
            policy: Policy::default(),
            env: Default::default(),
            proxy_config: None,
        };
        let runner = WasmRunner::new(config).unwrap();

        assert!(runner.is_wasm_module("module.wasm"));
        assert!(runner.is_wasm_module("/path/to/module.wasm"));
        assert!(runner.is_wasm_module("module.wat"));
        assert!(!runner.is_wasm_module("echo"));
        assert!(!runner.is_wasm_module("claude-code"));
    }

    #[test]
    fn test_env_filtering() {
        let config = RunnerConfig {
            mode: super::super::ExecutionMode::Wasm,
            run_id: "test".to_string(),
            workdir: std::env::current_dir().unwrap(),
            policy: Policy::default(),
            env: Default::default(),
            proxy_config: None,
        };
        let runner = WasmRunner::new(config).unwrap();

        assert!(runner.is_env_allowed("PATH"));
        assert!(runner.is_env_allowed("HOME"));
        assert!(!runner.is_env_allowed("OPENAI_API_KEY"));
        assert!(!runner.is_env_allowed("AWS_SECRET_ACCESS_KEY"));
        assert!(!runner.is_env_allowed("GITHUB_TOKEN"));
    }

    #[tokio::test]
    async fn test_receipt_generation() {
        let config = RunnerConfig {
            mode: super::super::ExecutionMode::Wasm,
            run_id: "test-receipt".to_string(),
            workdir: std::env::current_dir().unwrap(),
            policy: Policy::default(),
            env: std::env::vars().collect(),
            proxy_config: None,
        };

        let runner = WasmRunner::new(config).unwrap();
        let _ = runner.run("echo", &["test".to_string()]).await.unwrap();

        let receipt = runner.receipt().await.unwrap();
        assert!(receipt.verdict.passed);
        assert_eq!(receipt.run.id, "test-receipt");
        assert!(receipt.artifacts.ledger_root.is_some());
    }
}

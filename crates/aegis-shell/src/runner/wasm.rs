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
//! │  - Wasmtime WASI (in-process)                               │
//! └─────────────────────────────────────────────────────────────┘
//! ```
//!
//! # Current Status
//!
//! - IRM policy enforcement: ✅ Implemented
//! - Local subprocess execution: ✅ Implemented
//! - Wasmtime WASI support: ✅ Implemented (WASI Preview 1 sandbox)

use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Arc;
use std::sync::Once;
use std::time::Instant;

use async_trait::async_trait;
use chrono::Utc;
use sha2::{Sha256, Digest};
use tokio::sync::RwLock;
use tracing::{debug, info, warn};
use wasmtime::{Engine, Linker, Module, Store};
use wasmtime_wasi::{DirPerms, FilePerms, WasiCtxBuilder};
use wasmtime_wasi::pipe::MemoryOutputPipe;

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
    last_backend_is_wasi: AtomicBool,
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
            last_backend_is_wasi: AtomicBool::new(false),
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

    fn resolve_module_path(&self, command: &str) -> std::path::PathBuf {
        let path = std::path::PathBuf::from(command);
        if path.is_absolute() {
            path
        } else {
            self.config.workdir.join(path)
        }
    }

    async fn run_wasi_module(
        &self,
        module_path: std::path::PathBuf,
        args: Vec<String>,
    ) -> Result<ExecutionResult> {
        let config = self.config.clone();
        let start = Instant::now();

        let output = tokio::task::spawn_blocking(move || run_wasi_module_sync(&config, &module_path, &args))
            .await
            .map_err(|e| ShellError::Execution(format!("Wasm execution task failed: {}", e)))??;

        Ok(ExecutionResult {
            exit_code: output.exit_code,
            stdout: output.stdout,
            stderr: output.stderr,
            duration_ms: start.elapsed().as_millis() as u64,
            terminated: false,
            termination_reason: None,
        })
    }
}

struct WasiOutput {
    exit_code: i32,
    stdout: String,
    stderr: String,
}

fn run_wasi_module_sync(
    config: &RunnerConfig,
    module_path: &std::path::Path,
    args: &[String],
) -> Result<WasiOutput> {
    if !module_path.exists() {
        return Err(ShellError::Execution(format!(
            "Wasm module not found: {}",
            module_path.display()
        )));
    }

    // Configure Wasmtime engine with fuel to prevent unbounded execution.
    let mut wasm_config = wasmtime::Config::new();
    wasm_config.consume_fuel(true);
    let engine = Engine::new(&wasm_config)
        .map_err(|e| ShellError::Execution(format!("Failed to create Wasmtime engine: {}", e)))?;

    // Build WASI context.
    let mut argv: Vec<String> = Vec::with_capacity(1 + args.len());
    argv.push(module_path.to_string_lossy().to_string());
    argv.extend_from_slice(args);

    let pipe_capacity = config.policy.limits.max_output_bytes as usize;
    let stdout_pipe = MemoryOutputPipe::new(pipe_capacity);
    let stderr_pipe = MemoryOutputPipe::new(pipe_capacity);

    fn env_allowed(key: &str) -> bool {
        // Block sensitive environment variables.
        let blocked = [
            "SSH_AUTH_SOCK",
            "AWS_SECRET_ACCESS_KEY",
            "GITHUB_TOKEN",
            "OPENAI_API_KEY",
            "ANTHROPIC_API_KEY",
            "GOOGLE_APPLICATION_CREDENTIALS",
        ];
        !blocked.contains(&key)
    }

    let mut builder = WasiCtxBuilder::new();
    builder.inherit_stdin();
    builder.args(&argv);
    builder.stdout(stdout_pipe.clone());
    builder.stderr(stderr_pipe.clone());

    for (k, v) in &config.env {
        if !env_allowed(k) {
            continue;
        }
        if !k.is_empty() && !v.is_empty() {
            builder.env(k, v);
        }
    }

    // Preopen the workdir as /workspace by default.
    // Additional preopens can be controlled via policy.filesystem.allowed_roots.
    let workdir_host = &config.workdir;
    let workdir_guest = "/workspace";
    if config
        .policy
        .filesystem
        .allowed_roots
        .iter()
        .any(|p| p == workdir_guest)
    {
        builder
            .preopened_dir(workdir_host, workdir_guest, DirPerms::all(), FilePerms::all())
            .map_err(|e| {
                ShellError::Execution(format!("Failed to preopen {}: {}", workdir_guest, e))
            })?;
    }

    // Optional /tmp preopen.
    if config
        .policy
        .filesystem
        .allowed_roots
        .iter()
        .any(|p| p == "/tmp")
    {
        builder
            .preopened_dir("/tmp", "/tmp", DirPerms::all(), FilePerms::all())
            .map_err(|e| ShellError::Execution(format!("Failed to preopen /tmp: {}", e)))?;
    }

    let wasi = builder.build_p1();

    // Store state is just WASI for now.
    struct State {
        wasi: wasmtime_wasi::preview1::WasiP1Ctx,
    }

    let mut store = Store::new(&engine, State { wasi });
    let fuel = config.policy.limits.max_execution_seconds.saturating_mul(50_000_000);
    store
        .set_fuel(fuel)
        .map_err(|e| ShellError::Execution(format!("Failed to set Wasm fuel: {}", e)))?;

    let mut linker = Linker::new(&engine);
    wasmtime_wasi::preview1::add_to_linker_sync(&mut linker, |s: &mut State| &mut s.wasi)
        .map_err(|e| ShellError::Execution(format!("Failed to add WASI to linker: {}", e)))?;

    let module = Module::from_file(&engine, module_path)
        .map_err(|e| ShellError::Execution(format!("Failed to load Wasm module: {}", e)))?;

    let instance = linker
        .instantiate(&mut store, &module)
        .map_err(|e| ShellError::Execution(format!("Failed to instantiate Wasm module: {}", e)))?;

    let start = instance
        .get_typed_func::<(), ()>(&mut store, "_start")
        .map_err(|e| ShellError::Execution(format!("Wasm module missing _start: {}", e)))?;

    let exit_code = match start.call(&mut store, ()) {
        Ok(()) => 0,
        Err(trap) => {
            if let Some(exit) = trap.downcast_ref::<wasmtime_wasi::I32Exit>() {
                exit.0
            } else {
                return Err(ShellError::Execution(format!("Wasm trapped: {}", trap)));
            }
        }
    };

    let stdout = String::from_utf8_lossy(stdout_pipe.contents().as_ref()).to_string();
    let stderr = String::from_utf8_lossy(stderr_pipe.contents().as_ref()).to_string();

    Ok(WasiOutput {
        exit_code,
        stdout,
        stderr,
    })
}

#[async_trait]
impl Runner for WasmRunner {
    async fn run(&self, command: &str, args: &[String]) -> Result<ExecutionResult> {
        info!("WasmRunner executing: {} {:?}", command, args);

        // Determine execution mode
        let is_wasm = self.is_wasm_module(command);
        let mode = if is_wasm { "wasm" } else { "subprocess" };
        self.last_backend_is_wasi.store(is_wasm, Ordering::SeqCst);
        if !is_wasm {
            static WARN_ONCE: Once = Once::new();
            WARN_ONCE.call_once(|| {
                warn!(
                    "Non-wasm commands run as a subprocess backend (not a sandbox). \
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

        let result: Result<ExecutionResult> = if is_wasm {
            let module_path = self.resolve_module_path(command);

            // Pre-flight: treat module execution as a "command_exec" for execution policy checks.
            let call = HostCall {
                function: "command_exec".to_string(),
                args: vec![
                    serde_json::json!(module_path.to_string_lossy()),
                    serde_json::json!(args),
                ],
                metadata: HostCallMetadata {
                    timestamp: Utc::now(),
                    ..Default::default()
                },
            };

            let (decision, monitors) = self.irm_router.evaluate(&call).await;
            debug!("IRM pre-flight (wasm): {:?} (monitors: {:?})", decision, monitors);
            let event = self.irm_router.create_event(&call, decision.clone(), &self.config.run_id);
            self.record_event(event).await;

            if let PolicyDecision::Deny { reason, guard } = decision {
                Err(ShellError::PolicyViolation(format!(
                    "Wasm module blocked by {}: {}",
                    guard, reason
                )))
            } else {
                if let PolicyDecision::Warn { message } = decision {
                    warn!("IRM warning (wasm): {}", message);
                }

                // Pre-flight: preopen checks for filesystem monitor visibility.
                let mut preopen_denied: Option<ShellError> = None;
                for guest in &self.config.policy.filesystem.allowed_roots {
                    let call = HostCall {
                        function: "path_open".to_string(),
                        args: vec![serde_json::json!(guest)],
                        metadata: HostCallMetadata {
                            timestamp: Utc::now(),
                            ..Default::default()
                        },
                    };
                    let (decision, monitors) = self.irm_router.evaluate(&call).await;
                    debug!("IRM pre-flight (preopen): {:?} (monitors: {:?})", decision, monitors);
                    let event =
                        self.irm_router.create_event(&call, decision.clone(), &self.config.run_id);
                    self.record_event(event).await;

                    if let PolicyDecision::Deny { reason, guard } = decision {
                        preopen_denied = Some(ShellError::PolicyViolation(format!(
                            "Filesystem preopen blocked by {}: {}",
                            guard, reason
                        )));
                        break;
                    }
                }

                if let Some(err) = preopen_denied {
                    Err(err)
                } else {
                    self.run_wasi_module(module_path, args.to_vec()).await
                }
            }
        } else {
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
            match decision {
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
                id: if self.last_backend_is_wasi.load(Ordering::SeqCst) {
                    "irm-wasi".to_string()
                } else {
                    "irm-subprocess".to_string()
                },
                name: if self.last_backend_is_wasi.load(Ordering::SeqCst) {
                    "IRM (Wasmtime WASI)".to_string()
                } else {
                    "IRM (Subprocess Backend)".to_string()
                },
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

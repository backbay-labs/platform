//! Aegis Shell process manager
//!
//! Handles spawning, monitoring, and communicating with aegis-shell processes
//! for sandboxing AI agents.

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::{Child, Command};
use tokio::sync::{mpsc, RwLock};

use super::permissions::PermissionFlags;

/// Execution mode for aegis-shell
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ExecutionMode {
    /// rWasm sandbox (default, cross-platform)
    #[default]
    Wasm,
    /// Local execution with guards only (development)
    Local,
    /// Firecracker microVM (Linux only, high security)
    MicroVm,
}

impl std::fmt::Display for ExecutionMode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ExecutionMode::Wasm => write!(f, "wasm"),
            ExecutionMode::Local => write!(f, "local"),
            ExecutionMode::MicroVm => write!(f, "microvm"),
        }
    }
}

/// Proxy level for network filtering
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "kebab-case")]
pub enum ProxyLevel {
    /// Only intercept DNS queries (lightweight)
    #[default]
    DnsOnly,
    /// Full HTTP/HTTPS proxy
    FullProxy,
    /// Log connections only, don't intercept
    LoggingOnly,
}

impl std::fmt::Display for ProxyLevel {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ProxyLevel::DnsOnly => write!(f, "dns-only"),
            ProxyLevel::FullProxy => write!(f, "full-proxy"),
            ProxyLevel::LoggingOnly => write!(f, "logging-only"),
        }
    }
}

/// Configuration for an aegis-shell run
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellRunConfig {
    /// Unique run ID
    pub run_id: String,
    /// Command to execute (e.g., "claude-code")
    pub command: String,
    /// Command arguments
    pub args: Vec<String>,
    /// Working directory
    pub workdir: Option<PathBuf>,
    /// Execution mode
    pub mode: ExecutionMode,
    /// Proxy level (if network permissions granted)
    pub proxy_level: Option<ProxyLevel>,
    /// Custom policy file path
    pub policy_path: Option<PathBuf>,
    /// Environment variables to pass through
    pub env: HashMap<String, String>,
    /// Issue ID to associate with this run
    pub issue_id: Option<String>,
}

impl Default for ShellRunConfig {
    fn default() -> Self {
        Self {
            run_id: format!("run-{}", uuid::Uuid::new_v4()),
            command: String::new(),
            args: Vec::new(),
            workdir: None,
            mode: ExecutionMode::default(),
            proxy_level: None,
            policy_path: None,
            env: HashMap::new(),
            issue_id: None,
        }
    }
}

/// Status of an aegis-shell process
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellRunStatus {
    /// Run ID
    pub run_id: String,
    /// Whether the process is running
    pub running: bool,
    /// Exit code (if finished)
    pub exit_code: Option<i32>,
    /// Start time (ISO 8601)
    pub started_at: String,
    /// End time (ISO 8601, if finished)
    pub ended_at: Option<String>,
    /// Execution mode used
    pub mode: ExecutionMode,
    /// Command being run
    pub command: String,
    /// Number of events logged
    pub event_count: u64,
    /// Number of violations detected
    pub violation_count: u64,
}

/// Event from aegis-shell (parsed from JSON output)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellEvent {
    /// Event type
    pub event_type: String,
    /// Run ID
    pub run_id: String,
    /// Timestamp
    pub timestamp: String,
    /// Event-specific data
    #[serde(flatten)]
    pub data: serde_json::Value,
}

/// Managed aegis-shell process
#[allow(dead_code)]
struct ManagedProcess {
    /// The child process
    child: Child,
    /// Run configuration
    config: ShellRunConfig,
    /// Start time
    started_at: chrono::DateTime<chrono::Utc>,
    /// Event count (shared with async tasks)
    event_count: Arc<std::sync::atomic::AtomicU64>,
    /// Violation count (shared with async tasks)
    violation_count: Arc<std::sync::atomic::AtomicU64>,
    /// Event sender for this run
    event_tx: mpsc::Sender<ShellEvent>,
    /// Whether the process has finished
    finished: Arc<std::sync::atomic::AtomicBool>,
    /// Exit code if finished
    exit_code: Arc<RwLock<Option<i32>>>,
}

/// Aegis Shell Manager
///
/// Manages the lifecycle of aegis-shell processes for sandboxing AI agents.
pub struct ShellManager {
    /// Path to aegis-shell binary
    shell_binary: PathBuf,
    /// Active processes by run_id
    processes: Arc<RwLock<HashMap<String, ManagedProcess>>>,
    /// Global event channel for all runs
    event_tx: mpsc::Sender<ShellEvent>,
    /// Permission flags (determines available features)
    permissions: PermissionFlags,
}

impl ShellManager {
    /// Create a new shell manager
    pub fn new(permissions: PermissionFlags) -> Result<(Self, mpsc::Receiver<ShellEvent>)> {
        let shell_binary = Self::find_shell_binary()?;
        let (event_tx, event_rx) = mpsc::channel(1000);

        Ok((
            Self {
                shell_binary,
                processes: Arc::new(RwLock::new(HashMap::new())),
                event_tx,
                permissions,
            },
            event_rx,
        ))
    }

    /// Find the aegis-shell binary
    fn find_shell_binary() -> Result<PathBuf> {
        // Check for sidecar binary (bundled with app)
        if let Ok(exe_dir) = std::env::current_exe().map(|p| p.parent().unwrap().to_path_buf()) {
            // Tauri sidecar naming convention
            let sidecar_names = [
                "aegis-shell",
                "aegis-shell-aarch64-apple-darwin",
                "aegis-shell-x86_64-apple-darwin",
                "aegis-shell-x86_64-unknown-linux-gnu",
                "aegis-shell-x86_64-pc-windows-msvc.exe",
            ];

            for name in sidecar_names {
                let sidecar_path = exe_dir.join(name);
                if sidecar_path.exists() {
                    return Ok(sidecar_path);
                }
            }
        }

        // Check PATH
        if let Ok(output) = std::process::Command::new("which")
            .arg("aegis-shell")
            .output()
        {
            if output.status.success() {
                let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !path.is_empty() {
                    return Ok(PathBuf::from(path));
                }
            }
        }

        // Development: check binaries directory and cargo target directory
        let arch = std::env::consts::ARCH;
        let os = std::env::consts::OS;
        let sidecar_suffix = match (arch, os) {
            ("aarch64", "macos") => "aarch64-apple-darwin",
            ("x86_64", "macos") => "x86_64-apple-darwin",
            ("x86_64", "linux") => "x86_64-unknown-linux-gnu",
            ("x86_64", "windows") => "x86_64-pc-windows-msvc",
            _ => "unknown",
        };

        let dev_paths = [
            // src-tauri/binaries/ directory (dev mode)
            format!("../../binaries/aegis-shell-{}", sidecar_suffix),
            "../../binaries/aegis-shell".to_string(),
            // crates/target directory
            "../../../../../crates/target/release/aegis-shell".to_string(),
            "../../../../../crates/target/debug/aegis-shell".to_string(),
            "../../../../../../crates/target/release/aegis-shell".to_string(),
            "../../../../../../crates/target/debug/aegis-shell".to_string(),
        ];

        for rel_path in &dev_paths {
            if let Ok(exe_dir) = std::env::current_exe().map(|p| p.parent().unwrap().to_path_buf()) {
                let dev_path = exe_dir.join(rel_path);
                if dev_path.exists() {
                    return Ok(dev_path.canonicalize()?);
                }
            }
        }

        Err(anyhow::anyhow!(
            "aegis-shell binary not found. Install it or build from crates/aegis-shell"
        ))
    }

    /// Update permissions (when user grants new level)
    pub fn update_permissions(&mut self, permissions: PermissionFlags) {
        self.permissions = permissions;
    }

    /// Start an aegis-shell run
    pub async fn start_run(&self, config: ShellRunConfig) -> Result<String> {
        let run_id = config.run_id.clone();

        // Build command
        let mut cmd = Command::new(&self.shell_binary);

        // Execution mode
        cmd.arg("--mode").arg(config.mode.to_string());

        // Run ID
        cmd.arg("--run-id").arg(&run_id);

        // JSON output for parsing
        cmd.arg("--json");

        // Working directory
        if let Some(ref workdir) = config.workdir {
            cmd.arg("--workdir").arg(workdir);
        }

        // Issue ID
        if let Some(ref issue_id) = config.issue_id {
            cmd.arg("--issue").arg(issue_id);
        }

        // Policy file
        if let Some(ref policy_path) = config.policy_path {
            cmd.arg("--policy").arg(policy_path);
        }

        // Proxy settings (only if permissions allow)
        if self.permissions.dns_filtering || self.permissions.http_proxy {
            if let Some(proxy_level) = config.proxy_level {
                cmd.arg("--proxy-level").arg(proxy_level.to_string());
            }
        } else {
            cmd.arg("--no-proxy");
        }

        // Separator and command
        cmd.arg("--");
        cmd.arg(&config.command);
        cmd.args(&config.args);

        // Set up stdio
        cmd.stdout(Stdio::piped());
        cmd.stderr(Stdio::piped());
        cmd.stdin(Stdio::null());

        // Environment
        cmd.envs(&config.env);

        // Working directory for the command
        if let Some(ref workdir) = config.workdir {
            cmd.current_dir(workdir);
        }

        // Spawn
        let mut child = cmd.spawn()
            .with_context(|| format!("Failed to spawn aegis-shell: {:?}", self.shell_binary))?;

        let started_at = chrono::Utc::now();

        // Shared counters for async tasks
        let event_count = Arc::new(std::sync::atomic::AtomicU64::new(0));
        let violation_count = Arc::new(std::sync::atomic::AtomicU64::new(0));
        let finished = Arc::new(std::sync::atomic::AtomicBool::new(false));
        let exit_code: Arc<RwLock<Option<i32>>> = Arc::new(RwLock::new(None));

        // Set up output processing
        let (run_event_tx, mut run_event_rx) = mpsc::channel::<ShellEvent>(100);
        let global_event_tx = self.event_tx.clone();

        // Process stdout for JSON events
        let event_count_clone = event_count.clone();
        let violation_count_clone = violation_count.clone();
        if let Some(stdout) = child.stdout.take() {
            let run_event_tx_clone = run_event_tx.clone();
            let run_id_for_stdout = run_id.clone();
            tokio::spawn(async move {
                let reader = BufReader::new(stdout);
                let mut lines = reader.lines();
                while let Ok(Some(line)) = lines.next_line().await {
                    event_count_clone.fetch_add(1, std::sync::atomic::Ordering::Relaxed);

                    if let Ok(event) = serde_json::from_str::<ShellEvent>(&line) {
                        // Check for violations
                        if event.event_type == "violation" {
                            violation_count_clone.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
                        }
                        let _ = run_event_tx_clone.send(event).await;
                    } else {
                        // Non-JSON output, wrap it
                        let event = ShellEvent {
                            event_type: "stdout".to_string(),
                            run_id: run_id_for_stdout.clone(),
                            timestamp: chrono::Utc::now().to_rfc3339(),
                            data: serde_json::json!({ "line": line }),
                        };
                        let _ = run_event_tx_clone.send(event).await;
                    }
                }
            });
        }

        // Forward events to global channel
        tokio::spawn(async move {
            while let Some(event) = run_event_rx.recv().await {
                let _ = global_event_tx.send(event).await;
            }
        });

        // Save config values before moving into ManagedProcess
        let config_command = config.command.clone();
        let config_args = config.args.clone();
        let config_mode = config.mode;
        let config_workdir = config.workdir.clone();
        let config_issue_id = config.issue_id.clone();

        // Store process first
        let managed = ManagedProcess {
            child,
            config,
            started_at,
            event_count,
            violation_count,
            event_tx: run_event_tx,
            finished: finished.clone(),
            exit_code: exit_code.clone(),
        };

        self.processes.write().await.insert(run_id.clone(), managed);

        // Emit run_started event
        let started_event = ShellEvent {
            event_type: "run_started".to_string(),
            run_id: run_id.clone(),
            timestamp: started_at.to_rfc3339(),
            data: serde_json::json!({
                "command": config_command,
                "args": config_args,
                "mode": format!("{:?}", config_mode).to_lowercase(),
                "workdir": config_workdir,
                "issue_id": config_issue_id,
            }),
        };
        let _ = self.event_tx.send(started_event).await;

        // Monitor process completion in background
        let processes = self.processes.clone();
        let global_event_tx = self.event_tx.clone();
        let run_id_for_monitor = run_id.clone();
        let command_for_monitor = config_command.clone();
        tokio::spawn(async move {
            // Wait a bit then check if process finished
            loop {
                tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;

                let mut procs = processes.write().await;
                if let Some(managed) = procs.get_mut(&run_id_for_monitor) {
                    match managed.child.try_wait() {
                        Ok(Some(status)) => {
                            managed.finished.store(true, std::sync::atomic::Ordering::Relaxed);
                            let exit_code = status.code();
                            *managed.exit_code.write().await = exit_code;

                            // Get final event counts
                            let final_event_count = managed.event_count.load(std::sync::atomic::Ordering::Relaxed);
                            let final_violation_count = managed.violation_count.load(std::sync::atomic::Ordering::Relaxed);

                            // Emit run_completed event
                            let completed_event = ShellEvent {
                                event_type: "run_completed".to_string(),
                                run_id: run_id_for_monitor.clone(),
                                timestamp: chrono::Utc::now().to_rfc3339(),
                                data: serde_json::json!({
                                    "exit_code": exit_code,
                                    "command": command_for_monitor,
                                    "event_count": final_event_count,
                                    "violation_count": final_violation_count,
                                }),
                            };
                            let _ = global_event_tx.send(completed_event).await;
                            break;
                        }
                        Ok(None) => {
                            // Still running
                        }
                        Err(_) => {
                            managed.finished.store(true, std::sync::atomic::Ordering::Relaxed);

                            // Emit run_completed with error
                            let completed_event = ShellEvent {
                                event_type: "run_completed".to_string(),
                                run_id: run_id_for_monitor.clone(),
                                timestamp: chrono::Utc::now().to_rfc3339(),
                                data: serde_json::json!({
                                    "error": "process monitoring failed",
                                    "command": command_for_monitor,
                                }),
                            };
                            let _ = global_event_tx.send(completed_event).await;
                            break;
                        }
                    }
                } else {
                    break; // Process was removed
                }
            }
        });

        Ok(run_id)
    }

    /// Stop a running aegis-shell process
    pub async fn stop_run(&self, run_id: &str) -> Result<Option<i32>> {
        let mut processes = self.processes.write().await;

        if let Some(mut managed) = processes.remove(run_id) {
            // Try graceful termination first
            #[cfg(unix)]
            {
                use nix::sys::signal::{kill, Signal};
                use nix::unistd::Pid;

                if let Some(pid) = managed.child.id() {
                    let _ = kill(Pid::from_raw(pid as i32), Signal::SIGTERM);
                    // Give it a moment to clean up
                    tokio::time::sleep(tokio::time::Duration::from_millis(500)).await;
                }
            }

            // Force kill if still running
            let _ = managed.child.kill().await;

            let status = managed.child.wait().await?;
            Ok(status.code())
        } else {
            Err(anyhow::anyhow!("Run not found: {}", run_id))
        }
    }

    /// Get status of a run
    pub async fn get_run_status(&self, run_id: &str) -> Option<ShellRunStatus> {
        let processes = self.processes.read().await;

        if let Some(managed) = processes.get(run_id) {
            let is_finished = managed.finished.load(std::sync::atomic::Ordering::Relaxed);
            let exit_code = if is_finished {
                *managed.exit_code.read().await
            } else {
                None
            };

            Some(ShellRunStatus {
                run_id: run_id.to_string(),
                running: !is_finished,
                exit_code,
                started_at: managed.started_at.to_rfc3339(),
                ended_at: if is_finished { Some(chrono::Utc::now().to_rfc3339()) } else { None },
                mode: managed.config.mode,
                command: managed.config.command.clone(),
                event_count: managed.event_count.load(std::sync::atomic::Ordering::Relaxed),
                violation_count: managed.violation_count.load(std::sync::atomic::Ordering::Relaxed),
            })
        } else {
            None
        }
    }

    /// List all active runs
    pub async fn list_runs(&self) -> Vec<ShellRunStatus> {
        let processes = self.processes.read().await;
        let mut results = Vec::new();

        for managed in processes.values() {
            let is_finished = managed.finished.load(std::sync::atomic::Ordering::Relaxed);
            let exit_code = if is_finished {
                *managed.exit_code.read().await
            } else {
                None
            };

            results.push(ShellRunStatus {
                run_id: managed.config.run_id.clone(),
                running: !is_finished,
                exit_code,
                started_at: managed.started_at.to_rfc3339(),
                ended_at: if is_finished { Some(chrono::Utc::now().to_rfc3339()) } else { None },
                mode: managed.config.mode,
                command: managed.config.command.clone(),
                event_count: managed.event_count.load(std::sync::atomic::Ordering::Relaxed),
                violation_count: managed.violation_count.load(std::sync::atomic::Ordering::Relaxed),
            });
        }

        results
    }

    /// Check if aegis-shell is available
    #[allow(dead_code)]
    pub fn is_available(&self) -> bool {
        self.shell_binary.exists()
    }

    /// Get aegis-shell version
    #[allow(dead_code)]
    pub async fn version(&self) -> Result<String> {
        let output = Command::new(&self.shell_binary)
            .arg("--version")
            .output()
            .await?;

        if output.status.success() {
            Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
        } else {
            Err(anyhow::anyhow!("Failed to get aegis-shell version"))
        }
    }

    /// Clean up finished processes
    #[allow(dead_code)]
    pub async fn cleanup(&self) {
        let mut processes = self.processes.write().await;
        let mut finished = Vec::new();

        for (run_id, managed) in processes.iter_mut() {
            if let Ok(Some(_status)) = managed.child.try_wait() {
                finished.push(run_id.clone());
            }
        }

        for run_id in finished {
            processes.remove(&run_id);
        }
    }
}

/// Info about aegis-shell availability and capabilities
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ShellInfo {
    /// Whether aegis-shell binary is available
    pub available: bool,
    /// Path to the binary
    pub binary_path: Option<String>,
    /// Version string
    pub version: Option<String>,
    /// Supported execution modes on this platform
    pub supported_modes: Vec<ExecutionMode>,
    /// Whether microvm is available (Linux + firecracker)
    pub microvm_available: bool,
}

impl ShellInfo {
    /// Detect shell capabilities
    pub async fn detect() -> Self {
        let binary_path = ShellManager::find_shell_binary().ok();
        let available = binary_path.is_some();

        let version = if let Some(ref path) = binary_path {
            Command::new(path)
                .arg("--version")
                .output()
                .await
                .ok()
                .filter(|o| o.status.success())
                .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        } else {
            None
        };

        let mut supported_modes = vec![ExecutionMode::Wasm, ExecutionMode::Local];

        // MicroVM only on Linux with firecracker
        let microvm_available = cfg!(target_os = "linux") && {
            std::process::Command::new("which")
                .arg("firecracker")
                .output()
                .map(|o| o.status.success())
                .unwrap_or(false)
        };

        if microvm_available {
            supported_modes.push(ExecutionMode::MicroVm);
        }

        Self {
            available,
            binary_path: binary_path.map(|p| p.to_string_lossy().to_string()),
            version,
            supported_modes,
            microvm_available,
        }
    }
}

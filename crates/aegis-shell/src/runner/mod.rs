//! Execution runners for Aegis Shell
//!
//! Runners manage the lifecycle of agent execution in different isolation modes:
//!
//! - **Local**: Direct subprocess execution with guard checks only (development)
//! - **Wasm**: Wasmtime WASI sandbox for `.wasm` modules (no native exec; no network by default)
//! - **MicroVm**: Firecracker microVM for maximum isolation (high security)
//!
//! # Example
//!
//! ```ignore
//! use aegis_shell::runner::{create_runner, RunnerConfig, ExecutionMode};
//!
//! let config = RunnerConfig {
//!     mode: ExecutionMode::Wasm,
//!     run_id: "run-123".to_string(),
//!     workdir: PathBuf::from("."),
//!     policy: Policy::default(),
//!     env: HashMap::new(),
//!     proxy_config: None,
//! };
//!
//! let runner = create_runner(config)?;
//! let result = runner.run("claude-code", &["--help"]).await?;
//! let receipt = runner.receipt().await?;
//! ```

mod local;
mod wasm;

#[cfg(feature = "microvm")]
mod microvm;

use std::collections::HashMap;
use std::path::PathBuf;

use async_trait::async_trait;
use cyntra_trust::receipt::RunReceipt;

use crate::config::Policy;
use crate::error::{Result, ShellError};
use crate::proxy::config::ProxyConfig as ShellProxyConfig;

pub use local::LocalRunner;
pub use wasm::WasmRunner;

#[cfg(feature = "microvm")]
pub use microvm::MicroVmRunner;

/// Execution mode
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExecutionMode {
    /// Direct subprocess execution (development only)
    Local,
    /// Wasmtime WASI sandbox for `.wasm` modules (falls back to subprocess for non-Wasm commands)
    Wasm,
    /// Firecracker microVM
    MicroVm,
}

/// Runner configuration
#[derive(Debug, Clone)]
pub struct RunnerConfig {
    /// Execution mode
    pub mode: ExecutionMode,
    /// Unique run identifier
    pub run_id: String,
    /// Working directory
    pub workdir: PathBuf,
    /// Security policy
    pub policy: Policy,
    /// Environment variables
    pub env: HashMap<String, String>,
    /// Proxy configuration (optional)
    pub proxy_config: Option<ShellProxyConfig>,
}

/// Result of agent execution
#[derive(Debug, Clone)]
pub struct ExecutionResult {
    /// Exit code (0 = success)
    pub exit_code: i32,
    /// Standard output (truncated if too large)
    pub stdout: String,
    /// Standard error (truncated if too large)
    pub stderr: String,
    /// Duration in milliseconds
    pub duration_ms: u64,
    /// Whether execution was terminated due to policy violation
    pub terminated: bool,
    /// Termination reason (if terminated)
    pub termination_reason: Option<String>,
}

/// Execution runner trait
#[async_trait]
pub trait Runner: Send + Sync {
    /// Run an agent command
    async fn run(&self, command: &str, args: &[String]) -> Result<ExecutionResult>;

    /// Get the current run receipt
    async fn receipt(&self) -> Result<RunReceipt>;

    /// Get the number of events recorded
    async fn event_count(&self) -> usize;

    /// Get the number of violations (if available)
    async fn violation_count(&self) -> Option<usize>;

    /// Terminate the running agent
    async fn terminate(&self, reason: &str) -> Result<()>;

    /// Check if the agent is still running
    fn is_running(&self) -> bool;

    /// Get the run ID
    fn run_id(&self) -> &str;
}

/// Create a runner based on configuration
pub fn create_runner(config: RunnerConfig) -> Result<Box<dyn Runner>> {
    match config.mode {
        ExecutionMode::Local => Ok(Box::new(LocalRunner::new(config)?)),
        ExecutionMode::Wasm => Ok(Box::new(WasmRunner::new(config)?)),
        #[cfg(feature = "microvm")]
        ExecutionMode::MicroVm => Ok(Box::new(MicroVmRunner::new(config)?)),
        #[cfg(not(feature = "microvm"))]
        ExecutionMode::MicroVm => Err(ShellError::NotImplemented(
            "MicroVM support not enabled. Rebuild with --features microvm".to_string(),
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_execution_mode() {
        assert_eq!(ExecutionMode::Local, ExecutionMode::Local);
        assert_ne!(ExecutionMode::Local, ExecutionMode::Wasm);
    }
}

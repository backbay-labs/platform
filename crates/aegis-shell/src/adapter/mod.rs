//! Agent Adapters
//!
//! Adapters provide integration with different AI agent toolchains.
//! Each adapter knows how to:
//!
//! - Detect if the agent is available
//! - Configure the agent for sandboxed execution
//! - Handle agent-specific I/O patterns
//! - Translate agent events to IRM events
//!
//! # Supported Agents
//!
//! - **Claude Code**: Anthropic's CLI coding assistant
//! - **Codex**: OpenAI's Codex CLI
//! - **Generic**: Fallback for unknown agents
//!
//! # Example
//!
//! ```ignore
//! use aegis_shell::adapter::{detect_adapter, AdapterConfig};
//!
//! let config = AdapterConfig::default();
//! let adapter = detect_adapter("claude-code", &config)?;
//!
//! println!("Using adapter: {}", adapter.name());
//! ```

mod claude;
mod generic;

use std::collections::HashMap;
use std::path::PathBuf;

use async_trait::async_trait;

use crate::config::Policy;

pub use claude::ClaudeAdapter;
pub use generic::GenericAdapter;

/// Agent adapter trait
#[async_trait]
pub trait Adapter: Send + Sync {
    /// Adapter name
    fn name(&self) -> &str;

    /// Check if this adapter handles the given command
    fn handles(&self, command: &str) -> bool;

    /// Check if the agent is available on the system
    async fn is_available(&self) -> bool;

    /// Get the agent version (if available)
    async fn version(&self) -> Option<String>;

    /// Prepare the command and arguments for sandboxed execution
    fn prepare_command(
        &self,
        command: &str,
        args: &[String],
        config: &AdapterConfig,
    ) -> (String, Vec<String>);

    /// Prepare environment variables for the agent
    fn prepare_env(
        &self,
        base_env: &HashMap<String, String>,
        config: &AdapterConfig,
    ) -> HashMap<String, String>;

    /// Handle agent-specific output parsing (optional)
    fn parse_output(&self, _stdout: &str, _stderr: &str) -> Option<AgentOutput> {
        None
    }
}

/// Adapter configuration
#[derive(Debug, Clone)]
pub struct AdapterConfig {
    /// Working directory
    pub workdir: PathBuf,
    /// Security policy
    pub policy: Policy,
    /// Whether to enable agent-specific features
    pub enable_features: bool,
    /// Custom environment variables to add
    pub extra_env: HashMap<String, String>,
}

impl Default for AdapterConfig {
    fn default() -> Self {
        Self {
            workdir: std::env::current_dir().unwrap_or_default(),
            policy: Policy::default(),
            enable_features: true,
            extra_env: HashMap::new(),
        }
    }
}

/// Parsed agent output
#[derive(Debug, Clone)]
pub struct AgentOutput {
    /// Files created
    pub files_created: Vec<PathBuf>,
    /// Files modified
    pub files_modified: Vec<PathBuf>,
    /// Commands executed
    pub commands_executed: Vec<String>,
    /// Errors encountered
    pub errors: Vec<String>,
    /// Summary of work done
    pub summary: Option<String>,
}

/// Detect the appropriate adapter for a command
pub fn detect_adapter(command: &str) -> Box<dyn Adapter> {
    let adapters: Vec<Box<dyn Adapter>> = vec![
        Box::new(ClaudeAdapter::new()),
        // Add more adapters here as they're implemented
        // Box::new(CodexAdapter::new()),
    ];

    for adapter in adapters {
        if adapter.handles(command) {
            return adapter;
        }
    }

    // Fallback to generic adapter
    Box::new(GenericAdapter::new())
}

/// Check if a command exists in PATH
pub fn command_exists(command: &str) -> bool {
    which::which(command).is_ok()
}

/// Get the path to a command
pub fn which_command(command: &str) -> Option<PathBuf> {
    which::which(command).ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_detect_claude_adapter() {
        let adapter = detect_adapter("claude-code");
        assert_eq!(adapter.name(), "claude");
    }

    #[test]
    fn test_detect_generic_adapter() {
        let adapter = detect_adapter("unknown-agent");
        assert_eq!(adapter.name(), "generic");
    }
}

// Re-export which for internal use
mod which {
    use std::path::PathBuf;

    pub fn which(command: &str) -> Result<PathBuf, ()> {
        let path_var = std::env::var("PATH").unwrap_or_default();
        let paths = path_var.split(':');

        for path in paths {
            let full_path = PathBuf::from(path).join(command);
            if full_path.exists() && full_path.is_file() {
                return Ok(full_path);
            }
        }

        Err(())
    }
}

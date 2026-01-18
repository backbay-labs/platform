//! Claude Code Adapter
//!
//! Integration with Anthropic's Claude Code CLI.

use std::collections::HashMap;
use std::process::Command;

use async_trait::async_trait;
use tracing::debug;

use super::{Adapter, AdapterConfig, AgentOutput};

/// Claude Code adapter
pub struct ClaudeAdapter {
    name: String,
}

impl ClaudeAdapter {
    /// Create a new Claude adapter
    pub fn new() -> Self {
        Self {
            name: "claude".to_string(),
        }
    }

    /// Parse Claude Code's structured output (if available)
    fn parse_claude_output(&self, stdout: &str) -> Option<AgentOutput> {
        // Claude Code doesn't have a structured output format by default
        // This is a placeholder for future integration
        let _ = stdout;
        None
    }
}

impl Default for ClaudeAdapter {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Adapter for ClaudeAdapter {
    fn name(&self) -> &str {
        &self.name
    }

    fn handles(&self, command: &str) -> bool {
        // Match various Claude command names
        let command_lower = command.to_lowercase();
        command_lower == "claude"
            || command_lower == "claude-code"
            || command_lower.contains("claude")
    }

    async fn is_available(&self) -> bool {
        // Check if claude-code is in PATH
        super::command_exists("claude") || super::command_exists("claude-code")
    }

    async fn version(&self) -> Option<String> {
        // Try to get Claude version
        let output = Command::new("claude")
            .arg("--version")
            .output()
            .ok()?;

        if output.status.success() {
            let version = String::from_utf8_lossy(&output.stdout);
            Some(version.trim().to_string())
        } else {
            None
        }
    }

    fn prepare_command(
        &self,
        command: &str,
        args: &[String],
        config: &AdapterConfig,
    ) -> (String, Vec<String>) {
        let prepared_args = args.to_vec();

        // If running in sandbox, we might want to add specific flags
        if config.enable_features {
            // Add any Claude-specific flags for sandboxed execution
            debug!("Preparing Claude command with sandboxed settings");
        }

        (command.to_string(), prepared_args)
    }

    fn prepare_env(
        &self,
        base_env: &HashMap<String, String>,
        config: &AdapterConfig,
    ) -> HashMap<String, String> {
        let mut env = base_env.clone();

        // Add Claude-specific environment variables
        // Indicate we're running in a sandboxed environment
        env.insert("AEGIS_SANDBOXED".to_string(), "1".to_string());

        // Disable telemetry if in strict mode
        if config.policy.egress.mode == crate::config::EgressMode::DenyAll {
            env.insert("CLAUDE_DISABLE_TELEMETRY".to_string(), "1".to_string());
        }

        // Add any extra environment variables from config
        env.extend(config.extra_env.clone());

        env
    }

    fn parse_output(&self, stdout: &str, _stderr: &str) -> Option<AgentOutput> {
        self.parse_claude_output(stdout)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_handles_claude() {
        let adapter = ClaudeAdapter::new();

        assert!(adapter.handles("claude"));
        assert!(adapter.handles("claude-code"));
        assert!(adapter.handles("Claude"));
        assert!(!adapter.handles("codex"));
    }

    #[test]
    fn test_prepare_env() {
        let adapter = ClaudeAdapter::new();
        let base_env: HashMap<String, String> = [
            ("PATH".to_string(), "/usr/bin".to_string()),
        ].into_iter().collect();

        let config = AdapterConfig::default();
        let env = adapter.prepare_env(&base_env, &config);

        assert!(env.contains_key("AEGIS_SANDBOXED"));
        assert_eq!(env.get("AEGIS_SANDBOXED"), Some(&"1".to_string()));
    }
}

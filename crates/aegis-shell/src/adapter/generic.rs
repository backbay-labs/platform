//! Generic Agent Adapter
//!
//! Fallback adapter for unknown agents. Applies standard security
//! policies without agent-specific optimizations.

use std::collections::HashMap;

use async_trait::async_trait;
use tracing::debug;

use super::{Adapter, AdapterConfig, AgentOutput};

/// Generic agent adapter
pub struct GenericAdapter {
    name: String,
}

impl GenericAdapter {
    /// Create a new generic adapter
    pub fn new() -> Self {
        Self {
            name: "generic".to_string(),
        }
    }
}

impl Default for GenericAdapter {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Adapter for GenericAdapter {
    fn name(&self) -> &str {
        &self.name
    }

    fn handles(&self, _command: &str) -> bool {
        // Generic adapter handles everything as a fallback
        true
    }

    async fn is_available(&self) -> bool {
        // Generic adapter is always available
        true
    }

    async fn version(&self) -> Option<String> {
        // No version for generic adapter
        None
    }

    fn prepare_command(
        &self,
        command: &str,
        args: &[String],
        _config: &AdapterConfig,
    ) -> (String, Vec<String>) {
        debug!("GenericAdapter preparing command: {} {:?}", command, args);
        // Pass through unchanged
        (command.to_string(), args.to_vec())
    }

    fn prepare_env(
        &self,
        base_env: &HashMap<String, String>,
        config: &AdapterConfig,
    ) -> HashMap<String, String> {
        let mut env = base_env.clone();

        // Add sandbox indicator
        env.insert("AEGIS_SANDBOXED".to_string(), "1".to_string());

        // Add extra env from config
        env.extend(config.extra_env.clone());

        env
    }

    fn parse_output(&self, _stdout: &str, _stderr: &str) -> Option<AgentOutput> {
        // Generic adapter doesn't parse output
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generic_handles_all() {
        let adapter = GenericAdapter::new();

        assert!(adapter.handles("anything"));
        assert!(adapter.handles("random-command"));
        assert!(adapter.handles(""));
    }

    #[tokio::test]
    async fn test_generic_is_available() {
        let adapter = GenericAdapter::new();
        assert!(adapter.is_available().await);
    }

    #[test]
    fn test_prepare_command_passthrough() {
        let adapter = GenericAdapter::new();
        let config = AdapterConfig::default();

        let (cmd, args) = adapter.prepare_command(
            "my-agent",
            &["--flag".to_string(), "value".to_string()],
            &config,
        );

        assert_eq!(cmd, "my-agent");
        assert_eq!(args, vec!["--flag", "value"]);
    }
}

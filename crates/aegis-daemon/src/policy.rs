//! Policy engine for security enforcement

use serde::{Deserialize, Serialize};

use crate::config::PolicyConfig;

/// Security policy enforcement engine
pub struct PolicyEngine {
    config: PolicyConfig,
}

impl PolicyEngine {
    pub fn new(config: &PolicyConfig) -> Self {
        Self {
            config: config.clone(),
        }
    }

    /// Get the current egress mode
    pub fn egress_mode(&self) -> &EgressMode {
        &self.config.egress_mode
    }

    /// Check if a domain is allowed for egress
    pub fn is_domain_allowed(&self, domain: &str) -> bool {
        // Deny list takes precedence
        if self.config.deny_domains.iter().any(|d| domain.ends_with(d)) {
            return false;
        }

        match self.config.egress_mode {
            EgressMode::Open => true,
            EgressMode::DenyAll => false,
            EgressMode::Allowlist => {
                self.config.allowed_domains.iter().any(|d| {
                    domain == d || domain.ends_with(&format!(".{}", d))
                })
            }
        }
    }

    /// Check if a path is forbidden
    pub fn is_path_forbidden(&self, path: &str) -> bool {
        self.config.forbidden_paths.iter().any(|p| {
            path.starts_with(p) || path.contains(p)
        })
    }

    /// Check if a path is in allowed write roots
    pub fn is_write_allowed(&self, path: &str) -> bool {
        self.config.allowed_write_roots.iter().any(|root| {
            path.starts_with(root)
        })
    }

    /// Check if a tool is allowed
    pub fn is_tool_allowed(&self, tool: &str) -> bool {
        if self.config.allow_tools.is_empty() {
            return true; // No allowlist means all tools allowed
        }
        self.config.allow_tools.contains(&tool.to_string())
    }

    /// Check if command matches any deny pattern
    pub fn matches_deny_pattern(&self, command: &str) -> Option<&str> {
        self.config.deny_exec_patterns.iter()
            .find(|pattern| command.contains(pattern.as_str()))
            .map(|s| s.as_str())
    }

    /// Get the violation action
    pub fn on_violation(&self) -> &ViolationAction {
        &self.config.on_violation
    }

    /// Get the policy config for serialization
    pub fn config(&self) -> &PolicyConfig {
        &self.config
    }
}

/// Egress network mode
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum EgressMode {
    DenyAll,
    #[default]
    Allowlist,
    Open,
}

/// Action to take on policy violation
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ViolationAction {
    #[default]
    Cancel,
    Isolate,
    Revoke,
    Escalate,
    SpeculateVote,
}

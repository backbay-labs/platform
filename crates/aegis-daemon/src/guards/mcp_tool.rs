//! MCP Tool Guard
//!
//! Controls which MCP tools and commands are allowed to execute.

use async_trait::async_trait;
use tracing::debug;

use super::{Guard, GuardResult, ExecutionEvent, EventType, EventData};
use crate::config::PolicyConfig;
use crate::error::Severity;

/// Guard that enforces tool and command allowlists
pub struct McpToolGuard;

impl McpToolGuard {
    pub fn new() -> Self {
        Self
    }

    fn check_command(&self, command: &str, policy: &PolicyConfig) -> GuardResult {
        // Check against deny patterns first (dangerous commands)
        for pattern in &policy.deny_exec_patterns {
            if command.contains(pattern) {
                debug!("Command '{}' matches deny pattern '{}'", command, pattern);
                return GuardResult::Deny {
                    reason: format!("Command matches dangerous pattern: {}", pattern),
                    severity: Severity::Critical,
                };
            }
        }

        // If allow_tools is empty, all tools are allowed
        if policy.allow_tools.is_empty() {
            return GuardResult::Allow;
        }

        // Extract the base command (first word)
        let base_cmd = command.split_whitespace().next().unwrap_or("");
        
        // Also check the last path component for full paths
        let cmd_name = std::path::Path::new(base_cmd)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(base_cmd);

        if policy.allow_tools.iter().any(|t| t == cmd_name || t == base_cmd) {
            GuardResult::Allow
        } else {
            GuardResult::Deny {
                reason: format!("Command '{}' is not in the allowed tools list", cmd_name),
                severity: Severity::Medium,
            }
        }
    }

    fn check_tool(&self, tool_name: &str, policy: &PolicyConfig) -> GuardResult {
        // If allow_tools is empty, all tools are allowed
        if policy.allow_tools.is_empty() {
            return GuardResult::Allow;
        }

        if policy.allow_tools.contains(&tool_name.to_string()) {
            GuardResult::Allow
        } else {
            GuardResult::Deny {
                reason: format!("Tool '{}' is not in the allowed tools list", tool_name),
                severity: Severity::Medium,
            }
        }
    }
}

impl Default for McpToolGuard {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Guard for McpToolGuard {
    fn name(&self) -> &str {
        "mcp_tool"
    }

    async fn check(&self, event: &ExecutionEvent, policy: &PolicyConfig) -> GuardResult {
        match (&event.event_type, &event.data) {
            (EventType::CommandExec, EventData::Command(data)) => {
                // Build full command string
                let full_cmd = if data.args.is_empty() {
                    data.command.clone()
                } else {
                    format!("{} {}", data.command, data.args.join(" "))
                };
                self.check_command(&full_cmd, policy)
            }
            (EventType::ToolCall, EventData::Tool(data)) => {
                self.check_tool(&data.tool_name, policy)
            }
            _ => GuardResult::Allow,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use crate::guards::{CommandEventData, ToolEventData};
    use std::collections::HashMap;

    fn make_command_event(command: &str, args: Vec<&str>) -> ExecutionEvent {
        ExecutionEvent {
            event_id: "test-event".to_string(),
            event_type: EventType::CommandExec,
            timestamp: Utc::now(),
            run_id: None,
            data: EventData::Command(CommandEventData {
                command: command.to_string(),
                args: args.into_iter().map(String::from).collect(),
                working_dir: None,
                phase: None,
                exit_code: None,
                duration_ms: None,
                violation: None,
                pattern: None,
            }),
        }
    }

    fn make_tool_event(tool_name: &str) -> ExecutionEvent {
        ExecutionEvent {
            event_id: "test-event".to_string(),
            event_type: EventType::ToolCall,
            timestamp: Utc::now(),
            run_id: None,
            data: EventData::Tool(ToolEventData {
                tool_name: tool_name.to_string(),
                parameters: HashMap::new(),
            }),
        }
    }

    #[tokio::test]
    async fn test_allows_allowlisted_command() {
        let guard = McpToolGuard::new();
        let policy = PolicyConfig::default();

        let event = make_command_event("git", vec!["status"]);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }

    #[tokio::test]
    async fn test_blocks_unknown_command() {
        let guard = McpToolGuard::new();
        let policy = PolicyConfig::default();

        let event = make_command_event("malware", vec![]);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_blocks_dangerous_pattern() {
        let guard = McpToolGuard::new();
        let mut policy = PolicyConfig::default();
        policy.allow_tools.push("rm".to_string()); // Even if allowed
        
        let event = make_command_event("rm", vec!["-rf", "/"]);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_allows_full_path_command() {
        let guard = McpToolGuard::new();
        let policy = PolicyConfig::default();

        let event = make_command_event("/usr/bin/python", vec!["script.py"]);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }

    #[tokio::test]
    async fn test_allows_tool_call() {
        let guard = McpToolGuard::new();
        let policy = PolicyConfig::default();

        let event = make_tool_event("bash");
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }

    #[tokio::test]
    async fn test_empty_allowlist_allows_all() {
        let guard = McpToolGuard::new();
        let mut policy = PolicyConfig::default();
        policy.allow_tools.clear();

        let event = make_command_event("anything", vec![]);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }
}

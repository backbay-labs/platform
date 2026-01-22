// Guard system for workcell security monitoring

use serde::{Deserialize, Serialize};

/// Severity level for guard violations
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Warning,
    Block,
    Critical,
}

/// A guard violation event
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuardViolation {
    pub id: String,
    pub guard_name: String,
    pub severity: Severity,
    pub action: String,
    pub resource: String,
    pub message: String,
    pub timestamp: String,
}

/// Permission request for escalation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionRequest {
    pub id: String,
    pub guard_name: String,
    pub action: String,
    pub resource: String,
    pub severity: Severity,
    pub message: String,
    pub timestamp: String,
}

/// Permission response from user
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionResponse {
    pub request_id: String,
    pub decision: PermissionDecision,
    pub timestamp: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum PermissionDecision {
    GrantOnce,
    GrantSession,
    DenyOnce,
    DenySession,
}

/// Guard rule configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuardRule {
    pub name: String,
    pub pattern: String, // Glob pattern for resource matching
    pub action: GuardAction,
    pub severity: Severity,
    pub message_template: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum GuardAction {
    Allow,
    Warn,
    Block,
    Escalate,
}

/// The Guard system
pub struct GuardSystem {
    rules: Vec<GuardRule>,
    session_grants: std::sync::RwLock<Vec<SessionGrant>>,
    session_denials: std::sync::RwLock<Vec<SessionDenial>>,
}

struct SessionGrant {
    guard_name: String,
    action: String,
    resource_pattern: String,
}

struct SessionDenial {
    guard_name: String,
    action: String,
    resource_pattern: String,
}

impl GuardSystem {
    pub fn new() -> Self {
        Self {
            rules: Self::default_rules(),
            session_grants: std::sync::RwLock::new(Vec::new()),
            session_denials: std::sync::RwLock::new(Vec::new()),
        }
    }

    /// Default security rules
    fn default_rules() -> Vec<GuardRule> {
        vec![
            // Block writes outside workcell
            GuardRule {
                name: "sandbox_write".to_string(),
                pattern: "/**".to_string(),
                action: GuardAction::Block,
                severity: Severity::Critical,
                message_template: "Write to {} is outside workcell sandbox".to_string(),
            },
            // Escalate network access
            GuardRule {
                name: "network_access".to_string(),
                pattern: "*".to_string(),
                action: GuardAction::Escalate,
                severity: Severity::Block,
                message_template: "Network access to {} requires permission".to_string(),
            },
            // Warn on shell commands
            GuardRule {
                name: "shell_command".to_string(),
                pattern: "*".to_string(),
                action: GuardAction::Warn,
                severity: Severity::Warning,
                message_template: "Shell command: {}".to_string(),
            },
            // Block sensitive file access
            GuardRule {
                name: "sensitive_files".to_string(),
                pattern: "**/.env*".to_string(),
                action: GuardAction::Block,
                severity: Severity::Critical,
                message_template: "Access to sensitive file {} is blocked".to_string(),
            },
        ]
    }

    /// Check if an operation is allowed
    pub fn check(&self, guard_name: &str, action: &str, resource: &str) -> GuardResult {
        // Check session grants first
        if self.is_session_granted(guard_name, action, resource) {
            return GuardResult::Allow;
        }

        // Check session denials
        if self.is_session_denied(guard_name, action, resource) {
            return GuardResult::Deny(GuardViolation {
                id: uuid::Uuid::new_v4().to_string(),
                guard_name: guard_name.to_string(),
                severity: Severity::Block,
                action: action.to_string(),
                resource: resource.to_string(),
                message: "Denied by session policy".to_string(),
                timestamp: chrono::Utc::now().to_rfc3339(),
            });
        }

        // Find matching rule
        for rule in &self.rules {
            if rule.name == guard_name && Self::matches_pattern(resource, &rule.pattern) {
                match rule.action {
                    GuardAction::Allow => return GuardResult::Allow,
                    GuardAction::Warn => {
                        return GuardResult::Warn(GuardViolation {
                            id: uuid::Uuid::new_v4().to_string(),
                            guard_name: guard_name.to_string(),
                            severity: rule.severity,
                            action: action.to_string(),
                            resource: resource.to_string(),
                            message: rule.message_template.replace("{}", resource),
                            timestamp: chrono::Utc::now().to_rfc3339(),
                        });
                    }
                    GuardAction::Block => {
                        return GuardResult::Deny(GuardViolation {
                            id: uuid::Uuid::new_v4().to_string(),
                            guard_name: guard_name.to_string(),
                            severity: rule.severity,
                            action: action.to_string(),
                            resource: resource.to_string(),
                            message: rule.message_template.replace("{}", resource),
                            timestamp: chrono::Utc::now().to_rfc3339(),
                        });
                    }
                    GuardAction::Escalate => {
                        return GuardResult::Escalate(PermissionRequest {
                            id: uuid::Uuid::new_v4().to_string(),
                            guard_name: guard_name.to_string(),
                            action: action.to_string(),
                            resource: resource.to_string(),
                            severity: rule.severity,
                            message: rule.message_template.replace("{}", resource),
                            timestamp: chrono::Utc::now().to_rfc3339(),
                        });
                    }
                }
            }
        }

        GuardResult::Allow
    }

    /// Record a permission response
    pub fn record_response(&self, response: &PermissionResponse, request: &PermissionRequest) {
        match response.decision {
            PermissionDecision::GrantSession => {
                let mut grants = self.session_grants.write().unwrap();
                grants.push(SessionGrant {
                    guard_name: request.guard_name.clone(),
                    action: request.action.clone(),
                    resource_pattern: request.resource.clone(),
                });
            }
            PermissionDecision::DenySession => {
                let mut denials = self.session_denials.write().unwrap();
                denials.push(SessionDenial {
                    guard_name: request.guard_name.clone(),
                    action: request.action.clone(),
                    resource_pattern: request.resource.clone(),
                });
            }
            _ => {}
        }
    }

    fn is_session_granted(&self, guard_name: &str, action: &str, resource: &str) -> bool {
        let grants = self.session_grants.read().unwrap();
        grants.iter().any(|g| {
            g.guard_name == guard_name
                && g.action == action
                && Self::matches_pattern(resource, &g.resource_pattern)
        })
    }

    fn is_session_denied(&self, guard_name: &str, action: &str, resource: &str) -> bool {
        let denials = self.session_denials.read().unwrap();
        denials.iter().any(|d| {
            d.guard_name == guard_name
                && d.action == action
                && Self::matches_pattern(resource, &d.resource_pattern)
        })
    }

    fn matches_pattern(resource: &str, pattern: &str) -> bool {
        // Simple glob matching
        if pattern == "*" || pattern == "/**" {
            return true;
        }
        if pattern.starts_with("**/") {
            let suffix = &pattern[3..];
            return resource.ends_with(suffix) || resource.contains(&format!("/{}", suffix));
        }
        if pattern.ends_with("*") {
            let prefix = &pattern[..pattern.len() - 1];
            return resource.starts_with(prefix);
        }
        resource == pattern
    }
}

/// Result of a guard check
pub enum GuardResult {
    Allow,
    Warn(GuardViolation),
    Deny(GuardViolation),
    Escalate(PermissionRequest),
}

impl Default for GuardSystem {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_guard_system_default_rules() {
        let guard = GuardSystem::new();
        assert!(!guard.rules.is_empty());
    }

    #[test]
    fn test_session_grants() {
        let guard = GuardSystem::new();

        // Initially should escalate
        let result = guard.check("network_access", "connect", "https://api.example.com");
        assert!(matches!(result, GuardResult::Escalate(_)));

        // Record a grant
        if let GuardResult::Escalate(request) = result {
            guard.record_response(
                &PermissionResponse {
                    request_id: request.id.clone(),
                    decision: PermissionDecision::GrantSession,
                    timestamp: chrono::Utc::now().to_rfc3339(),
                },
                &request,
            );
        }

        // Now should allow
        let result = guard.check("network_access", "connect", "https://api.example.com");
        assert!(matches!(result, GuardResult::Allow));
    }
}

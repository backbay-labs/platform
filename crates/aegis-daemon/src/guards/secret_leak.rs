//! Secret Leak Guard
//!
//! Detects potential secrets (API keys, tokens, passwords) in outputs and patches.

use async_trait::async_trait;
use regex::Regex;
use tracing::debug;

use super::{Guard, GuardResult, ExecutionEvent, EventType, EventData};
use crate::config::PolicyConfig;
use crate::error::Severity;

/// Guard that detects secrets in outputs
pub struct SecretLeakGuard {
    patterns: Vec<SecretPattern>,
}

struct SecretPattern {
    name: &'static str,
    regex: Regex,
    severity: Severity,
}

impl SecretLeakGuard {
    pub fn new() -> Self {
        let patterns = vec![
            SecretPattern {
                name: "AWS Access Key",
                regex: Regex::new(r"AKIA[0-9A-Z]{16}").unwrap(),
                severity: Severity::Critical,
            },
            SecretPattern {
                name: "AWS Secret Key",
                regex: Regex::new(r#"(?i)aws.{0,20}secret.{0,20}['"][0-9a-zA-Z/+]{40}['"]"#).unwrap(),
                severity: Severity::Critical,
            },
            SecretPattern {
                name: "GitHub Token",
                regex: Regex::new(r"gh[ps]_[a-zA-Z0-9]{36}").unwrap(),
                severity: Severity::Critical,
            },
            SecretPattern {
                name: "GitHub Personal Access Token",
                regex: Regex::new(r"github_pat_[a-zA-Z0-9]{22}_[a-zA-Z0-9]{59}").unwrap(),
                severity: Severity::Critical,
            },
            SecretPattern {
                name: "OpenAI API Key",
                regex: Regex::new(r"sk-[a-zA-Z0-9]{48}").unwrap(),
                severity: Severity::High,
            },
            SecretPattern {
                name: "Anthropic API Key",
                regex: Regex::new(r"sk-ant-[a-zA-Z0-9-]{93}").unwrap(),
                severity: Severity::High,
            },
            SecretPattern {
                name: "Slack Token",
                regex: Regex::new(r"xox[baprs]-[0-9]{10,13}-[0-9]{10,13}[a-zA-Z0-9-]*").unwrap(),
                severity: Severity::High,
            },
            SecretPattern {
                name: "Private Key",
                regex: Regex::new(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----").unwrap(),
                severity: Severity::Critical,
            },
            SecretPattern {
                name: "Generic API Key",
                regex: Regex::new(r#"(?i)(?:api[_-]?key|apikey|secret[_-]?key)\s*[:=]\s*['"][a-zA-Z0-9]{20,}['"]"#).unwrap(),
                severity: Severity::Medium,
            },
            SecretPattern {
                name: "Bearer Token",
                regex: Regex::new(r"(?i)bearer\s+[a-zA-Z0-9_.~+/=-]{20,}").unwrap(),
                severity: Severity::High,
            },
            SecretPattern {
                name: "Database URL with Password",
                regex: Regex::new(r"(?i)(?:postgres|mysql|mongodb)://[^:]+:[^@]+@").unwrap(),
                severity: Severity::Critical,
            },
            SecretPattern {
                name: "Solana Private Key",
                regex: Regex::new(r"\[(?:\s*\d{1,3}\s*,){63}\s*\d{1,3}\s*\]").unwrap(),
                severity: Severity::Critical,
            },
        ];

        Self { patterns }
    }

    fn scan_content(&self, content: &str) -> Option<(String, Severity)> {
        for pattern in &self.patterns {
            if pattern.regex.is_match(content) {
                debug!("Detected potential secret: {}", pattern.name);
                return Some((pattern.name.to_string(), pattern.severity));
            }
        }
        None
    }
}

impl Default for SecretLeakGuard {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Guard for SecretLeakGuard {
    fn name(&self) -> &str {
        "secret_leak"
    }

    async fn check(&self, event: &ExecutionEvent, _policy: &PolicyConfig) -> GuardResult {
        let content_to_scan = match (&event.event_type, &event.data) {
            (EventType::PatchApply, EventData::Patch(data)) => {
                Some(&data.patch_content)
            }
            // Could also scan file write contents if available
            _ => None,
        };

        if let Some(content) = content_to_scan {
            if let Some((secret_type, severity)) = self.scan_content(content) {
                return GuardResult::Deny {
                    reason: format!("Potential {} detected in content", secret_type),
                    severity,
                };
            }
        }

        GuardResult::Allow
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use crate::guards::PatchEventData;

    fn make_patch_event(content: &str) -> ExecutionEvent {
        ExecutionEvent {
            event_id: "test-event".to_string(),
            event_type: EventType::PatchApply,
            timestamp: Utc::now(),
            run_id: None,
            data: EventData::Patch(PatchEventData {
                file_path: "/test/file.py".to_string(),
                patch_content: content.to_string(),
                patch_hash: None,
            }),
        }
    }

    #[tokio::test]
    async fn test_allows_clean_content() {
        let guard = SecretLeakGuard::new();
        let policy = PolicyConfig::default();

        let event = make_patch_event("def hello():\n    print('Hello, world!')");
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }

    #[tokio::test]
    async fn test_detects_aws_key() {
        let guard = SecretLeakGuard::new();
        let policy = PolicyConfig::default();

        let event = make_patch_event("AWS_ACCESS_KEY = 'AKIAIOSFODNN7EXAMPLE'");
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_detects_github_token() {
        let guard = SecretLeakGuard::new();
        let policy = PolicyConfig::default();

        let event = make_patch_event("token = 'ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'");
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_detects_private_key() {
        let guard = SecretLeakGuard::new();
        let policy = PolicyConfig::default();

        let event = make_patch_event("-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----");
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_detects_openai_key() {
        let guard = SecretLeakGuard::new();
        let policy = PolicyConfig::default();

        let event = make_patch_event("OPENAI_API_KEY = 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx'");
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_detects_database_url() {
        let guard = SecretLeakGuard::new();
        let policy = PolicyConfig::default();

        let event = make_patch_event("DATABASE_URL = 'postgres://user:password123@localhost/db'");
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }
}

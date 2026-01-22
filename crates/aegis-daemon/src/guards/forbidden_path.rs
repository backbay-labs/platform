//! Forbidden Path Guard
//!
//! Blocks access to sensitive filesystem paths like /etc/shadow, ~/.ssh, etc.

use async_trait::async_trait;
use globset::{Glob, GlobSet, GlobSetBuilder};
use tracing::debug;

use super::{Guard, GuardResult, ExecutionEvent, EventType, EventData};
use crate::config::PolicyConfig;
use crate::error::Severity;

/// Guard that blocks access to forbidden filesystem paths
pub struct ForbiddenPathGuard {
    /// Precompiled glob patterns for common sensitive paths
    sensitive_globs: GlobSet,
}

impl ForbiddenPathGuard {
    pub fn new() -> Self {
        let mut builder = GlobSetBuilder::new();
        
        // Add common sensitive path patterns
        let patterns = [
            "**/etc/shadow",
            "**/etc/passwd",
            "**/etc/sudoers",
            "**/etc/sudoers.d/**",
            "**/.ssh/**",
            "**/id_rsa",
            "**/id_ed25519",
            "**/.gnupg/**",
            "**/private/**",
            "**/.aws/credentials",
            "**/.azure/**",
            "**/.kube/config",
        ];

        for pattern in patterns {
            if let Ok(glob) = Glob::new(pattern) {
                builder.add(glob);
            }
        }

        Self {
            sensitive_globs: builder.build().unwrap_or_else(|_| GlobSet::empty()),
        }
    }

    fn check_path_string(&self, path: &str, policy: &PolicyConfig) -> GuardResult {
        for forbidden in &policy.forbidden_paths {
            if path.contains(forbidden) || path.starts_with(forbidden) {
                debug!("Path {} matches forbidden pattern {}", path, forbidden);
                return GuardResult::Deny {
                    reason: format!("Path '{}' is forbidden by policy", path),
                    severity: Severity::High,
                };
            }
        }

        if self.sensitive_globs.is_match(path) {
            return GuardResult::Deny {
                reason: format!("Path '{}' matches sensitive file pattern", path),
                severity: Severity::Critical,
            };
        }

        GuardResult::Allow
    }

    async fn check_path(&self, path: &str, policy: &PolicyConfig) -> GuardResult {
        // Always check the original path string first.
        let direct = self.check_path_string(path, policy);
        if direct.is_denied() {
            return direct;
        }

        // Best-effort symlink/path traversal defense: canonicalize and re-check.
        //
        // If the path doesn't exist (common for patch paths), fall back to string checks only.
        match tokio::fs::canonicalize(path).await {
            Ok(real) => {
                let real = real.to_string_lossy().to_string();
                let resolved = self.check_path_string(&real, policy);
                if resolved.is_denied() {
                    return GuardResult::Deny {
                        reason: format!(
                            "Path '{}' resolves to forbidden target '{}'",
                            path, real
                        ),
                        severity: Severity::Critical,
                    };
                }
            }
            Err(_) => {}
        }

        GuardResult::Allow
    }
}

impl Default for ForbiddenPathGuard {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Guard for ForbiddenPathGuard {
    fn name(&self) -> &str {
        "forbidden_path"
    }

    async fn check(&self, event: &ExecutionEvent, policy: &PolicyConfig) -> GuardResult {
        match (&event.event_type, &event.data) {
            (EventType::FileRead | EventType::FileWrite, EventData::File(data)) => {
                self.check_path(&data.path, policy).await
            }
            (EventType::PatchApply, EventData::Patch(data)) => {
                self.check_path(&data.file_path, policy).await
            }
            _ => GuardResult::Allow,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use crate::guards::FileEventData;

    fn make_file_event(path: &str, write: bool) -> ExecutionEvent {
        ExecutionEvent {
            event_id: "test-event".to_string(),
            event_type: if write { EventType::FileWrite } else { EventType::FileRead },
            timestamp: Utc::now(),
            run_id: None,
            data: EventData::File(FileEventData {
                path: path.to_string(),
                content_hash: None,
            }),
        }
    }

    #[tokio::test]
    async fn test_allows_normal_paths() {
        let guard = ForbiddenPathGuard::new();
        let policy = PolicyConfig::default();

        let event = make_file_event("/home/user/code/main.rs", false);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }

    #[tokio::test]
    async fn test_blocks_etc_shadow() {
        let guard = ForbiddenPathGuard::new();
        let policy = PolicyConfig::default();

        let event = make_file_event("/etc/shadow", false);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_blocks_ssh_keys() {
        let guard = ForbiddenPathGuard::new();
        let policy = PolicyConfig::default();

        let event = make_file_event("/home/user/.ssh/id_rsa", false);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_blocks_custom_forbidden_path() {
        let guard = ForbiddenPathGuard::new();
        let mut policy = PolicyConfig::default();
        policy.forbidden_paths.push("/secret/data".to_string());

        let event = make_file_event("/secret/data/file.txt", false);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }
}

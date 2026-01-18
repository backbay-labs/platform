//! Filesystem Inline Reference Monitor
//!
//! Monitors filesystem operations and enforces path-based access control.

use async_trait::async_trait;
use tracing::debug;

use crate::config::{expand_path, Policy};

use super::{EventType, HostCall, Monitor, PolicyDecision};

/// Filesystem access monitor
pub struct FilesystemMonitor {
    name: String,
}

impl FilesystemMonitor {
    /// Create a new filesystem monitor
    pub fn new() -> Self {
        Self {
            name: "filesystem".to_string(),
        }
    }

    /// Check if a path is forbidden
    fn is_forbidden(&self, path: &str, policy: &Policy) -> Option<String> {
        let normalized = self.normalize_path(path);

        for forbidden in &policy.filesystem.forbidden_paths {
            let expanded = expand_path(forbidden);
            if normalized.starts_with(&expanded) || normalized.contains(&expanded) {
                return Some(forbidden.clone());
            }
        }

        None
    }

    /// Check if a write path is allowed
    fn is_write_allowed(&self, path: &str, policy: &Policy) -> bool {
        let normalized = self.normalize_path(path);

        // Check if within allowed write roots
        for allowed in &policy.filesystem.allowed_roots {
            let expanded = expand_path(allowed);
            if normalized.starts_with(&expanded) {
                return true;
            }
        }

        false
    }

    /// Normalize a path for comparison
    fn normalize_path(&self, path: &str) -> String {
        // Expand tilde
        let expanded = expand_path(path);

        // Remove trailing slashes
        let trimmed = expanded.trim_end_matches('/');

        // Resolve .. and . (simple implementation)
        let mut parts: Vec<&str> = Vec::new();
        for part in trimmed.split('/') {
            match part {
                "" | "." => {}
                ".." => {
                    parts.pop();
                }
                other => {
                    parts.push(other);
                }
            }
        }

        if trimmed.starts_with('/') {
            format!("/{}", parts.join("/"))
        } else {
            parts.join("/")
        }
    }

    /// Extract path from host call arguments
    fn extract_path(&self, call: &HostCall) -> Option<String> {
        // Look for path in various argument positions
        for arg in &call.args {
            if let Some(s) = arg.as_str() {
                if s.starts_with('/') || s.starts_with("~/") || s.starts_with("./") {
                    return Some(s.to_string());
                }
            }
        }

        // Check for named path argument
        if let Some(first) = call.args.first() {
            if let Some(obj) = first.as_object() {
                if let Some(path) = obj.get("path") {
                    return path.as_str().map(|s| s.to_string());
                }
            }
        }

        None
    }
}

impl Default for FilesystemMonitor {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Monitor for FilesystemMonitor {
    fn name(&self) -> &str {
        &self.name
    }

    fn handles(&self, event_type: &EventType) -> bool {
        matches!(event_type, EventType::FsRead | EventType::FsWrite | EventType::ArtifactEmit)
    }

    async fn evaluate(&self, call: &HostCall, policy: &Policy) -> PolicyDecision {
        let path = match self.extract_path(call) {
            Some(p) => p,
            None => {
                debug!("FilesystemMonitor: no path found in call {:?}", call.function);
                return PolicyDecision::Allow;
            }
        };

        debug!("FilesystemMonitor checking path: {}", path);

        // Check forbidden paths
        if let Some(pattern) = self.is_forbidden(&path, policy) {
            return PolicyDecision::Deny {
                reason: format!("Path {} matches forbidden pattern: {}", path, pattern),
                guard: self.name.clone(),
            };
        }

        // For write operations, check if path is in allowed roots
        let is_write = call.function.contains("write")
            || call.function.contains("create")
            || call.function.contains("unlink")
            || call.function.contains("mkdir")
            || call.function.contains("rename");

        if is_write && !self.is_write_allowed(&path, policy) {
            return PolicyDecision::Deny {
                reason: format!("Write to {} not in allowed roots", path),
                guard: self.name.clone(),
            };
        }

        PolicyDecision::Allow
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_path() {
        let monitor = FilesystemMonitor::new();

        assert_eq!(monitor.normalize_path("/foo/bar"), "/foo/bar");
        assert_eq!(monitor.normalize_path("/foo/bar/"), "/foo/bar");
        assert_eq!(monitor.normalize_path("/foo/../bar"), "/bar");
        assert_eq!(monitor.normalize_path("/foo/./bar"), "/foo/bar");
    }

    #[tokio::test]
    async fn test_forbidden_path() {
        let monitor = FilesystemMonitor::new();
        let policy = Policy::default();

        let call = HostCall {
            function: "fd_read".to_string(),
            args: vec![serde_json::json!("/etc/shadow")],
            metadata: Default::default(),
        };

        let decision = monitor.evaluate(&call, &policy).await;
        assert!(matches!(decision, PolicyDecision::Deny { .. }));
    }

    #[tokio::test]
    async fn test_allowed_read() {
        let monitor = FilesystemMonitor::new();
        let policy = Policy::default();

        let call = HostCall {
            function: "fd_read".to_string(),
            args: vec![serde_json::json!("/workspace/foo.txt")],
            metadata: Default::default(),
        };

        let decision = monitor.evaluate(&call, &policy).await;
        assert!(matches!(decision, PolicyDecision::Allow));
    }

    #[tokio::test]
    async fn test_write_outside_allowed_roots() {
        let monitor = FilesystemMonitor::new();
        let policy = Policy::default();

        let call = HostCall {
            function: "fd_write".to_string(),
            args: vec![serde_json::json!("/etc/passwd")],
            metadata: Default::default(),
        };

        let decision = monitor.evaluate(&call, &policy).await;
        assert!(matches!(decision, PolicyDecision::Deny { .. }));
    }

    #[tokio::test]
    async fn test_write_in_allowed_roots() {
        let monitor = FilesystemMonitor::new();
        let policy = Policy::default();

        let call = HostCall {
            function: "fd_write".to_string(),
            args: vec![serde_json::json!("/workspace/output.txt")],
            metadata: Default::default(),
        };

        let decision = monitor.evaluate(&call, &policy).await;
        assert!(matches!(decision, PolicyDecision::Allow));
    }
}

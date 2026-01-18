//! Network Inline Reference Monitor
//!
//! Monitors network operations and enforces egress control.

use async_trait::async_trait;
use tracing::debug;

use crate::config::{EgressMode, Policy};

use super::{EventType, HostCall, Monitor, PolicyDecision};

/// Network access monitor
pub struct NetworkMonitor {
    name: String,
}

impl NetworkMonitor {
    /// Create a new network monitor
    pub fn new() -> Self {
        Self {
            name: "network".to_string(),
        }
    }

    /// Extract host from call arguments
    fn extract_host(&self, call: &HostCall) -> Option<String> {
        for arg in &call.args {
            // Check string arguments
            if let Some(s) = arg.as_str() {
                // URL pattern
                if s.starts_with("http://") || s.starts_with("https://") {
                    return self.extract_host_from_url(s);
                }
                // Plain hostname pattern
                if s.contains('.') && !s.contains('/') {
                    return Some(s.to_string());
                }
            }

            // Check object with host field
            if let Some(obj) = arg.as_object() {
                if let Some(host) = obj.get("host").and_then(|h| h.as_str()) {
                    return Some(host.to_string());
                }
                if let Some(url) = obj.get("url").and_then(|u| u.as_str()) {
                    return self.extract_host_from_url(url);
                }
            }
        }

        None
    }

    /// Extract port from call arguments
    #[allow(dead_code)]
    fn extract_port(&self, call: &HostCall) -> Option<u16> {
        for arg in &call.args {
            // Check numeric arguments
            if let Some(n) = arg.as_u64() {
                if n > 0 && n <= 65535 {
                    return Some(n as u16);
                }
            }

            // Check object with port field
            if let Some(obj) = arg.as_object() {
                if let Some(port) = obj.get("port").and_then(|p| p.as_u64()) {
                    if port > 0 && port <= 65535 {
                        return Some(port as u16);
                    }
                }
            }
        }

        // Default ports for known schemes
        for arg in &call.args {
            if let Some(s) = arg.as_str() {
                if s.starts_with("https://") {
                    return Some(443);
                }
                if s.starts_with("http://") {
                    return Some(80);
                }
            }
        }

        None
    }

    /// Extract host from URL
    fn extract_host_from_url(&self, url: &str) -> Option<String> {
        // Simple URL parsing
        let without_scheme = url
            .strip_prefix("https://")
            .or_else(|| url.strip_prefix("http://"))
            .unwrap_or(url);

        let host_part = without_scheme.split('/').next()?;
        let host = host_part.split(':').next()?;

        Some(host.to_string())
    }

    /// Check if a host matches a pattern
    fn matches_pattern(&self, host: &str, pattern: &str) -> bool {
        // Check for IP-style patterns first (patterns with multiple wildcards or numeric parts)
        if pattern.contains('*') && self.is_ip_pattern(pattern) {
            // IP range pattern like "10.*", "192.168.*", or "192.168.*.*"
            let parts: Vec<&str> = pattern.split('.').collect();
            let host_parts: Vec<&str> = host.split('.').collect();

            if parts.len() != host_parts.len() {
                return false;
            }

            return parts.iter().zip(host_parts.iter()).all(|(p, h)| {
                *p == "*" || *p == *h
            });
        }

        if pattern.starts_with("*.") {
            // Wildcard subdomain match (e.g., *.github.com)
            let suffix = &pattern[2..];
            host.ends_with(suffix) || host == &pattern[2..]
        } else if pattern.ends_with(".*") {
            // Wildcard TLD match (rare, e.g., example.*)
            let prefix = &pattern[..pattern.len() - 2];
            host.starts_with(prefix)
        } else {
            // Exact match
            host == pattern
        }
    }

    /// Check if a pattern looks like an IP address pattern
    fn is_ip_pattern(&self, pattern: &str) -> bool {
        let parts: Vec<&str> = pattern.split('.').collect();
        // IP patterns have 2-4 parts and all non-wildcard parts are numeric
        parts.len() >= 2 && parts.len() <= 4 &&
            parts.iter().all(|p| *p == "*" || p.parse::<u8>().is_ok())
    }

    /// Check if host is allowed by policy
    fn is_host_allowed(&self, host: &str, policy: &Policy) -> PolicyDecision {
        let egress = &policy.egress;

        // Check denied list first (takes precedence)
        for denied in &egress.denied_domains {
            if self.matches_pattern(host, denied) {
                return PolicyDecision::Deny {
                    reason: format!("Host {} matches denied pattern: {}", host, denied),
                    guard: self.name.clone(),
                };
            }
        }

        // Apply egress mode
        match egress.mode {
            EgressMode::DenyAll => {
                PolicyDecision::Deny {
                    reason: format!("All network egress denied (host: {})", host),
                    guard: self.name.clone(),
                }
            }
            EgressMode::Open => {
                PolicyDecision::Allow
            }
            EgressMode::Allowlist => {
                // Check if host is in allowlist
                for allowed in &egress.allowed_domains {
                    if self.matches_pattern(host, allowed) {
                        return PolicyDecision::Allow;
                    }
                }

                PolicyDecision::Deny {
                    reason: format!("Host {} not in allowlist", host),
                    guard: self.name.clone(),
                }
            }
        }
    }
}

impl Default for NetworkMonitor {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Monitor for NetworkMonitor {
    fn name(&self) -> &str {
        &self.name
    }

    fn handles(&self, event_type: &EventType) -> bool {
        matches!(event_type, EventType::NetConnect | EventType::DnsResolve)
    }

    async fn evaluate(&self, call: &HostCall, policy: &Policy) -> PolicyDecision {
        let host = match self.extract_host(call) {
            Some(h) => h,
            None => {
                debug!("NetworkMonitor: no host found in call {:?}", call.function);
                // If we can't determine the host, deny by default in allowlist mode
                if policy.egress.mode == EgressMode::Allowlist {
                    return PolicyDecision::Deny {
                        reason: "Cannot determine target host for network call".to_string(),
                        guard: self.name.clone(),
                    };
                }
                return PolicyDecision::Allow;
            }
        };

        debug!("NetworkMonitor checking host: {}", host);

        self.is_host_allowed(&host, policy)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_extract_host_from_url() {
        let monitor = NetworkMonitor::new();

        assert_eq!(
            monitor.extract_host_from_url("https://api.github.com/users"),
            Some("api.github.com".to_string())
        );
        assert_eq!(
            monitor.extract_host_from_url("http://localhost:8080/api"),
            Some("localhost".to_string())
        );
    }

    #[test]
    fn test_pattern_matching() {
        let monitor = NetworkMonitor::new();

        // Exact match
        assert!(monitor.matches_pattern("api.github.com", "api.github.com"));
        assert!(!monitor.matches_pattern("evil.github.com", "api.github.com"));

        // Wildcard subdomain
        assert!(monitor.matches_pattern("api.github.com", "*.github.com"));
        assert!(monitor.matches_pattern("github.com", "*.github.com"));
        assert!(!monitor.matches_pattern("github.com.evil.com", "*.github.com"));

        // IP range pattern
        assert!(monitor.matches_pattern("192.168.1.1", "192.168.*.*"));
        assert!(monitor.matches_pattern("10.0.0.1", "10.*.*.*"));
        assert!(!monitor.matches_pattern("11.0.0.1", "10.*.*.*"));
    }

    #[tokio::test]
    async fn test_allowed_domain() {
        let monitor = NetworkMonitor::new();
        let policy = Policy::default();

        let call = HostCall {
            function: "sock_connect".to_string(),
            args: vec![serde_json::json!("https://api.github.com/users")],
            metadata: Default::default(),
        };

        let decision = monitor.evaluate(&call, &policy).await;
        assert!(matches!(decision, PolicyDecision::Allow));
    }

    #[tokio::test]
    async fn test_denied_domain() {
        let monitor = NetworkMonitor::new();
        let policy = Policy::default();

        let call = HostCall {
            function: "sock_connect".to_string(),
            args: vec![serde_json::json!("https://evil.onion/malware")],
            metadata: Default::default(),
        };

        let decision = monitor.evaluate(&call, &policy).await;
        assert!(matches!(decision, PolicyDecision::Deny { .. }));
    }

    #[tokio::test]
    async fn test_unknown_domain_in_allowlist_mode() {
        let monitor = NetworkMonitor::new();
        let policy = Policy::default(); // Allowlist mode by default

        let call = HostCall {
            function: "sock_connect".to_string(),
            args: vec![serde_json::json!("https://unknown-site.com/api")],
            metadata: Default::default(),
        };

        let decision = monitor.evaluate(&call, &policy).await;
        assert!(matches!(decision, PolicyDecision::Deny { .. }));
    }

    #[tokio::test]
    async fn test_localhost_denied() {
        let monitor = NetworkMonitor::new();
        let policy = Policy::default();

        let call = HostCall {
            function: "sock_connect".to_string(),
            args: vec![serde_json::json!("http://localhost:8080/api")],
            metadata: Default::default(),
        };

        let decision = monitor.evaluate(&call, &policy).await;
        assert!(matches!(decision, PolicyDecision::Deny { .. }));
    }
}

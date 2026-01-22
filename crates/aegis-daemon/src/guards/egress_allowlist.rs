//! Egress Allowlist Guard
//!
//! Controls outbound network connections based on domain allowlist and CIDR ranges.

use async_trait::async_trait;
use ipnet::IpNet;
use std::net::IpAddr;
use std::str::FromStr;
use tracing::debug;

use super::{Guard, GuardResult, ExecutionEvent, EventType, EventData};
use crate::config::PolicyConfig;
use crate::error::Severity;
use crate::policy::EgressMode;

/// Guard that enforces network egress policies
pub struct EgressAllowlistGuard;

impl EgressAllowlistGuard {
    pub fn new() -> Self {
        Self
    }

    fn check_domain(&self, domain: &str, policy: &PolicyConfig) -> GuardResult {
        // Deny list always takes precedence
        for deny in &policy.deny_domains {
            if domain == deny || domain.ends_with(&format!(".{}", deny)) {
                debug!("Domain {} is on deny list", domain);
                return GuardResult::Deny {
                    reason: format!("Domain '{}' is explicitly blocked", domain),
                    severity: Severity::High,
                };
            }
        }

        match policy.egress_mode {
            EgressMode::Open => GuardResult::Allow,
            EgressMode::DenyAll => GuardResult::Deny {
                reason: "All network egress is blocked".to_string(),
                severity: Severity::Medium,
            },
            EgressMode::Allowlist => {
                // Check if domain matches allowlist
                for allowed in &policy.allowed_domains {
                    if domain == allowed || domain.ends_with(&format!(".{}", allowed)) {
                        debug!("Domain {} matches allowlist entry {}", domain, allowed);
                        return GuardResult::Allow;
                    }
                }
                
                GuardResult::Deny {
                    reason: format!("Domain '{}' is not on the allowlist", domain),
                    severity: Severity::Medium,
                }
            }
        }
    }

    fn check_ip(&self, ip_str: &str, policy: &PolicyConfig) -> GuardResult {
        let ip: IpAddr = match IpAddr::from_str(ip_str) {
            Ok(ip) => ip,
            Err(_) => {
                // Not a valid IP, treat as domain
                return self.check_domain(ip_str, policy);
            }
        };

        match policy.egress_mode {
            EgressMode::Open => GuardResult::Allow,
            EgressMode::DenyAll => GuardResult::Deny {
                reason: "All network egress is blocked".to_string(),
                severity: Severity::Medium,
            },
            EgressMode::Allowlist => {
                // Check against allowed CIDRs
                for cidr_str in &policy.allowed_ip_cidrs {
                    if let Ok(cidr) = IpNet::from_str(cidr_str) {
                        if cidr.contains(&ip) {
                            debug!("IP {} matches allowed CIDR {}", ip, cidr);
                            return GuardResult::Allow;
                        }
                    }
                }

                // Allow localhost
                if ip.is_loopback() {
                    return GuardResult::Allow;
                }

                GuardResult::Deny {
                    reason: format!("IP '{}' is not in any allowed CIDR range", ip),
                    severity: Severity::Medium,
                }
            }
        }
    }
}

impl Default for EgressAllowlistGuard {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl Guard for EgressAllowlistGuard {
    fn name(&self) -> &str {
        "egress_allowlist"
    }

    async fn check(&self, event: &ExecutionEvent, policy: &PolicyConfig) -> GuardResult {
        match (&event.event_type, &event.data) {
            (EventType::NetworkEgress, EventData::Network(data)) => {
                // First try as IP, then as domain
                let result = self.check_ip(&data.host, policy);
                if matches!(result, GuardResult::Deny { .. }) && data.host.parse::<IpAddr>().is_err() {
                    // It's a hostname, check as domain
                    self.check_domain(&data.host, policy)
                } else {
                    result
                }
            }
            _ => GuardResult::Allow,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use chrono::Utc;
    use crate::guards::NetworkEventData;

	    fn make_network_event(host: &str, port: u16) -> ExecutionEvent {
	        ExecutionEvent {
	            event_id: "test-event".to_string(),
	            event_type: EventType::NetworkEgress,
	            timestamp: Utc::now(),
	            run_id: None,
	            data: EventData::Network(NetworkEventData {
	                host: host.to_string(),
	                port,
	                protocol: Some("https".to_string()),
	                ..Default::default()
	            }),
	        }
	    }

    #[tokio::test]
    async fn test_allows_allowlisted_domain() {
        let guard = EgressAllowlistGuard::new();
        let policy = PolicyConfig::default();

        let event = make_network_event("api.openai.com", 443);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }

    #[tokio::test]
    async fn test_allows_subdomain_of_allowlisted() {
        let guard = EgressAllowlistGuard::new();
        let policy = PolicyConfig::default();

        let event = make_network_event("raw.github.com", 443);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }

    #[tokio::test]
    async fn test_blocks_unknown_domain() {
        let guard = EgressAllowlistGuard::new();
        let policy = PolicyConfig::default();

        let event = make_network_event("malicious.com", 443);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_deny_list_takes_precedence() {
        let guard = EgressAllowlistGuard::new();
        let mut policy = PolicyConfig::default();
        policy.allowed_domains.push("example.com".to_string());
        policy.deny_domains.push("example.com".to_string());

        let event = make_network_event("example.com", 443);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_denied());
    }

    #[tokio::test]
    async fn test_allows_localhost() {
        let guard = EgressAllowlistGuard::new();
        let policy = PolicyConfig::default();

        let event = make_network_event("127.0.0.1", 8080);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }

    #[tokio::test]
    async fn test_allows_cidr_range() {
        let guard = EgressAllowlistGuard::new();
        let mut policy = PolicyConfig::default();
        policy.allowed_ip_cidrs.push("10.0.0.0/8".to_string());

        let event = make_network_event("10.1.2.3", 443);
        let result = guard.check(&event, &policy).await;
        assert!(result.is_allowed());
    }
}

//! Shared logging types for connection tracking.
//!
//! Provides structured types for recording proxy connection events,
//! used for auditing and debugging egress filtering.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

/// Network protocol for a connection.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Protocol {
    /// DNS query (UDP port 53)
    Dns,
    /// HTTP connection (TCP port 80)
    Http,
    /// HTTPS/TLS connection (TCP port 443)
    Https,
    /// Other protocol or unknown
    Other,
}

impl Protocol {
    /// Infer protocol from port number.
    ///
    /// # Example
    ///
    /// ```
    /// use aegis_proxy_core::log::Protocol;
    ///
    /// assert_eq!(Protocol::from_port(53), Protocol::Dns);
    /// assert_eq!(Protocol::from_port(80), Protocol::Http);
    /// assert_eq!(Protocol::from_port(443), Protocol::Https);
    /// assert_eq!(Protocol::from_port(22), Protocol::Other);
    /// ```
    pub fn from_port(port: u16) -> Self {
        match port {
            53 => Self::Dns,
            80 => Self::Http,
            443 => Self::Https,
            _ => Self::Other,
        }
    }
}

impl std::fmt::Display for Protocol {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Protocol::Dns => write!(f, "DNS"),
            Protocol::Http => write!(f, "HTTP"),
            Protocol::Https => write!(f, "HTTPS"),
            Protocol::Other => write!(f, "OTHER"),
        }
    }
}

/// Action taken on a connection.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Action {
    /// Connection was allowed to proceed
    Allowed,
    /// Connection was blocked by policy
    Blocked,
    /// Connection was logged but not blocked (audit mode)
    Logged,
}

impl std::fmt::Display for Action {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Action::Allowed => write!(f, "ALLOWED"),
            Action::Blocked => write!(f, "BLOCKED"),
            Action::Logged => write!(f, "LOGGED"),
        }
    }
}

/// A log entry for a connection event.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConnectionLogEntry {
    /// When the connection was observed
    pub timestamp: DateTime<Utc>,
    /// Destination hostname or IP
    pub destination: String,
    /// Destination port
    pub port: u16,
    /// Protocol detected
    pub protocol: Protocol,
    /// Action taken
    pub action: Action,
    /// Human-readable reason for the action
    pub reason: String,
    /// Optional source identifier (IP, run ID, etc.)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub source: Option<String>,
    /// Optional run ID for attribution
    #[serde(skip_serializing_if = "Option::is_none")]
    pub run_id: Option<String>,
}

impl ConnectionLogEntry {
    /// Create a new log entry for a blocked connection.
    ///
    /// # Example
    ///
    /// ```
    /// use aegis_proxy_core::log::{ConnectionLogEntry, Protocol};
    ///
    /// let entry = ConnectionLogEntry::blocked(
    ///     "evil.com",
    ///     443,
    ///     Protocol::Https,
    ///     "Domain not in allowlist",
    /// );
    ///
    /// assert_eq!(entry.destination, "evil.com");
    /// assert_eq!(entry.action, aegis_proxy_core::log::Action::Blocked);
    /// ```
    pub fn blocked(destination: &str, port: u16, protocol: Protocol, reason: &str) -> Self {
        Self {
            timestamp: Utc::now(),
            destination: destination.to_string(),
            port,
            protocol,
            action: Action::Blocked,
            reason: reason.to_string(),
            source: None,
            run_id: None,
        }
    }

    /// Create a new log entry for an allowed connection.
    pub fn allowed(destination: &str, port: u16, protocol: Protocol) -> Self {
        Self {
            timestamp: Utc::now(),
            destination: destination.to_string(),
            port,
            protocol,
            action: Action::Allowed,
            reason: "Matched allowlist".to_string(),
            source: None,
            run_id: None,
        }
    }

    /// Create a new log entry for a logged (audit mode) connection.
    pub fn logged(destination: &str, port: u16, protocol: Protocol) -> Self {
        Self {
            timestamp: Utc::now(),
            destination: destination.to_string(),
            port,
            protocol,
            action: Action::Logged,
            reason: "Audit mode".to_string(),
            source: None,
            run_id: None,
        }
    }

    /// Set the source identifier.
    pub fn with_source(mut self, source: &str) -> Self {
        self.source = Some(source.to_string());
        self
    }

    /// Set the run ID for attribution.
    pub fn with_run_id(mut self, run_id: &str) -> Self {
        self.run_id = Some(run_id.to_string());
        self
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_protocol_from_port() {
        assert_eq!(Protocol::from_port(53), Protocol::Dns);
        assert_eq!(Protocol::from_port(80), Protocol::Http);
        assert_eq!(Protocol::from_port(443), Protocol::Https);
        assert_eq!(Protocol::from_port(22), Protocol::Other);
        assert_eq!(Protocol::from_port(8080), Protocol::Other);
    }

    #[test]
    fn test_protocol_display() {
        assert_eq!(format!("{}", Protocol::Dns), "DNS");
        assert_eq!(format!("{}", Protocol::Http), "HTTP");
        assert_eq!(format!("{}", Protocol::Https), "HTTPS");
        assert_eq!(format!("{}", Protocol::Other), "OTHER");
    }

    #[test]
    fn test_action_display() {
        assert_eq!(format!("{}", Action::Allowed), "ALLOWED");
        assert_eq!(format!("{}", Action::Blocked), "BLOCKED");
        assert_eq!(format!("{}", Action::Logged), "LOGGED");
    }

    #[test]
    fn test_connection_log_entry_blocked() {
        let entry = ConnectionLogEntry::blocked("evil.com", 443, Protocol::Https, "Blocked by policy");

        assert_eq!(entry.destination, "evil.com");
        assert_eq!(entry.port, 443);
        assert_eq!(entry.protocol, Protocol::Https);
        assert_eq!(entry.action, Action::Blocked);
        assert_eq!(entry.reason, "Blocked by policy");
        assert!(entry.source.is_none());
        assert!(entry.run_id.is_none());
    }

    #[test]
    fn test_connection_log_entry_allowed() {
        let entry = ConnectionLogEntry::allowed("github.com", 443, Protocol::Https);

        assert_eq!(entry.destination, "github.com");
        assert_eq!(entry.action, Action::Allowed);
    }

    #[test]
    fn test_connection_log_entry_logged() {
        let entry = ConnectionLogEntry::logged("google.com", 80, Protocol::Http);

        assert_eq!(entry.destination, "google.com");
        assert_eq!(entry.action, Action::Logged);
        assert_eq!(entry.reason, "Audit mode");
    }

    #[test]
    fn test_connection_log_entry_with_source() {
        let entry = ConnectionLogEntry::blocked("evil.com", 443, Protocol::Https, "Blocked")
            .with_source("192.168.1.100");

        assert_eq!(entry.source, Some("192.168.1.100".to_string()));
    }

    #[test]
    fn test_connection_log_entry_with_run_id() {
        let entry = ConnectionLogEntry::blocked("evil.com", 443, Protocol::Https, "Blocked")
            .with_run_id("run_abc123");

        assert_eq!(entry.run_id, Some("run_abc123".to_string()));
    }

    #[test]
    fn test_connection_log_entry_builder_chain() {
        let entry = ConnectionLogEntry::blocked("evil.com", 443, Protocol::Https, "Blocked")
            .with_source("10.0.0.5")
            .with_run_id("run_xyz789");

        assert_eq!(entry.source, Some("10.0.0.5".to_string()));
        assert_eq!(entry.run_id, Some("run_xyz789".to_string()));
    }

    #[test]
    fn test_connection_log_entry_serialization() {
        let entry = ConnectionLogEntry::blocked("evil.com", 443, Protocol::Https, "Test reason");

        let json = serde_json::to_string(&entry).unwrap();
        assert!(json.contains("\"destination\":\"evil.com\""));
        assert!(json.contains("\"port\":443"));
        assert!(json.contains("\"protocol\":\"https\""));
        assert!(json.contains("\"action\":\"blocked\""));
    }

    #[test]
    fn test_connection_log_entry_deserialization() {
        let json = r#"{
            "timestamp": "2025-01-17T12:00:00Z",
            "destination": "example.com",
            "port": 80,
            "protocol": "http",
            "action": "allowed",
            "reason": "Test"
        }"#;

        let entry: ConnectionLogEntry = serde_json::from_str(json).unwrap();
        assert_eq!(entry.destination, "example.com");
        assert_eq!(entry.port, 80);
        assert_eq!(entry.protocol, Protocol::Http);
        assert_eq!(entry.action, Action::Allowed);
    }
}

//! Violation Reporting
//!
//! Provides user-friendly reporting of policy violations and security events.
//!
//! # Features
//!
//! - Clear, actionable violation messages
//! - Suggestions for fixing common issues
//! - Color-coded terminal output
//! - JSON output option for tooling integration

use std::fmt;

use console::{style, Style};
use serde::{Deserialize, Serialize};

use crate::irm::{IrmEvent, PolicyDecision};

/// A formatted violation report
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ViolationReport {
    /// Violation summary
    pub summary: String,
    /// Detailed explanation
    pub details: String,
    /// What was being attempted
    pub attempted_action: String,
    /// Which guard/monitor blocked it
    pub blocked_by: String,
    /// Suggestions for the user
    pub suggestions: Vec<String>,
    /// Severity level
    pub severity: ViolationSeverity,
}

/// Severity levels for violations
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ViolationSeverity {
    /// Low severity - informational
    Low,
    /// Medium severity - blocked non-critical operation
    Medium,
    /// High severity - blocked potentially dangerous operation
    High,
    /// Critical - blocked definitely dangerous operation
    Critical,
}

impl ViolationSeverity {
    /// Get the display style for this severity
    fn style(&self) -> Style {
        match self {
            ViolationSeverity::Low => Style::new().yellow(),
            ViolationSeverity::Medium => Style::new().yellow().bold(),
            ViolationSeverity::High => Style::new().red(),
            ViolationSeverity::Critical => Style::new().red().bold(),
        }
    }

    /// Get the icon for this severity
    fn icon(&self) -> &'static str {
        match self {
            ViolationSeverity::Low => "!",
            ViolationSeverity::Medium => "!!",
            ViolationSeverity::High => "!!!",
            ViolationSeverity::Critical => "BLOCKED",
        }
    }
}

impl fmt::Display for ViolationSeverity {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ViolationSeverity::Low => write!(f, "low"),
            ViolationSeverity::Medium => write!(f, "medium"),
            ViolationSeverity::High => write!(f, "high"),
            ViolationSeverity::Critical => write!(f, "critical"),
        }
    }
}

/// Reporter for formatting and displaying violations
pub struct ViolationReporter {
    /// Whether to use colors
    use_colors: bool,
    /// Whether to output JSON
    json_output: bool,
}

impl ViolationReporter {
    /// Create a new reporter
    pub fn new() -> Self {
        Self {
            use_colors: console::colors_enabled(),
            json_output: false,
        }
    }

    /// Enable/disable colors
    pub fn with_colors(mut self, enabled: bool) -> Self {
        self.use_colors = enabled;
        self
    }

    /// Enable/disable JSON output
    pub fn with_json(mut self, enabled: bool) -> Self {
        self.json_output = enabled;
        self
    }

    /// Create a report from an IRM event
    pub fn report_from_event(&self, event: &IrmEvent) -> Option<ViolationReport> {
        match &event.decision {
            PolicyDecision::Deny { reason, guard } => {
                Some(self.create_report(reason, guard, &event.data))
            }
            PolicyDecision::Warn { message } => {
                Some(ViolationReport {
                    summary: "Policy Warning".to_string(),
                    details: message.clone(),
                    attempted_action: format!("{:?}", event.event_type),
                    blocked_by: "policy".to_string(),
                    suggestions: vec!["This is a warning only - operation was allowed.".to_string()],
                    severity: ViolationSeverity::Low,
                })
            }
            PolicyDecision::Allow => None,
        }
    }

    /// Create a violation report
    fn create_report(
        &self,
        reason: &str,
        guard: &str,
        data: &serde_json::Value,
    ) -> ViolationReport {
        let (severity, summary, suggestions) = self.analyze_violation(reason, guard, data);

        ViolationReport {
            summary,
            details: reason.to_string(),
            attempted_action: self.extract_action(data),
            blocked_by: guard.to_string(),
            suggestions,
            severity,
        }
    }

    /// Analyze a violation and generate helpful information
    fn analyze_violation(
        &self,
        reason: &str,
        guard: &str,
        _data: &serde_json::Value,
    ) -> (ViolationSeverity, String, Vec<String>) {
        let reason_lower = reason.to_lowercase();

        // Filesystem violations
        if guard == "filesystem" {
            if reason_lower.contains("ssh") {
                return (
                    ViolationSeverity::Critical,
                    "SSH Key Access Blocked".to_string(),
                    vec![
                        "SSH keys are protected by default policy.".to_string(),
                        "If you need SSH access, use ssh-agent forwarding instead.".to_string(),
                        "Do not modify policy to allow ~/.ssh access.".to_string(),
                    ],
                );
            }
            if reason_lower.contains("aws") || reason_lower.contains("gcloud") {
                return (
                    ViolationSeverity::Critical,
                    "Cloud Credentials Access Blocked".to_string(),
                    vec![
                        "Cloud credentials are protected by default policy.".to_string(),
                        "Use environment variables or IAM roles for cloud access.".to_string(),
                    ],
                );
            }
            if reason_lower.contains("shadow") || reason_lower.contains("passwd") {
                return (
                    ViolationSeverity::Critical,
                    "System File Access Blocked".to_string(),
                    vec![
                        "System files are protected.".to_string(),
                        "This operation would not be allowed in production.".to_string(),
                    ],
                );
            }
            if reason_lower.contains("not in allowed roots") {
                return (
                    ViolationSeverity::Medium,
                    "Write Outside Workspace Blocked".to_string(),
                    vec![
                        "Writes are only allowed in designated directories.".to_string(),
                        "Add the target directory to 'filesystem.allowed_roots' in your policy.".to_string(),
                        format!("Default allowed: /workspace, /tmp"),
                    ],
                );
            }
        }

        // Network violations
        if guard == "network" {
            if reason_lower.contains("localhost") || reason_lower.contains("127.") {
                return (
                    ViolationSeverity::High,
                    "Localhost Access Blocked".to_string(),
                    vec![
                        "Access to localhost/loopback addresses is blocked.".to_string(),
                        "This prevents SSRF attacks against local services.".to_string(),
                    ],
                );
            }
            if reason_lower.contains("onion") {
                return (
                    ViolationSeverity::Critical,
                    "Tor Network Access Blocked".to_string(),
                    vec!["Access to .onion addresses is not permitted.".to_string()],
                );
            }
            if reason_lower.contains("not in allowlist") {
                return (
                    ViolationSeverity::Medium,
                    "Network Egress Blocked".to_string(),
                    vec![
                        "Network access is restricted to allowlisted domains.".to_string(),
                        "Add the domain to 'egress.allowed_domains' in your policy.".to_string(),
                    ],
                );
            }
        }

        // Execution violations
        if guard == "execution_policy" {
            if reason_lower.contains("rm -rf") {
                return (
                    ViolationSeverity::Critical,
                    "Destructive Command Blocked".to_string(),
                    vec![
                        "Potentially destructive commands are blocked.".to_string(),
                        "Use more targeted file operations instead.".to_string(),
                    ],
                );
            }
            if reason_lower.contains("curl") && reason_lower.contains("bash") {
                return (
                    ViolationSeverity::Critical,
                    "Remote Code Execution Blocked".to_string(),
                    vec![
                        "Piping remote content to shell is blocked.".to_string(),
                        "Download the script first, review it, then execute.".to_string(),
                    ],
                );
            }
        }

        // Default
        (
            ViolationSeverity::Medium,
            "Policy Violation".to_string(),
            vec![format!("Operation blocked by {}: {}", guard, reason)],
        )
    }

    /// Extract the attempted action from event data
    fn extract_action(&self, data: &serde_json::Value) -> String {
        if let Some(cmd) = data.get("command").and_then(|v| v.as_str()) {
            if let Some(args) = data.get("args").and_then(|v| v.as_array()) {
                let args_str: Vec<&str> = args
                    .iter()
                    .filter_map(|a| a.as_str())
                    .take(3)
                    .collect();
                return format!("{} {}", cmd, args_str.join(" "));
            }
            return cmd.to_string();
        }

        if let Some(path) = data.get("path").and_then(|v| v.as_str()) {
            return format!("access {}", path);
        }

        if let Some(host) = data.get("host").and_then(|v| v.as_str()) {
            return format!("connect to {}", host);
        }

        "unknown operation".to_string()
    }

    /// Format a report for display
    pub fn format(&self, report: &ViolationReport) -> String {
        if self.json_output {
            return serde_json::to_string_pretty(report).unwrap_or_default();
        }

        let mut output = String::new();

        // Header
        let severity_style = report.severity.style();
        let icon = report.severity.icon();
        output.push_str(&format!(
            "\n{} {}\n",
            severity_style.apply_to(icon),
            severity_style.apply_to(&report.summary)
        ));

        // Details
        output.push_str(&format!(
            "   {}: {}\n",
            style("Blocked").dim(),
            report.blocked_by
        ));
        output.push_str(&format!(
            "   {}: {}\n",
            style("Action").dim(),
            report.attempted_action
        ));
        output.push_str(&format!(
            "   {}: {}\n",
            style("Reason").dim(),
            report.details
        ));

        // Suggestions
        if !report.suggestions.is_empty() {
            output.push_str(&format!("\n   {}:\n", style("Suggestions").cyan()));
            for suggestion in &report.suggestions {
                output.push_str(&format!("   - {}\n", suggestion));
            }
        }

        output
    }

    /// Print a summary of all violations
    pub fn print_summary(&self, events: &[IrmEvent]) {
        let violations: Vec<_> = events
            .iter()
            .filter(|e| matches!(e.decision, PolicyDecision::Deny { .. }))
            .collect();

        if violations.is_empty() {
            println!("\n{}", style("No policy violations detected.").green());
            return;
        }

        println!(
            "\n{} ({} total)",
            style("Policy Violations").red().bold(),
            violations.len()
        );
        println!("{}", style("═".repeat(50)).dim());

        for event in &violations {
            if let Some(report) = self.report_from_event(event) {
                println!("{}", self.format(&report));
            }
        }

        println!("{}", style("═".repeat(50)).dim());
        println!(
            "\n{}: Review your policy file or adjust your agent's behavior.",
            style("Tip").cyan()
        );
    }
}

impl Default for ViolationReporter {
    fn default() -> Self {
        Self::new()
    }
}

/// Format a single policy decision for quick display
pub fn format_decision(decision: &PolicyDecision) -> String {
    match decision {
        PolicyDecision::Allow => style("ALLOW").green().to_string(),
        PolicyDecision::Warn { message } => {
            format!("{}: {}", style("WARN").yellow(), message)
        }
        PolicyDecision::Deny { reason, guard } => {
            format!(
                "{} [{}]: {}",
                style("DENY").red().bold(),
                guard,
                reason
            )
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::irm::EventType;
    use chrono::Utc;

    #[test]
    fn test_reporter_creation() {
        let reporter = ViolationReporter::new();
        assert!(!reporter.json_output);
    }

    #[test]
    fn test_severity_display() {
        assert_eq!(format!("{}", ViolationSeverity::Low), "low");
        assert_eq!(format!("{}", ViolationSeverity::Critical), "critical");
    }

    #[test]
    fn test_report_from_event() {
        let reporter = ViolationReporter::new().with_colors(false);

        let event = IrmEvent {
            event_id: "test-1".to_string(),
            event_type: EventType::FsRead,
            timestamp: Utc::now(),
            run_id: "run-1".to_string(),
            data: serde_json::json!({"path": "/etc/shadow"}),
            decision: PolicyDecision::Deny {
                reason: "Path matches forbidden: /etc/shadow".to_string(),
                guard: "filesystem".to_string(),
            },
        };

        let report = reporter.report_from_event(&event).unwrap();
        assert_eq!(report.severity, ViolationSeverity::Critical);
        assert!(report.summary.contains("System File"));
    }

    #[test]
    fn test_ssh_violation() {
        let reporter = ViolationReporter::new().with_colors(false);

        let event = IrmEvent {
            event_id: "test-2".to_string(),
            event_type: EventType::FsRead,
            timestamp: Utc::now(),
            run_id: "run-1".to_string(),
            data: serde_json::json!({"path": "~/.ssh/id_rsa"}),
            decision: PolicyDecision::Deny {
                reason: "Path matches forbidden: ~/.ssh".to_string(),
                guard: "filesystem".to_string(),
            },
        };

        let report = reporter.report_from_event(&event).unwrap();
        assert_eq!(report.severity, ViolationSeverity::Critical);
        assert!(report.summary.contains("SSH"));
    }

    #[test]
    fn test_network_violation() {
        let reporter = ViolationReporter::new().with_colors(false);

        let event = IrmEvent {
            event_id: "test-3".to_string(),
            event_type: EventType::NetConnect,
            timestamp: Utc::now(),
            run_id: "run-1".to_string(),
            data: serde_json::json!({"host": "evil.com"}),
            decision: PolicyDecision::Deny {
                reason: "Host evil.com not in allowlist".to_string(),
                guard: "network".to_string(),
            },
        };

        let report = reporter.report_from_event(&event).unwrap();
        assert_eq!(report.severity, ViolationSeverity::Medium);
        assert!(report.summary.contains("Egress"));
    }

    #[test]
    fn test_format_decision() {
        let allow = format_decision(&PolicyDecision::Allow);
        assert!(allow.contains("ALLOW"));

        let deny = format_decision(&PolicyDecision::Deny {
            reason: "test".to_string(),
            guard: "test_guard".to_string(),
        });
        assert!(deny.contains("DENY"));
        assert!(deny.contains("test_guard"));
    }
}

//! Configuration loading and schema
//!
//! Mirrors the NixOS module configuration from aegis-nix/modules/aegis/default.nix

use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::error::AegisError;
use crate::policy::{EgressMode, ViolationAction};

fn default_true() -> bool {
    true
}

/// Root configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Config {
    pub daemon: DaemonConfig,
    pub policy: PolicyConfig,
    pub guards: GuardsConfig,
    pub providers: ProvidersConfig,
    #[serde(default)]
    pub proxy: ProxyConfig,
    #[serde(default)]
    pub telemetry: TelemetryConfig,
    #[serde(default)]
    pub replicator: ReplicatorConfig,
    #[serde(default)]
    pub aegisnet: AegisNetConfig,
    #[serde(default)]
    pub defender_swarm: DefenderSwarmConfig,
}

pub use crate::replicator::ReplicatorConfig;

impl Config {
    /// Load configuration from a JSON file
    pub fn load(path: &Path) -> Result<Self, AegisError> {
        let content = std::fs::read_to_string(path)
            .map_err(|e| AegisError::Config(format!("Failed to read config file: {}", e)))?;
        
        serde_json::from_str(&content)
            .map_err(|e| AegisError::Config(format!("Failed to parse config: {}", e)))
    }

    /// Create a default configuration for testing
    #[cfg(test)]
    pub fn default_for_testing() -> Self {
        Self {
            daemon: DaemonConfig::default(),
            policy: PolicyConfig::default(),
            guards: GuardsConfig::default(),
            providers: ProvidersConfig::default(),
            proxy: ProxyConfig::default(),
            telemetry: TelemetryConfig::default(),
            replicator: ReplicatorConfig::default(),
            aegisnet: AegisNetConfig::default(),
            defender_swarm: DefenderSwarmConfig::default(),
        }
    }
}

/// Daemon configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DaemonConfig {
    pub socket_path: String,
    pub log_level: String,
    pub ledger_path: String,
    /// Optional hex-encoded 32-byte Ed25519 seed for signing (0x prefix allowed)
    #[serde(default)]
    pub identity_seed_hex: Option<String>,
    /// Optional path to a file containing a hex-encoded 32-byte Ed25519 seed (0x prefix allowed)
    #[serde(default)]
    pub identity_seed_file: Option<String>,
}

impl Default for DaemonConfig {
    fn default() -> Self {
        Self {
            socket_path: "/run/aegis/aegis.sock".to_string(),
            log_level: "info".to_string(),
            ledger_path: "/var/lib/aegis/ledger".to_string(),
            identity_seed_hex: None,
            identity_seed_file: None,
        }
    }
}

/// Security policy configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PolicyConfig {
    pub egress_mode: EgressMode,
    pub allowed_domains: Vec<String>,
    pub allowed_ip_cidrs: Vec<String>,
    pub deny_domains: Vec<String>,
    pub allowed_write_roots: Vec<String>,
    pub forbidden_paths: Vec<String>,
    pub deny_exec_patterns: Vec<String>,
    pub allow_tools: Vec<String>,
    pub on_violation: ViolationAction,
}

impl Default for PolicyConfig {
    fn default() -> Self {
        Self {
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec![
                "api.openai.com".to_string(),
                "api.anthropic.com".to_string(),
                "github.com".to_string(),
                "api.github.com".to_string(),
            ],
            allowed_ip_cidrs: vec![],
            deny_domains: vec![],
            allowed_write_roots: vec![
                "/home".to_string(),
                "/tmp".to_string(),
                "/var/lib/cyntra".to_string(),
            ],
            forbidden_paths: vec![
                "/etc/passwd".to_string(),
                "/etc/shadow".to_string(),
                "/etc/sudoers".to_string(),
                "/root".to_string(),
                "/.ssh".to_string(),
            ],
            deny_exec_patterns: vec![
                "rm -rf /".to_string(),
                "mkfs".to_string(),
                "dd if=/dev/zero".to_string(),
                "> /dev/sd".to_string(),
            ],
            allow_tools: vec![
                "bash".to_string(),
                "git".to_string(),
                "python".to_string(),
                "node".to_string(),
                "cargo".to_string(),
                "blender".to_string(),
            ],
            on_violation: ViolationAction::Cancel,
        }
    }
}

/// Guards configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuardsConfig {
    pub forbidden_path: bool,
    pub egress_allowlist: bool,
    pub mcp_tool: bool,
    pub secret_leak: bool,
    pub patch_integrity: bool,
}

impl Default for GuardsConfig {
    fn default() -> Self {
        Self {
            forbidden_path: true,
            egress_allowlist: true,
            mcp_tool: true,
            secret_leak: true,
            patch_integrity: true,
        }
    }
}

/// Providers configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProvidersConfig {
    pub local: bool,
    pub e2b: bool,
    pub modal: bool,
    pub microvm: bool,
}

impl Default for ProvidersConfig {
    fn default() -> Self {
        Self {
            local: true,
            e2b: false,
            modal: false,
            microvm: true,
        }
    }
}

/// Egress proxy configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyConfig {
    /// Enable the egress proxy
    pub enabled: bool,
    /// DNS proxy listen address
    pub dns_listen: String,
    /// HTTP/HTTPS proxy listen address  
    pub http_listen: String,
    /// Upstream DNS server
    pub upstream_dns: String,
    /// Fail closed for loopback-sourced traffic when per-run attribution fails.
    ///
    /// This prevents a local run from falling back to the global policy if the proxy
    /// cannot reliably map the request to a run_id.
    #[serde(default = "default_true")]
    pub fail_closed_loopback_unattributed: bool,
    /// Record allowed network decisions from the proxy into the ledger (can be noisy).
    #[serde(default)]
    pub record_allowed: bool,
    /// Record denied network decisions from the proxy into the ledger.
    #[serde(default = "default_true")]
    pub record_denied: bool,
}

impl Default for ProxyConfig {
    fn default() -> Self {
        Self {
            enabled: true,
            dns_listen: "127.0.0.1:5353".to_string(),
            http_listen: "127.0.0.1:8080".to_string(),
            upstream_dns: "8.8.8.8:53".to_string(),
            fail_closed_loopback_unattributed: true,
            record_allowed: false,
            record_denied: true,
        }
    }
}

/// AegisNet publishing configuration (optional)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AegisNetConfig {
    /// Enable publishing receipts to AegisNet (NATS)
    pub enabled: bool,
    /// NATS server URL
    pub nats_url: String,
    /// Subject for run receipt envelopes
    pub run_receipt_subject: String,
    /// Subject for policy envelopes
    pub policy_subject: String,
}

impl Default for AegisNetConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            nats_url: "nats://aegisnet-nats.aegisnet.svc.cluster.local:4222".to_string(),
            run_receipt_subject: "aegis.spine.envelope.run_receipt.v1".to_string(),
            policy_subject: "aegis.spine.envelope.policy.v1".to_string(),
        }
    }
}

/// Telemetry configuration (auditd, eBPF)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TelemetryConfig {
    /// Enable auditd log ingestion
    pub auditd_enabled: bool,
    /// Path to audit log file
    pub auditd_log_path: String,
    /// Enable eBPF tracepoints (future)
    pub ebpf_enabled: bool,
    /// Events to capture (syscall names)
    pub captured_syscalls: Vec<String>,
}

impl Default for TelemetryConfig {
    fn default() -> Self {
        Self {
            auditd_enabled: false, // Disabled by default
            auditd_log_path: "/var/log/audit/audit.log".to_string(),
            ebpf_enabled: false,
            captured_syscalls: vec![
                "execve".to_string(),
                "openat".to_string(),
                "connect".to_string(),
                "bind".to_string(),
            ],
        }
    }
}

/// Defender Swarm configuration (Anchor + Satellites architecture)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DefenderSwarmConfig {
    /// Enable defender swarm mode
    pub enabled: bool,
    /// Tripwire configuration
    #[serde(default)]
    pub tripwire: TripwireConfig,
    /// Satellite configuration
    #[serde(default)]
    pub satellites: SatelliteConfig,
    /// Consensus configuration
    #[serde(default)]
    pub consensus: ConsensusConfig,
    /// Healer configuration
    #[serde(default)]
    pub healer: HealerConfig,
    /// Witness configuration
    #[serde(default)]
    pub witness: WitnessConfig,
    /// Forensic diagnostics configuration
    #[serde(default)]
    pub forensic: ForensicConfig,
}

impl Default for DefenderSwarmConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            tripwire: TripwireConfig::default(),
            satellites: SatelliteConfig::default(),
            consensus: ConsensusConfig::default(),
            healer: HealerConfig::default(),
            witness: WitnessConfig::default(),
            forensic: ForensicConfig::default(),
        }
    }
}

/// Tripwire (honeytoken) configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TripwireConfig {
    /// Enable tripwire monitoring
    pub enabled: bool,
    /// Directory for tripwire state
    pub state_dir: String,
}

impl Default for TripwireConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            state_dir: "/var/lib/aegis/tripwire".to_string(),
        }
    }
}

/// Satellite configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SatelliteConfig {
    /// Heartbeat interval in seconds
    pub heartbeat_interval_secs: u64,
    /// Maximum missed heartbeats before unhealthy
    pub max_missed_heartbeats: u32,
}

impl Default for SatelliteConfig {
    fn default() -> Self {
        Self {
            heartbeat_interval_secs: 30,
            max_missed_heartbeats: 3,
        }
    }
}

/// Consensus engine configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ConsensusConfig {
    /// Cross-validation threshold (satellites that must agree)
    pub cross_validation_threshold: usize,
    /// High confidence threshold
    pub high_confidence_threshold: f32,
    /// Agreement bonus
    pub agreement_bonus: f32,
    /// Contradiction penalty
    pub contradiction_penalty: f32,
    /// Escalation webhook URL
    pub escalation_webhook: Option<String>,
    /// Human timeout in seconds
    pub human_timeout_secs: u64,
}

impl Default for ConsensusConfig {
    fn default() -> Self {
        Self {
            cross_validation_threshold: 2,
            high_confidence_threshold: 0.7,
            agreement_bonus: 0.2,
            contradiction_penalty: 0.3,
            escalation_webhook: None,
            human_timeout_secs: 300,
        }
    }
}

/// Healer policy configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealerConfig {
    #[serde(default)]
    pub quorum: HealerQuorumConfig,
    #[serde(default)]
    pub revive: HealerReviveConfig,
    #[serde(default)]
    pub diversity: HealerDiversityConfig,
    #[serde(default)]
    pub contain_first: HealerContainConfig,
    #[serde(default)]
    pub escalation: HealerEscalationConfig,
    #[serde(default)]
    pub human: HealerHumanConfig,
    #[serde(default)]
    pub witness: HealerWitnessConfig,
}

impl Default for HealerConfig {
    fn default() -> Self {
        Self {
            quorum: HealerQuorumConfig::default(),
            revive: HealerReviveConfig::default(),
            diversity: HealerDiversityConfig::default(),
            contain_first: HealerContainConfig::default(),
            escalation: HealerEscalationConfig::default(),
            human: HealerHumanConfig::default(),
            witness: HealerWitnessConfig::default(),
        }
    }
}

/// Healer quorum configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealerQuorumConfig {
    pub min_corroboration: usize,
    #[serde(default)]
    pub independent_sources: Vec<String>,
}

impl Default for HealerQuorumConfig {
    fn default() -> Self {
        Self {
            min_corroboration: 1,
            independent_sources: vec![
                "auditd".to_string(),
                "tripwire".to_string(),
                "egress_proxy".to_string(),
                "cgroup_mapper".to_string(),
            ],
        }
    }
}

/// Healer revive budget configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealerReviveConfig {
    pub max_revives: u32,
    pub window_minutes: u64,
    pub on_budget_exceeded: ReviveBudgetAction,
    pub quarantine_cooldown_minutes: u64,
}

impl Default for HealerReviveConfig {
    fn default() -> Self {
        Self {
            max_revives: 3,
            window_minutes: 10,
            on_budget_exceeded: ReviveBudgetAction::Quarantine,
            quarantine_cooldown_minutes: 30,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ReviveBudgetAction {
    Quarantine,
    Alert,
}

/// Healer diversity requirement configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealerDiversityConfig {
    #[serde(default)]
    pub required_types: Vec<String>,
    pub alert_on_missing: bool,
}

impl Default for HealerDiversityConfig {
    fn default() -> Self {
        Self {
            required_types: vec![
                "auditd".to_string(),
                "tripwire".to_string(),
                "egress_proxy".to_string(),
                "cgroup_mapper".to_string(),
            ],
            alert_on_missing: true,
        }
    }
}

/// Healer containment policy configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealerContainConfig {
    #[serde(default)]
    pub triggers: Vec<String>,
    pub heal_after_contain: bool,
    pub require_human_release: bool,
}

impl Default for HealerContainConfig {
    fn default() -> Self {
        Self {
            triggers: vec![
                "tripwire_accessed".to_string(),
                "integrity_violation".to_string(),
                "satellite_reports_conflict".to_string(),
            ],
            heal_after_contain: true,
            require_human_release: true,
        }
    }
}

/// Healer escalation threshold configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealerEscalationConfig {
    #[serde(default)]
    pub thresholds: HealerEscalationThresholds,
    #[serde(default)]
    pub instant_confirmed: Vec<String>,
}

impl Default for HealerEscalationConfig {
    fn default() -> Self {
        Self {
            thresholds: HealerEscalationThresholds::default(),
            instant_confirmed: vec![
                "tripwire_access".to_string(),
                "integrity_violation".to_string(),
            ],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealerEscalationThresholds {
    pub suspicious: f32,
    pub likely: f32,
    pub confirmed: f32,
}

impl Default for HealerEscalationThresholds {
    fn default() -> Self {
        Self {
            suspicious: 0.3,
            likely: 0.7,
            confirmed: 0.9,
        }
    }
}

/// Healer human escalation configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealerHumanConfig {
    pub timeout_seconds: u64,
    pub on_timeout: HumanTimeoutAction,
    pub max_hold_seconds: u64,
}

impl Default for HealerHumanConfig {
    fn default() -> Self {
        Self {
            timeout_seconds: 300,
            on_timeout: HumanTimeoutAction::HoldAndLog,
            max_hold_seconds: 3600,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum HumanTimeoutAction {
    HoldAndLog,
    SafeMode,
}

/// Healer witness binding configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealerWitnessConfig {
    #[serde(default)]
    pub require_attestation_for: Vec<String>,
}

impl Default for HealerWitnessConfig {
    fn default() -> Self {
        Self {
            require_attestation_for: vec![
                "isolate_run".to_string(),
                "rollback_lkg".to_string(),
                "satellite_quarantine".to_string(),
                "incident_resolution".to_string(),
            ],
        }
    }
}

/// Witness configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WitnessConfig {
    pub enabled: bool,
    pub endpoint: String,
    #[serde(default)]
    pub auth_token: Option<String>,
    pub challenge_interval_seconds: u64,
    #[serde(default)]
    pub attestation_triggers: Vec<String>,
    pub node_id: String,
}

impl Default for WitnessConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            endpoint: "https://witness.aegis.net/attest".to_string(),
            auth_token: None,
            challenge_interval_seconds: 300,
            attestation_triggers: vec![
                "incident_level_3".to_string(),
                "rollback_lkg".to_string(),
                "satellite_quarantine".to_string(),
            ],
            node_id: "unknown".to_string(),
        }
    }
}

/// Forensic diagnostics configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ForensicConfig {
    pub require_incident: bool,
    pub scoped: bool,
    pub audit_enabled: bool,
    pub restart_after_capture: bool,
    pub require_human_approval: bool,
    pub witness_challenge: bool,
}

impl Default for ForensicConfig {
    fn default() -> Self {
        Self {
            require_incident: true,
            scoped: true,
            audit_enabled: true,
            restart_after_capture: true,
            require_human_approval: true,
            witness_challenge: true,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_config() {
        let config = Config::default_for_testing();
        assert_eq!(config.daemon.socket_path, "/run/aegis/aegis.sock");
        assert!(config.guards.forbidden_path);
        assert_eq!(config.policy.egress_mode, EgressMode::Allowlist);
    }

    #[test]
    fn test_config_serialization() {
        let config = Config::default_for_testing();
        let json = serde_json::to_string_pretty(&config).unwrap();
        let parsed: Config = serde_json::from_str(&json).unwrap();
        assert_eq!(parsed.daemon.socket_path, config.daemon.socket_path);
    }
}

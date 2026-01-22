//! Per-Run Policy Management
//!
//! Provides policy lifecycle for individual Cyntra runs with:
//! - Policy validation and compilation
//! - Last-known-good (LKG) fallback
//! - Compiled policy artifacts (AppArmor, systemd, nftables, proxy)

use std::collections::HashMap;
use std::net::IpAddr;
use std::path::PathBuf;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};

use crate::config::PolicyConfig;
use crate::error::{AegisError, Result};
use crate::policy::EgressMode;

/// Per-run policy envelope
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunPolicy {
    /// The policy originally requested by Cyntra
    pub policy_requested: SecurityPolicy,
    /// Successfully compiled policy artifacts
    pub policy_compiled: Option<CompiledPolicy>,
    /// Currently active policy (only updated after successful compile + apply)
    pub policy_active: Option<CompiledPolicy>,
    /// Schema version of the policy
    pub schema_version: String,
    /// When the policy was last updated
    pub updated_at: DateTime<Utc>,
}

impl RunPolicy {
    /// Create a new run policy from a security policy
    pub fn new(policy: SecurityPolicy) -> Self {
        Self {
            policy_requested: policy,
            policy_compiled: None,
            policy_active: None,
            schema_version: "1.0".to_string(),
            updated_at: Utc::now(),
        }
    }

    /// Check if policy is compiled and active
    pub fn is_active(&self) -> bool {
        self.policy_active.is_some()
    }

    /// Get the active policy config for enforcement
    pub fn active_config(&self) -> Option<&PolicyConfig> {
        self.policy_active.as_ref().map(|c| &c.source_policy)
    }
}

/// Source security policy from Cyntra kernel
/// 
/// This matches the SecurityPolicy in kernel/src/cyntra/manifests/schema.py
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SecurityPolicy {
    /// Optional policy version identifier (human-readable, e.g. "backbay-v0.1.3")
    #[serde(default)]
    pub policy_version: Option<String>,
    /// Egress network mode
    #[serde(default)]
    pub egress_mode: EgressMode,
    /// Allowed egress domains (for allowlist mode)
    #[serde(default)]
    pub allowed_domains: Vec<String>,
    /// Allowed IP CIDRs for direct connections
    #[serde(default)]
    pub allowed_ip_cidrs: Vec<String>,
    /// Explicitly denied domains
    #[serde(default)]
    pub deny_domains: Vec<String>,
    /// Directories where writes are allowed
    #[serde(default)]
    pub allowed_write_roots: Vec<String>,
    /// Paths that must never be accessed
    #[serde(default)]
    pub forbidden_paths: Vec<String>,
    /// Command patterns that should be blocked
    #[serde(default)]
    pub deny_exec_patterns: Vec<String>,
    /// Allowed tools/commands
    #[serde(default)]
    pub allow_tools: Vec<String>,
    /// Secret patterns to detect (regex)
    #[serde(default)]
    pub secret_patterns: Vec<String>,
    /// Maximum runtime in seconds
    pub max_runtime_seconds: Option<u64>,
    /// Maximum output size in bytes
    pub max_output_bytes: Option<u64>,
}

impl Default for SecurityPolicy {
    fn default() -> Self {
        Self {
            policy_version: None,
            egress_mode: EgressMode::Allowlist,
            allowed_domains: vec![
                "api.openai.com".to_string(),
                "api.anthropic.com".to_string(),
                "github.com".to_string(),
            ],
            allowed_ip_cidrs: vec![],
            deny_domains: vec![],
            allowed_write_roots: vec![
                "/tmp".to_string(),
                "/var/lib/cyntra/runs".to_string(),
            ],
            forbidden_paths: vec![
                "/etc/passwd".to_string(),
                "/etc/shadow".to_string(),
                "/.ssh".to_string(),
            ],
            deny_exec_patterns: vec![
                "rm -rf /".to_string(),
                "mkfs".to_string(),
            ],
            allow_tools: vec![],
            secret_patterns: vec![],
            max_runtime_seconds: Some(1800),
            max_output_bytes: Some(100 * 1024 * 1024),
        }
    }
}

/// Compiled policy artifacts ready for kernel-level enforcement
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CompiledPolicy {
    /// Source policy config (for guards)
    pub source_policy: PolicyConfig,
    /// Canonical SHA-256 hash of the source policy (portable provenance identifier)
    pub policy_hash: String,
    /// AppArmor profile content (for file/exec enforcement)
    pub apparmor_profile: Option<AppArmorProfile>,
    /// Systemd unit overrides (for seccomp/cgroups)
    pub systemd_overrides: SystemdOverrides,
    /// nftables ruleset (for microVM network enforcement)
    pub nftables_ruleset: Option<NftablesRuleset>,
    /// Proxy policy (for domain allowlist enforcement)
    pub proxy_policy: ProxyPolicy,
    /// Hash of the compiled artifacts
    pub artifact_hash: String,
    /// When compilation occurred
    pub compiled_at: DateTime<Utc>,
}

/// AppArmor profile for filesystem/exec confinement
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppArmorProfile {
    /// Profile name (e.g., "aegis-run-{run_id}")
    pub name: String,
    /// Profile content (text)
    pub content: String,
    /// Whether the profile is in enforce mode
    pub enforce: bool,
}

/// Systemd unit sandboxing overrides
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemdOverrides {
    /// NoNewPrivileges=yes
    pub no_new_privileges: bool,
    /// PrivateTmp=yes
    pub private_tmp: bool,
    /// ProtectSystem=strict
    pub protect_system: String,
    /// ProtectHome=true
    pub protect_home: bool,
    /// SystemCallFilter list
    pub syscall_filter: Vec<String>,
    /// RestrictAddressFamilies
    pub address_families: Vec<String>,
    /// IPAddressAllow entries
    pub ip_allow: Vec<String>,
    /// IPAddressDeny entries
    pub ip_deny: Vec<String>,
    /// ReadOnlyPaths
    pub read_only_paths: Vec<String>,
    /// InaccessiblePaths (forbidden_paths)
    pub inaccessible_paths: Vec<String>,
    /// ReadWritePaths (allowed_write_roots)
    pub read_write_paths: Vec<String>,
}

impl Default for SystemdOverrides {
    fn default() -> Self {
        Self {
            no_new_privileges: true,
            private_tmp: true,
            protect_system: "strict".to_string(),
            protect_home: true,
            syscall_filter: vec![
                "@system-service".to_string(),
                "~@privileged".to_string(),
                "~@resources".to_string(),
            ],
            address_families: vec![
                "AF_UNIX".to_string(),
                "AF_INET".to_string(),
                "AF_INET6".to_string(),
            ],
            ip_allow: vec![],
            ip_deny: vec!["any".to_string()],
            read_only_paths: vec![],
            inaccessible_paths: vec![],
            read_write_paths: vec![],
        }
    }
}

/// nftables ruleset for microVM networking
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NftablesRuleset {
    /// Table name
    pub table: String,
    /// Chain definitions
    pub chains: Vec<NftablesChain>,
    /// Rule content (nft commands)
    pub content: String,
}

/// nftables chain
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct NftablesChain {
    pub name: String,
    pub chain_type: String,
    pub hook: String,
    pub priority: i32,
    pub policy: String,
}

/// Proxy policy for egress filtering
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProxyPolicy {
    /// Run ID for mapping
    pub run_id: String,
    /// Egress mode
    pub mode: EgressMode,
    /// Allowed domains
    pub allowed_domains: Vec<String>,
    /// Denied domains (takes precedence)
    pub deny_domains: Vec<String>,
    /// Allowed IP CIDRs
    pub allowed_cidrs: Vec<String>,
    /// Source IP mapping (for run attribution)
    pub source_ip: Option<String>,
    /// Vsock CID mapping (for microVM runs)
    pub vsock_cid: Option<u32>,
}

/// Policy compiler
pub struct PolicyCompiler {
    /// Base directory for policy storage
    base_dir: PathBuf,
    /// Proxy IP address for allow rules (no port)
    proxy_ip: IpAddr,
}

impl PolicyCompiler {
    pub fn new(base_dir: PathBuf, proxy_ip: IpAddr) -> Self {
        Self {
            base_dir,
            proxy_ip,
        }
    }

    /// Compile a security policy into enforcement artifacts
    pub fn compile(
        &self,
        run_id: &str,
        policy: &SecurityPolicy,
    ) -> Result<CompiledPolicy> {
        // Validate policy first
        self.validate(policy)?;

        // Convert to PolicyConfig for guards
        let source_policy = self.to_policy_config(policy);

        // Compute canonical policy hash (stable across serializers/platforms).
        let policy_hash = self.compute_policy_hash(policy)?;

        // Generate AppArmor profile
        let apparmor_profile = self.generate_apparmor(run_id, policy)?;

        // Generate systemd overrides
        let systemd_overrides = self.generate_systemd(policy)?;

        // Generate proxy policy
        let proxy_policy = ProxyPolicy {
            run_id: run_id.to_string(),
            mode: policy.egress_mode.clone(),
            allowed_domains: policy.allowed_domains.clone(),
            deny_domains: policy.deny_domains.clone(),
            allowed_cidrs: policy.allowed_ip_cidrs.clone(),
            source_ip: None,
            vsock_cid: None,
        };

        // Compute artifact hash
        let artifact_hash = self.compute_hash(run_id, policy);

        Ok(CompiledPolicy {
            source_policy,
            policy_hash,
            apparmor_profile: Some(apparmor_profile),
            systemd_overrides,
            nftables_ruleset: None, // Generated separately for microVMs
            proxy_policy,
            artifact_hash,
            compiled_at: Utc::now(),
        })
    }

    /// Maximum policy JSON size in bytes (1 MB)
    const MAX_POLICY_SIZE_BYTES: usize = 1024 * 1024;
    /// Maximum string field length
    const MAX_STRING_LENGTH: usize = 4096;
    /// Maximum list entries
    const MAX_LIST_ENTRIES: usize = 1000;

    /// Validate policy for correctness and bounds (spec §9.4, §11.1)
    fn validate(&self, policy: &SecurityPolicy) -> Result<()> {
        // Check total policy size
        let policy_json = serde_json::to_string(policy)
            .map_err(|e| AegisError::Policy(format!("Policy serialization failed: {}", e)))?;
        if policy_json.len() > Self::MAX_POLICY_SIZE_BYTES {
            return Err(AegisError::Policy(format!(
                "Policy too large: {} bytes (max {} bytes)",
                policy_json.len(),
                Self::MAX_POLICY_SIZE_BYTES
            )));
        }

        // Check domain format and bounds
        if policy.allowed_domains.len() > Self::MAX_LIST_ENTRIES {
            return Err(AegisError::Policy(format!(
                "Too many allowed_domains ({}, max {})",
                policy.allowed_domains.len(),
                Self::MAX_LIST_ENTRIES
            )));
        }
        for domain in &policy.allowed_domains {
            if domain.is_empty() || domain.len() > 255 {
                return Err(AegisError::Policy(format!(
                    "Invalid domain length: {}", domain
                )));
            }
            // Check for invalid characters
            if domain.contains("..") || domain.contains('\0') {
                return Err(AegisError::Policy(format!(
                    "Invalid domain format: {}", domain
                )));
            }
        }

        // Check deny_domains
        if policy.deny_domains.len() > Self::MAX_LIST_ENTRIES {
            return Err(AegisError::Policy(format!(
                "Too many deny_domains ({}, max {})",
                policy.deny_domains.len(),
                Self::MAX_LIST_ENTRIES
            )));
        }

        // Check path format and bounds
        if policy.forbidden_paths.len() > Self::MAX_LIST_ENTRIES {
            return Err(AegisError::Policy(format!(
                "Too many forbidden_paths ({}, max {})",
                policy.forbidden_paths.len(),
                Self::MAX_LIST_ENTRIES
            )));
        }
        for path in &policy.forbidden_paths {
            if path.len() > Self::MAX_STRING_LENGTH {
                return Err(AegisError::Policy(format!(
                    "Path too long ({} chars, max {}): {}",
                    path.len(),
                    Self::MAX_STRING_LENGTH,
                    &path[..50.min(path.len())]
                )));
            }
            // Normalize and reject traversal
            if path.contains("..") || path.contains('\0') {
                return Err(AegisError::Policy(format!(
                    "Invalid path (traversal or null): {}", path
                )));
            }
        }

        // Check allowed_write_roots
        if policy.allowed_write_roots.len() > Self::MAX_LIST_ENTRIES {
            return Err(AegisError::Policy(format!(
                "Too many allowed_write_roots ({}, max {})",
                policy.allowed_write_roots.len(),
                Self::MAX_LIST_ENTRIES
            )));
        }
        for path in &policy.allowed_write_roots {
            if path.contains("..") || path.contains('\0') {
                return Err(AegisError::Policy(format!(
                    "Invalid write root path: {}", path
                )));
            }
        }

        // Check deny_exec_patterns
        if policy.deny_exec_patterns.len() > Self::MAX_LIST_ENTRIES {
            return Err(AegisError::Policy(format!(
                "Too many deny_exec_patterns ({}, max {})",
                policy.deny_exec_patterns.len(),
                Self::MAX_LIST_ENTRIES
            )));
        }
        for pattern in &policy.deny_exec_patterns {
            if pattern.len() > Self::MAX_STRING_LENGTH {
                return Err(AegisError::Policy(format!(
                    "Exec pattern too long ({} chars, max {})",
                    pattern.len(),
                    Self::MAX_STRING_LENGTH
                )));
            }
        }

        // Check allowed_ip_cidrs format
        if policy.allowed_ip_cidrs.len() > Self::MAX_LIST_ENTRIES {
            return Err(AegisError::Policy(format!(
                "Too many allowed_ip_cidrs ({}, max {})",
                policy.allowed_ip_cidrs.len(),
                Self::MAX_LIST_ENTRIES
            )));
        }
        for cidr in &policy.allowed_ip_cidrs {
            if cidr.len() > Self::MAX_STRING_LENGTH {
                return Err(AegisError::Policy(format!(
                    "CIDR too long ({} chars, max {})",
                    cidr.len(),
                    Self::MAX_STRING_LENGTH
                )));
            }

            let is_valid_net = cidr.parse::<ipnet::IpNet>().is_ok();
            let is_valid_ip = cidr.parse::<IpAddr>().is_ok();
            if !is_valid_net && !is_valid_ip {
                return Err(AegisError::Policy(format!(
                    "Invalid allowed_ip_cidrs entry (expected IP or CIDR): {}",
                    cidr
                )));
            }
        }

        // Check secret_patterns
        if policy.secret_patterns.len() > 100 {
            return Err(AegisError::Policy(format!(
                "Too many secret_patterns ({}, max 100)",
                policy.secret_patterns.len()
            )));
        }

        Ok(())
    }

    /// Convert SecurityPolicy to PolicyConfig for guards
    fn to_policy_config(&self, policy: &SecurityPolicy) -> PolicyConfig {
        PolicyConfig {
            egress_mode: policy.egress_mode.clone(),
            allowed_domains: policy.allowed_domains.clone(),
            allowed_ip_cidrs: policy.allowed_ip_cidrs.clone(),
            deny_domains: policy.deny_domains.clone(),
            allowed_write_roots: policy.allowed_write_roots.clone(),
            forbidden_paths: policy.forbidden_paths.clone(),
            deny_exec_patterns: policy.deny_exec_patterns.clone(),
            allow_tools: policy.allow_tools.clone(),
            on_violation: crate::policy::ViolationAction::Cancel,
        }
    }

    /// Generate AppArmor profile from policy
    fn generate_apparmor(
        &self,
        run_id: &str,
        policy: &SecurityPolicy,
    ) -> Result<AppArmorProfile> {
        let profile_name = format!("aegis-run-{}", run_id);
        
        let mut content = String::new();
        content.push_str(&format!("#include <tunables/global>\n\n"));
        content.push_str(&format!("profile {} flags=(attach_disconnected) {{\n", profile_name));
        content.push_str("  #include <abstractions/base>\n");
        content.push_str("  #include <abstractions/nameservice>\n\n");

        // Capabilities
        content.push_str("  # Deny dangerous capabilities\n");
        content.push_str("  deny capability sys_admin,\n");
        content.push_str("  deny capability net_admin,\n");
        content.push_str("  deny capability sys_module,\n");
        content.push_str("  deny capability sys_rawio,\n\n");

        // Allowed write roots
        content.push_str("  # Allowed write paths\n");
        for root in &policy.allowed_write_roots {
            content.push_str(&format!("  {} rw,\n", root));
            content.push_str(&format!("  {}/** rwk,\n", root));
        }
        content.push_str("\n");

        // Forbidden paths (deny all access)
        content.push_str("  # Forbidden paths\n");
        for path in &policy.forbidden_paths {
            content.push_str(&format!("  deny {} rwmlkx,\n", path));
            if !path.ends_with("/**") {
                content.push_str(&format!("  deny {}/** rwmlkx,\n", path));
            }
        }
        content.push_str("\n");

        // Default: read-only filesystem access
        content.push_str("  # Default read access\n");
        content.push_str("  / r,\n");
        content.push_str("  /** r,\n\n");

        // Network rules (basic - detailed filtering is in proxy)
        content.push_str("  # Network access\n");
        match policy.egress_mode {
            EgressMode::DenyAll => {
                content.push_str("  deny network,\n");
            }
            _ => {
                content.push_str("  network inet stream,\n");
                content.push_str("  network inet6 stream,\n");
                content.push_str("  network unix stream,\n");
            }
        }
        content.push_str("\n");

        content.push_str("}\n");

        Ok(AppArmorProfile {
            name: profile_name,
            content,
            enforce: true,
        })
    }

    /// Generate systemd overrides from policy
    fn generate_systemd(&self, policy: &SecurityPolicy) -> Result<SystemdOverrides> {
        let mut overrides = SystemdOverrides::default();

        // Map forbidden paths to InaccessiblePaths
        overrides.inaccessible_paths = policy.forbidden_paths.clone();

        // Map allowed write roots to ReadWritePaths
        overrides.read_write_paths = policy.allowed_write_roots.clone();

        // Configure network based on egress mode
        match policy.egress_mode {
            EgressMode::DenyAll => {
                overrides.ip_allow = vec![];
                overrides.ip_deny = vec!["any".to_string()];
                overrides.address_families = vec!["AF_UNIX".to_string()];
            }
            EgressMode::Allowlist => {
                // Allow loopback and proxy
                overrides.ip_allow = vec![
                    "127.0.0.0/8".to_string(),
                    self.proxy_ip.to_string(),
                ];
                overrides.ip_allow.extend(policy.allowed_ip_cidrs.clone());
                overrides.ip_deny = vec!["any".to_string()];
            }
            EgressMode::Open => {
                overrides.ip_allow = vec![];
                overrides.ip_deny = vec![];
            }
        }

        Ok(overrides)
    }

    /// Generate nftables ruleset for microVM
    pub fn generate_nftables(
        &self,
        run_id: &str,
        tap_interface: &str,
        policy: &SecurityPolicy,
    ) -> Result<NftablesRuleset> {
        let table = format!("aegis_run_{}", &run_id[..8.min(run_id.len())]);
        
        let mut content = String::new();
        content.push_str(&format!("table inet {} {{\n", table));
        
        // Forward chain for microVM traffic
        content.push_str("  chain forward {\n");
        content.push_str("    type filter hook forward priority 0; policy drop;\n");
        content.push_str(&format!(
            "    iifname \"{}\" oifname \"lo\" accept\n",
            tap_interface
        ));
        
        // Allow traffic to proxy
        let proxy_daddr_expr = if self.proxy_ip.is_ipv4() { "ip daddr" } else { "ip6 daddr" };
        content.push_str(&format!(
            "    iifname \"{}\" tcp dport {{ 53, 80, 443 }} {} {} accept\n",
            tap_interface,
            proxy_daddr_expr,
            self.proxy_ip
        ));
        
        // Add explicit CIDR allows
        for cidr in &policy.allowed_ip_cidrs {
            if let Ok(net) = cidr.parse::<ipnet::IpNet>() {
                let expr = match net {
                    ipnet::IpNet::V4(_) => "ip daddr",
                    ipnet::IpNet::V6(_) => "ip6 daddr",
                };
                content.push_str(&format!(
                    "    iifname \"{}\" {} {} accept\n",
                    tap_interface, expr, cidr
                ));
                continue;
            }
            if let Ok(ip) = cidr.parse::<IpAddr>() {
                let expr = if ip.is_ipv4() { "ip daddr" } else { "ip6 daddr" };
                content.push_str(&format!(
                    "    iifname \"{}\" {} {} accept\n",
                    tap_interface, expr, cidr
                ));
                continue;
            }
        }
        
        content.push_str("  }\n");
        content.push_str("}\n");

        Ok(NftablesRuleset {
            table,
            chains: vec![NftablesChain {
                name: "forward".to_string(),
                chain_type: "filter".to_string(),
                hook: "forward".to_string(),
                priority: 0,
                policy: "drop".to_string(),
            }],
            content,
        })
    }

    /// Compute cryptographic hash of compiled artifacts (SHA-256)
    fn compute_hash(&self, run_id: &str, policy: &SecurityPolicy) -> String {
        use sha2::{Digest, Sha256};

        // Keep this stable across platforms/serializers by hashing the canonical policy hash.
        let policy_hash = self
            .compute_policy_hash(policy)
            .unwrap_or_else(|_| "<invalid_policy>".to_string());

        let mut hasher = Sha256::new();
        hasher.update(b"AegisCompiledPolicyArtifactsV1");
        hasher.update([0x00]);
        hasher.update(run_id.as_bytes());
        hasher.update([0x00]);
        hasher.update(policy_hash.as_bytes());

        format!("{:x}", hasher.finalize())
    }

    fn compute_policy_hash(&self, policy: &SecurityPolicy) -> Result<String> {
        let value = serde_json::to_value(policy)
            .map_err(|e| AegisError::Policy(format!("Policy serialization failed: {}", e)))?;
        let canonical = cyntra_trust::canonicalize_json(&value)
            .map_err(|e| AegisError::Policy(format!("Policy canonicalization failed: {}", e)))?;
        Ok(cyntra_trust::sha256_hex(canonical.as_bytes()))
    }
}

/// Run state with policy lifecycle
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RunState {
    /// Run identifier
    pub run_id: String,
    /// Current status
    pub status: RunStatus,
    /// Policy envelope
    pub policy: Option<RunPolicy>,
    /// Execution mode
    pub mode: ExecutionMode,
    /// Working directory
    pub workdir: Option<PathBuf>,
    /// Created timestamp
    pub created_at: DateTime<Utc>,
    /// Started timestamp
    pub started_at: Option<DateTime<Utc>>,
    /// Completed timestamp
    pub completed_at: Option<DateTime<Utc>>,
    /// Assigned cgroup/scope name
    pub scope_name: Option<String>,
    /// Assigned microVM ID (if applicable)
    pub microvm_id: Option<String>,
    /// Process ID (if applicable)
    pub pid: Option<u32>,
}

impl RunState {
    pub fn new(run_id: String, mode: ExecutionMode) -> Self {
        Self {
            run_id,
            status: RunStatus::Created,
            policy: None,
            mode,
            workdir: None,
            created_at: Utc::now(),
            started_at: None,
            completed_at: None,
            scope_name: None,
            microvm_id: None,
            pid: None,
        }
    }
}

/// Run status
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RunStatus {
    /// Run created, awaiting policy/start
    Created,
    /// Policy compiled, ready to start
    Ready,
    /// Run is executing
    Running,
    /// Run completed successfully
    Completed,
    /// Run failed
    Failed,
    /// Run was cancelled
    Cancelled,
    /// Run was isolated (network dropped)
    Isolated,
}

/// Execution mode for the run
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ExecutionMode {
    /// Local execution with systemd sandboxing
    Local,
    /// Firecracker microVM
    MicroVm,
    /// External provider (E2B/Modal)
    External,
}

impl Default for ExecutionMode {
    fn default() -> Self {
        Self::Local
    }
}

/// Execution handle returned to the provider
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExecutionHandle {
    /// Run ID
    pub run_id: String,
    /// Execution mode
    pub mode: ExecutionMode,
    /// Scope/unit name for systemd
    pub scope_name: Option<String>,
    /// Environment variables to set
    pub env: HashMap<String, String>,
    /// Command prefix (e.g., systemd-run args)
    pub exec_prefix: Vec<String>,
    /// MicroVM handle (if applicable)
    pub microvm_id: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_security_policy_default() {
        let policy = SecurityPolicy::default();
        assert_eq!(policy.egress_mode, EgressMode::Allowlist);
        assert!(!policy.allowed_domains.is_empty());
    }

    #[test]
    fn test_policy_validation() {
        let compiler = PolicyCompiler::new(
            PathBuf::from("/tmp"),
            "127.0.0.1".parse().unwrap(),
        );

        // Valid policy
        let policy = SecurityPolicy::default();
        assert!(compiler.validate(&policy).is_ok());

        // Invalid path with traversal
        let mut bad_policy = SecurityPolicy::default();
        bad_policy.forbidden_paths = vec!["../etc/passwd".to_string()];
        assert!(compiler.validate(&bad_policy).is_err());
    }

    #[test]
    fn test_policy_compilation() {
        let compiler = PolicyCompiler::new(
            PathBuf::from("/tmp"),
            "127.0.0.1".parse().unwrap(),
        );

        let policy = SecurityPolicy::default();
        let compiled = compiler.compile("test-run-001", &policy).unwrap();

        assert!(compiled.apparmor_profile.is_some());
        let profile = compiled.apparmor_profile.unwrap();
        assert_eq!(profile.name, "aegis-run-test-run-001");
        assert!(profile.content.contains("deny /etc/passwd"));
    }

    #[test]
    fn test_run_state() {
        let state = RunState::new("run-123".to_string(), ExecutionMode::Local);
        assert_eq!(state.status, RunStatus::Created);
        assert!(state.policy.is_none());
    }
}

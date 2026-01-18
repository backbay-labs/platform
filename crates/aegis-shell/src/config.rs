//! Configuration and policy management for Aegis Shell

use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::error::{Result, ShellError};

/// Shell configuration
#[derive(Debug, Clone)]
pub struct ShellConfig {
    /// Path to the loaded policy file (if any)
    pub policy_path: Option<String>,
    /// The loaded policy
    pub policy: Policy,
    /// Ledger directory
    pub ledger_dir: PathBuf,
    /// Receipts directory
    pub receipts_dir: PathBuf,
}

impl ShellConfig {
    /// Load configuration from a policy file
    pub fn load(policy_path: Option<&Path>) -> Result<Self> {
        let policy = if let Some(path) = policy_path {
            if !path.exists() {
                return Err(ShellError::PolicyNotFound(path.to_path_buf()));
            }
            let content = std::fs::read_to_string(path)?;
            serde_yaml::from_str(&content)?
        } else {
            // Try default locations
            let default_paths = [
                ".aegis/policy.yaml",
                ".aegis/policy.yml",
                "aegis-policy.yaml",
            ];

            let mut loaded = None;
            for default_path in &default_paths {
                let path = Path::new(default_path);
                if path.exists() {
                    let content = std::fs::read_to_string(path)?;
                    loaded = Some((default_path.to_string(), serde_yaml::from_str(&content)?));
                    break;
                }
            }

            loaded.map(|(_, p)| p).unwrap_or_default()
        };

        // Default directories
        let base_dir = dirs::data_local_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join("aegis-shell");

        Ok(Self {
            policy_path: policy_path.map(|p| p.to_string_lossy().to_string()),
            policy,
            ledger_dir: base_dir.join("ledger"),
            receipts_dir: base_dir.join("receipts"),
        })
    }
}

/// Security policy for agent execution
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Policy {
    /// Policy version
    #[serde(default = "default_version")]
    pub version: String,

    /// Policy name
    #[serde(default)]
    pub name: String,

    /// Network egress policy
    #[serde(default)]
    pub egress: EgressPolicy,

    /// Filesystem policy
    #[serde(default)]
    pub filesystem: FilesystemPolicy,

    /// Execution policy
    #[serde(default)]
    pub execution: ExecutionPolicy,

    /// Tool policy
    #[serde(default)]
    pub tools: ToolPolicy,

    /// Resource limits
    #[serde(default)]
    pub limits: ResourceLimits,

    /// Action on violation
    #[serde(default)]
    pub on_violation: ViolationAction,
}

fn default_version() -> String {
    "1.0".to_string()
}

impl Default for Policy {
    fn default() -> Self {
        Self {
            version: default_version(),
            name: "default".to_string(),
            egress: EgressPolicy::default(),
            filesystem: FilesystemPolicy::default(),
            execution: ExecutionPolicy::default(),
            tools: ToolPolicy::default(),
            limits: ResourceLimits::default(),
            on_violation: ViolationAction::Cancel,
        }
    }
}

/// Network egress policy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EgressPolicy {
    /// Egress mode
    #[serde(default)]
    pub mode: EgressMode,

    /// Allowed domains (when mode is Allowlist)
    #[serde(default = "default_allowed_domains")]
    pub allowed_domains: Vec<String>,

    /// Explicitly denied domains
    #[serde(default)]
    pub denied_domains: Vec<String>,
}

fn default_allowed_domains() -> Vec<String> {
    vec![
        "api.anthropic.com".to_string(),
        "api.openai.com".to_string(),
        "api.github.com".to_string(),
        "github.com".to_string(),
        "pypi.org".to_string(),
        "files.pythonhosted.org".to_string(),
        "registry.npmjs.org".to_string(),
        "crates.io".to_string(),
    ]
}

impl Default for EgressPolicy {
    fn default() -> Self {
        Self {
            mode: EgressMode::Allowlist,
            allowed_domains: default_allowed_domains(),
            denied_domains: vec![
                "*.onion".to_string(),
                "localhost".to_string(),
                "127.0.0.1".to_string(),
                "10.*".to_string(),
                "192.168.*".to_string(),
                "172.16.*".to_string(),
            ],
        }
    }
}

/// Egress mode
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum EgressMode {
    /// Deny all network access
    DenyAll,
    /// Allow only listed domains
    #[default]
    Allowlist,
    /// Allow all (not recommended)
    Open,
}

/// Filesystem policy
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FilesystemPolicy {
    /// Allowed write paths (prefix match)
    #[serde(default = "default_write_roots", alias = "allowed_write_roots")]
    pub allowed_roots: Vec<String>,

    /// Forbidden paths (blocked even for reading)
    #[serde(default = "default_forbidden_paths")]
    pub forbidden_paths: Vec<String>,
}

fn default_write_roots() -> Vec<String> {
    vec![
        "/workspace".to_string(),
        "/tmp".to_string(),
    ]
}

fn default_forbidden_paths() -> Vec<String> {
    vec![
        "/etc/shadow".to_string(),
        "/etc/passwd".to_string(),
        "~/.ssh".to_string(),
        "~/.aws".to_string(),
        "~/.gnupg".to_string(),
        "~/.config/gcloud".to_string(),
        "~/.kube".to_string(),
        "~/.docker/config.json".to_string(),
    ]
}

impl Default for FilesystemPolicy {
    fn default() -> Self {
        Self {
            allowed_roots: default_write_roots(),
            forbidden_paths: default_forbidden_paths(),
        }
    }
}

/// Execution policy
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ExecutionPolicy {
    /// Allowed commands (empty = all allowed)
    #[serde(default)]
    pub allowed_commands: Vec<String>,

    /// Denied command patterns
    #[serde(default = "default_denied_patterns")]
    pub denied_patterns: Vec<String>,
}

fn default_denied_patterns() -> Vec<String> {
    vec![
        "rm -rf /".to_string(),
        "rm -rf /*".to_string(),
        "curl.*|.*bash".to_string(),
        "wget.*|.*sh".to_string(),
        "dd if=".to_string(),
        "mkfs".to_string(),
        ":(){ :|:& };:".to_string(),  // Fork bomb
    ]
}

/// Tool policy (for MCP/agent tools)
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct ToolPolicy {
    /// Allowed tools (empty = all allowed)
    #[serde(default)]
    pub allowed: Vec<String>,

    /// Denied tools
    #[serde(default)]
    pub denied: Vec<String>,
}

/// Resource limits
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ResourceLimits {
    /// Maximum execution time in seconds
    #[serde(default = "default_max_seconds")]
    pub max_execution_seconds: u64,

    /// Maximum memory in MB
    #[serde(default = "default_max_memory")]
    pub max_memory_mb: u64,

    /// Maximum output size in bytes
    #[serde(default = "default_max_output")]
    pub max_output_bytes: u64,

    /// Maximum number of processes
    #[serde(default = "default_max_processes")]
    pub max_processes: u32,
}

fn default_max_seconds() -> u64 { 300 }
fn default_max_memory() -> u64 { 4096 }
fn default_max_output() -> u64 { 10 * 1024 * 1024 } // 10MB
fn default_max_processes() -> u32 { 100 }

impl Default for ResourceLimits {
    fn default() -> Self {
        Self {
            max_execution_seconds: default_max_seconds(),
            max_memory_mb: default_max_memory(),
            max_output_bytes: default_max_output(),
            max_processes: default_max_processes(),
        }
    }
}

/// Action to take on policy violation
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "snake_case")]
pub enum ViolationAction {
    /// Cancel execution immediately
    #[default]
    Cancel,
    /// Isolate (cut network, continue read-only)
    Isolate,
    /// Escalate for human review
    Escalate,
    /// Run parallel speculative execution
    SpeculateVote,
}

/// Expand tilde in paths
pub fn expand_path(path: &str) -> String {
    if path.starts_with("~/") {
        if let Some(home) = dirs::home_dir() {
            return path.replacen("~", &home.to_string_lossy(), 1);
        }
    }
    path.to_string()
}

/// Use dirs crate for home directory
mod dirs {
    use std::path::PathBuf;

    pub fn home_dir() -> Option<PathBuf> {
        std::env::var_os("HOME").map(PathBuf::from)
    }

    pub fn data_local_dir() -> Option<PathBuf> {
        #[cfg(target_os = "macos")]
        {
            home_dir().map(|h| h.join("Library/Application Support"))
        }
        #[cfg(target_os = "linux")]
        {
            std::env::var_os("XDG_DATA_HOME")
                .map(PathBuf::from)
                .or_else(|| home_dir().map(|h| h.join(".local/share")))
        }
        #[cfg(target_os = "windows")]
        {
            std::env::var_os("LOCALAPPDATA").map(PathBuf::from)
        }
        #[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
        {
            home_dir().map(|h| h.join(".local/share"))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_default_policy() {
        let policy = Policy::default();
        assert_eq!(policy.version, "1.0");
        assert_eq!(policy.egress.mode, EgressMode::Allowlist);
        assert!(!policy.egress.allowed_domains.is_empty());
        assert!(!policy.filesystem.forbidden_paths.is_empty());
    }

    #[test]
    fn test_policy_serialization() {
        let policy = Policy::default();
        let yaml = serde_yaml::to_string(&policy).unwrap();
        assert!(yaml.contains("version:"));
        assert!(yaml.contains("egress:"));

        let parsed: Policy = serde_yaml::from_str(&yaml).unwrap();
        assert_eq!(parsed.version, policy.version);
    }

    #[test]
    fn test_expand_path() {
        let expanded = expand_path("~/.ssh/id_rsa");
        if std::env::var("HOME").is_ok() {
            assert!(!expanded.starts_with("~"));
        }
    }
}

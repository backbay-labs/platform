//! Permission levels and management for Aegis
//!
//! Handles requesting and tracking user permissions for different
//! security capabilities.

use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

use super::config::AegisConfig;

/// Permission levels for Aegis features
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum PermissionLevel {
    /// No special permissions - Wasm sandbox only
    #[default]
    Basic,
    /// Network permissions - DNS/proxy filtering
    Network,
    /// Full permissions - TLS interception, kernel telemetry (Linux)
    Full,
}

impl std::fmt::Display for PermissionLevel {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            PermissionLevel::Basic => write!(f, "basic"),
            PermissionLevel::Network => write!(f, "network"),
            PermissionLevel::Full => write!(f, "full"),
        }
    }
}

/// Individual permission flags
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PermissionFlags {
    /// Wasm sandbox (always available, no permission needed)
    pub wasm_sandbox: bool,
    /// Policy guards (always available)
    pub policy_guards: bool,
    /// Receipt generation (always available)
    pub receipts: bool,
    /// DNS filtering (requires network permission)
    pub dns_filtering: bool,
    /// HTTP proxy (requires network permission)
    pub http_proxy: bool,
    /// TLS interception (requires full permission + user CA trust)
    pub tls_interception: bool,
    /// Kernel telemetry (requires full permission, Linux only)
    pub kernel_telemetry: bool,
}

impl PermissionFlags {
    /// Create flags for basic permission level
    pub fn basic() -> Self {
        Self {
            wasm_sandbox: true,
            policy_guards: true,
            receipts: true,
            dns_filtering: false,
            http_proxy: false,
            tls_interception: false,
            kernel_telemetry: false,
        }
    }

    /// Create flags for network permission level
    pub fn network() -> Self {
        Self {
            wasm_sandbox: true,
            policy_guards: true,
            receipts: true,
            dns_filtering: true,
            http_proxy: true,
            tls_interception: false,
            kernel_telemetry: false,
        }
    }

    /// Create flags for full permission level
    pub fn full() -> Self {
        Self {
            wasm_sandbox: true,
            policy_guards: true,
            receipts: true,
            dns_filtering: true,
            http_proxy: true,
            tls_interception: true,
            kernel_telemetry: cfg!(target_os = "linux"),
        }
    }

    /// Get flags for a given permission level
    pub fn for_level(level: PermissionLevel) -> Self {
        match level {
            PermissionLevel::Basic => Self::basic(),
            PermissionLevel::Network => Self::network(),
            PermissionLevel::Full => Self::full(),
        }
    }
}

/// Persisted permission grants
#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PermissionGrants {
    /// Highest granted permission level
    pub level: PermissionLevel,
    /// When the permission was granted (ISO 8601)
    pub granted_at: Option<String>,
    /// Whether user has seen the permission explanation
    pub explanation_shown: bool,
    /// User explicitly declined higher permissions
    pub declined_upgrade: bool,
}

impl PermissionGrants {
    /// Path to permission grants file
    fn grants_path() -> PathBuf {
        AegisConfig::config_dir().join("permissions.json")
    }

    /// Load grants from disk
    pub fn load() -> Self {
        let path = Self::grants_path();
        if path.exists() {
            if let Ok(content) = fs::read_to_string(&path) {
                if let Ok(grants) = serde_json::from_str(&content) {
                    return grants;
                }
            }
        }
        Self::default()
    }

    /// Save grants to disk
    pub fn save(&self) -> anyhow::Result<()> {
        let path = Self::grants_path();
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)?;
        }
        let content = serde_json::to_string_pretty(self)?;
        fs::write(&path, content)?;
        Ok(())
    }

    /// Grant a permission level
    pub fn grant(&mut self, level: PermissionLevel) -> anyhow::Result<()> {
        self.level = level;
        self.granted_at = Some(
            chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
        );
        self.explanation_shown = true;
        self.save()
    }

    /// Check if a level is granted
    #[allow(dead_code)]
    pub fn has_level(&self, required: PermissionLevel) -> bool {
        match (self.level, required) {
            (PermissionLevel::Full, _) => true,
            (PermissionLevel::Network, PermissionLevel::Basic | PermissionLevel::Network) => true,
            (PermissionLevel::Basic, PermissionLevel::Basic) => true,
            _ => false,
        }
    }

    /// Get the effective permission flags
    pub fn flags(&self) -> PermissionFlags {
        PermissionFlags::for_level(self.level)
    }
}

/// Permission request for frontend
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PermissionRequest {
    /// Requested level
    pub level: PermissionLevel,
    /// Human-readable title
    pub title: String,
    /// Detailed description of what this enables
    pub description: String,
    /// List of capabilities that will be enabled
    pub capabilities: Vec<String>,
    /// Platform-specific notes
    pub platform_notes: Option<String>,
    /// Whether this requires admin/root
    pub requires_admin: bool,
}

impl PermissionRequest {
    /// Create a permission request for network level
    pub fn network() -> Self {
        let platform_notes = if cfg!(target_os = "macos") {
            Some("On macOS, this will prompt for permission to modify network settings.".to_string())
        } else if cfg!(target_os = "linux") {
            Some("On Linux, this may require configuring iptables or using a network namespace.".to_string())
        } else {
            None
        };

        Self {
            level: PermissionLevel::Network,
            title: "Network Monitoring".to_string(),
            description: "Allow Aegis to monitor and filter network traffic from AI agents. \
                         This helps prevent unauthorized data exfiltration and ensures agents \
                         only access approved domains.".to_string(),
            capabilities: vec![
                "DNS query filtering".to_string(),
                "HTTP/HTTPS proxy".to_string(),
                "Domain allowlist enforcement".to_string(),
                "Network activity logging".to_string(),
            ],
            platform_notes,
            requires_admin: false,
        }
    }

    /// Create a permission request for full level
    pub fn full() -> Self {
        let (platform_notes, requires_admin) = if cfg!(target_os = "macos") {
            (
                Some("On macOS, TLS interception requires trusting an Aegis CA certificate \
                     in your Keychain. You will be prompted for your password.".to_string()),
                true,
            )
        } else if cfg!(target_os = "linux") {
            (
                Some("On Linux, full permissions enable kernel-level telemetry via auditd \
                     and may require root access for some features.".to_string()),
                true,
            )
        } else {
            (None, true)
        };

        Self {
            level: PermissionLevel::Full,
            title: "Full Security Monitoring".to_string(),
            description: "Allow Aegis maximum visibility into AI agent behavior. \
                         This enables TLS inspection to see encrypted traffic contents \
                         and kernel-level telemetry for comprehensive auditing.".to_string(),
            capabilities: vec![
                "All Network Monitoring features".to_string(),
                "TLS/HTTPS traffic inspection".to_string(),
                "Kernel-level system call monitoring (Linux)".to_string(),
                "Complete audit trail generation".to_string(),
            ],
            platform_notes,
            requires_admin,
        }
    }
}

/// Status response for frontend
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PermissionStatus {
    /// Current granted level
    pub current_level: PermissionLevel,
    /// Available flags based on current level
    pub flags: PermissionFlags,
    /// Whether upgrade is available
    pub upgrade_available: bool,
    /// Next level that could be requested
    pub next_level: Option<PermissionLevel>,
    /// Platform info
    pub platform: String,
}

impl PermissionStatus {
    /// Build status from current grants
    pub fn from_grants(grants: &PermissionGrants) -> Self {
        let (upgrade_available, next_level) = match grants.level {
            PermissionLevel::Basic => (true, Some(PermissionLevel::Network)),
            PermissionLevel::Network => (true, Some(PermissionLevel::Full)),
            PermissionLevel::Full => (false, None),
        };

        let platform = if cfg!(target_os = "macos") {
            "macos"
        } else if cfg!(target_os = "linux") {
            "linux"
        } else if cfg!(target_os = "windows") {
            "windows"
        } else {
            "unknown"
        };

        Self {
            current_level: grants.level,
            flags: grants.flags(),
            upgrade_available,
            next_level,
            platform: platform.to_string(),
        }
    }
}

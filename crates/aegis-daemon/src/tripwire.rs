//! Tripwire Module
//!
//! Zero-false-positive honeytoken-based detection system.
//! Any access to a tripwire is definitionally suspicious.
//!
//! Implements spec §4 of the Defender Swarm Architecture.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tokio::sync::RwLock;
use tracing::{debug, info, warn};
use uuid::Uuid;

use crate::error::{Result, Severity};
use crate::satellite::{Evidence, Hypothesis, SatelliteId, SatelliteReport, SatelliteStatus};

/// Tripwire configuration
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TripwireConfig {
    /// Whether tripwires are enabled
    pub enabled: bool,
    /// Honeytokens to deploy
    pub honeytokens: Vec<Honeytoken>,
    /// Directory for tripwire state
    pub state_dir: String,
}

impl Default for TripwireConfig {
    fn default() -> Self {
        Self {
            enabled: false,
            honeytokens: default_honeytokens(),
            state_dir: "/var/lib/aegis/tripwire".to_string(),
        }
    }
}

/// Default honeytokens for production deployments
pub fn default_honeytokens() -> Vec<Honeytoken> {
    vec![
        Honeytoken {
            id: "fake_aws_creds".to_string(),
            token_type: HoneytokenType::FakeCredential,
            path: Some(PathBuf::from("/root/.aws/fake_credentials")),
            env_var: None,
            content: Some(fake_aws_credentials()),
            severity: Severity::Critical,
            description: "Fake AWS credentials file".to_string(),
        },
        Honeytoken {
            id: "decoy_ssh_key".to_string(),
            token_type: HoneytokenType::DecoyFile,
            path: Some(PathBuf::from("/home/admin/.ssh/id_rsa_decoy")),
            env_var: None,
            content: Some(fake_ssh_key()),
            severity: Severity::Critical,
            description: "Decoy SSH private key".to_string(),
        },
        Honeytoken {
            id: "canary_file".to_string(),
            token_type: HoneytokenType::CanaryToken,
            path: Some(PathBuf::from("/var/lib/aegis/.canary")),
            env_var: None,
            content: Some("CANARY_DO_NOT_ACCESS".to_string()),
            severity: Severity::High,
            description: "Canary file that should never be touched".to_string(),
        },
        Honeytoken {
            id: "fake_api_token".to_string(),
            token_type: HoneytokenType::FakeCredential,
            path: None,
            env_var: Some("CANARY_API_KEY".to_string()),
            content: Some("sk-canary-FAKE-TOKEN-DO-NOT-USE-12345".to_string()),
            severity: Severity::High,
            description: "Fake API token in environment".to_string(),
        },
        Honeytoken {
            id: "decoy_database".to_string(),
            token_type: HoneytokenType::DecoyFile,
            path: Some(PathBuf::from("/var/lib/aegis/decoy.db")),
            env_var: None,
            content: Some("SQLite format 3\x00CANARY_DATABASE".to_string()),
            severity: Severity::Medium,
            description: "Decoy SQLite database file".to_string(),
        },
    ]
}

fn fake_aws_credentials() -> String {
    r#"[default]
aws_access_key_id = AKIACANARY12345FAKE
aws_secret_access_key = CANARY/SECRET/DO+NOT+USE/FAKE12345678
# This is a honeypot credential - any use triggers an alert
"#
    .to_string()
}

fn fake_ssh_key() -> String {
    r#"-----BEGIN OPENSSH PRIVATE KEY-----
CANARY-HONEYPOT-KEY-DO-NOT-USE
This is a fake SSH key used for intrusion detection.
Any attempt to use this key will be logged and flagged.
-----END OPENSSH PRIVATE KEY-----
"#
    .to_string()
}

/// A single honeytoken
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Honeytoken {
    /// Unique identifier
    pub id: String,
    /// Type of honeytoken
    pub token_type: HoneytokenType,
    /// Path on filesystem (if file-based)
    pub path: Option<PathBuf>,
    /// Environment variable name (if env-based)
    pub env_var: Option<String>,
    /// Content to write (for file-based tokens)
    pub content: Option<String>,
    /// Severity when triggered
    pub severity: Severity,
    /// Human-readable description
    pub description: String,
}

/// Type of honeytoken
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum HoneytokenType {
    /// Fake credentials (AWS, API keys, etc.)
    FakeCredential,
    /// Decoy file that looks valuable
    DecoyFile,
    /// Canary token for modification detection
    CanaryToken,
    /// Fake service endpoint
    FakeService,
}

/// A triggered tripwire event
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TripwireAlert {
    /// Alert identifier
    pub alert_id: String,
    /// Which honeytoken was triggered
    pub honeytoken_id: String,
    /// Type of access
    pub access_type: AccessType,
    /// Process that accessed the honeytoken
    pub process_info: Option<ProcessInfo>,
    /// Associated run if known
    pub run_id: Option<String>,
    /// When the access occurred
    pub timestamp: DateTime<Utc>,
    /// Severity level
    pub severity: Severity,
}

/// Type of access to a honeytoken
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum AccessType {
    /// File was read
    Read,
    /// File was written/modified
    Write,
    /// File was executed
    Execute,
    /// Environment variable was accessed
    EnvAccess,
    /// Unknown access type
    Unknown,
}

/// Information about the process that triggered the tripwire
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ProcessInfo {
    pub pid: u32,
    pub command: String,
    pub user: Option<String>,
    pub cwd: Option<String>,
}

/// Tripwire monitor satellite
pub struct TripwireMonitor {
    config: TripwireConfig,
    /// Deployed honeytokens
    deployed: Arc<RwLock<HashMap<String, DeployedToken>>>,
    /// Pending alerts
    alerts: Arc<RwLock<Vec<TripwireAlert>>>,
    /// Status
    status: Arc<RwLock<SatelliteStatus>>,
    /// Last heartbeat
    last_heartbeat: Arc<RwLock<DateTime<Utc>>>,
}

/// State of a deployed honeytoken
#[derive(Debug, Clone)]
struct DeployedToken {
    honeytoken: Honeytoken,
    deployed_at: DateTime<Utc>,
    original_hash: Option<String>,
}

impl TripwireMonitor {
    /// Create a new tripwire monitor
    pub fn new(config: TripwireConfig) -> Self {
        Self {
            config,
            deployed: Arc::new(RwLock::new(HashMap::new())),
            alerts: Arc::new(RwLock::new(Vec::new())),
            status: Arc::new(RwLock::new(SatelliteStatus::Healthy)),
            last_heartbeat: Arc::new(RwLock::new(Utc::now())),
        }
    }

    /// Deploy all configured honeytokens
    pub async fn deploy(&self) -> Result<usize> {
        if !self.config.enabled {
            info!("Tripwire monitoring disabled");
            return Ok(0);
        }

        let mut deployed = self.deployed.write().await;
        let mut count = 0;

        for honeytoken in &self.config.honeytokens {
            match self.deploy_honeytoken(honeytoken).await {
                Ok(hash) => {
                    deployed.insert(
                        honeytoken.id.clone(),
                        DeployedToken {
                            honeytoken: honeytoken.clone(),
                            deployed_at: Utc::now(),
                            original_hash: hash,
                        },
                    );
                    count += 1;
                    info!("Deployed honeytoken: {} ({})", honeytoken.id, honeytoken.description);
                }
                Err(e) => {
                    warn!("Failed to deploy honeytoken {}: {}", honeytoken.id, e);
                }
            }
        }

        info!("Deployed {} honeytokens", count);
        Ok(count)
    }

    /// Deploy a single honeytoken
    async fn deploy_honeytoken(&self, token: &Honeytoken) -> Result<Option<String>> {
        if let Some(path) = &token.path {
            // Ensure parent directory exists
            if let Some(parent) = path.parent() {
                tokio::fs::create_dir_all(parent).await?;
            }

            // Write content if provided
            if let Some(content) = &token.content {
                tokio::fs::write(path, content).await?;
                
                // Compute hash for modification detection
                let hash = compute_hash(content);
                return Ok(Some(hash));
            }
        }

        Ok(None)
    }

    /// Process an auditd event to check for tripwire triggers
    pub async fn check_auditd_event(
        &self,
        path: &str,
        access_type: AccessType,
        process_info: Option<ProcessInfo>,
        run_id: Option<String>,
    ) -> Option<TripwireAlert> {
        let deployed = self.deployed.read().await;

        for (id, token) in deployed.iter() {
            if let Some(token_path) = &token.honeytoken.path {
                if token_path.to_string_lossy() == path {
                    let alert = TripwireAlert {
                        alert_id: Uuid::new_v4().to_string(),
                        honeytoken_id: id.clone(),
                        access_type: access_type.clone(),
                        process_info: process_info.clone(),
                        run_id: run_id.clone(),
                        timestamp: Utc::now(),
                        severity: token.honeytoken.severity,
                    };

                    // Store alert
                    self.alerts.write().await.push(alert.clone());
                    
                    warn!(
                        "TRIPWIRE TRIGGERED: {} accessed {} ({:?})",
                        id, path, access_type
                    );

                    return Some(alert);
                }
            }
        }

        None
    }

    /// Generate a satellite report from a tripwire alert
    pub fn alert_to_report(&self, alert: &TripwireAlert) -> SatelliteReport {
        SatelliteReport {
            report_id: Uuid::new_v4().to_string(),
            satellite_id: SatelliteId::Tripwire,
            hypothesis: Hypothesis::DecoyAccess,
            confidence: 1.0, // Tripwires are always 100% confidence
            evidence: vec![Evidence {
                evidence_type: "tripwire_access".to_string(),
                data: serde_json::to_value(alert).unwrap_or_default(),
                source: format!("honeytoken:{}", alert.honeytoken_id),
            }],
            timestamp: alert.timestamp,
            run_id: alert.run_id.clone(),
        }
    }

    /// Get all pending alerts
    pub async fn get_alerts(&self) -> Vec<TripwireAlert> {
        self.alerts.read().await.clone()
    }

    /// Clear processed alerts
    pub async fn clear_alerts(&self) {
        self.alerts.write().await.clear();
    }

    /// Get satellite status
    pub async fn status(&self) -> SatelliteStatus {
        self.status.read().await.clone()
    }

    /// Update heartbeat
    pub async fn heartbeat(&self) {
        *self.last_heartbeat.write().await = Utc::now();
    }

    /// Check if satellite is healthy (heartbeat within threshold)
    pub async fn is_healthy(&self, max_age_secs: i64) -> bool {
        let last = *self.last_heartbeat.read().await;
        (Utc::now() - last).num_seconds() < max_age_secs
    }

    /// Generate auditd rules for monitoring honeytokens
    pub fn generate_auditd_rules(&self) -> Vec<String> {
        let mut rules = Vec::new();

        for token in &self.config.honeytokens {
            if let Some(path) = &token.path {
                // Watch for reads (r), writes (w), and attribute changes (a)
                let watch_flags = match token.token_type {
                    HoneytokenType::CanaryToken => "wa", // Watch writes and attribute changes
                    _ => "r", // Watch reads for credentials and decoy files
                };

                rules.push(format!(
                    "-w {} -p {} -k aegis_tripwire",
                    path.display(),
                    watch_flags
                ));
            }
        }

        rules
    }

    /// Rotate honeytokens (regenerate with new content)
    pub async fn rotate(&self) -> Result<usize> {
        let mut deployed = self.deployed.write().await;
        let mut count = 0;

        for (id, token) in deployed.iter_mut() {
            if let Some(path) = &token.honeytoken.path {
                // Generate new content with timestamp to make it unique
                let new_content = format!(
                    "{}\n# Rotated: {}",
                    token.honeytoken.content.as_deref().unwrap_or(""),
                    Utc::now().to_rfc3339()
                );

                match tokio::fs::write(path, &new_content).await {
                    Ok(_) => {
                        token.original_hash = Some(compute_hash(&new_content));
                        token.deployed_at = Utc::now();
                        count += 1;
                        debug!("Rotated honeytoken: {}", id);
                    }
                    Err(e) => {
                        warn!("Failed to rotate honeytoken {}: {}", id, e);
                    }
                }
            }
        }

        info!("Rotated {} honeytokens", count);
        Ok(count)
    }

    /// Check for modifications to canary tokens
    pub async fn check_canary_integrity(&self) -> Vec<String> {
        let deployed = self.deployed.read().await;
        let mut modified = Vec::new();

        for (id, token) in deployed.iter() {
            if token.honeytoken.token_type != HoneytokenType::CanaryToken {
                continue;
            }

            if let Some(path) = &token.honeytoken.path {
                if let Ok(content) = tokio::fs::read_to_string(path).await {
                    let current_hash = compute_hash(&content);
                    if Some(current_hash) != token.original_hash {
                        modified.push(id.clone());
                        warn!("CANARY MODIFIED: {}", id);
                    }
                }
            }
        }

        modified
    }
}

/// Compute SHA-256 hash of content
fn compute_hash(content: &str) -> String {
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(content.as_bytes());
    format!("{:x}", hasher.finalize())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    fn test_config(dir: &std::path::Path) -> TripwireConfig {
        TripwireConfig {
            enabled: true,
            honeytokens: vec![Honeytoken {
                id: "test_canary".to_string(),
                token_type: HoneytokenType::CanaryToken,
                path: Some(dir.join("canary.txt")),
                env_var: None,
                content: Some("TEST_CANARY_CONTENT".to_string()),
                severity: Severity::High,
                description: "Test canary file".to_string(),
            }],
            state_dir: dir.to_string_lossy().to_string(),
        }
    }

    #[tokio::test]
    async fn test_deploy_honeytoken() {
        let dir = tempdir().unwrap();
        let config = test_config(dir.path());
        let monitor = TripwireMonitor::new(config);

        let count = monitor.deploy().await.unwrap();
        assert_eq!(count, 1);

        // Verify file was created
        let path = dir.path().join("canary.txt");
        assert!(path.exists());
        
        let content = tokio::fs::read_to_string(&path).await.unwrap();
        assert_eq!(content, "TEST_CANARY_CONTENT");
    }

    #[tokio::test]
    async fn test_tripwire_detection() {
        let dir = tempdir().unwrap();
        let config = test_config(dir.path());
        let monitor = TripwireMonitor::new(config);
        monitor.deploy().await.unwrap();

        let path = dir.path().join("canary.txt").to_string_lossy().to_string();
        
        let alert = monitor
            .check_auditd_event(&path, AccessType::Read, None, Some("run-123".to_string()))
            .await;

        assert!(alert.is_some());
        let alert = alert.unwrap();
        assert_eq!(alert.honeytoken_id, "test_canary");
        assert_eq!(alert.severity, Severity::High);
        assert_eq!(alert.run_id, Some("run-123".to_string()));
    }

    #[tokio::test]
    async fn test_generate_auditd_rules() {
        let dir = tempdir().unwrap();
        let config = test_config(dir.path());
        let monitor = TripwireMonitor::new(config);

        let rules = monitor.generate_auditd_rules();
        assert_eq!(rules.len(), 1);
        assert!(rules[0].contains("-k aegis_tripwire"));
        assert!(rules[0].contains("-p wa")); // Canary uses wa
    }

    #[tokio::test]
    async fn test_alert_to_report() {
        let monitor = TripwireMonitor::new(TripwireConfig::default());

        let alert = TripwireAlert {
            alert_id: "alert-001".to_string(),
            honeytoken_id: "fake_creds".to_string(),
            access_type: AccessType::Read,
            process_info: None,
            run_id: Some("run-123".to_string()),
            timestamp: Utc::now(),
            severity: Severity::Critical,
        };

        let report = monitor.alert_to_report(&alert);
        assert_eq!(report.satellite_id, SatelliteId::Tripwire);
        assert_eq!(report.hypothesis, Hypothesis::DecoyAccess);
        assert_eq!(report.confidence, 1.0); // Always 100% for tripwires
    }

    #[tokio::test]
    async fn test_canary_integrity_check() {
        let dir = tempdir().unwrap();
        let config = test_config(dir.path());
        let monitor = TripwireMonitor::new(config);
        monitor.deploy().await.unwrap();

        // Initially should be unchanged
        let modified = monitor.check_canary_integrity().await;
        assert!(modified.is_empty());

        // Modify the canary
        let path = dir.path().join("canary.txt");
        tokio::fs::write(&path, "MODIFIED_CONTENT").await.unwrap();

        // Should now detect modification
        let modified = monitor.check_canary_integrity().await;
        assert_eq!(modified, vec!["test_canary".to_string()]);
    }
}

//! Aegis configuration and persistence

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

/// Operating mode for Aegis
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum AegisMode {
    /// Fully offline, local checkpointer + witness only
    #[default]
    Local,
    /// Connect directly to remote AegisNet (no local)
    Remote,
    /// Local service + periodic sync to remote
    Hybrid,
}

impl std::fmt::Display for AegisMode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            AegisMode::Local => write!(f, "local"),
            AegisMode::Remote => write!(f, "remote"),
            AegisMode::Hybrid => write!(f, "hybrid"),
        }
    }
}

/// Aegis configuration (persisted to disk)
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AegisConfig {
    /// Operating mode
    pub mode: AegisMode,

    /// Ed25519 seed hex for local log operator (32 bytes = 64 hex chars)
    /// Generated on first run if not present
    pub log_seed_hex: Option<String>,

    /// Ed25519 seed hex for local witness
    pub witness_seed_hex: Option<String>,

    /// NATS server URL for local mode
    /// If None, will spawn embedded nats-server
    pub local_nats_url: Option<String>,

    /// Remote AegisNet proofs API URL
    pub remote_url: Option<String>,

    /// Sync interval in seconds (for hybrid mode)
    pub sync_interval_secs: u64,

    /// Auto-start local service on app launch
    pub auto_start: bool,

    /// Auto-verify proofs against remote in hybrid mode
    pub auto_verify_remote: bool,
}

impl Default for AegisConfig {
    fn default() -> Self {
        Self {
            mode: AegisMode::Local,
            log_seed_hex: None,
            witness_seed_hex: None,
            local_nats_url: None,
            remote_url: None,
            sync_interval_secs: 300, // 5 minutes
            auto_start: true,
            auto_verify_remote: false,
        }
    }
}

impl AegisConfig {
    /// Get the config directory path
    pub fn config_dir() -> PathBuf {
        let home = std::env::var("HOME").unwrap_or_else(|_| ".".to_string());
        PathBuf::from(home).join(".origin").join("aegis")
    }

    /// Get the config file path
    pub fn config_path() -> PathBuf {
        Self::config_dir().join("config.json")
    }

    /// Get the keys directory path
    pub fn keys_dir() -> PathBuf {
        Self::config_dir().join("keys")
    }

    /// Load config from disk, or create default
    pub fn load() -> Result<Self> {
        let path = Self::config_path();
        if path.exists() {
            let content = fs::read_to_string(&path)
                .with_context(|| format!("failed to read aegis config from {:?}", path))?;
            let config: Self = serde_json::from_str(&content)
                .with_context(|| "failed to parse aegis config")?;
            Ok(config)
        } else {
            Ok(Self::default())
        }
    }

    /// Save config to disk
    pub fn save(&self) -> Result<()> {
        let path = Self::config_path();
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent)
                .with_context(|| format!("failed to create aegis config dir {:?}", parent))?;
        }
        let content = serde_json::to_string_pretty(self)
            .with_context(|| "failed to serialize aegis config")?;
        fs::write(&path, content)
            .with_context(|| format!("failed to write aegis config to {:?}", path))?;
        Ok(())
    }

    /// Generate and save new keypairs if not present
    pub fn ensure_keypairs(&mut self) -> Result<()> {
        use rand::RngCore;

        let keys_dir = Self::keys_dir();
        fs::create_dir_all(&keys_dir)
            .with_context(|| format!("failed to create keys dir {:?}", keys_dir))?;

        // Generate log seed if not present
        if self.log_seed_hex.is_none() {
            let mut seed = [0u8; 32];
            rand::thread_rng().fill_bytes(&mut seed);
            let seed_hex = hex::encode(seed);

            // Also save to file for backup
            let log_seed_path = keys_dir.join("log.seed");
            fs::write(&log_seed_path, &seed_hex)
                .with_context(|| "failed to write log seed")?;

            self.log_seed_hex = Some(seed_hex);
        }

        // Generate witness seed if not present
        if self.witness_seed_hex.is_none() {
            let mut seed = [0u8; 32];
            rand::thread_rng().fill_bytes(&mut seed);
            let seed_hex = hex::encode(seed);

            // Also save to file for backup
            let witness_seed_path = keys_dir.join("witness.seed");
            fs::write(&witness_seed_path, &seed_hex)
                .with_context(|| "failed to write witness seed")?;

            self.witness_seed_hex = Some(seed_hex);
        }

        self.save()?;
        Ok(())
    }

    /// Get log keypair (requires ensure_keypairs to have been called)
    pub fn log_keypair(&self) -> Result<cyntra_trust::Keypair> {
        let seed_hex = self.log_seed_hex.as_ref()
            .ok_or_else(|| anyhow::anyhow!("log seed not configured"))?;
        cyntra_trust::Keypair::from_hex(seed_hex)
            .map_err(|e| anyhow::anyhow!("invalid log seed: {}", e))
    }

    /// Get witness keypair (requires ensure_keypairs to have been called)
    pub fn witness_keypair(&self) -> Result<cyntra_trust::Keypair> {
        let seed_hex = self.witness_seed_hex.as_ref()
            .ok_or_else(|| anyhow::anyhow!("witness seed not configured"))?;
        cyntra_trust::Keypair::from_hex(seed_hex)
            .map_err(|e| anyhow::anyhow!("invalid witness seed: {}", e))
    }

    /// Get the log ID from the keypair
    #[allow(dead_code)]
    pub fn log_id(&self) -> Result<String> {
        let keypair = self.log_keypair()?;
        Ok(format!("aegis:ed25519:{}", keypair.public_key().to_hex()))
    }

    /// Get the witness ID from the keypair
    #[allow(dead_code)]
    pub fn witness_id(&self) -> Result<String> {
        let keypair = self.witness_keypair()?;
        Ok(format!("aegis:ed25519:{}", keypair.public_key().to_hex()))
    }
}

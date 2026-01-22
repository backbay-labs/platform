// crates/workcell-os/src/config.rs
use clap::Parser;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Parser, Debug)]
#[command(name = "workcell-os")]
#[command(about = "Remote desktop UI for Cyntra workcells")]
pub struct Args {
    /// Path to workcell-os.config.json
    #[arg(long)]
    pub config: PathBuf,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkcellOSConfig {
    pub workcell_id: String,
    pub workcell_path: PathBuf,
    pub issue_id: String,
    pub toolchain: Option<String>,
    pub aegis_policy: String,
    #[serde(default)]
    pub vsock_cid: Option<u32>,
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_width")]
    pub width: u32,
    #[serde(default = "default_height")]
    pub height: u32,
}

fn default_theme() -> String {
    "gold-steel".to_string()
}

fn default_width() -> u32 {
    1920
}

fn default_height() -> u32 {
    1080
}

impl WorkcellOSConfig {
    pub fn load(path: &PathBuf) -> anyhow::Result<Self> {
        let content = std::fs::read_to_string(path)?;
        let config: Self = serde_json::from_str(&content)?;
        Ok(config)
    }
}

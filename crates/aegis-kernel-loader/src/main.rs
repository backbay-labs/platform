//! Aegis Kernel Loader
//!
//! A tiny, privileged service that applies kernel primitives (AppArmor profiles,
//! nftables rules) that require root privileges.
//!
//! This service runs as root and receives commands from the unprivileged
//! aegis-daemon via Unix socket. It validates all inputs and applies only
//! pre-compiled, bounded artifacts.
//!
//! Security model:
//! - Runs as root (required for apparmor_parser, nft)
//! - Accepts only JSON-RPC requests from daemon socket
//! - All artifacts must be well-formed and pre-validated
//! - No arbitrary command execution - only specific primitive applications
//!
//! Supported primitives:
//! - AppArmor profiles via `apparmor_parser`
//! - nftables rulesets via `nft`
//! - Systemd scope property changes via `systemctl`

use std::path::PathBuf;
use std::process::Command;

use anyhow::{anyhow, Context, Result};
use clap::Parser;
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{UnixListener, UnixStream};
use tracing::{debug, error, info, warn};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

/// Maximum allowed size for uploaded AppArmor profiles (bytes)
const MAX_APPARMOR_PROFILE_BYTES: usize = 256 * 1024;
/// Maximum allowed size for uploaded nftables rulesets (bytes)
const MAX_NFTABLES_RULESET_BYTES: usize = 256 * 1024;

/// Aegis Kernel Loader - Privileged primitive loader
#[derive(Parser, Debug)]
#[command(name = "aegis-kernel-loader")]
#[command(about = "Applies kernel primitives (AppArmor, nftables) for Aegis")]
#[command(version)]
struct Args {
    /// Path to Unix socket
    #[arg(short, long, default_value = "/run/aegis/kernel-loader.sock")]
    socket: PathBuf,

    /// Path to artifact directory
    #[arg(short, long, default_value = "/var/lib/aegis/artifacts")]
    artifact_dir: PathBuf,

    /// Log level (trace, debug, info, warn, error)
    #[arg(short, long, default_value = "info")]
    log_level: String,
}

/// RPC request
#[derive(Debug, Deserialize)]
struct RpcRequest {
    jsonrpc: String,
    method: String,
    params: serde_json::Value,
    id: i64,
}

/// RPC response
#[derive(Debug, Serialize)]
struct RpcResponse {
    jsonrpc: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<RpcError>,
    id: i64,
}

#[derive(Debug, Serialize)]
struct RpcError {
    code: i32,
    message: String,
}

impl RpcResponse {
    fn success(id: i64, result: serde_json::Value) -> Self {
        Self {
            jsonrpc: "2.0".to_string(),
            result: Some(result),
            error: None,
            id,
        }
    }

    fn error(id: i64, code: i32, message: String) -> Self {
        Self {
            jsonrpc: "2.0".to_string(),
            result: None,
            error: Some(RpcError { code, message }),
            id,
        }
    }
}

/// Apply AppArmor profile request
#[derive(Debug, Deserialize)]
struct ApplyAppArmorParams {
    /// Run ID (for logging/attribution)
    run_id: String,
    /// Profile content (validated AppArmor profile)
    profile_content: String,
    /// Whether to replace existing profile
    #[serde(default)]
    replace: bool,
}

/// Remove AppArmor profile request
#[derive(Debug, Deserialize)]
struct RemoveAppArmorParams {
    /// Profile name to remove
    profile_name: String,
}

/// Apply nftables ruleset request
#[derive(Debug, Deserialize)]
struct ApplyNftablesParams {
    /// Run ID (for logging/attribution)
    run_id: String,
    /// Ruleset content (validated nftables rules)
    ruleset_content: String,
    /// Table name
    table_name: String,
}

/// Remove nftables table request
#[derive(Debug, Deserialize)]
struct RemoveNftablesParams {
    /// Table name to remove
    table_name: String,
    /// Address family (inet, ip, ip6)
    #[serde(default = "default_family")]
    family: String,
}

fn default_family() -> String {
    "inet".to_string()
}

/// Modify systemd scope request
#[derive(Debug, Deserialize)]
struct ModifyScopeParams {
    /// Run ID (maps to scope name)
    run_id: String,
    /// Properties to set
    properties: Vec<ScopeProperty>,
}

#[derive(Debug, Deserialize)]
struct ScopeProperty {
    name: String,
    value: String,
}

/// State for the kernel loader
struct LoaderState {
    artifact_dir: PathBuf,
}

impl LoaderState {
    fn new(artifact_dir: PathBuf) -> Self {
        Self { artifact_dir }
    }

    fn validate_run_id(&self, run_id: &str) -> Result<()> {
        if run_id.is_empty() || run_id.len() > 128 {
            return Err(anyhow!("Invalid run_id length"));
        }
        if !run_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
        {
            return Err(anyhow!("Invalid run_id characters"));
        }
        Ok(())
    }

    fn validate_table_name(&self, table_name: &str) -> Result<()> {
        if table_name.is_empty() || table_name.len() > 64 {
            return Err(anyhow!("Invalid table name length"));
        }
        if !table_name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
        {
            return Err(anyhow!("Invalid table name characters"));
        }
        Ok(())
    }

    fn validate_apparmor_profile(&self, run_id: &str, content: &str) -> Result<()> {
        if content.as_bytes().len() > MAX_APPARMOR_PROFILE_BYTES {
            return Err(anyhow!(
                "AppArmor profile too large ({} bytes, max {})",
                content.as_bytes().len(),
                MAX_APPARMOR_PROFILE_BYTES
            ));
        }

        let expected_profile_name = format!("aegis-run-{}", run_id);
        let mut profile_lines = 0usize;
        let mut profile_name_ok = false;

        for line in content.lines() {
            let trimmed = line.trim_start();
            if trimmed.starts_with("profile ") {
                profile_lines += 1;
                if trimmed.contains(&format!("profile {}", expected_profile_name)) {
                    profile_name_ok = true;
                }
            }
        }

        if profile_lines != 1 {
            return Err(anyhow!(
                "Invalid AppArmor profile: expected exactly 1 profile stanza, found {}",
                profile_lines
            ));
        }
        if !profile_name_ok {
            return Err(anyhow!(
                "Invalid AppArmor profile: expected profile name '{}'",
                expected_profile_name
            ));
        }

        Ok(())
    }

    fn validate_nftables_ruleset(&self, table_name: &str, content: &str) -> Result<()> {
        if content.as_bytes().len() > MAX_NFTABLES_RULESET_BYTES {
            return Err(anyhow!(
                "nftables ruleset too large ({} bytes, max {})",
                content.as_bytes().len(),
                MAX_NFTABLES_RULESET_BYTES
            ));
        }

        let lower = content.to_lowercase();
        let forbidden = [
            "flush ruleset",
            "delete table",
            "flush table",
            "delete chain",
            "flush chain",
            "include",
        ];
        for needle in forbidden {
            if lower.contains(needle) {
                return Err(anyhow!("Dangerous nftables directive not allowed: '{}'", needle));
            }
        }

        // Ensure the script only declares the expected table.
        for line in content.lines() {
            let trimmed = line.trim_start();
            if trimmed.starts_with("table ") && !trimmed.starts_with(&format!("table inet {} ", table_name)) {
                return Err(anyhow!(
                    "nftables ruleset declares unexpected table (expected table inet {} ...): '{}'",
                    table_name,
                    trimmed
                ));
            }
        }

        Ok(())
    }

    /// Apply an AppArmor profile
    fn apply_apparmor(&self, params: &ApplyAppArmorParams) -> Result<serde_json::Value> {
        self.validate_run_id(&params.run_id)?;
        self.validate_apparmor_profile(&params.run_id, &params.profile_content)?;

        // Write profile to temp file
        let profile_path = self.artifact_dir.join(format!("apparmor-{}.profile", params.run_id));
        std::fs::write(&profile_path, &params.profile_content)
            .context("Failed to write AppArmor profile")?;

        // Apply profile using apparmor_parser
        let mut cmd = Command::new("apparmor_parser");
        
        if params.replace {
            cmd.arg("--replace");
        } else {
            cmd.arg("--add");
        }
        
        cmd.arg(&profile_path);
        
        let output = cmd.output().context("Failed to execute apparmor_parser")?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            error!("apparmor_parser failed: {}", stderr);
            return Err(anyhow!("apparmor_parser failed: {}", stderr));
        }

        info!("Applied AppArmor profile for run {}", params.run_id);

        Ok(serde_json::json!({
            "status": "applied",
            "profile_path": profile_path.to_string_lossy(),
        }))
    }

    /// Remove an AppArmor profile
    fn remove_apparmor(&self, params: &RemoveAppArmorParams) -> Result<serde_json::Value> {
        // Validate profile name (no path traversal)
        if params.profile_name.contains("..") || params.profile_name.contains('/') {
            return Err(anyhow!("Invalid profile name"));
        }

        let output = Command::new("apparmor_parser")
            .arg("--remove")
            .arg(&params.profile_name)
            .output()
            .context("Failed to execute apparmor_parser")?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            // Profile not loaded is not an error
            if !stderr.contains("not found") {
                warn!("apparmor_parser remove failed: {}", stderr);
            }
        }

        info!("Removed AppArmor profile: {}", params.profile_name);

        Ok(serde_json::json!({
            "status": "removed",
            "profile_name": params.profile_name,
        }))
    }

    /// Apply an nftables ruleset
    fn apply_nftables(&self, params: &ApplyNftablesParams) -> Result<serde_json::Value> {
        self.validate_run_id(&params.run_id)?;
        self.validate_table_name(&params.table_name)?;
        self.validate_nftables_ruleset(&params.table_name, &params.ruleset_content)?;

        // Validate ruleset (basic sanity checks)
        if params.ruleset_content.is_empty() {
            return Err(anyhow!("Empty nftables ruleset"));
        }

        // Write ruleset to temp file
        let ruleset_path = self.artifact_dir.join(format!("nftables-{}.nft", params.run_id));
        std::fs::write(&ruleset_path, &params.ruleset_content)
            .context("Failed to write nftables ruleset")?;

        // Apply ruleset using nft
        let output = Command::new("nft")
            .arg("-f")
            .arg(&ruleset_path)
            .output()
            .context("Failed to execute nft")?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            error!("nft failed: {}", stderr);
            return Err(anyhow!("nft failed: {}", stderr));
        }

        info!("Applied nftables ruleset for run {}", params.run_id);

        Ok(serde_json::json!({
            "status": "applied",
            "ruleset_path": ruleset_path.to_string_lossy(),
        }))
    }

    /// Remove an nftables table
    fn remove_nftables(&self, params: &RemoveNftablesParams) -> Result<serde_json::Value> {
        // Validate table name (no special characters)
        if !params.table_name.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '-') {
            return Err(anyhow!("Invalid table name"));
        }

        let output = Command::new("nft")
            .arg("delete")
            .arg("table")
            .arg(&params.family)
            .arg(&params.table_name)
            .output()
            .context("Failed to execute nft")?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            // Table not exists is not an error
            if !stderr.contains("No such file") && !stderr.contains("does not exist") {
                warn!("nft delete table failed: {}", stderr);
            }
        }

        info!("Removed nftables table: {}/{}", params.family, params.table_name);

        Ok(serde_json::json!({
            "status": "removed",
            "table_name": params.table_name,
        }))
    }

    /// Modify systemd scope properties
    fn modify_scope(&self, params: &ModifyScopeParams) -> Result<serde_json::Value> {
        // Validate run_id (maps to scope name)
        if !params.run_id.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '-') {
            return Err(anyhow!("Invalid run_id for scope"));
        }

        let scope_name = format!("aegis-run-{}.scope", params.run_id);

        // Build property arguments
        let mut cmd = Command::new("systemctl");
        cmd.arg("set-property").arg(&scope_name);

        for prop in &params.properties {
            // Validate property names (only allow known safe properties)
            let allowed_properties = [
                "MemoryMax",
                "MemoryHigh",
                "CPUQuota",
                "IPAddressAllow",
                "IPAddressDeny",
                "DeviceAllow",
                "DevicePolicy",
            ];

            if !allowed_properties.contains(&prop.name.as_str()) {
                return Err(anyhow!("Property '{}' not in allowlist", prop.name));
            }

            cmd.arg(format!("{}={}", prop.name, prop.value));
        }

        let output = cmd.output().context("Failed to execute systemctl")?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            error!("systemctl set-property failed: {}", stderr);
            return Err(anyhow!("systemctl set-property failed: {}", stderr));
        }

        info!("Modified scope {} with {} properties", scope_name, params.properties.len());

        Ok(serde_json::json!({
            "status": "modified",
            "scope_name": scope_name,
            "properties_set": params.properties.len(),
        }))
    }

    /// Health check
    fn health(&self) -> Result<serde_json::Value> {
        // Check if running as root
        let is_root = nix::unistd::geteuid().is_root();

        // Check if required tools are available
        let apparmor_available = which::which("apparmor_parser").is_ok();
        let nft_available = which::which("nft").is_ok();
        let systemctl_available = which::which("systemctl").is_ok();

        Ok(serde_json::json!({
            "status": "healthy",
            "version": env!("CARGO_PKG_VERSION"),
            "is_root": is_root,
            "tools": {
                "apparmor_parser": apparmor_available,
                "nft": nft_available,
                "systemctl": systemctl_available,
            }
        }))
    }
}

/// Handle a single client connection
async fn handle_connection(
    stream: UnixStream,
    state: &LoaderState,
) -> Result<()> {
    let (reader, mut writer) = stream.into_split();
    let mut reader = BufReader::new(reader);
    let mut line = String::new();

    loop {
        line.clear();
        let bytes_read = reader.read_line(&mut line).await?;

        if bytes_read == 0 {
            break;
        }

        let request: RpcRequest = match serde_json::from_str(&line) {
            Ok(req) => req,
            Err(e) => {
                let response = RpcResponse::error(0, -32700, format!("Parse error: {}", e));
                let response_json = serde_json::to_string(&response)? + "\n";
                writer.write_all(response_json.as_bytes()).await?;
                continue;
            }
        };

        debug!("Received request: {:?}", request.method);

        let response = match request.method.as_str() {
            "kernel.apply_apparmor" => {
                match serde_json::from_value::<ApplyAppArmorParams>(request.params.clone()) {
                    Ok(params) => match state.apply_apparmor(&params) {
                        Ok(result) => RpcResponse::success(request.id, result),
                        Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
                    },
                    Err(e) => RpcResponse::error(request.id, -32602, format!("Invalid params: {}", e)),
                }
            }
            "kernel.remove_apparmor" => {
                match serde_json::from_value::<RemoveAppArmorParams>(request.params.clone()) {
                    Ok(params) => match state.remove_apparmor(&params) {
                        Ok(result) => RpcResponse::success(request.id, result),
                        Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
                    },
                    Err(e) => RpcResponse::error(request.id, -32602, format!("Invalid params: {}", e)),
                }
            }
            "kernel.apply_nftables" => {
                match serde_json::from_value::<ApplyNftablesParams>(request.params.clone()) {
                    Ok(params) => match state.apply_nftables(&params) {
                        Ok(result) => RpcResponse::success(request.id, result),
                        Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
                    },
                    Err(e) => RpcResponse::error(request.id, -32602, format!("Invalid params: {}", e)),
                }
            }
            "kernel.remove_nftables" => {
                match serde_json::from_value::<RemoveNftablesParams>(request.params.clone()) {
                    Ok(params) => match state.remove_nftables(&params) {
                        Ok(result) => RpcResponse::success(request.id, result),
                        Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
                    },
                    Err(e) => RpcResponse::error(request.id, -32602, format!("Invalid params: {}", e)),
                }
            }
            "kernel.modify_scope" => {
                match serde_json::from_value::<ModifyScopeParams>(request.params.clone()) {
                    Ok(params) => match state.modify_scope(&params) {
                        Ok(result) => RpcResponse::success(request.id, result),
                        Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
                    },
                    Err(e) => RpcResponse::error(request.id, -32602, format!("Invalid params: {}", e)),
                }
            }
            "kernel.health" => match state.health() {
                Ok(result) => RpcResponse::success(request.id, result),
                Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
            },
            _ => RpcResponse::error(request.id, -32601, format!("Method not found: {}", request.method)),
        };

        let response_json = serde_json::to_string(&response)? + "\n";
        writer.write_all(response_json.as_bytes()).await?;
    }

    Ok(())
}

#[tokio::main]
async fn main() -> Result<()> {
    let args = Args::parse();

    // Initialize tracing
    let filter = EnvFilter::try_from_default_env()
        .unwrap_or_else(|_| EnvFilter::new(&args.log_level));

    tracing_subscriber::registry()
        .with(filter)
        .with(tracing_subscriber::fmt::layer())
        .init();

    info!("Aegis Kernel Loader starting");

    // Check if running as root
    if !nix::unistd::geteuid().is_root() {
        error!("aegis-kernel-loader must run as root");
        return Err(anyhow!("Not running as root"));
    }

    // Ensure artifact directory exists
    std::fs::create_dir_all(&args.artifact_dir)
        .context("Failed to create artifact directory")?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        // Ensure artifacts are not writable by other users (root-only by default).
        let _ = std::fs::set_permissions(&args.artifact_dir, std::fs::Permissions::from_mode(0o700));
    }

    // Remove existing socket
    if args.socket.exists() {
        std::fs::remove_file(&args.socket)?;
    }

    // Ensure parent directory exists
    if let Some(parent) = args.socket.parent() {
        std::fs::create_dir_all(parent)?;
    }

    // Create loader state
    let state = LoaderState::new(args.artifact_dir);

    // Bind Unix socket
    let listener = UnixListener::bind(&args.socket)?;

    // Set socket permissions (only root and aegis group can access)
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let perms = std::fs::Permissions::from_mode(0o660);
        std::fs::set_permissions(&args.socket, perms)?;
    }

    info!("Listening on {:?}", args.socket);

    loop {
        match listener.accept().await {
            Ok((stream, _addr)) => {
                if let Err(e) = handle_connection(stream, &state).await {
                    error!("Connection error: {}", e);
                }
            }
            Err(e) => {
                error!("Accept error: {}", e);
            }
        }
    }
}

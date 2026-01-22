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

use std::collections::HashMap;
use std::io::ErrorKind;
use std::path::PathBuf;
use std::process::Command;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use anyhow::{anyhow, Context, Result};
use clap::Parser;
use ipnet::IpNet;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{UnixListener, UnixStream};
use tracing::{debug, error, info, warn};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

use cyntra_trust::{Keypair, PublicKey, Signature, canonicalize_json, sha256};

/// Maximum allowed size for uploaded AppArmor profiles (bytes)
const MAX_APPARMOR_PROFILE_BYTES: usize = 256 * 1024;
/// Maximum allowed size for uploaded nftables rulesets (bytes)
const MAX_NFTABLES_RULESET_BYTES: usize = 256 * 1024;
/// Domain separator for daemon-signed kernel-loader RPC requests
const KERNEL_LOADER_RPC_DOMAIN: &[u8] = b"AegisKernelLoaderRpcV1";
/// Domain separator for kernel-loader-signed result payloads (for verifiable receipts)
const KERNEL_LOADER_RESULT_DOMAIN: &[u8] = b"AegisKernelLoaderResultV1";
/// Maximum length of request nonce (replay protection)
const MAX_RPC_NONCE_LEN: usize = 128;
/// Max number of cached nonces before pruning
const MAX_RPC_NONCE_CACHE: usize = 8192;
/// Cache TTL for seen nonces (milliseconds)
const RPC_NONCE_TTL_MS: u64 = 10 * 60 * 1000;

/// Aegis Kernel Loader - Privileged primitive loader
#[derive(Parser, Debug)]
#[command(name = "aegis-kernel-loader")]
#[command(about = "Applies kernel primitives (AppArmor, nftables) for Aegis")]
#[command(version)]
struct Args {
    /// Path to Unix socket
    #[arg(short, long, default_value = "/run/aegis-kernel-loader/kernel-loader.sock")]
    socket: PathBuf,

    /// Path to artifact directory
    #[arg(short, long, default_value = "/var/lib/aegis/artifacts")]
    artifact_dir: PathBuf,

    /// Allowed daemon user (peer credentials)
    ///
    /// Should match the `aegis-daemon` service user.
    #[arg(long, default_value = "aegis")]
    allowed_user: String,

    /// Allowed daemon group (socket group ownership)
    ///
    /// Should match the `aegis-daemon` service group.
    #[arg(long, default_value = "aegis")]
    allowed_group: String,

    /// (Linux only) Require the connecting peer's executable basename to match.
    ///
    /// Set to empty string to disable the executable check.
    #[arg(long, default_value = "aegis-daemon")]
    allowed_exe_basename: String,

    /// Require signed RPC requests (Ed25519 over canonical JSON + nonce).
    ///
    /// When enabled, callers must include an `auth` object on each JSON-RPC request and
    /// signatures must verify against the configured daemon public key.
    #[arg(long, default_value_t = false)]
    require_signed_requests: bool,

    /// Trusted daemon public key (hex, 32 bytes; 0x prefix allowed).
    #[arg(long)]
    daemon_public_key_hex: Option<String>,

    /// Path to a file containing the trusted daemon public key (hex, 32 bytes; 0x prefix allowed).
    #[arg(long)]
    daemon_public_key_file: Option<PathBuf>,

    /// Maximum clock skew for signed requests in milliseconds.
    #[arg(long, default_value_t = 60_000)]
    max_auth_skew_ms: u64,

    /// Disable signing kernel-loader result payloads.
    #[arg(long, default_value_t = false)]
    disable_response_signing: bool,

    /// Response signing seed (hex, 32 bytes; 0x prefix allowed).
    #[arg(long)]
    response_signing_seed_hex: Option<String>,

    /// Path to a file containing the response signing seed (hex, 32 bytes; 0x prefix allowed).
    ///
    /// If the file does not exist, the kernel-loader will generate a seed and write it (0600).
    #[arg(long)]
    response_signing_seed_file: Option<PathBuf>,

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
    #[serde(default)]
    auth: Option<RpcAuth>,
}

/// Optional request authentication (daemon-signed)
#[derive(Debug, Deserialize)]
struct RpcAuth {
    /// Hex-encoded Ed25519 public key (32 bytes; 0x prefix allowed)
    public_key_hex: String,
    /// Unix epoch timestamp in milliseconds
    timestamp_ms: u64,
    /// Unique nonce for replay protection
    nonce: String,
    /// Hex-encoded Ed25519 signature (64 bytes; 0x prefix allowed)
    signature: String,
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

/// Apply per-run egress filtering using a cgroup-scoped nftables template.
///
/// This avoids accepting arbitrary nftables scripts from unprivileged callers and
/// limits blast radius to the run's systemd scope cgroup.
#[derive(Debug, Deserialize)]
struct ApplyNftablesCgroupEgressParams {
    /// Run ID (for logging/attribution)
    run_id: String,
    /// Egress mode
    mode: NftablesEgressMode,
    /// Allowed destination CIDRs/IPs (used in allowlist mode)
    #[serde(default)]
    allowed_destinations: Vec<String>,
    /// Allowed loopback TCP destination ports (optional). When empty, all loopback is allowed
    /// for backwards compatibility. When non-empty, loopback is permitted only to these ports.
    #[serde(default)]
    loopback_tcp_ports: Vec<u16>,
    /// Allowed loopback UDP destination ports (optional). When empty, all loopback is allowed
    /// for backwards compatibility. When non-empty, loopback is permitted only to these ports.
    #[serde(default)]
    loopback_udp_ports: Vec<u16>,
}

fn default_true() -> bool {
    true
}

/// Apply per-run transparent redirection using a cgroup-scoped nftables template.
///
/// This forces DNS (udp/53) and HTTP(S) (tcp/80,443) flows through the local
/// Aegis proxy ports, enabling domain-based policy enforcement while keeping
/// rules scoped to the run's cgroup.
#[derive(Debug, Deserialize)]
struct ApplyNftablesCgroupRedirectParams {
    /// Run ID (for logging/attribution)
    run_id: String,
    /// Whether redirection is enabled (false = remove table)
    #[serde(default = "default_true")]
    enabled: bool,
    /// Local DNS proxy port (required when enabled=true)
    #[serde(default)]
    dns_port: Option<u16>,
    /// Local HTTP proxy port (required when enabled=true)
    #[serde(default)]
    proxy_port: Option<u16>,
}

#[derive(Debug, Deserialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
enum NftablesEgressMode {
    Open,
    Allowlist,
    DenyAll,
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

#[derive(Clone)]
struct ResponseSigning {
    keypair: Keypair,
    signer_node_id: String,
}

/// State for the kernel loader
struct LoaderState {
    artifact_dir: PathBuf,
    auth: RequestAuthConfig,
    response_signing: Option<ResponseSigning>,
}

struct RequestAuthConfig {
    require_signed: bool,
    trusted_daemon_pubkey: Option<PublicKey>,
    max_skew_ms: u64,
    seen_nonces: Mutex<HashMap<String, u64>>,
}

impl RequestAuthConfig {
    fn disabled() -> Self {
        Self {
            require_signed: false,
            trusted_daemon_pubkey: None,
            max_skew_ms: 60_000,
            seen_nonces: Mutex::new(HashMap::new()),
        }
    }
}

fn normalize_hex(input: &str) -> String {
    input
        .trim()
        .strip_prefix("0x")
        .unwrap_or(input.trim())
        .to_ascii_lowercase()
}

fn now_ms() -> Result<u64> {
    Ok(SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .context("Failed to read system time")?
        .as_millis() as u64)
}

fn validate_nonce(nonce: &str) -> Result<()> {
    if nonce.is_empty() || nonce.len() > MAX_RPC_NONCE_LEN {
        return Err(anyhow!("Invalid auth nonce length"));
    }
    if !nonce
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_' || c == ':')
    {
        return Err(anyhow!("Invalid auth nonce characters"));
    }
    Ok(())
}

fn load_or_generate_signing_seed(path: &PathBuf) -> Result<Keypair> {
    match std::fs::read_to_string(path) {
        Ok(contents) => {
            let normalized = normalize_hex(&contents);
            Keypair::from_hex(&normalized)
                .with_context(|| format!("Invalid signing seed file {}", path.display()))
        }
        Err(e) if e.kind() == ErrorKind::NotFound => {
            let keypair = Keypair::generate();
            let seed_hex = keypair.to_hex();

            if let Some(parent) = path.parent() {
                std::fs::create_dir_all(parent)?;
            }

            let tmp = path.with_extension("tmp");
            std::fs::write(&tmp, format!("{}\n", seed_hex))?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600));
            }
            std::fs::rename(&tmp, path)?;
            Ok(keypair)
        }
        Err(e) => Err(anyhow!("Failed to read signing seed file {}: {}", path.display(), e)),
    }
}

fn response_signing_from_keypair(keypair: Keypair) -> ResponseSigning {
    let signer_node_id = format!("aegis:ed25519:{}", keypair.public_key().to_hex());
    ResponseSigning { keypair, signer_node_id }
}

impl LoaderState {
    fn new(artifact_dir: PathBuf) -> Self {
        Self::new_with_auth(artifact_dir, RequestAuthConfig::disabled(), None)
    }

    fn new_with_auth(
        artifact_dir: PathBuf,
        auth: RequestAuthConfig,
        response_signing: Option<ResponseSigning>,
    ) -> Self {
        Self {
            artifact_dir,
            auth,
            response_signing,
        }
    }

    fn signing_bytes_for_request(&self, request: &RpcRequest, auth: &RpcAuth) -> Result<Vec<u8>> {
        let to_sign = serde_json::json!({
            "jsonrpc": request.jsonrpc.clone(),
            "method": request.method.clone(),
            "params": request.params.clone(),
            "id": request.id,
            "timestamp_ms": auth.timestamp_ms,
            "nonce": auth.nonce.clone(),
        });

        let canonical = canonicalize_json(&to_sign)
            .map_err(|e| anyhow!("Failed to canonicalize auth payload: {e}"))?;
        let digest = sha256(canonical.as_bytes());

        let mut msg = Vec::with_capacity(KERNEL_LOADER_RPC_DOMAIN.len() + 1 + 32);
        msg.extend_from_slice(KERNEL_LOADER_RPC_DOMAIN);
        msg.push(0x00);
        msg.extend_from_slice(digest.as_bytes());
        Ok(msg)
    }

    fn verify_request_auth(&self, request: &RpcRequest) -> Result<()> {
        // Always allow health checks (still gated by SO_PEERCRED uid/gid).
        if request.method == "kernel.health" {
            return Ok(());
        }

        let require_signed = self.auth.require_signed;
        let Some(trusted) = self.auth.trusted_daemon_pubkey.as_ref() else {
            if require_signed {
                return Err(anyhow!(
                    "Signed requests are required but no daemon public key is configured"
                ));
            }
            return Ok(());
        };

        let Some(auth) = request.auth.as_ref() else {
            if require_signed {
                return Err(anyhow!("Missing request auth"));
            }
            return Ok(());
        };

        let trusted_hex = normalize_hex(&trusted.to_hex());
        let claimed_hex = normalize_hex(&auth.public_key_hex);
        if claimed_hex != trusted_hex {
            return Err(anyhow!("Auth public key does not match trusted daemon key"));
        }

        validate_nonce(&auth.nonce)?;

        let now = now_ms()?;
        let skew = if now >= auth.timestamp_ms {
            now - auth.timestamp_ms
        } else {
            auth.timestamp_ms - now
        };
        if skew > self.auth.max_skew_ms {
            return Err(anyhow!(
                "Auth timestamp skew {}ms exceeds max {}ms",
                skew,
                self.auth.max_skew_ms
            ));
        }

        let sign_bytes = self.signing_bytes_for_request(request, auth)?;
        let sig = Signature::from_hex(&auth.signature)
            .map_err(|e| anyhow!("Invalid auth signature: {e}"))?;
        if !trusted.verify(&sign_bytes, &sig) {
            return Err(anyhow!("Invalid request signature"));
        }

        let cache_key = format!("{}:{}", trusted_hex, &auth.nonce);
        if let Ok(mut cache) = self.auth.seen_nonces.lock() {
            let cutoff = now.saturating_sub(RPC_NONCE_TTL_MS);
            if cache.len() > MAX_RPC_NONCE_CACHE {
                cache.retain(|_, ts| *ts >= cutoff);
                if cache.len() > MAX_RPC_NONCE_CACHE {
                    cache.clear();
                }
            } else if cache.len() > 1024 {
                cache.retain(|_, ts| *ts >= cutoff);
            }

            if cache.contains_key(&cache_key) {
                return Err(anyhow!("Replay detected (nonce already used)"));
            }
            cache.insert(cache_key, now);
        }

        Ok(())
    }

    fn maybe_sign_result(&self, result: serde_json::Value) -> Result<serde_json::Value> {
        let Some(signing) = self.response_signing.as_ref() else {
            return Ok(result);
        };

        let serde_json::Value::Object(mut obj) = result else {
            return Ok(result);
        };

        obj.insert("kernel_loader_signed_at_ms".to_string(), serde_json::json!(now_ms()?));
        obj.insert(
            "kernel_loader_signer_node_id".to_string(),
            serde_json::json!(signing.signer_node_id.clone()),
        );

        let mut unsigned_obj = obj.clone();
        unsigned_obj.remove("kernel_loader_signature");
        let unsigned = serde_json::Value::Object(unsigned_obj);

        let canonical =
            canonicalize_json(&unsigned).map_err(|e| anyhow!("Failed to canonicalize result: {e}"))?;
        let digest = sha256(canonical.as_bytes());

        let mut msg = Vec::with_capacity(KERNEL_LOADER_RESULT_DOMAIN.len() + 1 + 32);
        msg.extend_from_slice(KERNEL_LOADER_RESULT_DOMAIN);
        msg.push(0x00);
        msg.extend_from_slice(digest.as_bytes());

        let signature = signing.keypair.sign(&msg).to_hex_prefixed();
        obj.insert(
            "kernel_loader_signature".to_string(),
            serde_json::json!(signature),
        );

        Ok(serde_json::Value::Object(obj))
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
        let allowed_includes = [
            "#include <tunables/global>",
            "#include <abstractions/base>",
            "#include <abstractions/nameservice>",
        ];
        let mut profile_lines = 0usize;
        let mut profile_name_ok = false;

        for line in content.lines() {
            let trimmed = line.trim_start();
            if trimmed.starts_with("#include") {
                let include = trimmed.trim_end();
                if !allowed_includes.iter().any(|a| include == *a) {
                    return Err(anyhow!(
                        "Invalid AppArmor profile: disallowed include directive '{}'",
                        include
                    ));
                }
            }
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

    fn validate_allowed_destinations(&self, destinations: &[String]) -> Result<()> {
        if destinations.len() > 512 {
            return Err(anyhow!(
                "Too many allowed_destinations ({} entries, max 512)",
                destinations.len()
            ));
        }
        for entry in destinations {
            if entry.is_empty() || entry.len() > 128 {
                return Err(anyhow!("Invalid allowed_destinations entry length"));
            }
            if entry == "any" {
                return Err(anyhow!("Invalid allowed_destinations entry: 'any' not allowed"));
            }
            let is_valid_net = entry.parse::<IpNet>().is_ok();
            let is_valid_ip = entry.parse::<std::net::IpAddr>().is_ok();
            if !is_valid_net && !is_valid_ip {
                return Err(anyhow!(
                    "Invalid allowed_destinations entry (expected IP or CIDR): {}",
                    entry
                ));
            }
        }
        Ok(())
    }

    fn validate_loopback_ports(&self, ports: &[u16], label: &str) -> Result<()> {
        if ports.len() > 64 {
            return Err(anyhow!(
                "Too many {} loopback ports ({} entries, max 64)",
                label,
                ports.len()
            ));
        }
        for port in ports {
            if *port == 0 {
                return Err(anyhow!("Invalid {} loopback port: 0", label));
            }
        }
        Ok(())
    }

    fn nftables_table_name_for_run(&self, run_id: &str) -> String {
        // Keep table names deterministic and safe:
        // - Always prefix with aegis_run_
        // - Replace '-' with '_' (avoid surprises with consumers/tools)
        // - Truncate to keep within typical nft limits and our own validation.
        let mut out = String::from("aegis_run_");
        for ch in run_id.chars() {
            if out.len() >= 60 {
                break;
            }
            match ch {
                'a'..='z' | 'A'..='Z' | '0'..='9' | '_' => out.push(ch),
                '-' => out.push('_'),
                _ => {}
            }
        }
        if out == "aegis_run_" {
            out.push_str("run");
        }
        out
    }

    fn nftables_redirect_table_name_for_run(&self, run_id: &str) -> String {
        // Same safety properties as `nftables_table_name_for_run`, but a distinct prefix.
        let mut out = String::from("aegis_redir_");
        for ch in run_id.chars() {
            if out.len() >= 60 {
                break;
            }
            match ch {
                'a'..='z' | 'A'..='Z' | '0'..='9' | '_' => out.push(ch),
                '-' => out.push('_'),
                _ => {}
            }
        }
        if out == "aegis_redir_" {
            out.push_str("run");
        }
        out
    }

    fn control_group_for_scope(&self, scope_name: &str) -> Result<String> {
        let output = Command::new("systemctl")
            .args(["show", "-p", "ControlGroup", "--value", scope_name])
            .output()
            .context("Failed to execute systemctl show")?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(anyhow!("systemctl show failed: {}", stderr.trim()));
        }

        let group = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if group.is_empty() {
            return Err(anyhow!("systemctl returned empty ControlGroup for {}", scope_name));
        }
        if !group.starts_with('/') {
            return Err(anyhow!("Unexpected ControlGroup value for {}: {}", scope_name, group));
        }
        if group.contains("..") {
            return Err(anyhow!("Unexpected ControlGroup value for {}: {}", scope_name, group));
        }

        Ok(group)
    }

    fn cgroup_id_for_scope(&self, scope_name: &str) -> Result<u64> {
        use std::os::unix::fs::MetadataExt;

        let group = self.control_group_for_scope(scope_name)?;
        let path = PathBuf::from("/sys/fs/cgroup").join(group.trim_start_matches('/'));
        let meta = std::fs::metadata(&path).context("Failed to stat scope cgroup path")?;
        Ok(meta.ino())
    }

    fn render_cgroup_egress_ruleset(
        &self,
        table: &str,
        cgroup_id: u64,
        mode: NftablesEgressMode,
        allowed_destinations: &[String],
        loopback_tcp_ports: &[u16],
        loopback_udp_ports: &[u16],
    ) -> Result<String> {
        // Template: cgroup-egress-v1
        // - Base chain on `output` hook with policy accept
        // - Fast-path accept for packets not from this cgroup
        // - For this cgroup: allow loopback (optionally port-scoped) + allowed destinations (allowlist), else drop.

        let mut lines: Vec<String> = Vec::new();
        lines.push("# aegis-template: cgroup-egress-v1".to_string());
        lines.push(format!("add table inet {}", table));
        lines.push(format!(
            "add chain inet {} output {{ type filter hook output priority 0; policy accept; }}",
            table
        ));
        lines.push(format!(
            "add rule inet {} output meta cgroup != {} accept",
            table, cgroup_id
        ));

        match mode {
            NftablesEgressMode::Open => {
                // Open mode: no per-cgroup drop rule. (Callers typically delete the table.)
            }
            NftablesEgressMode::DenyAll => {
                lines.push(format!(
                    "add rule inet {} output meta cgroup {} counter drop",
                    table, cgroup_id
                ));
            }
            NftablesEgressMode::Allowlist => {
                if loopback_tcp_ports.is_empty() && loopback_udp_ports.is_empty() {
                    // Backwards-compatible behavior: allow all loopback.
                    lines.push(format!(
                        "add rule inet {} output meta cgroup {} ip daddr 127.0.0.0/8 accept",
                        table, cgroup_id
                    ));
                    lines.push(format!(
                        "add rule inet {} output meta cgroup {} ip6 daddr ::1 accept",
                        table, cgroup_id
                    ));
                } else {
                    // Port-scoped loopback allow rules.
                    for port in loopback_udp_ports {
                        lines.push(format!(
                            "add rule inet {} output meta cgroup {} ip daddr 127.0.0.0/8 udp dport {} accept",
                            table, cgroup_id, port
                        ));
                        lines.push(format!(
                            "add rule inet {} output meta cgroup {} ip6 daddr ::1 udp dport {} accept",
                            table, cgroup_id, port
                        ));
                    }
                    for port in loopback_tcp_ports {
                        lines.push(format!(
                            "add rule inet {} output meta cgroup {} ip daddr 127.0.0.0/8 tcp dport {} accept",
                            table, cgroup_id, port
                        ));
                        lines.push(format!(
                            "add rule inet {} output meta cgroup {} ip6 daddr ::1 tcp dport {} accept",
                            table, cgroup_id, port
                        ));
                    }
                }

                // Deny UDP egress by default in allowlist mode (except the explicitly permitted
                // loopback UDP ports above, used for redirected DNS).
                lines.push(format!(
                    "add rule inet {} output meta cgroup {} udp counter drop",
                    table, cgroup_id
                ));

                for entry in allowed_destinations {
                    if let Ok(net) = entry.parse::<IpNet>() {
                        match net {
                            IpNet::V4(_) => lines.push(format!(
                                "add rule inet {} output meta cgroup {} ip daddr {} accept",
                                table, cgroup_id, entry
                            )),
                            IpNet::V6(_) => lines.push(format!(
                                "add rule inet {} output meta cgroup {} ip6 daddr {} accept",
                                table, cgroup_id, entry
                            )),
                        }
                        continue;
                    }
                    if let Ok(ip) = entry.parse::<std::net::IpAddr>() {
                        if ip.is_ipv4() {
                            lines.push(format!(
                                "add rule inet {} output meta cgroup {} ip daddr {} accept",
                                table, cgroup_id, entry
                            ));
                        } else {
                            lines.push(format!(
                                "add rule inet {} output meta cgroup {} ip6 daddr {} accept",
                                table, cgroup_id, entry
                            ));
                        }
                        continue;
                    }
                }

                lines.push(format!(
                    "add rule inet {} output meta cgroup {} counter drop",
                    table, cgroup_id
                ));
            }
        }

        Ok(lines.join("\n") + "\n")
    }

    fn render_cgroup_redirect_ruleset(
        &self,
        table: &str,
        cgroup_id: u64,
        dns_port: u16,
        proxy_port: u16,
    ) -> Result<String> {
        // Template: cgroup-redirect-v1
        // - NAT output chain (priority -100) to run before filter output (priority 0).
        // - Fast-path accept for packets not from this cgroup.
        // - For this cgroup: redirect DNS and HTTP(S) to local proxy ports.

        if dns_port == 0 || proxy_port == 0 {
            return Err(anyhow!("Invalid redirect ports (must be non-zero)"));
        }

        let mut lines: Vec<String> = Vec::new();
        lines.push("# aegis-template: cgroup-redirect-v1".to_string());
        lines.push(format!("add table inet {}", table));
        lines.push(format!(
            "add chain inet {} output {{ type nat hook output priority -100; policy accept; }}",
            table
        ));
        lines.push(format!(
            "add rule inet {} output meta cgroup != {} accept",
            table, cgroup_id
        ));

        // Force DNS over UDP through the local DNS proxy.
        lines.push(format!(
            "add rule inet {} output udp dport 53 redirect to :{}",
            table, dns_port
        ));
        lines.push(format!(
            "add rule inet {} output tcp dport 53 redirect to :{}",
            table, dns_port
        ));

        // Force HTTP and HTTPS through the local TCP proxy (SNI/Host-based enforcement).
        lines.push(format!(
            "add rule inet {} output tcp dport 80 redirect to :{}",
            table, proxy_port
        ));
        lines.push(format!(
            "add rule inet {} output tcp dport 443 redirect to :{}",
            table, proxy_port
        ));

        Ok(lines.join("\n") + "\n")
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
        if std::env::var("AEGIS_KERNEL_LOADER_ALLOW_RAW_NFTABLES").as_deref() != Ok("1") {
            return Err(anyhow!(
                "Raw nftables rulesets are disabled by default. Use kernel.apply_nftables_cgroup_egress (template) or set AEGIS_KERNEL_LOADER_ALLOW_RAW_NFTABLES=1 to override."
            ));
        }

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

    /// Apply cgroup-scoped egress filtering via a fixed nftables template (cgroup-egress-v1).
    fn apply_nftables_cgroup_egress(
        &self,
        params: &ApplyNftablesCgroupEgressParams,
    ) -> Result<serde_json::Value> {
        self.validate_run_id(&params.run_id)?;
        self.validate_allowed_destinations(&params.allowed_destinations)?;
        self.validate_loopback_ports(&params.loopback_tcp_ports, "tcp")?;
        self.validate_loopback_ports(&params.loopback_udp_ports, "udp")?;

        let table_name = self.nftables_table_name_for_run(&params.run_id);
        self.validate_table_name(&table_name)?;

        // Open mode: remove any existing table and return.
        if params.mode == NftablesEgressMode::Open {
            let _ = Command::new("nft")
                .args(["delete", "table", "inet", &table_name])
                .output();
            return Ok(serde_json::json!({
                "status": "removed",
                "table_name": table_name,
            }));
        }

        let scope_name = format!("aegis-run-{}.scope", params.run_id);
        let cgroup_id = self.cgroup_id_for_scope(&scope_name).context(
            "Failed to resolve cgroup id for scope; ensure the run scope exists before applying nftables",
        )?;

        // Best-effort cleanup of previous table.
        let _ = Command::new("nft")
            .args(["delete", "table", "inet", &table_name])
            .output();

        let ruleset = self.render_cgroup_egress_ruleset(
            &table_name,
            cgroup_id,
            params.mode,
            &params.allowed_destinations,
            &params.loopback_tcp_ports,
            &params.loopback_udp_ports,
        )?;

        if ruleset.as_bytes().len() > MAX_NFTABLES_RULESET_BYTES {
            return Err(anyhow!(
                "Generated nftables ruleset too large ({} bytes, max {})",
                ruleset.as_bytes().len(),
                MAX_NFTABLES_RULESET_BYTES
            ));
        }

        let mut hasher = Sha256::new();
        hasher.update(ruleset.as_bytes());
        let ruleset_hash = format!("{:x}", hasher.finalize());

        let ruleset_path = self
            .artifact_dir
            .join(format!("nftables-egress-{}.nft", params.run_id));
        std::fs::write(&ruleset_path, &ruleset).context("Failed to write nftables ruleset")?;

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

        info!(
            "Applied cgroup-scoped nftables egress policy for run {} (cgroup_id={}, table={})",
            params.run_id, cgroup_id, table_name
        );

        Ok(serde_json::json!({
            "status": "applied",
            "template": "cgroup-egress-v1",
            "run_id": params.run_id,
            "scope_name": scope_name,
            "cgroup_id": cgroup_id,
            "table_name": table_name,
            "ruleset_hash": ruleset_hash,
            "ruleset_path": ruleset_path.to_string_lossy(),
        }))
    }

    /// Apply transparent DNS/HTTP(S) redirection via a fixed nftables template (cgroup-redirect-v1).
    fn apply_nftables_cgroup_redirect(
        &self,
        params: &ApplyNftablesCgroupRedirectParams,
    ) -> Result<serde_json::Value> {
        self.validate_run_id(&params.run_id)?;

        let table_name = self.nftables_redirect_table_name_for_run(&params.run_id);
        self.validate_table_name(&table_name)?;

        if !params.enabled {
            let _ = Command::new("nft")
                .args(["delete", "table", "inet", &table_name])
                .output();
            return Ok(serde_json::json!({
                "status": "removed",
                "table_name": table_name,
            }));
        }

        let dns_port = params
            .dns_port
            .ok_or_else(|| anyhow!("dns_port is required when enabled=true"))?;
        let proxy_port = params
            .proxy_port
            .ok_or_else(|| anyhow!("proxy_port is required when enabled=true"))?;

        let scope_name = format!("aegis-run-{}.scope", params.run_id);
        let cgroup_id = self.cgroup_id_for_scope(&scope_name).context(
            "Failed to resolve cgroup id for scope; ensure the run scope exists before applying nftables",
        )?;

        // Best-effort cleanup of previous table.
        let _ = Command::new("nft")
            .args(["delete", "table", "inet", &table_name])
            .output();

        let ruleset =
            self.render_cgroup_redirect_ruleset(&table_name, cgroup_id, dns_port, proxy_port)?;

        if ruleset.as_bytes().len() > MAX_NFTABLES_RULESET_BYTES {
            return Err(anyhow!(
                "Generated nftables ruleset too large ({} bytes, max {})",
                ruleset.as_bytes().len(),
                MAX_NFTABLES_RULESET_BYTES
            ));
        }

        let mut hasher = Sha256::new();
        hasher.update(ruleset.as_bytes());
        let ruleset_hash = format!("{:x}", hasher.finalize());

        let ruleset_path = self
            .artifact_dir
            .join(format!("nftables-redirect-{}.nft", params.run_id));
        std::fs::write(&ruleset_path, &ruleset).context("Failed to write nftables ruleset")?;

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

        info!(
            "Applied cgroup-scoped nftables redirect policy for run {} (cgroup_id={}, table={})",
            params.run_id, cgroup_id, table_name
        );

        Ok(serde_json::json!({
            "status": "applied",
            "template": "cgroup-redirect-v1",
            "run_id": params.run_id,
            "scope_name": scope_name,
            "cgroup_id": cgroup_id,
            "table_name": table_name,
            "dns_port": dns_port,
            "proxy_port": proxy_port,
            "ruleset_hash": ruleset_hash,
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

#[derive(Debug, Clone)]
struct PeerAuthz {
    allowed_uid: u32,
    allowed_gid: u32,
    allowed_exe_basename: Option<String>,
}

fn resolve_user_uid(name: &str) -> Result<u32> {
    let user = nix::unistd::User::from_name(name)
        .context("Failed to resolve allowed user")?
        .ok_or_else(|| anyhow!("Allowed user '{}' not found", name))?;
    Ok(user.uid.as_raw())
}

fn resolve_group_gid(name: &str) -> Result<u32> {
    let group = nix::unistd::Group::from_name(name)
        .context("Failed to resolve allowed group")?
        .ok_or_else(|| anyhow!("Allowed group '{}' not found", name))?;
    Ok(group.gid.as_raw())
}

#[cfg(unix)]
fn set_socket_owner_and_perms(socket: &PathBuf, allowed_gid: u32) -> Result<()> {
    use std::os::unix::fs::PermissionsExt;

    std::fs::set_permissions(socket, std::fs::Permissions::from_mode(0o660))
        .context("Failed to set socket permissions")?;
    nix::unistd::chown(
        socket,
        None,
        Some(nix::unistd::Gid::from_raw(allowed_gid)),
    )
    .context("Failed to chown socket")?;
    Ok(())
}

#[cfg(not(unix))]
fn set_socket_owner_and_perms(_socket: &PathBuf, _allowed_gid: u32) -> Result<()> {
    Ok(())
}

#[cfg(target_os = "linux")]
fn is_authorized_peer(stream: &UnixStream, authz: &PeerAuthz) -> Result<bool> {
    use std::os::unix::io::AsRawFd;

    let fd = stream.as_raw_fd();
    let mut ucred: nix::libc::ucred = unsafe { std::mem::zeroed() };
    let mut len = std::mem::size_of::<nix::libc::ucred>() as nix::libc::socklen_t;

    let rc = unsafe {
        nix::libc::getsockopt(
            fd,
            nix::libc::SOL_SOCKET,
            nix::libc::SO_PEERCRED,
            (&mut ucred as *mut nix::libc::ucred).cast(),
            &mut len,
        )
    };
    if rc != 0 {
        return Err(anyhow!(
            "getsockopt(SO_PEERCRED) failed: {}",
            std::io::Error::last_os_error()
        ));
    }

    if (ucred.uid as u32) != authz.allowed_uid || (ucred.gid as u32) != authz.allowed_gid {
        warn!(
            "Rejected kernel-loader client: uid={} gid={} (expected uid={} gid={})",
            ucred.uid, ucred.gid, authz.allowed_uid, authz.allowed_gid
        );
        return Ok(false);
    }

    if let Some(expected_basename) = authz.allowed_exe_basename.as_deref() {
        if expected_basename.is_empty() {
            return Ok(true);
        }

        // Best-effort executable path check.
        let exe_link = std::fs::read_link(format!("/proc/{}/exe", ucred.pid)).ok();
        let Some(exe_link) = exe_link else {
            warn!("Rejected kernel-loader client: failed to read /proc/{}/exe", ucred.pid);
            return Ok(false);
        };
        let Some(basename) = exe_link.file_name().and_then(|s| s.to_str()) else {
            warn!(
                "Rejected kernel-loader client: invalid exe path for pid={}: {:?}",
                ucred.pid, exe_link
            );
            return Ok(false);
        };
        if basename != expected_basename {
            warn!(
                "Rejected kernel-loader client: pid={} exe_basename={} (expected {})",
                ucred.pid, basename, expected_basename
            );
            return Ok(false);
        }
    }

    Ok(true)
}

#[cfg(not(target_os = "linux"))]
fn is_authorized_peer(_stream: &UnixStream, _authz: &PeerAuthz) -> Result<bool> {
    Ok(true)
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

        if let Err(e) = state.verify_request_auth(&request) {
            let response =
                RpcResponse::error(request.id, -32000, format!("Unauthorized: {}", e));
            let response_json = serde_json::to_string(&response)? + "\n";
            writer.write_all(response_json.as_bytes()).await?;
            continue;
        }

        let mut response = match request.method.as_str() {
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
            "kernel.apply_nftables_cgroup_egress" => {
                match serde_json::from_value::<ApplyNftablesCgroupEgressParams>(request.params.clone()) {
                    Ok(params) => match state.apply_nftables_cgroup_egress(&params) {
                        Ok(result) => RpcResponse::success(request.id, result),
                        Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
                    },
                    Err(e) => RpcResponse::error(request.id, -32602, format!("Invalid params: {}", e)),
                }
            }
            "kernel.apply_nftables_cgroup_redirect" => {
                match serde_json::from_value::<ApplyNftablesCgroupRedirectParams>(request.params.clone()) {
                    Ok(params) => match state.apply_nftables_cgroup_redirect(&params) {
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

        // If response signing is enabled, failure should not silently downgrade to
        // unsigned kernel claims. Convert signing failures into an RPC error.
        if response.error.is_none() {
            if let Some(result) = response.result.take() {
                match state.maybe_sign_result(result) {
                    Ok(signed) => response.result = Some(signed),
                    Err(e) => {
                        response = RpcResponse::error(
                            request.id,
                            -32000,
                            format!("Failed to sign kernel-loader result: {e}"),
                        );
                    }
                }
            }
        }

        let response_json = serde_json::to_string(&response)? + "\n";
        writer.write_all(response_json.as_bytes()).await?;
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_nftables_table_name_for_run_sanitizes_and_truncates() {
        let state = LoaderState::new(PathBuf::from("/tmp"));
        let name = state.nftables_table_name_for_run("abc-DEF-123__xyz");
        assert!(name.starts_with("aegis_run_"));
        assert!(!name.contains('-'));
        assert!(name.len() <= 64);
    }

    #[test]
    fn test_nftables_redirect_table_name_for_run_sanitizes_and_truncates() {
        let state = LoaderState::new(PathBuf::from("/tmp"));
        let name = state.nftables_redirect_table_name_for_run("abc-DEF-123__xyz");
        assert!(name.starts_with("aegis_redir_"));
        assert!(!name.contains('-'));
        assert!(name.len() <= 64);
    }

    #[test]
    fn test_validate_allowed_destinations_rejects_any() {
        let state = LoaderState::new(PathBuf::from("/tmp"));
        let err = state.validate_allowed_destinations(&vec!["any".to_string()]);
        assert!(err.is_err());
    }

    #[test]
    fn test_render_cgroup_egress_ruleset_allowlist_includes_cgroup_filter_and_drop() {
        let state = LoaderState::new(PathBuf::from("/tmp"));
        let rules = state
            .render_cgroup_egress_ruleset(
                "aegis_run_test",
                123,
                NftablesEgressMode::Allowlist,
                &vec!["10.0.0.0/8".to_string(), "1.2.3.4".to_string()],
                &vec![],
                &vec![],
            )
            .unwrap();

        assert!(rules.contains("# aegis-template: cgroup-egress-v1"));
        assert!(rules.contains("meta cgroup != 123 accept"));
        assert!(rules.contains("meta cgroup 123 ip daddr 10.0.0.0/8 accept"));
        assert!(rules.contains("meta cgroup 123 ip daddr 1.2.3.4 accept"));
        assert!(rules.contains("meta cgroup 123 udp counter drop"));
        assert!(rules.contains("meta cgroup 123 counter drop"));
    }

    #[test]
    fn test_render_cgroup_egress_ruleset_allowlist_loopback_can_be_port_scoped() {
        let state = LoaderState::new(PathBuf::from("/tmp"));
        let rules = state
            .render_cgroup_egress_ruleset(
                "aegis_run_test",
                123,
                NftablesEgressMode::Allowlist,
                &vec![],
                &vec![8080],
                &vec![5353],
            )
            .unwrap();

        assert!(rules.contains("ip daddr 127.0.0.0/8 udp dport 5353 accept"));
        assert!(rules.contains("ip daddr 127.0.0.0/8 tcp dport 8080 accept"));
        assert!(rules.contains("meta cgroup 123 udp counter drop"));
        assert!(!rules.contains("ip daddr 127.0.0.0/8 accept"));
    }

    #[test]
    fn test_render_cgroup_egress_ruleset_deny_all_includes_drop() {
        let state = LoaderState::new(PathBuf::from("/tmp"));
        let rules = state
            .render_cgroup_egress_ruleset(
                "aegis_run_test",
                123,
                NftablesEgressMode::DenyAll,
                &vec![],
                &vec![],
                &vec![],
            )
            .unwrap();
        assert!(rules.contains("meta cgroup 123 counter drop"));
    }

    #[test]
    fn test_render_cgroup_egress_ruleset_open_has_no_drop() {
        let state = LoaderState::new(PathBuf::from("/tmp"));
        let rules = state
            .render_cgroup_egress_ruleset(
                "aegis_run_test",
                123,
                NftablesEgressMode::Open,
                &vec!["10.0.0.0/8".to_string()],
                &vec![],
                &vec![],
            )
            .unwrap();
        assert!(!rules.contains(" counter drop"));
    }

    #[test]
    fn test_render_cgroup_redirect_ruleset_includes_nat_chain_and_redirects() {
        let state = LoaderState::new(PathBuf::from("/tmp"));
        let rules = state
            .render_cgroup_redirect_ruleset("aegis_redir_test", 123, 5353, 8080)
            .unwrap();

        assert!(rules.contains("# aegis-template: cgroup-redirect-v1"));
        assert!(rules.contains("type nat hook output priority -100"));
        assert!(rules.contains("meta cgroup != 123 accept"));
        assert!(rules.contains("udp dport 53 redirect to :5353"));
        assert!(rules.contains("tcp dport 80 redirect to :8080"));
        assert!(rules.contains("tcp dport 443 redirect to :8080"));
    }

    #[test]
    fn test_render_cgroup_redirect_ruleset_rejects_zero_ports() {
        let state = LoaderState::new(PathBuf::from("/tmp"));
        assert!(state
            .render_cgroup_redirect_ruleset("aegis_redir_test", 123, 0, 8080)
            .is_err());
        assert!(state
            .render_cgroup_redirect_ruleset("aegis_redir_test", 123, 5353, 0)
            .is_err());
    }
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

    let authz = PeerAuthz {
        allowed_uid: resolve_user_uid(&args.allowed_user)?,
        allowed_gid: resolve_group_gid(&args.allowed_group)?,
        allowed_exe_basename: if args.allowed_exe_basename.is_empty() {
            None
        } else {
            Some(args.allowed_exe_basename.clone())
        },
    };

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
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(parent, std::fs::Permissions::from_mode(0o750))
                .ok();
            nix::unistd::chown(
                parent,
                Some(nix::unistd::Uid::from_raw(0)),
                Some(nix::unistd::Gid::from_raw(authz.allowed_gid)),
            )
            .ok();
        }
    }

    if args.daemon_public_key_hex.is_some() && args.daemon_public_key_file.is_some() {
        return Err(anyhow!(
            "Use only one of --daemon-public-key-hex or --daemon-public-key-file"
        ));
    }

    if args.response_signing_seed_hex.is_some() && args.response_signing_seed_file.is_some() {
        return Err(anyhow!(
            "Use only one of --response-signing-seed-hex or --response-signing-seed-file"
        ));
    }

    let trusted_daemon_pubkey = match (&args.daemon_public_key_hex, &args.daemon_public_key_file) {
        (Some(hex_str), None) => {
            let normalized = normalize_hex(hex_str);
            Some(PublicKey::from_hex(&normalized).context("Invalid --daemon-public-key-hex")?)
        }
        (None, Some(path)) => {
            let contents = std::fs::read_to_string(path)
                .with_context(|| format!("Failed to read daemon public key file {}", path.display()))?;
            let normalized = normalize_hex(&contents);
            Some(PublicKey::from_hex(&normalized).context("Invalid --daemon-public-key-file")?)
        }
        (None, None) => None,
        _ => unreachable!(),
    };

    if args.require_signed_requests && trusted_daemon_pubkey.is_none() {
        return Err(anyhow!(
            "--require-signed-requests requires --daemon-public-key-hex or --daemon-public-key-file"
        ));
    }

    let auth = RequestAuthConfig {
        require_signed: args.require_signed_requests,
        trusted_daemon_pubkey,
        max_skew_ms: args.max_auth_skew_ms,
        seen_nonces: Mutex::new(HashMap::new()),
    };

    let response_signing = if args.disable_response_signing {
        None
    } else {
        let keypair = match (&args.response_signing_seed_hex, &args.response_signing_seed_file) {
            (Some(seed_hex), None) => {
                let normalized = normalize_hex(seed_hex);
                Keypair::from_hex(&normalized).context("Invalid --response-signing-seed-hex")?
            }
            (None, Some(path)) => load_or_generate_signing_seed(path)?,
            (None, None) => {
                let default_seed_path =
                    args.artifact_dir.join("kernel-loader-response-signing-seed.hex");
                load_or_generate_signing_seed(&default_seed_path)?
            }
            _ => unreachable!(),
        };

        let signing = response_signing_from_keypair(keypair);
        info!(
            signer_node_id = %signing.signer_node_id,
            "Kernel-loader response signing enabled"
        );
        Some(signing)
    };

    // Create loader state
    let state = LoaderState::new_with_auth(args.artifact_dir, auth, response_signing);

    // Bind Unix socket
    let listener = UnixListener::bind(&args.socket)?;

    // Set socket permissions and group ownership so the daemon can connect.
    set_socket_owner_and_perms(&args.socket, authz.allowed_gid)?;

    info!("Listening on {:?}", args.socket);

    loop {
        match listener.accept().await {
            Ok((stream, _addr)) => {
                match is_authorized_peer(&stream, &authz) {
                    Ok(true) => {}
                    Ok(false) => continue,
                    Err(e) => {
                        warn!("Failed to validate kernel-loader peer: {e}");
                        continue;
                    }
                }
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

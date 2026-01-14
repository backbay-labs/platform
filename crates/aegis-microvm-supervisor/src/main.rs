//! Aegis MicroVM Supervisor
//!
//! A small service responsible for spawning and managing Firecracker microVMs.
//! Intended to run with the minimal privileges required to access `/dev/kvm`
//! and (optionally) create TAP devices.
//!
//! Security model (v1):
//! - Narrow JSON-RPC API over a Unix socket
//! - Bounded inputs (workcell IDs, resource limits)
//! - No arbitrary command execution; only "spawn/terminate/list/health"
//! - Host filesystem access is restricted to allowlisted path prefixes
//! - Stores microVM state in memory; artifacts live under a single base directory

use std::collections::HashMap;
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;

use anyhow::{anyhow, Context, Result};
use clap::Parser;
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{UnixListener, UnixStream};
use tokio::process::{Child, Command};
use tokio::sync::RwLock;
use tracing::{debug, error, info, warn};
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt, EnvFilter};

/// Default Firecracker vsock CID start (0-2 reserved)
const DEFAULT_FIRST_GUEST_CID: u32 = 3;

#[derive(Parser, Debug)]
#[command(name = "aegis-microvm-supervisor")]
#[command(about = "Spawns and manages Firecracker workcell microVMs for Aegis")]
#[command(version)]
struct Args {
    /// Unix socket path for JSON-RPC
    #[arg(short, long, default_value = "/run/aegis/microvm-supervisor.sock")]
    socket: PathBuf,

    /// Base directory for microVM data (per-workcell subdirs)
    #[arg(short, long, default_value = "/var/lib/aegis/microvm")]
    base_dir: PathBuf,

    /// Firecracker binary path (or name on PATH)
    #[arg(long, default_value = "firecracker")]
    firecracker_bin: String,

    /// Default guest kernel image path
    #[arg(long, default_value = "/var/lib/aegis/vmlinux")]
    default_kernel_path: PathBuf,

    /// Default guest rootfs path
    #[arg(long, default_value = "/var/lib/aegis/workcell-rootfs.ext4")]
    default_rootfs_path: PathBuf,

    /// Additional allowed host path prefixes for kernel/rootfs/initrd/overlay images.
    ///
    /// Paths provided via the RPC interface must resolve under one of:
    /// - `--base-dir`
    /// - the parent dir of `--default-kernel-path`
    /// - the parent dir of `--default-rootfs-path`
    /// - any `--allow-path-prefix` entries
    #[arg(long = "allow-path-prefix")]
    allow_path_prefixes: Vec<PathBuf>,

    /// Default kernel args
    #[arg(long, default_value = "console=ttyS0 reboot=k panic=1 pci=off")]
    default_kernel_args: String,

    /// Maximum concurrent workcells
    #[arg(long, default_value_t = 10)]
    max_concurrent: usize,

    /// Log level (trace, debug, info, warn, error)
    #[arg(short, long, default_value = "info")]
    log_level: String,
}

#[derive(Debug, Serialize, Deserialize)]
struct RpcRequest {
    jsonrpc: String,
    method: String,
    params: serde_json::Value,
    id: i64,
}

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

    fn error(id: i64, code: i32, message: impl Into<String>) -> Self {
        Self {
            jsonrpc: "2.0".to_string(),
            result: None,
            error: Some(RpcError {
                code,
                message: message.into(),
            }),
            id,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum NetworkMode {
    Isolated,
    Nat,
    Bridge,
}

impl Default for NetworkMode {
    fn default() -> Self {
        Self::Nat
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SpawnParams {
    workcell_id: String,
    #[serde(default)]
    vcpu_count: Option<u8>,
    #[serde(default)]
    mem_size_mb: Option<u32>,
    #[serde(default)]
    kernel_path: Option<PathBuf>,
    #[serde(default)]
    rootfs_path: Option<PathBuf>,
    /// Optional initrd/initramfs path for early-boot setup (e.g., overlayfs root).
    #[serde(default)]
    initrd_path: Option<PathBuf>,
    /// Optional additional block device (e.g., overlay upper/work ext4 image).
    #[serde(default)]
    overlay_path: Option<PathBuf>,
    /// Override Firecracker `is_read_only` for the rootfs drive.
    #[serde(default)]
    rootfs_read_only: Option<bool>,
    #[serde(default)]
    kernel_args: Option<String>,
    #[serde(default)]
    network_mode: Option<NetworkMode>,
    #[serde(default)]
    enable_vsock: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct TerminateParams {
    workcell_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct GetParams {
    workcell_id: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum WorkcellStatus {
    Creating,
    Booting,
    Running,
    Stopping,
    Stopped,
    Failed,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct WorkcellState {
    workcell_id: String,
    status: WorkcellStatus,
    created_at: DateTime<Utc>,
    pid: Option<u32>,
    api_socket: PathBuf,
    vsock_path: Option<PathBuf>,
    guest_cid: Option<u32>,
}

struct WorkcellHandle {
    state: WorkcellState,
    process: Option<Child>,
}

struct SupervisorState {
    args: Args,
    workcells: RwLock<HashMap<String, WorkcellHandle>>,
    next_cid: RwLock<u32>,
    allowed_path_prefixes: Vec<PathBuf>,
}

impl SupervisorState {
    fn new(args: Args) -> Self {
        let allowed_path_prefixes = build_allowed_path_prefixes(&args);
        Self {
            args,
            workcells: RwLock::new(HashMap::new()),
            next_cid: RwLock::new(DEFAULT_FIRST_GUEST_CID),
            allowed_path_prefixes,
        }
    }

    fn validate_workcell_id(workcell_id: &str) -> Result<()> {
        if workcell_id.is_empty() || workcell_id.len() > 128 {
            return Err(anyhow!("Invalid workcell_id length"));
        }
        if !workcell_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        {
            return Err(anyhow!("Invalid workcell_id characters"));
        }
        Ok(())
    }

    fn workcell_dir(&self, workcell_id: &str) -> PathBuf {
        self.args.base_dir.join("workcells").join(workcell_id)
    }

    fn validate_host_image_path(&self, label: &str, path: &Path) -> Result<PathBuf> {
        if !path.is_absolute() {
            return Err(anyhow!("{label} path must be absolute: {path:?}"));
        }

        let resolved = std::fs::canonicalize(path)
            .with_context(|| format!("Failed to resolve {label} path: {path:?}"))?;
        let meta = std::fs::metadata(&resolved)
            .with_context(|| format!("Failed to stat {label} path: {resolved:?}"))?;
        if !meta.is_file() {
            return Err(anyhow!("{label} path must be a regular file: {resolved:?}"));
        }

        if !self.allowed_path_prefixes.iter().any(|prefix| resolved.starts_with(prefix)) {
            return Err(anyhow!(
                "{label} path not under allowed prefixes: {resolved:?} (allowed: {:?})",
                self.allowed_path_prefixes
            ));
        }

        Ok(resolved)
    }

    async fn spawn(&self, params: SpawnParams) -> Result<WorkcellState> {
        Self::validate_workcell_id(&params.workcell_id)?;

        // Capacity check
        {
            let workcells = self.workcells.read().await;
            if workcells.len() >= self.args.max_concurrent {
                return Err(anyhow!(
                    "Maximum concurrent workcells ({}) reached",
                    self.args.max_concurrent
                ));
            }
            if workcells.contains_key(&params.workcell_id) {
                return Err(anyhow!("Workcell already exists: {}", params.workcell_id));
            }
        }

        let vcpu_count = params.vcpu_count.unwrap_or(2).clamp(1, 32);
        let mem_size_mb = params.mem_size_mb.unwrap_or(2048).clamp(256, 262_144);
        let kernel_path = params
            .kernel_path
            .unwrap_or_else(|| self.args.default_kernel_path.clone());
        let rootfs_path = params
            .rootfs_path
            .unwrap_or_else(|| self.args.default_rootfs_path.clone());
        let kernel_args = params
            .kernel_args
            .unwrap_or_else(|| self.args.default_kernel_args.clone());

        let kernel_path = self.validate_host_image_path("kernel", &kernel_path)?;
        let rootfs_path = self.validate_host_image_path("rootfs", &rootfs_path)?;
        let initrd_path = match params.initrd_path.as_ref() {
            Some(p) => Some(self.validate_host_image_path("initrd", p)?),
            None => None,
        };
        let overlay_path = match params.overlay_path.as_ref() {
            Some(p) => Some(self.validate_host_image_path("overlay", p)?),
            None => None,
        };

        // Create directories
        let dir = self.workcell_dir(&params.workcell_id);
        tokio::fs::create_dir_all(&dir)
            .await
            .with_context(|| format!("Failed to create workcell dir {:?}", dir))?;

        // Paths for Firecracker sockets/logs
        let api_socket = dir.join("firecracker.sock");
        let vsock_path = dir.join("vsock.sock");
        let log_path = dir.join("firecracker.log");

        // Remove stale sockets
        let _ = tokio::fs::remove_file(&api_socket).await;
        let _ = tokio::fs::remove_file(&vsock_path).await;

        let enable_vsock = params.enable_vsock.unwrap_or(true);
        let cid = if enable_vsock {
            let mut next = self.next_cid.write().await;
            let cid = *next;
            *next += 1;
            Some(cid)
        } else {
            None
        };

        info!("Spawning microVM workcell {} (vcpu={}, mem={}MB)", params.workcell_id, vcpu_count, mem_size_mb);

        // Launch Firecracker
        let mut cmd = Command::new(&self.args.firecracker_bin);
        cmd.arg("--api-sock")
            .arg(&api_socket)
            .arg("--log-path")
            .arg(&log_path)
            .arg("--level")
            .arg("Info")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null());

        let mut process = cmd
            .spawn()
            .with_context(|| format!("Failed to spawn Firecracker ({})", self.args.firecracker_bin))?;

        let pid = process.id();

        // Wait for API socket
        for _ in 0..100 {
            if api_socket.exists() {
                break;
            }
            tokio::time::sleep(tokio::time::Duration::from_millis(50)).await;
        }
        if !api_socket.exists() {
            let _ = process.kill().await;
            return Err(anyhow!("Firecracker API socket not ready: {:?}", api_socket));
        }

        // Configure VM
        let mut boot_source = serde_json::json!({
            "kernel_image_path": kernel_path.to_string_lossy(),
            "boot_args": kernel_args,
        });
        if let Some(initrd_path) = initrd_path.as_ref() {
            boot_source["initrd_path"] =
                serde_json::Value::String(initrd_path.to_string_lossy().to_string());
        }
        self.fc_put(&api_socket, "/boot-source", boot_source).await?;

        let rootfs_read_only = params
            .rootfs_read_only
            .unwrap_or(initrd_path.is_some());
        self.fc_put(
            &api_socket,
            "/drives/rootfs",
            serde_json::json!({
                "drive_id": "rootfs",
                "path_on_host": rootfs_path.to_string_lossy(),
                "is_root_device": true,
                "is_read_only": rootfs_read_only,
            }),
        )
        .await?;

        if let Some(overlay_path) = overlay_path.as_ref() {
            self.fc_put(
                &api_socket,
                "/drives/overlay",
                serde_json::json!({
                    "drive_id": "overlay",
                    "path_on_host": overlay_path.to_string_lossy(),
                    "is_root_device": false,
                    "is_read_only": false,
                }),
            )
            .await?;
        }

        self.fc_put(
            &api_socket,
            "/machine-config",
            serde_json::json!({
                "vcpu_count": vcpu_count,
                "mem_size_mib": mem_size_mb,
                "smt": false,
            }),
        )
        .await?;

        // v1: networking handled by host ranges module / later supervisor extensions.
        let _ = params.network_mode.unwrap_or_default();

        if let Some(cid) = cid {
            self.fc_put(
                &api_socket,
                "/vsock",
                serde_json::json!({
                    "guest_cid": cid,
                    "uds_path": vsock_path.to_string_lossy(),
                }),
            )
            .await?;
        }

        self.fc_put(&api_socket, "/actions", serde_json::json!({ "action_type": "InstanceStart" }))
            .await?;

        let state = WorkcellState {
            workcell_id: params.workcell_id.clone(),
            status: WorkcellStatus::Running,
            created_at: Utc::now(),
            pid,
            api_socket: api_socket.clone(),
            vsock_path: cid.map(|_| vsock_path.clone()),
            guest_cid: cid,
        };

        let handle = WorkcellHandle {
            state: state.clone(),
            process: Some(process),
        };

        self.workcells
            .write()
            .await
            .insert(params.workcell_id.clone(), handle);

        Ok(state)
    }

    async fn terminate(&self, params: TerminateParams) -> Result<WorkcellState> {
        Self::validate_workcell_id(&params.workcell_id)?;

        let mut workcells = self.workcells.write().await;
        let mut handle = workcells
            .remove(&params.workcell_id)
            .ok_or_else(|| anyhow!("Workcell not found: {}", params.workcell_id))?;

        info!("Terminating microVM workcell {}", params.workcell_id);

        // Best-effort ACPI shutdown
        let _ = self
            .fc_put(&handle.state.api_socket, "/actions", serde_json::json!({ "action_type": "SendCtrlAltDel" }))
            .await;

        if let Some(mut process) = handle.process.take() {
            let timeout = tokio::time::timeout(tokio::time::Duration::from_secs(5), process.wait());
            match timeout.await {
                Ok(Ok(_)) => {}
                _ => {
                    let _ = process.kill().await;
                }
            }
        }

        handle.state.status = WorkcellStatus::Stopped;

        // Cleanup workcell directory
        let dir = self.workcell_dir(&params.workcell_id);
        let _ = tokio::fs::remove_dir_all(&dir).await;

        Ok(handle.state)
    }

    async fn get(&self, params: GetParams) -> Result<Option<WorkcellState>> {
        Self::validate_workcell_id(&params.workcell_id)?;
        let workcells = self.workcells.read().await;
        Ok(workcells.get(&params.workcell_id).map(|h| h.state.clone()))
    }

    async fn list(&self) -> Result<Vec<WorkcellState>> {
        let workcells = self.workcells.read().await;
        Ok(workcells.values().map(|h| h.state.clone()).collect())
    }

    async fn health(&self) -> Result<serde_json::Value> {
        let firecracker_available = which_exists(&self.args.firecracker_bin);
        let kvm_present = Path::new("/dev/kvm").exists();
        Ok(serde_json::json!({
            "status": "healthy",
            "version": env!("CARGO_PKG_VERSION"),
            "firecracker": {
                "bin": self.args.firecracker_bin,
                "available": firecracker_available,
            },
            "kvm": {
                "present": kvm_present,
            },
        }))
    }

    async fn fc_put(&self, api_socket: &Path, path: &str, body: serde_json::Value) -> Result<()> {
        let mut stream = UnixStream::connect(api_socket)
            .await
            .with_context(|| format!("Failed to connect to Firecracker API socket {:?}", api_socket))?;

        let body_str = serde_json::to_string(&body)?;
        let request = format!(
            "PUT {} HTTP/1.1\r\nHost: localhost\r\nAccept: application/json\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{}",
            path,
            body_str.len(),
            body_str
        );

        stream.write_all(request.as_bytes()).await?;

        let mut reader = BufReader::new(stream);
        let mut status_line = String::new();
        reader.read_line(&mut status_line).await?;

        if !(status_line.contains("200") || status_line.contains("201") || status_line.contains("204")) {
            return Err(anyhow!("Firecracker API call failed: {}", status_line.trim()));
        }

        // Drain headers
        loop {
            let mut line = String::new();
            reader.read_line(&mut line).await?;
            if line.trim().is_empty() {
                break;
            }
        }

        Ok(())
    }
}

fn which_exists(bin: &str) -> bool {
    if bin.contains('/') {
        return Path::new(bin).exists();
    }
    std::env::var_os("PATH").is_some_and(|paths| {
        std::env::split_paths(&paths).any(|p| p.join(bin).exists())
    })
}

async fn handle_connection(stream: UnixStream, state: &SupervisorState) -> Result<()> {
    let (reader, mut writer) = stream.into_split();
    let mut reader = BufReader::new(reader);
    let mut line = String::new();

    loop {
        line.clear();
        let bytes = reader.read_line(&mut line).await?;
        if bytes == 0 {
            break;
        }

        let request: RpcRequest = match serde_json::from_str(&line) {
            Ok(req) => req,
            Err(e) => {
                let resp = RpcResponse::error(0, -32700, format!("Parse error: {}", e));
                writer.write_all((serde_json::to_string(&resp)? + "\n").as_bytes()).await?;
                continue;
            }
        };

        debug!("Received request: {}", request.method);

        let response = match request.method.as_str() {
            "microvm.spawn" => match serde_json::from_value::<SpawnParams>(request.params) {
                Ok(params) => match state.spawn(params).await {
                    Ok(result) => RpcResponse::success(request.id, serde_json::to_value(result)?),
                    Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
                },
                Err(e) => RpcResponse::error(request.id, -32602, format!("Invalid params: {}", e)),
            },
            "microvm.terminate" => match serde_json::from_value::<TerminateParams>(request.params) {
                Ok(params) => match state.terminate(params).await {
                    Ok(result) => RpcResponse::success(request.id, serde_json::to_value(result)?),
                    Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
                },
                Err(e) => RpcResponse::error(request.id, -32602, format!("Invalid params: {}", e)),
            },
            "microvm.get" => match serde_json::from_value::<GetParams>(request.params) {
                Ok(params) => match state.get(params).await {
                    Ok(result) => RpcResponse::success(request.id, serde_json::to_value(result)?),
                    Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
                },
                Err(e) => RpcResponse::error(request.id, -32602, format!("Invalid params: {}", e)),
            },
            "microvm.list" => match state.list().await {
                Ok(result) => RpcResponse::success(request.id, serde_json::to_value(result)?),
                Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
            },
            "microvm.health" => match state.health().await {
                Ok(result) => RpcResponse::success(request.id, result),
                Err(e) => RpcResponse::error(request.id, -32000, e.to_string()),
            },
            _ => RpcResponse::error(request.id, -32601, format!("Method not found: {}", request.method)),
        };

        writer.write_all((serde_json::to_string(&response)? + "\n").as_bytes()).await?;
    }

    Ok(())
}

fn build_allowed_path_prefixes(args: &Args) -> Vec<PathBuf> {
    let mut prefixes: Vec<PathBuf> = Vec::new();

    // Always allow the supervisor-controlled base directory.
    prefixes.push(resolve_prefix_best_effort(&args.base_dir));

    // Allow the directories holding the default kernel/rootfs images.
    if let Some(parent) = args.default_kernel_path.parent() {
        prefixes.push(resolve_prefix_best_effort(parent));
    }
    if let Some(parent) = args.default_rootfs_path.parent() {
        prefixes.push(resolve_prefix_best_effort(parent));
    }

    // User-specified additional prefixes.
    for p in &args.allow_path_prefixes {
        prefixes.push(resolve_prefix_best_effort(p));
    }

    prefixes.sort();
    prefixes.dedup();
    prefixes
}

fn resolve_prefix_best_effort(path: &Path) -> PathBuf {
    std::fs::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

#[tokio::main]
async fn main() -> Result<()> {
    let args = Args::parse();

    let filter = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new(&args.log_level));
    tracing_subscriber::registry()
        .with(filter)
        .with(tracing_subscriber::fmt::layer())
        .init();

    // Ensure socket directory exists
    if let Some(parent) = args.socket.parent() {
        std::fs::create_dir_all(parent).context("Failed to create socket directory")?;
    }
    if args.socket.exists() {
        let _ = std::fs::remove_file(&args.socket);
    }

    // Ensure base dir exists
    std::fs::create_dir_all(&args.base_dir).context("Failed to create base_dir")?;

    let listener = UnixListener::bind(&args.socket).context("Failed to bind Unix socket")?;
    std::fs::set_permissions(&args.socket, std::fs::Permissions::from_mode(0o600))
        .context("Failed to set socket permissions to 0600")?;
    info!("aegis-microvm-supervisor listening on {:?}", args.socket);

    let state = Arc::new(SupervisorState::new(args));

    loop {
        match listener.accept().await {
            Ok((stream, _addr)) => {
                let state = Arc::clone(&state);
                tokio::spawn(async move {
                    if let Err(e) = handle_connection(stream, state.as_ref()).await {
                        error!("Connection error: {}", e);
                    }
                });
            }
            Err(e) => {
                warn!("Accept error: {}", e);
            }
        }
    }
}

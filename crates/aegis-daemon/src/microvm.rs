//! MicroVM Management
//!
//! Provides Firecracker microVM spawning and management for isolated workcell execution.
//! This module is only compiled when the "firecracker" feature is enabled.

use std::collections::HashMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::{Duration, Instant};

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{UnixListener, UnixStream};
use tokio::sync::RwLock;
use tracing::{debug, error, info, warn};

use tar::{Archive, Builder};

use crate::error::{AegisError, Result};
use crate::error::Severity;
use crate::guards::{CommandEventData, EventData, EventType, ExecutionEvent};
use crate::ledger::Ledger;
use crate::microvm_supervisor::{
    MicrovmSupervisorClient,
    NetworkMode as SupervisorNetworkMode,
    SpawnParams as SupervisorSpawnParams,
    WorkcellStatus as SupervisorWorkcellStatus,
};

/// Configuration for a workcell microVM
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkcellConfig {
    /// Unique workcell ID
    pub workcell_id: String,
    /// Number of vCPUs
    pub vcpu_count: u8,
    /// Memory in MB
    pub mem_size_mb: u32,
    /// Path to kernel image
    pub kernel_path: PathBuf,
    /// Path to root filesystem
    pub rootfs_path: PathBuf,
    /// Optional initrd/initramfs path for early-boot setup (e.g., overlayfs root).
    #[serde(default)]
    pub initrd_path: Option<PathBuf>,
    /// Optional additional block device (e.g., overlay upper/work ext4 image).
    #[serde(default)]
    pub overlay_path: Option<PathBuf>,
    /// Override Firecracker `is_read_only` for the rootfs drive.
    #[serde(default)]
    pub rootfs_read_only: Option<bool>,
    /// Kernel command line arguments
    pub kernel_args: String,
    /// Network mode
    pub network_mode: NetworkMode,
    /// Whether to enable vsock for communication
    pub enable_vsock: bool,
    /// Vsock port for the guest agent command channel
    pub agent_port: u32,
    /// Vsock port for guest telemetry streaming (guest-initiated)
    pub telemetry_port: u32,
    /// Vsock port for workspace sync-in (guest pulls from host)
    pub workspace_in_port: u32,
    /// Vsock port for workspace sync-out (guest pushes to host)
    pub workspace_out_port: u32,
    /// Additional environment variables
    pub env_vars: HashMap<String, String>,
}

impl Default for WorkcellConfig {
    fn default() -> Self {
        Self {
            workcell_id: uuid::Uuid::new_v4().to_string(),
            vcpu_count: 2,
            mem_size_mb: 2048,
            kernel_path: PathBuf::from("/var/lib/aegis/vmlinux"),
            rootfs_path: PathBuf::from("/var/lib/aegis/workcell-rootfs.ext4"),
            initrd_path: None,
            overlay_path: None,
            rootfs_read_only: None,
            kernel_args: "console=ttyS0 reboot=k panic=1 pci=off".to_string(),
            network_mode: NetworkMode::Nat,
            enable_vsock: true,
            agent_port: 5000,
            telemetry_port: 5001,
            workspace_in_port: 5002,
            workspace_out_port: 5003,
            env_vars: HashMap::new(),
        }
    }
}

/// Network mode for workcell
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum NetworkMode {
    /// No network access
    Isolated,
    /// NAT through Aegis egress proxy
    #[default]
    Nat,
    /// Bridge to host network (not recommended)
    Bridge,
}

/// State of a running workcell
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkcellState {
    pub workcell_id: String,
    pub status: WorkcellStatus,
    pub created_at: DateTime<Utc>,
    pub pid: Option<u32>,
    pub socket_path: PathBuf,
    pub guest_cid: Option<u32>,
    pub agent_connected: bool,
}

/// Status of a workcell
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum WorkcellStatus {
    Creating,
    Booting,
    Ready,
    Running,
    Stopping,
    Stopped,
    Failed,
}

/// MicroVM manager
pub struct MicrovmManager {
    /// Base directory for workcell data
    base_dir: PathBuf,
    /// Supervisor client (privileged spawner)
    supervisor: MicrovmSupervisorClient,
    /// Ledger for tamper-evident telemetry storage
    ledger: Arc<Ledger>,
    /// Active workcells
    workcells: RwLock<HashMap<String, WorkcellHandle>>,
    /// Max concurrent workcells
    max_concurrent: usize,
}

struct WorkcellHandle {
    config: WorkcellConfig,
    state: WorkcellState,
    telemetry_events: Arc<RwLock<Vec<TelemetryEvent>>>,
    telemetry_task: Option<tokio::task::JoinHandle<()>>,
    workspace_synced: bool,
}

impl MicrovmManager {
    /// Create a new MicroVM manager
    pub fn new(base_dir: PathBuf, max_concurrent: usize, ledger: Arc<Ledger>) -> Self {
        Self {
            base_dir,
            supervisor: MicrovmSupervisorClient::new(None),
            ledger,
            workcells: RwLock::new(HashMap::new()),
            max_concurrent,
        }
    }

    /// Spawn a new workcell microVM
    pub async fn spawn_workcell(&self, config: WorkcellConfig) -> Result<WorkcellState> {
        let workcell_id = config.workcell_id.clone();
        
        // Check capacity
        let workcells = self.workcells.read().await;
        if workcells.len() >= self.max_concurrent {
            return Err(AegisError::MicroVm(format!(
                "Maximum concurrent workcells ({}) reached",
                self.max_concurrent
            )));
        }
        drop(workcells);

        info!("Spawning workcell: {}", workcell_id);
        
        let supervisor_mode = match config.network_mode {
            NetworkMode::Isolated => SupervisorNetworkMode::Isolated,
            NetworkMode::Nat => SupervisorNetworkMode::Nat,
            NetworkMode::Bridge => SupervisorNetworkMode::Bridge,
        };

        let supervisor_state = self.supervisor.spawn(SupervisorSpawnParams {
            workcell_id: workcell_id.clone(),
            vcpu_count: Some(config.vcpu_count),
            mem_size_mb: Some(config.mem_size_mb),
            kernel_path: Some(config.kernel_path.clone()),
            rootfs_path: Some(config.rootfs_path.clone()),
            initrd_path: config.initrd_path.clone(),
            overlay_path: config.overlay_path.clone(),
            rootfs_read_only: config.rootfs_read_only,
            kernel_args: Some(config.kernel_args.clone()),
            network_mode: Some(supervisor_mode),
            enable_vsock: Some(config.enable_vsock),
        }).await?;

        let vsock_path = supervisor_state.vsock_path.clone().ok_or_else(|| {
            AegisError::MicroVm("Supervisor did not provide a vsock path (vsock disabled?)".into())
        })?;
        let telemetry_socket = vsock_host_port_path(&vsock_path, config.telemetry_port);

        // Start telemetry listener (guest-initiated connections go to uds_path_PORT)
        let telemetry_events = Arc::new(RwLock::new(Vec::new()));
        let telemetry_task = Some(start_telemetry_listener(
            telemetry_socket.clone(),
            Arc::clone(&telemetry_events),
            Arc::clone(&self.ledger),
            workcell_id.clone(),
        )?);

        let state = WorkcellState {
            workcell_id: workcell_id.clone(),
            status: map_status(supervisor_state.status),
            created_at: supervisor_state.created_at,
            pid: supervisor_state.pid,
            socket_path: vsock_path.clone(),
            guest_cid: supervisor_state.guest_cid,
            agent_connected: false,
        };

        let handle = WorkcellHandle {
            config,
            state: state.clone(),
            telemetry_events,
            telemetry_task,
            workspace_synced: false,
        };

        self.workcells.write().await.insert(workcell_id.clone(), handle);

        info!("Workcell {} spawned with PID {:?}", workcell_id, state.pid);

        Ok(state)
    }

    /// Terminate a workcell
    pub async fn terminate_workcell(&self, workcell_id: &str) -> Result<()> {
        let mut workcells = self.workcells.write().await;
        
        if let Some(mut handle) = workcells.remove(workcell_id) {
            info!("Terminating workcell: {}", workcell_id);

            if let Some(task) = handle.telemetry_task.take() {
                task.abort();
            }
            
            // Ask the supervisor to terminate the VM
            let _ = self.supervisor.terminate(workcell_id).await?;

            Ok(())
        } else {
            Err(AegisError::MicroVm(format!("Workcell {} not found", workcell_id)))
        }
    }

    /// Get state of a workcell
    pub async fn get_workcell_state(&self, workcell_id: &str) -> Option<WorkcellState> {
        let workcells = self.workcells.read().await;
        workcells.get(workcell_id).map(|h| h.state.clone())
    }

    /// List all active workcells
    pub async fn list_workcells(&self) -> Vec<WorkcellState> {
        let workcells = self.workcells.read().await;
        workcells.values().map(|h| h.state.clone()).collect()
    }

    /// Connect to the guest agent via vsock
    pub async fn connect_agent(&self, workcell_id: &str) -> Result<AgentClient> {
        let workcells = self.workcells.read().await;
        let handle = workcells.get(workcell_id).ok_or_else(|| {
            AegisError::MicroVm(format!("Workcell {} not found", workcell_id))
        })?;

        let vsock_path = &handle.state.socket_path;
        AgentClient::connect(vsock_path, handle.config.agent_port).await
    }

    /// Set policy on guest agent
    pub async fn set_guest_policy(
        &self,
        workcell_id: &str,
        policy: GuestPolicy,
    ) -> Result<()> {
        let client = self.connect_agent(workcell_id).await?;
        client.set_policy(policy).await
    }

    /// Execute command in guest
    pub async fn execute_in_guest(
        &self,
        workcell_id: &str,
        command: &str,
        args: Vec<String>,
        workdir: Option<String>,
        env: Option<HashMap<String, String>>,
    ) -> Result<CommandResult> {
        let client = self.connect_agent(workcell_id).await?;
        client.execute(command, args, workdir, env).await
    }

    /// Ping guest agent (health check)
    pub async fn ping_agent(&self, workcell_id: &str) -> Result<bool> {
        let client = self.connect_agent(workcell_id).await?;
        client.ping().await
    }

    /// Wait for the guest agent to become responsive.
    pub async fn wait_for_agent(&self, workcell_id: &str, timeout: Duration) -> Result<()> {
        let start = Instant::now();
        loop {
            match self.ping_agent(workcell_id).await {
                Ok(true) => return Ok(()),
                Ok(false) => {}
                Err(_) => {}
            }
            if start.elapsed() >= timeout {
                return Err(AegisError::MicroVm(format!(
                    "Timed out waiting for guest agent in workcell {}",
                    workcell_id
                )));
            }
            tokio::time::sleep(Duration::from_millis(200)).await;
        }
    }

    /// Sync the host workspace into the guest workdir (guest pulls from host).
    pub async fn sync_workspace_in(&self, workcell_id: &str, host_workdir: &Path) -> Result<()> {
        if !host_workdir.exists() {
            return Err(AegisError::MicroVm(format!(
                "Host workdir does not exist: {:?}",
                host_workdir
            )));
        }

        let (vsock_path, port, already_synced) = {
            let workcells = self.workcells.read().await;
            let handle = workcells.get(workcell_id).ok_or_else(|| {
                AegisError::MicroVm(format!("Workcell {} not found", workcell_id))
            })?;
            (
                handle.state.socket_path.clone(),
                handle.config.workspace_in_port,
                handle.workspace_synced,
            )
        };

        if already_synced {
            return Ok(());
        }

        let socket_path = vsock_host_port_path(&vsock_path, port);
        let mut send_task = start_workspace_sender(socket_path, host_workdir.to_path_buf())?;

        let client = self.connect_agent(workcell_id).await?;
        client.sync_workspace_in(port).await?;

        let send_join = tokio::select! {
            res = &mut send_task => res,
            _ = tokio::time::sleep(Duration::from_secs(120)) => {
                send_task.abort();
                return Err(AegisError::MicroVm("Workspace sender timed out".into()));
            }
        };
        match send_join {
            Ok(Ok(())) => {}
            Ok(Err(e)) => return Err(e),
            Err(e) => return Err(AegisError::MicroVm(format!("Workspace sender task error: {}", e))),
        }

        // Mark as synced
        if let Some(handle) = self.workcells.write().await.get_mut(workcell_id) {
            handle.workspace_synced = true;
        }

        Ok(())
    }

    /// Sync the guest workspace back to the host workdir (guest pushes to host).
    pub async fn sync_workspace_out(&self, workcell_id: &str, host_workdir: &Path) -> Result<()> {
        if !host_workdir.exists() {
            return Err(AegisError::MicroVm(format!(
                "Host workdir does not exist: {:?}",
                host_workdir
            )));
        }

        let (vsock_path, port) = {
            let workcells = self.workcells.read().await;
            let handle = workcells.get(workcell_id).ok_or_else(|| {
                AegisError::MicroVm(format!("Workcell {} not found", workcell_id))
            })?;
            (handle.state.socket_path.clone(), handle.config.workspace_out_port)
        };

        let socket_path = vsock_host_port_path(&vsock_path, port);
        let mut recv_task = start_workspace_receiver(socket_path, host_workdir.to_path_buf())?;

        let client = self.connect_agent(workcell_id).await?;
        client.sync_workspace_out(port).await?;

        let recv_join = tokio::select! {
            res = &mut recv_task => res,
            _ = tokio::time::sleep(Duration::from_secs(120)) => {
                recv_task.abort();
                return Err(AegisError::MicroVm("Workspace receiver timed out".into()));
            }
        };
        match recv_join {
            Ok(Ok(())) => Ok(()),
            Ok(Err(e)) => Err(e),
            Err(e) => Err(AegisError::MicroVm(format!("Workspace receiver task error: {}", e))),
        }
    }
}

/// Policy to send to the guest agent
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuestPolicy {
    /// Run identifier
    pub run_id: String,
    /// Allowed file paths for writing
    pub allowed_paths: Vec<String>,
    /// Forbidden file paths
    pub forbidden_paths: Vec<String>,
    /// Allowed commands
    pub allowed_commands: Vec<String>,
    /// Denied commands
    pub denied_commands: Vec<String>,
    /// Maximum execution time in seconds
    pub max_execution_seconds: Option<u64>,
    /// Policy version
    pub version: String,
}

impl Default for GuestPolicy {
    fn default() -> Self {
        Self {
            run_id: String::new(),
            allowed_paths: vec!["/workspace".to_string(), "/tmp".to_string()],
            forbidden_paths: vec!["/etc/shadow".to_string(), "/root".to_string()],
            allowed_commands: vec![],
            denied_commands: vec![
                "rm -rf /".to_string(),
                "dd if=".to_string(),
                "mkfs".to_string(),
            ],
            max_execution_seconds: Some(300),
            version: "1.0".to_string(),
        }
    }
}

/// Result of command execution in guest
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CommandResult {
    pub exit_code: i32,
    pub stdout: String,
    pub stderr: String,
    pub duration_ms: i64,
}

/// Telemetry event emitted by the guest agent (guest-initiated vsock)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TelemetryEvent {
    pub event_id: String,
    pub run_id: String,
    pub event_type: TelemetryEventType,
    pub timestamp: DateTime<Utc>,
    pub data: serde_json::Value,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TelemetryEventType {
    CommandStarted,
    CommandCompleted,
    FileAccess,
    NetworkAccess,
    PolicyViolation,
    AgentStarted,
    AgentShutdown,
}

/// Client for communicating with the guest agent via vsock
pub struct AgentClient {
    socket_path: PathBuf,
    port: u32,
}

impl AgentClient {
    /// Connect to the guest agent
    pub async fn connect(vsock_path: &Path, port: u32) -> Result<Self> {
        // Wait for socket to be ready
        for _ in 0..30 {
            if vsock_path.exists() {
                break;
            }
            tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;
        }

        if !vsock_path.exists() {
            return Err(AegisError::MicroVm("Guest agent vsock not ready".to_string()));
        }

        Ok(Self {
            socket_path: vsock_path.to_path_buf(),
            port,
        })
    }

    /// Send a request to the guest agent
    async fn send_request(&self, request: serde_json::Value) -> Result<serde_json::Value> {
        let stream = UnixStream::connect(&self.socket_path).await.map_err(|e| {
            AegisError::MicroVm(format!("Failed to connect to guest agent: {}", e))
        })?;

        let (reader, mut writer) = stream.into_split();
        let mut reader = BufReader::new(reader);

        // Firecracker host-initiated vsock: connect to uds_path then send "CONNECT <port>\n"
        writer
            .write_all(format!("CONNECT {}\n", self.port).as_bytes())
            .await?;
        let mut ack = String::new();
        let ack_len = reader.read_line(&mut ack).await?;
        if ack_len == 0 {
            return Err(AegisError::MicroVm(
                "Guest agent vsock connect failed: no ACK from Firecracker".to_string(),
            ));
        }
        if !ack.starts_with("OK ") {
            return Err(AegisError::MicroVm(format!(
                "Guest agent vsock connect failed: {}",
                ack.trim()
            )));
        }

        let request_json = serde_json::to_string(&request).unwrap();
        writer.write_all(request_json.as_bytes()).await?;
        writer.write_all(b"\n").await?;

        let mut response = String::new();
        reader.read_line(&mut response).await?;

        let response: serde_json::Value = serde_json::from_str(&response).map_err(|e| {
            AegisError::MicroVm(format!("Failed to parse agent response: {}", e))
        })?;

        if !response["success"].as_bool().unwrap_or(false) {
            let error = response["error"].as_str().unwrap_or("Unknown error");
            return Err(AegisError::MicroVm(format!("Agent error: {}", error)));
        }

        Ok(response["result"].clone())
    }

    /// Ping the agent
    pub async fn ping(&self) -> Result<bool> {
        let request = serde_json::json!({ "method": "Ping" });
        let result = self.send_request(request).await?;
        Ok(result["pong"].as_bool().unwrap_or(false))
    }

    /// Set policy on the guest
    pub async fn set_policy(&self, policy: GuestPolicy) -> Result<()> {
        let request = serde_json::json!({
            "method": "SetPolicy",
            "params": { "policy": policy }
        });
        self.send_request(request).await?;
        Ok(())
    }

    /// Execute a command in the guest
    pub async fn execute(
        &self,
        command: &str,
        args: Vec<String>,
        workdir: Option<String>,
        env: Option<HashMap<String, String>>,
    ) -> Result<CommandResult> {
        let request = serde_json::json!({
            "method": "Execute",
            "params": {
                "command": command,
                "args": args,
                "workdir": workdir,
                "env": env,
            }
        });
        let result = self.send_request(request).await?;
        
        Ok(CommandResult {
            exit_code: result["exit_code"].as_i64().unwrap_or(-1) as i32,
            stdout: result["stdout"].as_str().unwrap_or("").to_string(),
            stderr: result["stderr"].as_str().unwrap_or("").to_string(),
            duration_ms: result["duration_ms"].as_i64().unwrap_or(0),
        })
    }

    /// Shutdown the agent
    pub async fn shutdown(&self) -> Result<()> {
        let request = serde_json::json!({ "method": "Shutdown" });
        let _ = self.send_request(request).await;
        Ok(())
    }

    /// Ask the agent to pull a workspace tarball from the host on the given port.
    pub async fn sync_workspace_in(&self, port: u32) -> Result<()> {
        let request = serde_json::json!({
            "method": "SyncWorkspaceIn",
            "params": { "port": port }
        });
        let _ = self.send_request(request).await?;
        Ok(())
    }

    /// Ask the agent to push a workspace tarball to the host on the given port.
    pub async fn sync_workspace_out(&self, port: u32) -> Result<()> {
        let request = serde_json::json!({
            "method": "SyncWorkspaceOut",
            "params": { "port": port }
        });
        let _ = self.send_request(request).await?;
        Ok(())
    }
}

/// Generate a MAC address from workcell ID
fn generate_mac(workcell_id: &str) -> String {
    use std::hash::{Hash, Hasher};
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    workcell_id.hash(&mut hasher);
    let hash = hasher.finish();
    
    format!(
        "02:{:02x}:{:02x}:{:02x}:{:02x}:{:02x}",
        (hash >> 40) as u8 & 0xFF,
        (hash >> 32) as u8 & 0xFF,
        (hash >> 24) as u8 & 0xFF,
        (hash >> 16) as u8 & 0xFF,
        (hash >> 8) as u8 & 0xFF,
    )
}

fn map_status(status: SupervisorWorkcellStatus) -> WorkcellStatus {
    match status {
        SupervisorWorkcellStatus::Creating => WorkcellStatus::Creating,
        SupervisorWorkcellStatus::Booting => WorkcellStatus::Booting,
        SupervisorWorkcellStatus::Running => WorkcellStatus::Running,
        SupervisorWorkcellStatus::Stopping => WorkcellStatus::Stopping,
        SupervisorWorkcellStatus::Stopped => WorkcellStatus::Stopped,
        SupervisorWorkcellStatus::Failed => WorkcellStatus::Failed,
    }
}

fn vsock_host_port_path(base: &Path, port: u32) -> PathBuf {
    PathBuf::from(format!("{}_{}", base.to_string_lossy(), port))
}

fn start_workspace_sender(
    socket_path: PathBuf,
    src_dir: PathBuf,
) -> Result<tokio::task::JoinHandle<Result<()>>> {
    prepare_bound_socket(&socket_path)?;
    let listener = UnixListener::bind(&socket_path).map_err(|e| {
        AegisError::MicroVm(format!("Failed to bind workspace sender socket {:?}: {}", socket_path, e))
    })?;

    Ok(tokio::spawn(async move {
        let (stream, _addr) = listener.accept().await?;
        send_directory_as_tar(stream, &src_dir).await
    }))
}

fn start_workspace_receiver(
    socket_path: PathBuf,
    dest_dir: PathBuf,
) -> Result<tokio::task::JoinHandle<Result<()>>> {
    prepare_bound_socket(&socket_path)?;
    let listener = UnixListener::bind(&socket_path).map_err(|e| {
        AegisError::MicroVm(format!(
            "Failed to bind workspace receiver socket {:?}: {}",
            socket_path, e
        ))
    })?;

    Ok(tokio::spawn(async move {
        let (stream, _addr) = listener.accept().await?;
        receive_tar_into_directory(stream, &dest_dir).await
    }))
}

fn prepare_bound_socket(socket_path: &Path) -> Result<()> {
    if socket_path.exists() {
        let _ = std::fs::remove_file(socket_path);
    }
    if let Some(parent) = socket_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    Ok(())
}

async fn send_directory_as_tar(stream: UnixStream, src_dir: &Path) -> Result<()> {
    let std_stream = stream.into_std()?;
    tokio::task::spawn_blocking({
        let src_dir = src_dir.to_path_buf();
        move || -> Result<()> {
            let stream = std_stream;
            stream.set_nonblocking(false)?;
            let mut builder = Builder::new(stream);
            append_dir_filtered(&mut builder, &src_dir, Path::new(""))?;
            builder.finish()?;
            Ok(())
        }
    })
    .await
    .map_err(|e| AegisError::MicroVm(format!("Workspace sender join error: {}", e)))?
}

async fn receive_tar_into_directory(stream: UnixStream, dest_dir: &Path) -> Result<()> {
    let std_stream = stream.into_std()?;
    tokio::task::spawn_blocking({
        let dest_dir = dest_dir.to_path_buf();
        move || -> Result<()> {
            std::fs::create_dir_all(&dest_dir)?;
            let stream = std_stream;
            stream.set_nonblocking(false)?;
            let mut archive = Archive::new(stream);
            for entry in archive.entries()? {
                let mut entry = entry?;
                entry.unpack_in(&dest_dir)?;
            }
            Ok(())
        }
    })
    .await
    .map_err(|e| AegisError::MicroVm(format!("Workspace receiver join error: {}", e)))?
}

const DEFAULT_WORKSPACE_EXCLUDES: &[&str] = &[
    ".git",
    ".cyntra",
    ".beads",
    "node_modules",
    "target",
    ".venv",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
];

fn append_dir_filtered<W: Write>(builder: &mut Builder<W>, src_dir: &Path, rel: &Path) -> std::io::Result<()> {
    let dir = if rel.as_os_str().is_empty() {
        src_dir.to_path_buf()
    } else {
        src_dir.join(rel)
    };
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        let name = entry.file_name();
        let child_rel = if rel.as_os_str().is_empty() {
            PathBuf::from(name)
        } else {
            rel.join(name)
        };
        if should_exclude_path(&child_rel) {
            continue;
        }

        let meta = std::fs::symlink_metadata(&path)?;
        if meta.is_dir() {
            builder.append_dir(&child_rel, &path)?;
            append_dir_filtered(builder, src_dir, &child_rel)?;
        } else {
            builder.append_path_with_name(&path, &child_rel)?;
        }
    }
    Ok(())
}

fn should_exclude_path(rel: &Path) -> bool {
    rel.components().any(|component| match component {
        std::path::Component::Normal(name) => DEFAULT_WORKSPACE_EXCLUDES
            .iter()
            .any(|exclude| name == std::ffi::OsStr::new(exclude)),
        _ => false,
    })
}

fn start_telemetry_listener(
    socket_path: PathBuf,
    events: Arc<RwLock<Vec<TelemetryEvent>>>,
    ledger: Arc<Ledger>,
    default_run_id: String,
) -> Result<tokio::task::JoinHandle<()>> {
    prepare_bound_socket(&socket_path)?;

    let listener = UnixListener::bind(&socket_path).map_err(|e| {
        AegisError::MicroVm(format!("Failed to bind telemetry socket {:?}: {}", socket_path, e))
    })?;

    Ok(tokio::spawn(async move {
        loop {
            let (stream, _addr) = match listener.accept().await {
                Ok(pair) => pair,
                Err(e) => {
                    error!("Telemetry accept error: {}", e);
                    continue;
                }
            };
            let events = Arc::clone(&events);
            let ledger = Arc::clone(&ledger);
            let default_run_id = default_run_id.clone();
            tokio::spawn(async move {
                if let Err(e) = handle_telemetry_connection(stream, events, ledger, &default_run_id).await {
                    debug!("Telemetry connection ended: {}", e);
                }
            });
        }
    }))
}

async fn handle_telemetry_connection(
    stream: UnixStream,
    events: Arc<RwLock<Vec<TelemetryEvent>>>,
    ledger: Arc<Ledger>,
    default_run_id: &str,
) -> Result<()> {
    let (reader, _writer) = stream.into_split();
    let mut reader = BufReader::new(reader);
    let mut line = String::new();

    loop {
        line.clear();
        let bytes = reader.read_line(&mut line).await?;
        if bytes == 0 {
            break;
        }
        let event: TelemetryEvent = match serde_json::from_str(line.trim_end()) {
            Ok(ev) => ev,
            Err(e) => {
                debug!("Invalid telemetry JSON: {}", e);
                continue;
            }
        };
        events.write().await.push(event.clone());

        // Best-effort: normalize into ledger ExecutionEvent(s).
        if let Some((exec_event, violation)) = telemetry_to_execution_event(&event, default_run_id) {
            if let Err(e) = ledger.record_event(&exec_event).await {
                warn!("Failed to record microVM telemetry event {}: {}", exec_event.event_id, e);
            }
            if let Some((guard_name, reason, severity, action_taken)) = violation {
                if let Err(e) = ledger
                    .record_violation(&exec_event.event_id, &guard_name, &reason, severity, &action_taken)
                    .await
                {
                    warn!(
                        "Failed to record microVM telemetry violation for event {}: {}",
                        exec_event.event_id, e
                    );
                }
            }
        }
    }

    Ok(())
}

fn telemetry_to_execution_event(
    event: &TelemetryEvent,
    default_run_id: &str,
) -> Option<(ExecutionEvent, Option<(String, String, Severity, String)>)> {
    let run_id = if event.run_id.trim().is_empty() {
        default_run_id.to_string()
    } else {
        event.run_id.clone()
    };

    match event.event_type {
        TelemetryEventType::CommandStarted => {
            let command = event.data.get("command")?.as_str()?.to_string();
            let args = event
                .data
                .get("args")
                .and_then(|v| v.as_array())
                .map(|arr| {
                    arr.iter()
                        .filter_map(|v| v.as_str().map(|s| s.to_string()))
                        .collect::<Vec<_>>()
                })
                .unwrap_or_default();
            Some((
                ExecutionEvent {
                    event_id: event.event_id.clone(),
                    event_type: EventType::CommandExec,
                    timestamp: event.timestamp,
                    run_id: Some(run_id),
                    data: EventData::Command(CommandEventData {
                        command,
                        args,
                        working_dir: None,
                        phase: Some("started".to_string()),
                        exit_code: None,
                        duration_ms: None,
                        violation: None,
                        pattern: None,
                    }),
                },
                None,
            ))
        }
        TelemetryEventType::CommandCompleted => {
            let command = event.data.get("command")?.as_str()?.to_string();
            let exit_code = event.data.get("exit_code").and_then(|v| v.as_i64()).map(|v| v as i32);
            let duration_ms = event.data.get("duration_ms").and_then(|v| v.as_i64());
            Some((
                ExecutionEvent {
                    event_id: event.event_id.clone(),
                    event_type: EventType::CommandExec,
                    timestamp: event.timestamp,
                    run_id: Some(run_id),
                    data: EventData::Command(CommandEventData {
                        command,
                        args: vec![],
                        working_dir: None,
                        phase: Some("completed".to_string()),
                        exit_code,
                        duration_ms,
                        violation: None,
                        pattern: None,
                    }),
                },
                None,
            ))
        }
        TelemetryEventType::PolicyViolation => {
            let command = event.data.get("command")?.as_str()?.to_string();
            let violation = event
                .data
                .get("violation")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());
            let pattern = event
                .data
                .get("pattern")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string());

            let reason = match (&violation, &pattern) {
                (Some(v), Some(p)) => format!("guest_policy_violation:{} pattern={}", v, p),
                (Some(v), None) => format!("guest_policy_violation:{}", v),
                (None, Some(p)) => format!("guest_policy_violation pattern={}", p),
                (None, None) => "guest_policy_violation".to_string(),
            };

            Some((
                ExecutionEvent {
                    event_id: event.event_id.clone(),
                    event_type: EventType::CommandExec,
                    timestamp: event.timestamp,
                    run_id: Some(run_id),
                    data: EventData::Command(CommandEventData {
                        command,
                        args: vec![],
                        working_dir: None,
                        phase: Some("denied".to_string()),
                        exit_code: None,
                        duration_ms: None,
                        violation: violation.clone(),
                        pattern: pattern.clone(),
                    }),
                },
                Some((
                    "microvm_guest_policy".to_string(),
                    reason,
                    Severity::Medium,
                    "deny".to_string(),
                )),
            ))
        }
        TelemetryEventType::FileAccess | TelemetryEventType::NetworkAccess => None,
        TelemetryEventType::AgentStarted | TelemetryEventType::AgentShutdown => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;
    use tokio::io::AsyncReadExt;

    #[test]
    fn test_generate_mac() {
        let mac = generate_mac("test-workcell-001");
        assert!(mac.starts_with("02:")); // Locally administered
        assert_eq!(mac.len(), 17);
    }

    #[test]
    fn test_default_config() {
        let config = WorkcellConfig::default();
        assert_eq!(config.vcpu_count, 2);
        assert_eq!(config.mem_size_mb, 2048);
        assert_eq!(config.network_mode, NetworkMode::Nat);
    }

    #[tokio::test]
    async fn test_agent_client_firecracker_connect_handshake() {
        let dir = tempdir().unwrap();
        let sock_path = dir.path().join("vsock.sock");

        let listener = UnixListener::bind(&sock_path).unwrap();

        let server = tokio::spawn(async move {
            let (stream, _) = listener.accept().await.unwrap();
            let (mut reader, mut writer) = stream.into_split();

            // Expect CONNECT line
            let mut buf = Vec::new();
            loop {
                let mut byte = [0u8; 1];
                let n = reader.read(&mut byte).await.unwrap();
                if n == 0 {
                    break;
                }
                buf.push(byte[0]);
                if byte[0] == b'\n' {
                    break;
                }
            }
            let connect_line = String::from_utf8_lossy(&buf);
            assert_eq!(connect_line, "CONNECT 5000\n");

            writer.write_all(b"OK 1073741824\n").await.unwrap();

            // Read request JSON line
            let mut req_buf = Vec::new();
            loop {
                let mut byte = [0u8; 1];
                let n = reader.read(&mut byte).await.unwrap();
                if n == 0 {
                    break;
                }
                req_buf.push(byte[0]);
                if byte[0] == b'\n' {
                    break;
                }
            }
            let req_line = String::from_utf8_lossy(&req_buf);
            assert!(req_line.contains("\"method\":\"Ping\""));

            writer
                .write_all(b"{\"id\":\"x\",\"success\":true,\"result\":{\"pong\":true}}\n")
                .await
                .unwrap();
        });

        let client = AgentClient::connect(&sock_path, 5000).await.unwrap();
        let ok = client.ping().await.unwrap();
        assert!(ok);

        server.await.unwrap();
    }
}

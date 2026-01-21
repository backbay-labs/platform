//! aegis-microvm-exec
//!
//! Thin CLI wrapper to execute a command inside a run-scoped microVM via aegis-daemon.

use std::collections::HashMap;
use std::path::PathBuf;

use anyhow::{anyhow, Context, Result};
use clap::Parser;
use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::UnixStream;

const DEFAULT_SOCKET: &str = "/run/aegis/aegis.sock";

#[derive(Parser, Debug)]
#[command(name = "aegis-microvm-exec")]
#[command(about = "Execute a command inside an Aegis microVM run")]
#[command(version)]
struct Args {
    /// Path to the aegis-daemon Unix socket (defaults to $AEGIS_SOCKET or /run/aegis/aegis.sock)
    #[arg(long)]
    socket: Option<PathBuf>,

    /// Run identifier (also used as microVM/workcell ID)
    #[arg(long)]
    run_id: String,

    /// Guest working directory (defaults to the agent's configured workdir)
    #[arg(long)]
    workdir: Option<String>,

    /// Forward specific environment variables into the guest (repeatable).
    ///
    /// If omitted, forwards most of the current environment (excluding a small denylist of
    /// host-specific variables like HOME/PWD/PATH/SSH_AUTH_SOCK).
    #[arg(long = "forward-env")]
    forward_env: Vec<String>,

    /// Command to execute (everything after `--`)
    #[arg(required = true, trailing_var_arg = true)]
    command: Vec<String>,
}

#[derive(Debug, Serialize)]
struct RpcRequest {
    jsonrpc: &'static str,
    method: &'static str,
    params: serde_json::Value,
    id: i64,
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

#[derive(Debug, Deserialize)]
struct CommandResult {
    exit_code: i32,
    stdout: String,
    stderr: String,
    #[allow(dead_code)]
    duration_ms: i64,
}

fn socket_path(args: &Args) -> PathBuf {
    if let Some(path) = &args.socket {
        return path.clone();
    }
    if let Ok(env) = std::env::var("AEGIS_SOCKET") {
        return PathBuf::from(env);
    }
    PathBuf::from(DEFAULT_SOCKET)
}

fn build_env_map(args: &Args) -> Option<HashMap<String, String>> {
    if args.forward_env.is_empty() {
        let mut map = HashMap::new();
        for (key, val) in std::env::vars() {
            if is_env_denied(&key) {
                continue;
            }
            map.insert(key, val);
        }
        return Some(map);
    }

    let mut map = HashMap::new();
    for key in &args.forward_env {
        if let Ok(val) = std::env::var(key) {
            map.insert(key.clone(), val);
        }
    }
    Some(map)
}

fn is_env_denied(key: &str) -> bool {
    const DENY: &[&str] = &[
        "HOME",
        "USER",
        "LOGNAME",
        "SHELL",
        "PWD",
        "OLDPWD",
        "PATH",
        "SSH_AUTH_SOCK",
        "SSH_AGENT_PID",
        "XDG_RUNTIME_DIR",
        "GIT_DIR",
        "GIT_WORK_TREE",
    ];
    DENY.contains(&key)
}

#[tokio::main]
async fn main() -> Result<()> {
    let args = Args::parse();

    if args.command.is_empty() {
        return Err(anyhow!("No command provided (expected args after `--`)"));
    }

    let command = args
        .command
        .first()
        .cloned()
        .ok_or_else(|| anyhow!("Missing command"))?;
    let command_args = args.command.iter().skip(1).cloned().collect::<Vec<_>>();

    let request = RpcRequest {
        jsonrpc: "2.0",
        method: "aegis.microvm_execute",
        params: serde_json::json!({
            "run_id": args.run_id,
            "command": command,
            "args": command_args,
            "workdir": args.workdir,
            "env": build_env_map(&args),
        }),
        id: 1,
    };

    let socket = socket_path(&args);
    let stream = UnixStream::connect(&socket)
        .await
        .with_context(|| format!("Failed to connect to aegis-daemon at {:?}", socket))?;
    let (reader, mut writer) = stream.into_split();
    let mut reader = BufReader::new(reader);

    let request_json = serde_json::to_string(&request)? + "\n";
    writer.write_all(request_json.as_bytes()).await?;

    let mut line = String::new();
    reader.read_line(&mut line).await?;
    if line.trim().is_empty() {
        return Err(anyhow!("Empty response from aegis-daemon"));
    }

    let response: RpcResponse = serde_json::from_str(&line)?;
    if let Some(err) = response.error {
        eprintln!("aegis-daemon error {}: {}", err.code, err.message);
        std::process::exit(1);
    }

    let result_value = response
        .result
        .ok_or_else(|| anyhow!("Missing result from aegis-daemon"))?;
    let result: CommandResult = serde_json::from_value(result_value)?;

    if !result.stdout.is_empty() {
        print!("{}", result.stdout);
    }
    if !result.stderr.is_empty() {
        eprint!("{}", result.stderr);
    }

    let exit_code = result.exit_code.clamp(0, 255);
    std::process::exit(exit_code);
}

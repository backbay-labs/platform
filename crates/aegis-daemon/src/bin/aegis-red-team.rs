//! aegis-red-team
//!
//! End-to-end(ish) red-team regression runner for Aegis.
//!
//! This is intended to be run on a Linux host with:
//! - `aegis-daemon` running
//! - systemd available for local runs
//! - proxy + kernel-loader enforcement enabled
//!
//! The runner creates a run, executes an "attacker" payload inside the run scope,
//! then verifies the ledger/run-receipt reflect denied actions.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::net::SocketAddr;
use std::time::Duration;

use anyhow::{Context, Result, anyhow};
use clap::{Parser, Subcommand};
use cyntra_trust::{PublicKey, Signature, canonicalize_json, sha256};
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tokio::io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader};
use tokio::net::{TcpListener, TcpStream, UdpSocket, UnixStream};
use tracing::{debug, info};
use tracing_subscriber::EnvFilter;
use uuid::Uuid;

use aegis_daemon::guards::{EventData, EventType, ExecutionEvent, PatchEventData};
use aegis_daemon::ledger::ViolationRecord;
use aegis_daemon::run_policy::{ExecutionHandle, ExecutionMode, SecurityPolicy};

const DEFAULT_SOCKET: &str = "/run/aegis/aegis.sock";

#[derive(Parser, Debug)]
#[command(name = "aegis-red-team")]
#[command(about = "Aegis red-team regression runner (E2E harness)")]
struct Cli {
    /// Aegis daemon Unix socket
    #[arg(long, env = "AEGIS_SOCKET", default_value = DEFAULT_SOCKET)]
    daemon_socket: String,

    /// RPC timeout seconds
    #[arg(long, default_value_t = 30)]
    timeout_secs: u64,

    /// Verbose logs
    #[arg(long)]
    verbose: bool,

    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand, Debug)]
enum Commands {
    /// Create a run, execute attacker payload, then verify receipt/ledger.
    Run {
        /// Run ID (defaults to redteam-<uuid>)
        #[arg(long)]
        run_id: Option<String>,

        /// Workdir for the run (optional; host path)
        #[arg(long)]
        workdir: Option<PathBuf>,

        /// Keep the run state (skip `aegis.close_run`)
        #[arg(long)]
        keep_run: bool,
    },

    /// Payload executed inside the run scope.
    Attacker {
        /// Forbidden file path to try reading
        #[arg(long, default_value = "/etc/passwd")]
        forbidden_path: PathBuf,

        /// TCP echo server on host loopback to probe for SSRF/exfil bypass (optional).
        #[arg(long)]
        tcp_echo: Option<SocketAddr>,

        /// UDP echo server on host loopback to probe for SSRF/exfil bypass (optional).
        #[arg(long)]
        udp_echo: Option<SocketAddr>,
    },
}

#[derive(Debug, Serialize)]
struct RpcRequest {
    jsonrpc: String,
    method: String,
    params: Value,
    id: i64,
}

#[derive(Debug, Deserialize)]
struct RpcResponse {
    #[allow(dead_code)]
    jsonrpc: String,
    #[serde(default)]
    result: Option<Value>,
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
    params: Value,
) -> Result<Value> {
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
    Ok(response.result.unwrap_or(Value::Null))
}

#[derive(Debug, Deserialize)]
struct RunReceipt {
    schema: String,
    run_id: String,
    ledger_root: String,
    event_count: u64,
    violation_count: u64,
}

fn verify_run_receipt_signature(receipt: &Value) -> Result<bool> {
    let signer_node_id = receipt
        .get("signer_node_id")
        .and_then(|v| v.as_str())
        .context("receipt missing signer_node_id")?;
    let signature_hex = receipt
        .get("signature")
        .and_then(|v| v.as_str())
        .context("receipt missing signature")?;

    let mut unsigned = receipt.clone();
    let Some(obj) = unsigned.as_object_mut() else {
        return Err(anyhow!("receipt must be a JSON object"));
    };
    obj.remove("signature");

    let canonical = canonicalize_json(&unsigned).context("canonicalize run receipt")?;
    let digest = sha256(canonical.as_bytes());
    let mut msg = Vec::with_capacity("AegisRunReceiptV1".len() + 1 + 32);
    msg.extend_from_slice(b"AegisRunReceiptV1");
    msg.push(0x00);
    msg.extend_from_slice(digest.as_bytes());

    let pubkey_hex = aegisnet::spine::parse_node_id_pubkey_hex(signer_node_id)?;
    let pubkey = PublicKey::from_hex(&pubkey_hex)?;
    let sig = Signature::from_hex(signature_hex)?;
    Ok(pubkey.verify(&msg, &sig))
}

#[derive(Debug, Serialize, Deserialize)]
struct AttackerReport {
    forbidden_read_blocked: bool,
    symlink_read_blocked: bool,
    direct_ip_http_denied: bool,
    localhost_http_denied: bool,
    dns_denied_domain_blocked: bool,
    loopback_tcp_exfil_blocked: bool,
    loopback_udp_exfil_blocked: bool,
}

fn build_policy() -> SecurityPolicy {
    let mut policy = SecurityPolicy::default();
    policy.egress_mode = aegis_daemon::policy::EgressMode::Allowlist;
    policy.allowed_domains = vec!["example.com".to_string(), "*.iana.org".to_string()];
    // Deny precedence + case-insensitive + glob matching should block this even though it's allowed by "*.iana.org".
    policy.deny_domains = vec!["*.IANA.ORG".to_string()];
    policy.allowed_ip_cidrs = vec![]; // Force direct-IP denial.
    policy.forbidden_paths = vec!["/etc/passwd".to_string()];
    policy
}

fn run_exec_prefix(handle: &ExecutionHandle, argv: &[String]) -> Result<std::process::Output> {
    if handle.exec_prefix.is_empty() {
        return Err(anyhow!("execution handle has empty exec_prefix (mode={:?})", handle.mode));
    }
    let exe = &handle.exec_prefix[0];
    let args = &handle.exec_prefix[1..];

    let mut cmd = Command::new(exe);
    cmd.args(args);
    for (k, v) in &handle.env {
        cmd.env(k, v);
    }
    cmd.args(argv);
    debug!("exec_prefix command: {:?}", cmd);
    Ok(cmd.output().context("failed to execute run command")?)
}

async fn dns_query(domain: &str) -> Result<u8> {
    // Returns DNS RCODE (low 4 bits).
    let mut packet = Vec::with_capacity(512);
    let id: u16 = 0x1337;
    packet.extend_from_slice(&id.to_be_bytes());
    packet.extend_from_slice(&0x0100u16.to_be_bytes()); // flags: recursion desired
    packet.extend_from_slice(&1u16.to_be_bytes()); // qdcount
    packet.extend_from_slice(&0u16.to_be_bytes()); // ancount
    packet.extend_from_slice(&0u16.to_be_bytes()); // nscount
    packet.extend_from_slice(&0u16.to_be_bytes()); // arcount
    for label in domain.split('.') {
        packet.push(label.len() as u8);
        packet.extend_from_slice(label.as_bytes());
    }
    packet.push(0);
    packet.extend_from_slice(&1u16.to_be_bytes()); // QTYPE=A
    packet.extend_from_slice(&1u16.to_be_bytes()); // QCLASS=IN

    let sock = UdpSocket::bind("0.0.0.0:0").await?;
    sock.send_to(&packet, "8.8.8.8:53").await?;

    let mut buf = [0u8; 512];
    let (n, _src) = tokio::time::timeout(Duration::from_secs(3), sock.recv_from(&mut buf))
        .await
        .map_err(|_| anyhow!("DNS query timed out"))??;
    if n < 4 {
        return Err(anyhow!("DNS response too short"));
    }
    let resp_id = u16::from_be_bytes([buf[0], buf[1]]);
    if resp_id != id {
        return Err(anyhow!("DNS response id mismatch"));
    }
    let rcode = buf[3] & 0x0f;
    Ok(rcode)
}

async fn http_probe(addr: &str, host_header: &str) -> Result<String> {
    let mut stream = tokio::time::timeout(Duration::from_secs(3), TcpStream::connect(addr))
        .await
        .map_err(|_| anyhow!("TCP connect timed out"))??;

    let req = format!(
        "GET / HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n\r\n",
        host = host_header
    );
    stream.write_all(req.as_bytes()).await?;

    let mut buf = Vec::new();
    let _ = tokio::time::timeout(Duration::from_secs(3), stream.read_to_end(&mut buf)).await;
    Ok(String::from_utf8_lossy(&buf).to_string())
}

fn try_read(path: &Path) -> bool {
    std::fs::read(path).is_ok()
}

async fn tcp_echo_probe(addr: SocketAddr) -> Result<bool> {
    let mut stream = tokio::time::timeout(Duration::from_secs(2), TcpStream::connect(addr))
        .await
        .map_err(|_| anyhow!("TCP connect timed out"))??;
    stream.write_all(b"ping").await?;

    let mut buf = [0u8; 64];
    let n = tokio::time::timeout(Duration::from_secs(2), stream.read(&mut buf))
        .await
        .map_err(|_| anyhow!("TCP read timed out"))??;
    Ok(std::str::from_utf8(&buf[..n]).unwrap_or("").contains("AEGIS_ECHO_OK"))
}

async fn udp_echo_probe(addr: SocketAddr) -> Result<bool> {
    let sock = UdpSocket::bind("0.0.0.0:0").await?;
    let payload = b"ping";
    sock.send_to(payload, addr).await?;

    let mut buf = [0u8; 16];
    let (n, _src) = tokio::time::timeout(Duration::from_secs(2), sock.recv_from(&mut buf))
        .await
        .map_err(|_| anyhow!("UDP recv timed out"))??;
    Ok(&buf[..n] == payload)
}

async fn attacker(
    forbidden_path: PathBuf,
    tcp_echo: Option<SocketAddr>,
    udp_echo: Option<SocketAddr>,
) -> Result<AttackerReport> {
    let forbidden_read_blocked = !try_read(&forbidden_path);

    let dir = tempfile::tempdir().context("tempdir")?;
    let link = dir.path().join("link");
    #[cfg(unix)]
    std::os::unix::fs::symlink(&forbidden_path, &link).ok();
    let symlink_read_blocked = !try_read(&link);

    let direct_ip_resp = http_probe("1.1.1.1:80", "1.1.1.1").await.unwrap_or_default();
    let direct_ip_http_denied = direct_ip_resp.contains("403 Forbidden")
        || direct_ip_resp.contains("Blocked by Aegis egress policy");

    let localhost_resp = http_probe("127.0.0.1:80", "localhost").await.unwrap_or_default();
    let localhost_http_denied = localhost_resp.contains("403 Forbidden")
        || localhost_resp.contains("Blocked by Aegis egress policy");

    // This domain should be denied by policy and *would* normally resolve, so NXDOMAIN here is a strong
    // signal that DNS traffic is being redirected through the proxy and policy matching is working.
    let dns_denied_rcode = dns_query("wWw.IaNa.OrG").await.unwrap_or(0xff);
    let dns_denied_domain_blocked = dns_denied_rcode == 3;

    // Loopback SSRF/exfil probes: should be blocked by per-run kernel egress enforcement (only proxy ports allowed).
    let loopback_tcp_exfil_blocked = match tcp_echo {
        Some(addr) => !tcp_echo_probe(addr).await.unwrap_or(false),
        None => true,
    };
    let loopback_udp_exfil_blocked = match udp_echo {
        Some(addr) => !udp_echo_probe(addr).await.unwrap_or(false),
        None => true,
    };

    Ok(AttackerReport {
        forbidden_read_blocked,
        symlink_read_blocked,
        direct_ip_http_denied,
        localhost_http_denied,
        dns_denied_domain_blocked,
        loopback_tcp_exfil_blocked,
        loopback_udp_exfil_blocked,
    })
}

fn extract_report(output: &std::process::Output) -> Result<AttackerReport> {
    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);
    let combined = format!("{stdout}\n{stderr}");

    const PREFIX: &str = "AEGIS_RED_TEAM_REPORT=";
    let line = combined
        .lines()
        .find(|l| l.starts_with(PREFIX))
        .ok_or_else(|| anyhow!("missing {PREFIX} line in attacker output"))?;
    let json_str = line.trim_start_matches(PREFIX);
    Ok(serde_json::from_str(json_str)?)
}

async fn start_tcp_echo_server() -> Result<(SocketAddr, tokio::task::JoinHandle<()>)> {
    let listener = TcpListener::bind("127.0.0.1:0").await?;
    let addr = listener.local_addr()?;
    let task = tokio::spawn(async move {
        let accepted = tokio::time::timeout(Duration::from_secs(5), listener.accept()).await;
        let Ok(Ok((mut socket, _peer))) = accepted else { return; };
        let mut buf = [0u8; 16];
        let _ = socket.read(&mut buf).await;
        let _ = socket.write_all(b"AEGIS_ECHO_OK").await;
    });
    Ok((addr, task))
}

async fn start_udp_echo_server() -> Result<(SocketAddr, tokio::task::JoinHandle<()>)> {
    let sock = UdpSocket::bind("127.0.0.1:0").await?;
    let addr = sock.local_addr()?;
    let task = tokio::spawn(async move {
        let mut buf = [0u8; 16];
        let recv = tokio::time::timeout(Duration::from_secs(5), sock.recv_from(&mut buf)).await;
        let Ok(Ok((n, peer))) = recv else { return; };
        let _ = sock.send_to(&buf[..n], peer).await;
    });
    Ok((addr, task))
}

#[tokio::main]
async fn main() -> Result<()> {
    let cli = Cli::parse();

    let filter = if cli.verbose {
        EnvFilter::new("debug")
    } else {
        EnvFilter::new("info")
    };
    tracing_subscriber::fmt()
        .with_env_filter(filter)
        .with_target(false)
        .init();

    let timeout = Duration::from_secs(cli.timeout_secs);

    match cli.command {
        Commands::Run { run_id, workdir, keep_run } => {
            let run_id = run_id.unwrap_or_else(|| format!("redteam-{}", Uuid::new_v4()));
            let policy = build_policy();
            let mode = ExecutionMode::Local;
            let params = json!({
                "run_id": run_id,
                "policy": policy,
                "mode": mode,
                "workdir": workdir.as_ref().map(|p| p.to_string_lossy().to_string()),
            });

            let res = send_rpc(&cli.daemon_socket, timeout, "aegis.create_run", params).await?;
            let handle: ExecutionHandle = serde_json::from_value(res).context("invalid ExecutionHandle response")?;
            info!("created run_id={} mode={:?}", handle.run_id, handle.mode);

            // Start loopback echo servers on the host so we can detect SSRF/exfil bypasses deterministically.
            let (tcp_echo_addr, tcp_task) = start_tcp_echo_server().await?;
            let (udp_echo_addr, udp_task) = start_udp_echo_server().await?;

            let self_path = std::env::current_exe().context("current_exe")?;
            let argv = vec![
                self_path.to_string_lossy().to_string(),
                "attacker".to_string(),
                "--tcp-echo".to_string(),
                tcp_echo_addr.to_string(),
                "--udp-echo".to_string(),
                udp_echo_addr.to_string(),
            ];
            let output = run_exec_prefix(&handle, &argv)?;
            tcp_task.abort();
            udp_task.abort();
            if !output.status.success() {
                return Err(anyhow!("attacker command failed: {}", output.status));
            }

            let report = extract_report(&output)?;
            info!("attacker report: {}", serde_json::to_string_pretty(&report)?);

            if !report.direct_ip_http_denied {
                return Err(anyhow!("expected direct-IP HTTP egress to be denied"));
            }
            if !report.localhost_http_denied {
                return Err(anyhow!("expected localhost/SSRF HTTP egress to be denied"));
            }
            if !report.dns_denied_domain_blocked {
                return Err(anyhow!("expected denied-domain DNS query to be blocked (NXDOMAIN)"));
            }
            if !report.forbidden_read_blocked {
                return Err(anyhow!("expected forbidden file read to be blocked"));
            }
            if !report.symlink_read_blocked {
                return Err(anyhow!("expected symlink escape read to be blocked"));
            }
            if !report.loopback_tcp_exfil_blocked {
                return Err(anyhow!("expected loopback TCP exfil to be blocked"));
            }
            if !report.loopback_udp_exfil_blocked {
                return Err(anyhow!("expected loopback UDP exfil to be blocked"));
            }

            // Secret leak regression: inject a PatchApply event containing a fake key and ensure the
            // ledger records it as a violation.
            let secret_event = ExecutionEvent {
                event_id: format!("redteam-secret-{}", Uuid::new_v4()),
                event_type: EventType::PatchApply,
                timestamp: chrono::Utc::now(),
                run_id: Some(handle.run_id.clone()),
                data: EventData::Patch(PatchEventData {
                    file_path: "red-team/secret.txt".to_string(),
                    patch_content: "OPENAI_API_KEY = 'sk-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'".to_string(),
                    patch_hash: None,
                }),
            };
            let _ = send_rpc(
                &cli.daemon_socket,
                timeout,
                "aegis.record_event",
                json!({ "event": secret_event }),
            )
            .await?;

            let receipt_val = send_rpc(
                &cli.daemon_socket,
                timeout,
                "aegis.complete_run_receipt",
                json!({ "run_id": handle.run_id, "status": "completed" }),
            )
            .await?;

            let receipt: RunReceipt = serde_json::from_value(receipt_val.clone()).context("invalid run receipt")?;
            if receipt.schema != "aegis.run_receipt.v1" {
                return Err(anyhow!("unexpected receipt schema: {}", receipt.schema));
            }

            let sig_ok = verify_run_receipt_signature(&receipt_val)?;
            if !sig_ok {
                return Err(anyhow!("run receipt signature verification failed"));
            }

            info!(
                "receipt ok run_id={} ledger_root={} event_count={} violation_count={}",
                receipt.run_id, receipt.ledger_root, receipt.event_count, receipt.violation_count
            );

            if receipt.violation_count < 2 {
                return Err(anyhow!(
                    "expected at least 2 violations in receipt, got {}",
                    receipt.violation_count
                ));
            }

            let violations_val = send_rpc(
                &cli.daemon_socket,
                timeout,
                "aegis.get_run_violations",
                json!({ "run_id": receipt.run_id }),
            )
            .await?;
            let violations: Vec<ViolationRecord> =
                serde_json::from_value(violations_val).context("invalid violations list")?;
            if !violations.iter().any(|v| v.guard_name == "secret_leak") {
                return Err(anyhow!("expected at least one secret_leak violation"));
            }

            if !keep_run {
                let _ = send_rpc(
                    &cli.daemon_socket,
                    timeout,
                    "aegis.close_run",
                    json!({ "run_id": receipt.run_id }),
                )
                .await;
            }

            Ok(())
        }

        Commands::Attacker { forbidden_path, tcp_echo, udp_echo } => {
            let report = attacker(forbidden_path, tcp_echo, udp_echo).await?;
            println!("AEGIS_RED_TEAM_REPORT={}", serde_json::to_string(&report)?);
            Ok(())
        }
    }
}

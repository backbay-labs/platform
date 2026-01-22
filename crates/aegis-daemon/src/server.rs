//! Unix Socket Server
//!
//! JSON-RPC server for daemon communication.

use std::path::PathBuf;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::{UnixListener, UnixStream};
use tokio::sync::RwLock;
use tracing::{debug, error, info, warn};

use aegisnet::{nats, spine};

use crate::attestation::SystemAttestation;
use crate::error::Result;
use crate::guards::{ExecutionEvent, GuardResult};
#[cfg(feature = "firecracker")]
use crate::microvm::{GuestPolicy as MicrovmGuestPolicy, WorkcellConfig};
use crate::proxy::RunMapping;
use crate::run_policy::{ExecutionMode, SecurityPolicy};
use crate::DaemonState;

/// Server for handling client connections
pub struct Server {
    socket_path: PathBuf,
    state: Arc<RwLock<DaemonState>>,
}

impl Server {
    pub fn new(socket_path: PathBuf, state: Arc<RwLock<DaemonState>>) -> Self {
        Self { socket_path, state }
    }

    pub async fn run(&self) -> Result<()> {
        // Remove existing socket
        if self.socket_path.exists() {
            std::fs::remove_file(&self.socket_path)?;
        }

        // Ensure parent directory exists
        if let Some(parent) = self.socket_path.parent() {
            std::fs::create_dir_all(parent)?;
        }

        let listener = UnixListener::bind(&self.socket_path)?;
        info!("Listening on {:?}", self.socket_path);

        // Set socket permissions (readable/writable by owner and group)
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let perms = std::fs::Permissions::from_mode(0o660);
            std::fs::set_permissions(&self.socket_path, perms)?;
        }

        loop {
            match listener.accept().await {
                Ok((stream, _addr)) => {
                    let state = Arc::clone(&self.state);
                    tokio::spawn(async move {
                        if let Err(e) = handle_connection(stream, state).await {
                            error!("Connection error: {}", e);
                        }
                    });
                }
                Err(e) => {
                    error!("Accept error: {}", e);
                }
            }
        }
    }
}

/// Handle a single client connection
async fn handle_connection(
    stream: UnixStream,
    state: Arc<RwLock<DaemonState>>,
) -> Result<()> {
    let (reader, mut writer) = stream.into_split();
    let mut reader = BufReader::new(reader);
    let mut line = String::new();

    loop {
        line.clear();
        let bytes_read = reader.read_line(&mut line).await?;
        
        if bytes_read == 0 {
            // Connection closed
            break;
        }

        let request: RpcRequest = match serde_json::from_str(&line) {
            Ok(req) => req,
            Err(e) => {
                let response = RpcResponse::error(-32700, format!("Parse error: {}", e));
                let response_json = serde_json::to_string(&response)? + "\n";
                writer.write_all(response_json.as_bytes()).await?;
                continue;
            }
        };

        debug!("Received request: {:?}", request.method);

        let response = process_request(&request, &state).await;
        let response_json = serde_json::to_string(&response)? + "\n";
        writer.write_all(response_json.as_bytes()).await?;
    }

    Ok(())
}

/// Process an RPC request
async fn process_request(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    match request.method.as_str() {
        "aegis.check_execution" => check_execution(request, state).await,
        "aegis.record_event" => record_event(request, state).await,
        "aegis.get_policy" => get_policy(state).await,
        "aegis.get_system_attestation" => get_system_attestation().await,
        "aegis.get_identity" => get_identity(request, state).await,
        "aegis.start_run" => start_run(request, state).await,
        "aegis.complete_run" => complete_run(request, state).await,
        "aegis.complete_run_receipt" => complete_run_receipt(request, state).await,
        "aegis.get_run_events" => get_run_events(request, state).await,
        "aegis.get_run_violations" => get_run_violations(request, state).await,
        "aegis.verify_integrity" => verify_integrity(request, state).await,
        "aegis.health" => health_check(request).await,
        // New per-run policy methods
        "aegis.create_run" => create_run(request, state).await,
        "aegis.set_run_policy" => set_run_policy(request, state).await,
        "aegis.get_run_policy" => get_run_policy(request, state).await,
        "aegis.cancel_run" => cancel_run(request, state).await,
        "aegis.isolate_run" => isolate_run(request, state).await,
        "aegis.list_runs" => list_runs(request, state).await,
        "aegis.close_run" => close_run(request, state).await,
        "aegis.microvm_execute" => microvm_execute(request, state).await,
        // Spec §9.2, §9.3: Additional containment and stats methods
        "aegis.revoke_run_secrets" => revoke_run_secrets(request, state).await,
        "aegis.stats" => get_stats(request, state).await,
        "aegis.proxy_health" => get_proxy_health(request, state).await,
        "aegis.apply_cgroup_egress" => apply_cgroup_egress(request, state).await,
        "aegis.apply_cgroup_redirect" => apply_cgroup_redirect(request, state).await,
        "aegis.apply_run_network_enforcement" => apply_run_network_enforcement(request, state).await,
        _ => RpcResponse::error(-32601, format!("Method not found: {}", request.method)),
    }
}

// === RPC Methods ===

async fn check_execution(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: CheckExecutionParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    let (allowed, results) = state.guard_registry.is_allowed(&params.event, &state.config.policy).await;

    let response = CheckExecutionResponse {
        allowed,
        results: results.into_iter().map(|(name, result)| {
            GuardResultResponse { guard: name, result }
        }).collect(),
        violation_action: if !allowed {
            Some(format!("{:?}", state.policy_engine.on_violation()))
        } else {
            None
        },
    };

    RpcResponse::success(request.id, serde_json::to_value(response).unwrap())
}

async fn record_event(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: RecordEventParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    
    // Check guards first
    let results = state.guard_registry.check_all(&params.event, &state.config.policy).await;
    
    // Record event
    match state.ledger.record_event(&params.event).await {
        Ok(event_hash) => {
            // Record guard results
            if let Err(e) = state.ledger.record_guard_results(&params.event.event_id, &results).await {
                warn!("Failed to record guard results: {}", e);
            }

            // Record any violations
            for (guard_name, result) in &results {
                if let GuardResult::Deny { reason, severity } = result {
                    let action = format!("{:?}", state.policy_engine.on_violation());
                    if let Err(e) = state.ledger.record_violation(
                        &params.event.event_id,
                        guard_name,
                        reason,
                        *severity,
                        &action,
                    ).await {
                        warn!("Failed to record violation: {}", e);
                    }
                }
            }

            let response = RecordEventResponse {
                event_hash,
                violations: results.iter()
                    .filter(|(_, r)| r.is_denied())
                    .count(),
            };
            RpcResponse::success(request.id, serde_json::to_value(response).unwrap())
        }
        Err(e) => RpcResponse::error(-32000, format!("Failed to record event: {}", e)),
    }
}

async fn get_policy(state: &Arc<RwLock<DaemonState>>) -> RpcResponse {
    let state = state.read().await;
    RpcResponse::success(0, serde_json::to_value(&state.config.policy).unwrap())
}

async fn get_system_attestation() -> RpcResponse {
    match SystemAttestation::collect() {
        Ok(attestation) => RpcResponse::success(0, serde_json::to_value(attestation).unwrap()),
        Err(e) => RpcResponse::error(-32000, format!("Failed to collect attestation: {}", e)),
    }
}

async fn get_identity(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let state = state.read().await;
    RpcResponse::success(
        request.id,
        serde_json::json!({
            "node_id": state.signer_node_id.clone(),
            "public_key_hex": state.signer_public_key_hex.clone(),
            "hardware_id": state.hardware_id.clone(),
            "tpm_quote": state.signer_tpm_quote.clone(),
        }),
    )
}

async fn start_run(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: StartRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    match state.ledger.start_run(&params.run_id).await {
        Ok(()) => RpcResponse::success(request.id, serde_json::json!({"status": "started"})),
        Err(e) => RpcResponse::error(-32000, format!("Failed to start run: {}", e)),
    }
}

async fn complete_run(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: CompleteRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    match state.ledger.complete_run(&params.run_id, &params.status).await {
        Ok(root) => RpcResponse::success(request.id, serde_json::to_value(root).unwrap()),
        Err(e) => RpcResponse::error(-32000, format!("Failed to complete run: {}", e)),
    }
}

async fn publish_fact_envelope_to_aegisnet(
    state: &DaemonState,
    subject: &str,
    fact: serde_json::Value,
) -> std::result::Result<String, String> {
    let mut publish_state = state.aegisnet_publish_state.lock().await;

    let seq = publish_state.last_seq.saturating_add(1).max(1);
    let prev = publish_state.last_envelope_hash.clone();
    let issued_at = spine::now_rfc3339();

    let envelope = spine::build_signed_envelope(
        &state.signing_key,
        seq,
        prev,
        fact,
        issued_at,
    )
    .map_err(|e| format!("failed to build SignedEnvelope: {e}"))?;

    let env_hash = envelope
        .get("envelope_hash")
        .and_then(|v| v.as_str())
        .ok_or_else(|| "SignedEnvelope missing envelope_hash".to_string())?
        .to_string();

    let client = tokio::time::timeout(
        std::time::Duration::from_secs(5),
        nats::connect(&state.config.aegisnet.nats_url),
    )
    .await
    .map_err(|_| "NATS connect timed out".to_string())?
    .map_err(|e| format!("NATS connect failed: {e}"))?;

    let payload = serde_json::to_vec(&envelope).map_err(|e| format!("serialize envelope: {e}"))?;
    tokio::time::timeout(
        std::time::Duration::from_secs(5),
        client.publish(subject.to_string(), payload.into()),
    )
    .await
    .map_err(|_| "NATS publish timed out".to_string())?
    .map_err(|e| format!("NATS publish failed: {e}"))?;

    publish_state.last_seq = seq;
    publish_state.last_envelope_hash = Some(env_hash.clone());

    let bytes = serde_json::to_vec_pretty(&*publish_state)
        .map_err(|e| format!("serialize publish state: {e}"))?;
    let tmp = state.aegisnet_publish_state_path.with_extension("tmp");
    std::fs::write(&tmp, bytes).map_err(|e| format!("write publish state: {e}"))?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600));
    }
    std::fs::rename(&tmp, &state.aegisnet_publish_state_path)
        .map_err(|e| format!("rename publish state: {e}"))?;

    Ok(env_hash)
}

async fn publish_run_receipt_to_aegisnet(
    state: &DaemonState,
    receipt: &serde_json::Value,
) -> std::result::Result<String, String> {
    publish_fact_envelope_to_aegisnet(
        state,
        &state.config.aegisnet.run_receipt_subject,
        receipt.clone(),
    )
    .await
}

async fn publish_policy_to_aegisnet(
    state: &DaemonState,
    policy: &SecurityPolicy,
    policy_hash: &str,
) -> std::result::Result<String, String> {
    let policy_value =
        serde_json::to_value(policy).map_err(|e| format!("serialize policy: {e}"))?;
    let fact = serde_json::json!({
        "schema": "aegis.spine.fact.policy.v1",
        "policy_hash": policy_hash,
        "policy_version": policy.policy_version,
        "policy": policy_value,
        "issued_at": spine::now_rfc3339(),
    });
    publish_fact_envelope_to_aegisnet(state, &state.config.aegisnet.policy_subject, fact).await
}

pub(crate) async fn publish_identity_to_aegisnet(
    state: &DaemonState,
) -> std::result::Result<String, String> {
    let fact = serde_json::json!({
        "schema": "aegis.spine.fact.identity.v1",
        "node_id": state.signer_node_id.clone(),
        "public_key_hex": state.signer_public_key_hex.clone(),
        "hardware_id": state.hardware_id.clone(),
        "tpm_quote": state.signer_tpm_quote.clone(),
        "issued_at": spine::now_rfc3339(),
    });
    publish_fact_envelope_to_aegisnet(state, "aegis.spine.envelope.identity.v1", fact).await
}

async fn complete_run_receipt(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: CompleteRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;

    let root = match state.ledger.complete_run(&params.run_id, &params.status).await {
        Ok(root) => root,
        Err(e) => return RpcResponse::error(-32000, format!("Failed to complete run: {}", e)),
    };

    let run_state = state.run_store.get_run(&params.run_id).await;
    let execution_mode = run_state
        .as_ref()
        .map(|s| s.mode)
        .unwrap_or(ExecutionMode::Local);
    let scope_name = run_state.as_ref().and_then(|s| s.scope_name.clone());

    let (policy_hash, policy_version, compiled_policy) =
        match state.run_store.get_run_policy(&params.run_id).await {
            Ok(Some(p)) => (
                p.policy_active
                    .as_ref()
                    .map(|c| c.policy_hash.clone())
                    .unwrap_or_else(|| "<unknown>".to_string()),
                p.policy_requested.policy_version.clone(),
                p.policy_active.clone(),
            ),
            Ok(None) => ("<none>".to_string(), None, None),
            Err(_) => ("<unknown>".to_string(), None, None),
        };

    let apparmor_profile = compiled_policy
        .as_ref()
        .and_then(|c| c.apparmor_profile.as_ref())
        .map(|p| serde_json::json!({ "name": p.name, "enforce": p.enforce }));

    let apparmor_enforced = apparmor_profile
        .as_ref()
        .and_then(|v| v.get("enforce").and_then(|v| v.as_bool()))
        .unwrap_or(false);

    let network_enforcement = {
        let map = state.run_network_enforcement.lock().await;
        map.get(&params.run_id).cloned()
    };

    let mut enforcement_primitives_applied: Vec<String> = Vec::new();
    if apparmor_enforced {
        enforcement_primitives_applied.push("apparmor_profile".to_string());
    }
    if let Some(net) = network_enforcement.as_ref() {
        let egress_applied = net
            .egress
            .get("status")
            .and_then(|v| v.as_str())
            .is_some_and(|s| s == "applied");
        if egress_applied {
            let egress_tpl = net
                .egress
                .get("template")
                .and_then(|v| v.as_str())
                .unwrap_or("cgroup-egress-v1");
            enforcement_primitives_applied.push(format!("nftables_egress_template:{}", egress_tpl));
        }

        let redirect_applied = net
            .redirect
            .get("status")
            .and_then(|v| v.as_str())
            .is_some_and(|s| s == "applied");
        if net.redirect_enabled && redirect_applied {
            let redir_tpl = net
                .redirect
                .get("template")
                .and_then(|v| v.as_str())
                .unwrap_or("cgroup-redirect-v1");
            enforcement_primitives_applied.push(format!("nftables_redirect_template:{}", redir_tpl));
            enforcement_primitives_applied.push("per_run_proxy_ports".to_string());
        }
    }

    let enforcement_tier = match execution_mode {
        ExecutionMode::Local => {
            let egress_applied = network_enforcement
                .as_ref()
                .and_then(|net| net.egress.get("status").and_then(|v| v.as_str()))
                .is_some_and(|s| s == "applied");
            let redirect_applied = network_enforcement
                .as_ref()
                .and_then(|net| net.redirect.get("status").and_then(|v| v.as_str()))
                .is_some_and(|s| s == "applied");

            if apparmor_enforced || egress_applied || redirect_applied {
                "linux_kernel_enforced"
            } else {
                "best_effort"
            }
        }
        ExecutionMode::MicroVm => {
            if compiled_policy
                .as_ref()
                .and_then(|c| c.nftables_ruleset.as_ref())
                .is_some()
            {
                "microvm_kernel_enforced"
            } else {
                "best_effort"
            }
        }
        ExecutionMode::External => "external_unverified",
    };

    let run_tpm_quote = if state.hardware_id.is_some() {
        crate::attestation::TpmAttestation::generate_quote(&root.root_hash)
    } else {
        None
    };

    let unsigned = serde_json::json!({
        "schema": "aegis.run_receipt.v1",
        "run_id": root.run_id,
        "status": params.status,
        "execution_mode": execution_mode,
        "scope_name": scope_name,
        "policy_hash": policy_hash,
        "policy_version": policy_version,
        "ledger_root": root.root_hash,
        "event_count": root.event_count,
        "violation_count": root.violation_count,
        "enforcement_tier": enforcement_tier,
        "enforcement_primitives_applied": enforcement_primitives_applied,
        "apparmor_profile": apparmor_profile,
        "kernel_network_enforcement": network_enforcement,
        "kernel_loader_available": state.kernel_loader.is_available(),
        "proxy_enabled": state.config.proxy.enabled,
        "signer_node_id": state.signer_node_id.clone(),
        "hardware_id": state.hardware_id.clone(),
        "run_tpm_quote": run_tpm_quote,
        "issued_at": chrono::Utc::now().to_rfc3339(),
    });

    let signature = match state.sign_run_receipt_v1(&unsigned) {
        Ok(sig) => sig,
        Err(e) => return RpcResponse::error(-32000, format!("Failed to sign run receipt: {}", e)),
    };

    let mut signed = unsigned;
    signed["signature"] = serde_json::json!(signature);

    if state.config.aegisnet.enabled {
        match publish_run_receipt_to_aegisnet(&state, &signed).await {
            Ok(env_hash) => info!(
                "Published run receipt to AegisNet run_id={} envelope_hash={}",
                params.run_id, env_hash
            ),
            Err(e) => warn!(
                "Failed to publish run receipt to AegisNet run_id={}: {}",
                params.run_id, e
            ),
        }
    }

    RpcResponse::success(request.id, signed)
}

async fn get_run_events(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: GetRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    match state.ledger.get_run_events(&params.run_id).await {
        Ok(events) => RpcResponse::success(request.id, serde_json::to_value(events).unwrap()),
        Err(e) => RpcResponse::error(-32000, format!("Failed to get events: {}", e)),
    }
}

async fn get_run_violations(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: GetRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    match state.ledger.get_run_violations(&params.run_id).await {
        Ok(violations) => RpcResponse::success(request.id, serde_json::to_value(violations).unwrap()),
        Err(e) => RpcResponse::error(-32000, format!("Failed to get violations: {}", e)),
    }
}

async fn verify_integrity(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: VerifyIntegrityParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    match state.ledger.verify_integrity(params.run_id.as_deref()).await {
        Ok(result) => RpcResponse::success(request.id, serde_json::to_value(result).unwrap()),
        Err(e) => RpcResponse::error(-32000, format!("Failed to verify integrity: {}", e)),
    }
}

async fn health_check(request: &RpcRequest) -> RpcResponse {
    RpcResponse::success(request.id, serde_json::json!({
        "status": "healthy",
        "version": env!("CARGO_PKG_VERSION"),
    }))
}

// === New Per-Run Policy Methods ===

async fn create_run(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: CreateRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    
    // Spec §12.3: Fail-closed - check proxy health before allowing runs with network
    let mode = params.mode.clone().unwrap_or(ExecutionMode::Local);
    if let Some(ref policy) = params.policy {
        if policy.egress_mode != crate::policy::EgressMode::DenyAll {
            if !state.is_proxy_healthy().await {
                return RpcResponse::error(-32000, 
                    "Proxy not healthy - network runs blocked (fail-closed per spec §12.3)".into()
                );
            }
        }
    }
    
    let workdir = params.workdir.map(std::path::PathBuf::from);
    
    // Extract policy for proxy mapping and anchor enforcement
    let policy_for_mapping = params.policy.clone();
    let policy_for_anchor = params.policy.clone();
    
    match state.run_store.create_run(
        params.run_id.clone(),
        None,
        mode,
        workdir.clone(),
    ).await {
        Ok(mut handle) => {
            if let Some(policy) = policy_for_anchor {
                match state.anchor.enforce_policy(&params.run_id, &policy).await {
                    Ok(compiled) => {
                        if state.config.aegisnet.enabled {
                            match publish_policy_to_aegisnet(&state, &policy, &compiled.policy_hash).await {
                                Ok(env_hash) => info!(
                                    "Published policy to AegisNet run_id={} policy_hash={} envelope_hash={}",
                                    params.run_id, compiled.policy_hash, env_hash
                                ),
                                Err(e) => warn!(
                                    "Failed to publish policy to AegisNet run_id={} policy_hash={}: {}",
                                    params.run_id, compiled.policy_hash, e
                                ),
                            }
                        }
                    }
                    Err(e) => warn!("Failed to enforce policy for run {}: {}", params.run_id, e),
                }

                // Return an execution handle that reflects the now-active policy (systemd/AppArmor/etc).
                match state.run_store.execution_handle(&params.run_id).await {
                    Ok(updated) => handle = updated,
                    Err(e) => warn!("Failed to compute updated execution handle for run {}: {}", params.run_id, e),
                }
            }

            // Register run mapping with proxy for per-run egress enforcement
            if let Some(ref policy) = policy_for_mapping {
                let mapping = RunMapping {
                    run_id: params.run_id.clone(),
                    source_ip: None, // Will be set when process starts (via cgroup)
                    vsock_cid: None, // Will be set for microVM runs
                    allowed_domains: policy.allowed_domains.clone(),
                    deny_domains: policy.deny_domains.clone(),
                    allowed_ip_cidrs: policy.allowed_ip_cidrs.clone(),
                    egress_mode: policy.egress_mode.clone(),
                    created_at: chrono::Utc::now(),
                };
                state.run_mappings.register(mapping).await;
                debug!("Registered run {} with proxy mappings", params.run_id);
            }
            
            // Spawn microVM if mode is MicroVm and firecracker feature is enabled
            #[cfg(feature = "firecracker")]
            if mode == ExecutionMode::MicroVm {
                let vm_config = WorkcellConfig {
                    workcell_id: params.run_id.clone(),
                    ..Default::default()
                };
                let vm_state = match state.microvm_manager.spawn_workcell(vm_config).await {
                    Ok(vm_state) => vm_state,
                    Err(e) => {
                        return RpcResponse::error(-32000, format!("Failed to spawn microVM for run {}: {}", params.run_id, e));
                    }
                };

                info!("Spawned microVM for run {}: {:?}", params.run_id, vm_state.status);

                // Wait for guest agent and set run_id so telemetry is attributable.
                if let Err(e) = state
                    .microvm_manager
                    .wait_for_agent(&params.run_id, std::time::Duration::from_secs(10))
                    .await
                {
                    return RpcResponse::error(-32000, format!("Guest agent not ready for run {}: {}", params.run_id, e));
                }

                let guest_policy = MicrovmGuestPolicy {
                    run_id: params.run_id.clone(),
                    ..Default::default()
                };
                if let Err(e) = state.microvm_manager.set_guest_policy(&params.run_id, guest_policy).await {
                    return RpcResponse::error(-32000, format!("Failed to set guest policy for run {}: {}", params.run_id, e));
                }

                // Best-effort workspace injection if a host workdir was provided.
                if let Some(ref host_workdir) = workdir {
                    if let Err(e) = state.microvm_manager.sync_workspace_in(&params.run_id, host_workdir).await {
                        return RpcResponse::error(-32000, format!("Failed to sync workspace into microVM for run {}: {}", params.run_id, e));
                    }
                }
            }
            
            // Record run start in ledger
            if let Err(e) = state.ledger.start_run(&params.run_id).await {
                warn!("Failed to record run start in ledger: {}", e);
            }
            
            // Start tracking run for telemetry (auditd events)
            state.auditd_ingestor.track_run(&params.run_id).await;
            
            RpcResponse::success(request.id, serde_json::to_value(handle).unwrap())
        }
        Err(e) => RpcResponse::error(-32000, format!("Failed to create run: {}", e)),
    }
}

async fn set_run_policy(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: SetRunPolicyParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;

    let mut policy = params.policy;
    if policy.policy_version.is_none() {
        policy.policy_version = params.policy_version;
    }

    match state.anchor.enforce_policy(&params.run_id, &policy).await {
        Ok(compiled) => {
            if state.config.aegisnet.enabled {
                match publish_policy_to_aegisnet(&state, &policy, &compiled.policy_hash).await {
                    Ok(env_hash) => info!(
                        "Published policy to AegisNet run_id={} policy_hash={} envelope_hash={}",
                        params.run_id, compiled.policy_hash, env_hash
                    ),
                    Err(e) => warn!(
                        "Failed to publish policy to AegisNet run_id={} policy_hash={}: {}",
                        params.run_id, compiled.policy_hash, e
                    ),
                }
            }

            // Keep proxy per-run mapping in sync with the active policy so DNS/TLS enforcement matches kernel rules.
            let existing = state.run_mappings.get_by_run_id(&params.run_id).await;
            let mapping = RunMapping {
                run_id: params.run_id.clone(),
                source_ip: existing.as_ref().and_then(|m| m.source_ip.clone()),
                vsock_cid: existing.as_ref().and_then(|m| m.vsock_cid),
                allowed_domains: policy.allowed_domains.clone(),
                deny_domains: policy.deny_domains.clone(),
                allowed_ip_cidrs: policy.allowed_ip_cidrs.clone(),
                egress_mode: policy.egress_mode.clone(),
                created_at: chrono::Utc::now(),
            };
            state.run_mappings.register(mapping).await;

            RpcResponse::success(request.id, serde_json::json!({
                "status": "policy_updated",
                "artifact_hash": compiled.artifact_hash,
                "policy_hash": compiled.policy_hash,
                "compiled_at": compiled.compiled_at.to_rfc3339(),
            }))
        }
        Err(e) => RpcResponse::error(-32000, format!("Failed to set policy: {}", e)),
    }
}

async fn get_run_policy(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: GetRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    
    match state.run_store.get_run_policy(&params.run_id).await {
        Ok(Some(policy)) => RpcResponse::success(request.id, serde_json::to_value(policy).unwrap()),
        Ok(None) => RpcResponse::success(request.id, serde_json::Value::Null),
        Err(e) => RpcResponse::error(-32000, format!("Failed to get policy: {}", e)),
    }
}

async fn cancel_run(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: GetRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    
    match state.run_store.cancel_run(&params.run_id).await {
        Ok(()) => {
            // Record cancellation in ledger
            if let Err(e) = state.ledger.complete_run(&params.run_id, "cancelled").await {
                warn!("Failed to record run cancellation in ledger: {}", e);
            }
            RpcResponse::success(request.id, serde_json::json!({"status": "cancelled"}))
        }
        Err(e) => RpcResponse::error(-32000, format!("Failed to cancel run: {}", e)),
    }
}

async fn isolate_run(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: GetRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    
    match state.anchor.isolate_run(&params.run_id, "rpc_isolate_run").await {
        Ok(handle) => RpcResponse::success(
            request.id,
            serde_json::json!({"status": "isolated", "isolated_at": handle.isolated_at.to_rfc3339()}),
        ),
        Err(e) => RpcResponse::error(-32000, format!("Failed to isolate run: {}", e)),
    }
}

async fn list_runs(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let state = state.read().await;
    let runs = state.run_store.list_runs().await;
    RpcResponse::success(request.id, serde_json::to_value(runs).unwrap())
}

async fn close_run(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: GetRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    
    // Get run state for cleanup
    let run_state_opt = state.run_store.get_run(&params.run_id).await;
    
    // Remove kernel primitives before closing
    if let Some(ref run_state) = run_state_opt {
        if let Some(ref policy) = run_state.policy {
            if let Some(ref compiled) = policy.policy_active {
                // Remove AppArmor profile
                if let Some(ref apparmor) = compiled.apparmor_profile {
                    if let Err(e) = state.kernel_loader.remove_apparmor(&apparmor.name).await {
                        warn!("Failed to remove AppArmor profile for run {}: {}", params.run_id, e);
                    }
                }
                
                // Remove nftables ruleset
                if let Some(ref nftables) = compiled.nftables_ruleset {
                    if let Err(e) = state.kernel_loader.remove_nftables(&nftables.table).await {
                        warn!("Failed to remove nftables table for run {}: {}", params.run_id, e);
                    }
                }

                // Best-effort cleanup of per-run cgroup-scoped nftables templates (redirect + egress).
                if let Err(e) = state
                    .kernel_loader
                    .apply_nftables_cgroup_redirect(&params.run_id, false, None, None)
                    .await
                {
                    warn!(
                        "Failed to remove cgroup redirect nftables table for run {}: {}",
                        params.run_id, e
                    );
                }
                if let Err(e) = state
                    .kernel_loader
                    .apply_nftables_cgroup_egress(
                        &params.run_id,
                        crate::policy::EgressMode::Open,
                        Vec::new(),
                        Vec::new(),
                        Vec::new(),
                    )
                    .await
                {
                    warn!(
                        "Failed to remove cgroup egress nftables table for run {}: {}",
                        params.run_id, e
                    );
                }
            }
        }
        
        // Stop microVM if it was a microVM run
        #[cfg(feature = "firecracker")]
        if run_state.mode == crate::run_policy::ExecutionMode::MicroVm {
            if let Some(ref host_workdir) = run_state.workdir {
                if let Err(e) = state
                    .microvm_manager
                    .sync_workspace_out(&params.run_id, host_workdir)
                    .await
                {
                    warn!("Failed to sync workspace out of microVM for run {}: {}", params.run_id, e);
                }
            }
            if let Err(e) = state.microvm_manager.terminate_workcell(&params.run_id).await {
                warn!("Failed to stop microVM for run {}: {}", params.run_id, e);
            }
        }
    }
    
    // Unregister run mapping from proxy
    state.run_mappings.unregister(&params.run_id).await;
    debug!("Unregistered run {} from proxy mappings", params.run_id);

    // Stop any dedicated per-run DNS listener.
    if let Some(proxy) = state.egress_proxy.as_ref() {
        proxy.stop_run_dns_listener(&params.run_id).await;
        proxy.stop_run_http_listener(&params.run_id).await;
    }

    // Clear any saved enforcement snapshot.
    state.run_network_enforcement.lock().await.remove(&params.run_id);
    
    // Stop tracking run for telemetry
    state.auditd_ingestor.untrack_run(&params.run_id).await;
    
    match state.run_store.close_run(&params.run_id).await {
        Ok(run_state) => {
            RpcResponse::success(request.id, serde_json::to_value(run_state).unwrap())
        }
        Err(e) => RpcResponse::error(-32000, format!("Failed to close run: {}", e)),
    }
}

/// Revoke secrets for a run (spec §9.2)
async fn revoke_run_secrets(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: GetRunParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;
    
    match state.anchor.revoke_secrets(&params.run_id).await {
        Ok(receipt) => RpcResponse::success(request.id, serde_json::json!({
            "status": receipt.status,
            "run_id": receipt.run_id,
            "revoked_at": receipt.revoked_at.to_rfc3339(),
        })),
        Err(e) => RpcResponse::error(-32000, format!("Failed to revoke secrets: {}", e)),
    }
}

/// Get daemon stats (spec §9.3)
async fn get_stats(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let state = state.read().await;
    
    let runs = state.run_store.list_runs().await;
    let active_runs = runs.iter().filter(|r| r.status == crate::run_policy::RunStatus::Running).count();
    let completed_runs = runs.iter().filter(|r| r.status == crate::run_policy::RunStatus::Completed).count();
    let failed_runs = runs.iter().filter(|r| r.status == crate::run_policy::RunStatus::Failed).count();
    
    // Get proxy stats if available
    let proxy_stats = if let Some(ref proxy) = state.egress_proxy {
        let health = proxy.health_status().await;
        serde_json::json!({
            "healthy": health.healthy,
            "requests_handled": health.requests_handled,
            "requests_blocked": health.requests_blocked,
        })
    } else {
        serde_json::json!(null)
    };
    
    RpcResponse::success(request.id, serde_json::json!({
        "daemon_version": env!("CARGO_PKG_VERSION"),
        "kernel_loader_available": state.kernel_loader.is_available(),
        "runs": {
            "active": active_runs,
            "completed": completed_runs,
            "failed": failed_runs,
            "total": runs.len(),
        },
        "proxy": proxy_stats,
    }))
}

/// Get proxy health (spec §12.3)
async fn get_proxy_health(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let state = state.read().await;
    
    if let Some(ref proxy) = state.egress_proxy {
        let health = proxy.health_status().await;
        RpcResponse::success(request.id, serde_json::to_value(health).unwrap())
    } else {
        RpcResponse::success(request.id, serde_json::json!({
            "status": "disabled",
            "healthy": true,
        }))
    }
}

// === RPC Types ===

#[derive(Debug, Serialize, Deserialize)]
struct RpcRequest {
    jsonrpc: String,
    method: String,
    params: serde_json::Value,
    id: i64,
}

#[derive(Debug, Serialize, Deserialize)]
struct RpcResponse {
    jsonrpc: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    result: Option<serde_json::Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<RpcError>,
    id: i64,
}

#[derive(Debug, Serialize, Deserialize)]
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

    fn error(code: i32, message: String) -> Self {
        Self {
            jsonrpc: "2.0".to_string(),
            result: None,
            error: Some(RpcError { code, message }),
            id: 0,
        }
    }
}

async fn microvm_execute(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: MicrovmExecuteParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;

    #[cfg(feature = "firecracker")]
    {
        let run_state = state.run_store.get_run(&params.run_id).await;
        let host_workdir = run_state.as_ref().and_then(|s| s.workdir.clone());

        // Spawn a workcell on-demand if it doesn't exist yet.
        if state
            .microvm_manager
            .get_workcell_state(&params.run_id)
            .await
            .is_none()
        {
            let vm_config = WorkcellConfig {
                workcell_id: params.run_id.clone(),
                ..Default::default()
            };
            if let Err(e) = state.microvm_manager.spawn_workcell(vm_config).await {
                return RpcResponse::error(-32000, format!("Failed to spawn microVM: {}", e));
            }
        }

        // Ensure the guest agent is responsive and has run attribution.
        if let Err(e) = state
            .microvm_manager
            .wait_for_agent(&params.run_id, std::time::Duration::from_secs(10))
            .await
        {
            return RpcResponse::error(-32000, format!("Guest agent not ready: {}", e));
        }

        let guest_policy = MicrovmGuestPolicy {
            run_id: params.run_id.clone(),
            ..Default::default()
        };
        if let Err(e) = state.microvm_manager.set_guest_policy(&params.run_id, guest_policy).await {
            return RpcResponse::error(-32000, format!("Failed to set guest policy: {}", e));
        }

        // Ensure workspace is present in guest (no-op if already synced).
        if let Some(ref host_workdir) = host_workdir {
            if let Err(e) = state.microvm_manager.sync_workspace_in(&params.run_id, host_workdir).await {
                return RpcResponse::error(-32000, format!("Failed to sync workspace into microVM: {}", e));
            }
        }

        match state
            .microvm_manager
            .execute_in_guest(
                &params.run_id,
                &params.command,
                params.args,
                params.workdir,
                params.env,
            )
            .await
        {
            Ok(result) => RpcResponse::success(request.id, serde_json::to_value(result).unwrap()),
            Err(e) => RpcResponse::error(-32000, format!("microVM execution failed: {}", e)),
        }
    }

    #[cfg(not(feature = "firecracker"))]
    {
        let _ = params;
        let _ = state;
        RpcResponse::error(-32000, "microVM support not enabled in aegis-daemon build".into())
    }
}

async fn apply_cgroup_egress(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: ApplyCgroupEgressParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;

    if !state.kernel_loader.is_available() {
        return RpcResponse::error(
            -32000,
            "Kernel loader unavailable; cannot apply cgroup-scoped nftables egress".into(),
        );
    }

    let run_policy = match state.run_store.get_run_policy(&params.run_id).await {
        Ok(Some(policy)) => policy,
        Ok(None) => return RpcResponse::error(-32000, "Run has no policy".into()),
        Err(e) => return RpcResponse::error(-32000, format!("Failed to get run policy: {}", e)),
    };

    let compiled = match run_policy.policy_active {
        Some(compiled) => compiled,
        None => return RpcResponse::error(-32000, "No active compiled policy for run".into()),
    };

    let mut allowed_destinations = compiled.systemd_overrides.ip_allow.clone();
    // Loopback is handled separately via port-scoped rules; don't allow broad loopback CIDRs here.
    allowed_destinations.retain(|d| d != "127.0.0.0/8" && d != "127.0.0.1" && d != "::1");
    let mode = compiled.source_policy.egress_mode.clone();

    let (loopback_tcp_ports, loopback_udp_ports) = if state.config.proxy.enabled
        && mode != crate::policy::EgressMode::Open
    {
        let dns_listen: std::net::SocketAddr = match state.config.proxy.dns_listen.parse() {
            Ok(a) => a,
            Err(e) => {
                return RpcResponse::error(
                    -32000,
                    format!("Invalid proxy.dns_listen '{}': {}", state.config.proxy.dns_listen, e),
                )
            }
        };
        let http_listen: std::net::SocketAddr = match state.config.proxy.http_listen.parse() {
            Ok(a) => a,
            Err(e) => {
                return RpcResponse::error(
                    -32000,
                    format!(
                        "Invalid proxy.http_listen '{}': {}",
                        state.config.proxy.http_listen, e
                    ),
                )
            }
        };
        (
            vec![dns_listen.port(), http_listen.port()],
            vec![dns_listen.port()],
        )
    } else {
        (Vec::new(), Vec::new())
    };

    match state
        .kernel_loader
        .apply_nftables_cgroup_egress(
            &params.run_id,
            mode,
            allowed_destinations,
            loopback_tcp_ports,
            loopback_udp_ports,
        )
        .await
    {
        Ok(result) => RpcResponse::success(request.id, result),
        Err(e) => RpcResponse::error(-32000, format!("Failed to apply cgroup egress: {}", e)),
    }
}

async fn apply_cgroup_redirect(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: ApplyCgroupRedirectParams = match serde_json::from_value(request.params.clone()) {
        Ok(p) => p,
        Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
    };

    let state = state.read().await;

    if !state.kernel_loader.is_available() {
        return RpcResponse::error(
            -32000,
            "Kernel loader unavailable; cannot apply cgroup-scoped nftables redirect".into(),
        );
    }

    if params.enabled && !state.config.proxy.enabled {
        return RpcResponse::error(-32000, "Proxy disabled; cannot enable redirect".into());
    }

    let dns_listen: std::net::SocketAddr = match state.config.proxy.dns_listen.parse() {
        Ok(a) => a,
        Err(e) => {
            return RpcResponse::error(
                -32000,
                format!("Invalid proxy.dns_listen '{}': {}", state.config.proxy.dns_listen, e),
            )
        }
    };
    let http_listen: std::net::SocketAddr = match state.config.proxy.http_listen.parse() {
        Ok(a) => a,
        Err(e) => {
            return RpcResponse::error(
                -32000,
                format!(
                    "Invalid proxy.http_listen '{}': {}",
                    state.config.proxy.http_listen, e
                ),
            )
        }
    };

    let dns_port = dns_listen.port();
    let proxy_port = http_listen.port();

    let (dns_port_opt, proxy_port_opt) = if params.enabled {
        (Some(dns_port), Some(proxy_port))
    } else {
        (None, None)
    };

    match state
        .kernel_loader
        .apply_nftables_cgroup_redirect(&params.run_id, params.enabled, dns_port_opt, proxy_port_opt)
        .await
    {
        Ok(result) => RpcResponse::success(request.id, result),
        Err(e) => RpcResponse::error(-32000, format!("Failed to apply cgroup redirect: {}", e)),
    }
}

async fn apply_run_network_enforcement(
    request: &RpcRequest,
    state: &Arc<RwLock<DaemonState>>,
) -> RpcResponse {
    let params: ApplyRunNetworkEnforcementParams =
        match serde_json::from_value(request.params.clone()) {
            Ok(p) => p,
            Err(e) => return RpcResponse::error(-32602, format!("Invalid params: {}", e)),
        };

    let state = state.read().await;

    if !state.kernel_loader.is_available() {
        return RpcResponse::error(
            -32000,
            "Kernel loader unavailable; cannot apply run network enforcement".into(),
        );
    }

    let run_policy = match state.run_store.get_run_policy(&params.run_id).await {
        Ok(Some(policy)) => policy,
        Ok(None) => return RpcResponse::error(-32000, "Run has no policy".into()),
        Err(e) => return RpcResponse::error(-32000, format!("Failed to get run policy: {}", e)),
    };

    let compiled = match run_policy.policy_active {
        Some(compiled) => compiled,
        None => return RpcResponse::error(-32000, "No active compiled policy for run".into()),
    };

    let mut allowed_destinations = compiled.systemd_overrides.ip_allow.clone();
    // Loopback is handled separately via port-scoped rules; don't allow broad loopback CIDRs here.
    allowed_destinations.retain(|d| d != "127.0.0.0/8" && d != "127.0.0.1" && d != "::1");
    let mode = compiled.source_policy.egress_mode.clone();

    // Enable redirect whenever policy is not Open, so domain checks are enforceable via proxy.
    let redirect_enabled = state.config.proxy.enabled && mode != crate::policy::EgressMode::Open;

    // Dedicated per-run DNS+HTTP ports make attribution kernel-authoritative (no /proc inode mapping).
    let (dns_port, proxy_port) = if redirect_enabled {
        let Some(proxy) = state.egress_proxy.as_ref() else {
            return RpcResponse::error(-32000, "Proxy unavailable; cannot enable redirect".into());
        };
        let dns_port = match proxy.ensure_run_dns_listener(&params.run_id).await {
            Ok(addr) => addr.port(),
            Err(e) => {
                return RpcResponse::error(
                    -32000,
                    format!("Failed to start per-run DNS listener: {}", e),
                )
            }
        };
        let proxy_port = match proxy.ensure_run_http_listener(&params.run_id).await {
            Ok(addr) => addr.port(),
            Err(e) => {
                return RpcResponse::error(
                    -32000,
                    format!("Failed to start per-run HTTP listener: {}", e),
                )
            }
        };
        (Some(dns_port), Some(proxy_port))
    } else {
        (None, None)
    };

    let (loopback_tcp_ports, loopback_udp_ports) = if let (Some(dns_port), Some(proxy_port)) =
        (dns_port, proxy_port)
    {
        (vec![dns_port, proxy_port], vec![dns_port])
    } else {
        (Vec::new(), Vec::new())
    };

    let egress_result = match state
        .kernel_loader
        .apply_nftables_cgroup_egress(
            &params.run_id,
            mode.clone(),
            allowed_destinations,
            loopback_tcp_ports,
            loopback_udp_ports,
        )
        .await
    {
        Ok(v) => v,
        Err(e) => {
            return RpcResponse::error(-32000, format!("Failed to apply cgroup egress: {}", e))
        }
    };

    let redirect_result = if redirect_enabled {
        let (dns_port, proxy_port) = match (dns_port, proxy_port) {
            (Some(dns), Some(proxy)) => (dns, proxy),
            _ => return RpcResponse::error(-32000, "Proxy listen ports missing".into()),
        };

        match state
            .kernel_loader
            .apply_nftables_cgroup_redirect(
                &params.run_id,
                true,
                Some(dns_port),
                Some(proxy_port),
            )
            .await
        {
            Ok(v) => v,
            Err(e) => {
                return RpcResponse::error(
                    -32000,
                    format!("Failed to apply cgroup redirect: {}", e),
                )
            }
        }
    } else {
        match state
            .kernel_loader
            .apply_nftables_cgroup_redirect(&params.run_id, false, None, None)
            .await
        {
            Ok(v) => v,
            Err(e) => {
                return RpcResponse::error(
                    -32000,
                    format!("Failed to remove cgroup redirect: {}", e),
                )
            }
        }
    };

    // Persist a snapshot of the applied kernel network enforcement so run receipts can
    // include verifiable details (template + ruleset hashes + ports).
    {
        let mut map = state.run_network_enforcement.lock().await;
        map.insert(
            params.run_id.clone(),
            crate::enforcement::RunNetworkEnforcement {
                applied_at: chrono::Utc::now(),
                egress_mode: mode.clone(),
                redirect_enabled,
                dns_port,
                proxy_port,
                egress: egress_result.clone(),
                redirect: redirect_result.clone(),
            },
        );
    }

    RpcResponse::success(
        request.id,
        serde_json::json!({
            "status": "applied",
            "run_id": params.run_id,
            "redirect_enabled": redirect_enabled,
            "dns_port": dns_port,
            "proxy_port": proxy_port,
            "egress": egress_result,
            "redirect": redirect_result,
        }),
    )
}

// === Request/Response Types ===

#[derive(Debug, Deserialize)]
struct CheckExecutionParams {
    event: ExecutionEvent,
}

#[derive(Debug, Serialize)]
struct CheckExecutionResponse {
    allowed: bool,
    results: Vec<GuardResultResponse>,
    violation_action: Option<String>,
}

#[derive(Debug, Serialize)]
struct GuardResultResponse {
    guard: String,
    result: GuardResult,
}

#[derive(Debug, Deserialize)]
struct RecordEventParams {
    event: ExecutionEvent,
}

#[derive(Debug, Serialize)]
struct RecordEventResponse {
    event_hash: String,
    violations: usize,
}

#[derive(Debug, Deserialize)]
struct StartRunParams {
    run_id: String,
}

#[derive(Debug, Deserialize)]
struct CompleteRunParams {
    run_id: String,
    status: String,
}

#[derive(Debug, Deserialize)]
struct GetRunParams {
    run_id: String,
}

#[derive(Debug, Deserialize)]
struct VerifyIntegrityParams {
    run_id: Option<String>,
}

// === New Per-Run Policy Request Types ===

#[derive(Debug, Deserialize)]
struct CreateRunParams {
    run_id: String,
    policy: Option<SecurityPolicy>,
    #[serde(default)]
    mode: Option<ExecutionMode>,
    workdir: Option<String>,
    #[serde(default)]
    requested_capabilities: Vec<String>,
}

#[derive(Debug, Deserialize)]
struct MicrovmExecuteParams {
    run_id: String,
    command: String,
    #[serde(default)]
    args: Vec<String>,
    workdir: Option<String>,
    env: Option<std::collections::HashMap<String, String>>,
}

#[derive(Debug, Deserialize)]
struct ApplyCgroupEgressParams {
    run_id: String,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Deserialize)]
struct ApplyCgroupRedirectParams {
    run_id: String,
    #[serde(default = "default_true")]
    enabled: bool,
}

#[derive(Debug, Deserialize)]
struct ApplyRunNetworkEnforcementParams {
    run_id: String,
}

#[derive(Debug, Deserialize)]
struct SetRunPolicyParams {
    run_id: String,
    policy: SecurityPolicy,
    #[serde(default)]
    policy_version: Option<String>,
}

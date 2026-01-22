use std::collections::HashSet;
use std::path::PathBuf;
use std::time::Duration;

use anyhow::{Context, Result};
use clap::Parser;
use futures::StreamExt;
use serde::{Deserialize, Serialize};
use serde_json::{Value, json};
use tracing::{info, warn};
use tracing_subscriber::{EnvFilter, fmt};

use aegisnet::{checkpoint, hash, kernel_loader, nats, spine, trust};
use cyntra_trust::{CtInclusionProof, Hash, Keypair, PublicKey, Signature, sha256, sha256_hex};

#[derive(Parser, Debug)]
#[command(name = "aegisnet-verifier")]
#[command(about = "AegisNet verifier: subscribe to run receipts, verify, publish verification facts")]
struct Args {
    /// NATS server URL
    #[arg(long, env = "NATS_URL", default_value = "nats://aegisnet-nats.aegisnet.svc.cluster.local:4222")]
    nats_url: String,

    /// Proofs API base URL (optional; enables inclusion + policy verification)
    #[arg(long, env = "AEGISNET_PROOFS_URL")]
    proofs_url: Option<String>,

    /// Trust bundle JSON (optional; enforces membership/quorum)
    #[arg(long, env = "AEGISNET_TRUST_BUNDLE")]
    trust_bundle: Option<PathBuf>,

    /// Subscribe subject for run receipts
    #[arg(long, default_value = "aegis.spine.envelope.run_receipt.v1")]
    subscribe_subject: String,

    /// Publish subject for receipt verification envelopes
    #[arg(long, default_value = "aegis.spine.envelope.receipt_verification.v1")]
    publish_subject: String,

    /// Hex-encoded 32-byte Ed25519 seed for verifier identity
    #[arg(long, env = "AEGISNET_VERIFIER_SEED_HEX")]
    seed_hex: String,

    /// Optional state file for seq/prev hash chaining
    #[arg(long)]
    state_file: Option<PathBuf>,

    /// Max seconds to wait for inclusion proof (when proofs_url is set)
    #[arg(long, default_value = "30")]
    inclusion_wait_sec: u64,

    /// Verbose logs
    #[arg(long)]
    verbose: bool,
}

fn normalize_seed_hex(seed: &str) -> String {
    seed.trim().strip_prefix("0x").unwrap_or(seed.trim()).to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct PublishState {
    last_seq: u64,
    prev_envelope_hash: Option<String>,
}

impl Default for PublishState {
    fn default() -> Self {
        Self {
            last_seq: 0,
            prev_envelope_hash: None,
        }
    }
}

fn load_publish_state(path: &Option<PathBuf>) -> PublishState {
    let Some(path) = path else { return PublishState::default() };
    let Ok(contents) = std::fs::read_to_string(path) else { return PublishState::default() };
    serde_json::from_str(&contents).unwrap_or_default()
}

fn save_publish_state(path: &Option<PathBuf>, state: &PublishState) -> Result<()> {
    let Some(path) = path else { return Ok(()) };
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, serde_json::to_vec_pretty(state)?)?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o600));
    }
    std::fs::rename(&tmp, path)?;
    Ok(())
}

fn verify_signed_envelope(envelope: &Value) -> Result<String> {
    let issuer = envelope
        .get("issuer")
        .and_then(|v| v.as_str())
        .context("envelope missing issuer")?;
    let signature_hex = envelope
        .get("signature")
        .and_then(|v| v.as_str())
        .context("envelope missing signature")?;
    let envelope_hash = envelope
        .get("envelope_hash")
        .and_then(|v| v.as_str())
        .context("envelope missing envelope_hash")?;

    let mut unsigned = envelope.clone();
    let Some(obj) = unsigned.as_object_mut() else {
        return Err(anyhow::anyhow!("envelope must be a JSON object"));
    };
    obj.remove("envelope_hash");
    obj.remove("signature");

    let canonical = spine::envelope_signing_bytes(&unsigned)?;
    let computed = sha256_hex(&canonical);
    if computed != envelope_hash {
        return Err(anyhow::anyhow!(
            "envelope_hash mismatch: computed={} got={}",
            computed,
            envelope_hash
        ));
    }

    let pubkey_hex = spine::parse_node_id_pubkey_hex(issuer)?;
    let pubkey = PublicKey::from_hex(&pubkey_hex)?;
    let sig = Signature::from_hex(signature_hex)?;
    if !pubkey.verify(&canonical, &sig) {
        return Err(anyhow::anyhow!("envelope signature invalid for issuer={issuer}"));
    }

    Ok(envelope_hash.to_string())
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
        return Err(anyhow::anyhow!("receipt must be a JSON object"));
    };
    obj.remove("signature");

    let canonical = spine::canonical_json_bytes(&unsigned)?;
    let digest = sha256(&canonical);

    let mut msg = Vec::with_capacity("AegisRunReceiptV1".len() + 1 + 32);
    msg.extend_from_slice(b"AegisRunReceiptV1");
    msg.push(0x00);
    msg.extend_from_slice(digest.as_bytes());

    let pubkey_hex = spine::parse_node_id_pubkey_hex(signer_node_id)?;
    let pubkey = PublicKey::from_hex(&pubkey_hex)?;
    let sig = Signature::from_hex(signature_hex)?;
    Ok(pubkey.verify(&msg, &sig))
}

async fn http_get_json(url: &str) -> Result<Value> {
    let resp = reqwest::Client::new()
        .get(url)
        .send()
        .await
        .with_context(|| format!("GET {url} failed"))?;
    let status = resp.status();
    let body = resp.text().await?;
    if !status.is_success() {
        return Err(anyhow::anyhow!("GET {url} returned {status}: {body}"));
    }
    Ok(serde_json::from_str(&body)?)
}

async fn try_http_get_json(url: &str) -> Result<Option<Value>> {
    let resp = reqwest::Client::new()
        .get(url)
        .send()
        .await
        .with_context(|| format!("GET {url} failed"))?;
    let status = resp.status();
    let body = resp.text().await?;
    if status == reqwest::StatusCode::NOT_FOUND {
        return Ok(None);
    }
    if !status.is_success() {
        return Err(anyhow::anyhow!("GET {url} returned {status}: {body}"));
    }
    Ok(Some(serde_json::from_str(&body)?))
}

fn verify_checkpoint_witnesses(
    checkpoint_envelope: &Value,
    trust_bundle: Option<&trust::TrustBundle>,
) -> Result<Value> {
    let _checkpoint_env_hash = verify_signed_envelope(checkpoint_envelope)
        .context("checkpoint envelope signature invalid")?;

    let issuer = checkpoint_envelope
        .get("issuer")
        .and_then(|v| v.as_str())
        .context("checkpoint envelope missing issuer")?;

    let fact = checkpoint_envelope
        .get("fact")
        .context("checkpoint envelope missing fact")?;

    let schema = fact.get("schema").and_then(|v| v.as_str()).unwrap_or("");
    if schema != "aegis.spine.fact.log_checkpoint.v1" {
        return Err(anyhow::anyhow!("unexpected checkpoint fact schema: {schema}"));
    }

    let log_id = fact.get("log_id").and_then(|v| v.as_str()).context("missing log_id")?;
    if issuer != log_id {
        return Err(anyhow::anyhow!(
            "checkpoint issuer mismatch (issuer={} log_id={})",
            issuer,
            log_id
        ));
    }

    if let Some(tb) = trust_bundle {
        if !tb.log_id_allowed(log_id) {
            return Err(anyhow::anyhow!("checkpoint log_id not allowed: {log_id}"));
        }
    }

    let checkpoint_seq =
        fact.get("checkpoint_seq").and_then(|v| v.as_u64()).context("missing checkpoint_seq")?;
    let prev_checkpoint_hash =
        fact.get("prev_checkpoint_hash").and_then(|v| v.as_str()).map(|s| s.to_string());
    let merkle_root = fact.get("merkle_root").and_then(|v| v.as_str()).context("missing merkle_root")?;
    let tree_size = fact.get("tree_size").and_then(|v| v.as_u64()).context("missing tree_size")?;
    let issued_at = fact.get("issued_at").and_then(|v| v.as_str()).context("missing issued_at")?;

    let statement = checkpoint::checkpoint_statement(
        log_id,
        checkpoint_seq,
        prev_checkpoint_hash,
        merkle_root.to_string(),
        tree_size,
        issued_at.to_string(),
    );

    let witnesses = fact
        .get("witnesses")
        .and_then(|v| v.as_array())
        .context("missing witnesses")?;
    if witnesses.is_empty() {
        return Err(anyhow::anyhow!("checkpoint has no witnesses"));
    }

    let quorum = trust_bundle.map_or(1, |tb| tb.witness_quorum);
    let mut valid_allowed: HashSet<String> = HashSet::new();

    for w in witnesses {
        let witness_node_id = w
            .get("witness_node_id")
            .and_then(|v| v.as_str())
            .context("witness missing witness_node_id")?;
        let sig = w
            .get("signature")
            .and_then(|v| v.as_str())
            .context("witness missing signature")?;

        if let Some(tb) = trust_bundle {
            if !tb.witness_allowed(witness_node_id) {
                continue;
            }
        }

        let ok = checkpoint::verify_witness_signature(&statement, witness_node_id, sig)?;
        if !ok {
            return Err(anyhow::anyhow!("witness signature invalid: {witness_node_id}"));
        }
        valid_allowed.insert(witness_node_id.to_string());
    }

    if valid_allowed.len() < quorum {
        return Err(anyhow::anyhow!(
            "checkpoint witness quorum not met (got {} need {})",
            valid_allowed.len(),
            quorum
        ));
    }

    Ok(fact.clone())
}

fn verify_inclusion_proof(proof_json: &Value, checkpoint_fact: &Value) -> Result<()> {
    let tree_size = proof_json.get("tree_size").and_then(|v| v.as_u64()).context("proof missing tree_size")? as usize;
    let log_index = proof_json.get("log_index").and_then(|v| v.as_u64()).context("proof missing log_index")? as usize;
    let envelope_hash = proof_json.get("envelope_hash").and_then(|v| v.as_str()).context("proof missing envelope_hash")?;
    let audit_path = proof_json.get("audit_path").and_then(|v| v.as_array()).context("proof missing audit_path")?;

    let mut path_hashes = Vec::with_capacity(audit_path.len());
    for h in audit_path {
        let s = h.as_str().context("audit_path entry not string")?;
        path_hashes.push(Hash::from_hex(s)?);
    }

    let proof = CtInclusionProof {
        tree_size,
        leaf_index: log_index,
        audit_path: path_hashes,
    };

    let merkle_root = checkpoint_fact.get("merkle_root").and_then(|v| v.as_str()).context("checkpoint missing merkle_root")?;
    let expected_root = Hash::from_hex(merkle_root)?;
    let leaf = Hash::from_hex(envelope_hash)?;

    if !proof.verify(leaf.as_bytes(), &expected_root) {
        return Err(anyhow::anyhow!("inclusion proof verification failed"));
    }
    Ok(())
}

async fn verify_inclusion_with_retry(
    proofs_url: &str,
    envelope_hash: &str,
    max_wait: Duration,
    trust_bundle: Option<&trust::TrustBundle>,
) -> Result<()> {
    let deadline = tokio::time::Instant::now() + max_wait;

    loop {
        if tokio::time::Instant::now() > deadline {
            return Err(anyhow::anyhow!("timed out waiting for inclusion proof"));
        }

        let checkpoint_url = format!("{}/v1/checkpoints/latest", proofs_url.trim_end_matches('/'));
        let checkpoint_env = match http_get_json(&checkpoint_url).await {
            Ok(v) => v,
            Err(_) => {
                tokio::time::sleep(Duration::from_millis(500)).await;
                continue;
            }
        };
        let checkpoint_fact = verify_checkpoint_witnesses(&checkpoint_env, trust_bundle)?;
        let checkpoint_seq = checkpoint_fact
            .get("checkpoint_seq")
            .and_then(|v| v.as_u64())
            .unwrap_or(0);
        if checkpoint_seq == 0 {
            tokio::time::sleep(Duration::from_millis(500)).await;
            continue;
        }

        let proof_url = format!(
            "{}/v1/proofs/inclusion?checkpoint_seq={}&envelope_hash={}",
            proofs_url.trim_end_matches('/'),
            checkpoint_seq,
            urlencoding::encode(envelope_hash),
        );
        let Some(proof) = try_http_get_json(&proof_url).await? else {
            tokio::time::sleep(Duration::from_millis(500)).await;
            continue;
        };
        verify_inclusion_proof(&proof, &checkpoint_fact)?;
        return Ok(());
    }
}

async fn publish_verification_fact(
    client: &async_nats::Client,
    keypair: &Keypair,
    state_file: &Option<PathBuf>,
    publish_state: &mut PublishState,
    subject: &str,
    fact: Value,
) -> Result<String> {
    let seq = publish_state.last_seq.saturating_add(1).max(1);
    let issued_at = spine::now_rfc3339();
    let env = spine::build_signed_envelope(keypair, seq, publish_state.prev_envelope_hash.clone(), fact, issued_at)?;
    let env_hash = env
        .get("envelope_hash")
        .and_then(|v| v.as_str())
        .context("missing envelope_hash")?
        .to_string();

    client.publish(subject.to_string(), serde_json::to_vec(&env)?.into()).await?;

    publish_state.last_seq = seq;
    publish_state.prev_envelope_hash = Some(env_hash.clone());
    save_publish_state(state_file, publish_state)?;
    Ok(env_hash)
}

#[tokio::main]
async fn main() -> Result<()> {
    let args = Args::parse();

    let filter = if args.verbose {
        EnvFilter::new("debug")
    } else {
        EnvFilter::new("info")
    };
    fmt().with_env_filter(filter).with_target(false).init();

    let keypair = Keypair::from_hex(&normalize_seed_hex(&args.seed_hex))
        .context("invalid AEGISNET_VERIFIER_SEED_HEX")?;
    let verifier_node_id = spine::issuer_from_keypair(&keypair);

    let trust_bundle = match &args.trust_bundle {
        Some(path) => Some(trust::TrustBundle::load(path)?),
        None => None,
    };

    info!(
        "starting verifier node_id={} nats={} subscribe={} publish={}",
        verifier_node_id, args.nats_url, args.subscribe_subject, args.publish_subject
    );

    let client = nats::connect(&args.nats_url).await?;
    let mut sub = client.subscribe(args.subscribe_subject.clone()).await?;

    let mut publish_state = load_publish_state(&args.state_file);
    let max_wait = Duration::from_secs(args.inclusion_wait_sec);

    while let Some(msg) = sub.next().await {
        let envelope: Value = match serde_json::from_slice(&msg.payload) {
            Ok(v) => v,
            Err(_) => continue,
        };

        let mut errors: Vec<String> = Vec::new();
        let mut envelope_ok = false;
        let mut receipt_ok = false;
        let mut policy_ok: Option<bool> = None;
        let mut inclusion_ok: Option<bool> = None;

        let env_hash = match verify_signed_envelope(&envelope) {
            Ok(h) => {
                envelope_ok = true;
                h
            }
            Err(e) => {
                errors.push(format!("envelope_verify: {e}"));
                // Don't attempt further parsing if envelope is malformed.
                continue;
            }
        };

        let receipt = match envelope.get("fact") {
            Some(v) => v.clone(),
            None => continue,
        };

        if receipt.get("schema").and_then(|v| v.as_str()) != Some("aegis.run_receipt.v1") {
            continue;
        }

        match verify_run_receipt_signature(&receipt) {
            Ok(true) => receipt_ok = true,
            Ok(false) => errors.push("receipt_verify: signature_invalid".to_string()),
            Err(e) => errors.push(format!("receipt_verify: {e}")),
        }

        let run_id = receipt.get("run_id").and_then(|v| v.as_str()).map(|s| s.to_string());
        let receipt_signer = receipt
            .get("signer_node_id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        if let Some(tb) = trust_bundle.as_ref() {
            match receipt_signer.as_deref() {
                Some(signer_node_id) => {
                    if !tb.receipt_signer_allowed(signer_node_id) {
                        receipt_ok = false;
                        errors.push("receipt_verify: signer_not_allowed".to_string());
                    }
                }
                None => {
                    receipt_ok = false;
                    errors.push("receipt_verify: missing_signer_node_id".to_string());
                }
            }

            // Reject "best-effort" receipts when configured.
            if !tb.required_receipt_enforcement_tiers.is_empty() {
                match receipt.get("enforcement_tier").and_then(|v| v.as_str()) {
                    Some(tier) => {
                        if !tb.receipt_enforcement_tier_allowed(tier) {
                            receipt_ok = false;
                            errors.push("receipt_verify: enforcement_tier_not_allowed".to_string());
                        }
                    }
                    None => {
                        receipt_ok = false;
                        errors.push("receipt_verify: missing_enforcement_tier".to_string());
                    }
                }
            }

            if tb.require_kernel_loader_signatures {
                let net = receipt
                    .get("kernel_network_enforcement")
                    .and_then(|v| v.as_object());
                if let Some(net) = net {
                    for key in ["egress", "redirect"] {
                        let Some(result) = net.get(key) else {
                            receipt_ok = false;
                            errors.push(format!(
                                "receipt_verify: missing_kernel_network_enforcement_{key}"
                            ));
                            continue;
                        };

                        let signer_node_id = result
                            .get("kernel_loader_signer_node_id")
                            .and_then(|v| v.as_str());
                        match signer_node_id {
                            Some(node_id) => {
                                if !tb.kernel_loader_signer_allowed(node_id) {
                                    receipt_ok = false;
                                    errors.push(
                                        "receipt_verify: kernel_loader_signer_not_allowed".to_string(),
                                    );
                                }
                            }
                            None => {
                                receipt_ok = false;
                                errors.push(
                                    "receipt_verify: missing_kernel_loader_signer_node_id".to_string(),
                                );
                            }
                        }

                        match kernel_loader::verify_kernel_loader_result_signature(result) {
                            Ok(true) => {}
                            Ok(false) => {
                                receipt_ok = false;
                                errors.push(
                                    "receipt_verify: kernel_loader_signature_invalid".to_string(),
                                );
                            }
                            Err(e) => {
                                receipt_ok = false;
                                errors.push(format!(
                                    "receipt_verify: kernel_loader_signature_error: {e}"
                                ));
                            }
                        }
                    }
                } else {
                    receipt_ok = false;
                    errors.push("receipt_verify: missing_kernel_network_enforcement".to_string());
                }
            }
        }

        if let Some(ref proofs_url) = args.proofs_url {
            // Policy verification (best-effort).
            if let Some(policy_hash_raw) = receipt.get("policy_hash").and_then(|v| v.as_str()) {
                if let Some(policy_hash) = hash::normalize_hash_hex(policy_hash_raw) {
                    let url = format!(
                        "{}/v1/policies/by-hash/{}",
                        proofs_url.trim_end_matches('/'),
                        urlencoding::encode(&policy_hash),
                    );
                    match http_get_json(&url).await {
                        Ok(policy_env) => {
                            let ok_env = verify_signed_envelope(&policy_env).is_ok();
                            let fact = policy_env.get("fact");
                            let ok_fact = fact
                                .and_then(|f| f.get("schema"))
                                .and_then(|v| v.as_str())
                                == Some("aegis.spine.fact.policy.v1");
                            let ok_hash = fact
                                .and_then(|f| f.get("policy"))
                                .and_then(|p| spine::canonical_json_bytes(p).ok())
                                .map(|b| sha256_hex(&b))
                                .map(|h| h == policy_hash)
                                .unwrap_or(false);
                            policy_ok = Some(ok_env && ok_fact && ok_hash);
                            if policy_ok != Some(true) {
                                errors.push("policy_verify: failed".to_string());
                            }
                        }
                        Err(_) => {
                            policy_ok = Some(false);
                            errors.push("policy_verify: not_found".to_string());
                        }
                    }
                }
            }

            // Inclusion proof (best-effort).
            match verify_inclusion_with_retry(
                proofs_url,
                &env_hash,
                max_wait,
                trust_bundle.as_ref(),
            )
            .await
            {
                Ok(()) => inclusion_ok = Some(true),
                Err(e) => {
                    inclusion_ok = Some(false);
                    errors.push(format!("inclusion_verify: {e}"));
                }
            }
        }

        let fact = json!({
            "schema": "aegis.spine.fact.receipt_verification.v1",
            "target_envelope_hash": env_hash,
            "run_id": run_id,
            "receipt_signer_node_id": receipt_signer,
            "verifier_node_id": verifier_node_id,
            "envelope_ok": envelope_ok,
            "receipt_ok": receipt_ok,
            "policy_ok": policy_ok,
            "inclusion_ok": inclusion_ok,
            "errors": errors,
            "verified_at": spine::now_rfc3339(),
        });

        match publish_verification_fact(
            &client,
            &keypair,
            &args.state_file,
            &mut publish_state,
            &args.publish_subject,
            fact,
        )
        .await
        {
            Ok(hash) => info!("published verification envelope_hash={} target={}", hash, env_hash),
            Err(e) => warn!("failed to publish verification: {e:#}"),
        }
    }

    Ok(())
}

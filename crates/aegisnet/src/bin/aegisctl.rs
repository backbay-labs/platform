use std::time::Duration;

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};
use cyntra_trust::{CtInclusionProof, Hash, Keypair, PublicKey, Signature, sha256, sha256_hex};
use serde_json::{Value, json};
use tracing::info;
use tracing_subscriber::{EnvFilter, fmt};

use aegisnet::{checkpoint, hash, kernel_loader, nats, spine};

#[derive(Parser, Debug)]
#[command(name = "aegisctl")]
#[command(about = "AegisNet CLI (publish/verify/prove)")]
struct Cli {
    /// Verbose output
    #[arg(short, long, global = true)]
    verbose: bool,

    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand, Debug)]
enum Commands {
    /// Publish SignedEnvelope facts to NATS
    Publish {
        /// NATS server URL
        #[arg(long, env = "NATS_URL", default_value = "nats://aegisnet-nats.aegisnet.svc.cluster.local:4222")]
        nats_url: String,

        /// Subject to publish to (e.g. aegis.spine.envelope.heartbeat.v1)
        #[arg(long, default_value = "aegis.spine.envelope.heartbeat.v1")]
        subject: String,

        /// Hex-encoded 32-byte Ed25519 seed for issuer
        #[arg(long, env = "AEGISCTL_SEED_HEX")]
        seed_hex: Option<String>,

        /// Number of heartbeat facts to publish
        #[arg(long, default_value = "1")]
        count: u64,
    },

    /// End-to-end check: publish → wait checkpoint → fetch proof → verify
    E2e {
        /// NATS server URL
        #[arg(long, env = "NATS_URL", default_value = "nats://aegisnet-nats.aegisnet.svc.cluster.local:4222")]
        nats_url: String,

        /// Proofs API base URL (e.g. http://aegisnet-proofs-api.aegisnet.svc.cluster.local:8080)
        #[arg(long, env = "AEGISNET_PROOFS_URL")]
        proofs_url: String,

        /// Hex-encoded 32-byte Ed25519 seed for issuer
        #[arg(long, env = "AEGISCTL_SEED_HEX")]
        seed_hex: Option<String>,

        /// Number of heartbeat facts to publish
        #[arg(long, default_value = "10")]
        count: u64,

        /// Max seconds to wait for a checkpoint that commits the published leaves
        #[arg(long, default_value = "60")]
        wait_sec: u64,
    },

    /// Compute canonical policy hash (sha256 over canonical JSON)
    PolicyHash {
        /// Path to policy JSON file (SecurityPolicy shape)
        #[arg(long)]
        policy_file: String,
    },

    /// Verify a signed Aegis run receipt (aegis.run_receipt.v1)
    ReceiptVerify {
        /// Path to receipt JSON file
        #[arg(long)]
        receipt_file: String,

        /// Optional policy JSON file to compare against receipt.policy_hash
        #[arg(long)]
        policy_file: Option<String>,

        /// Require an enforcement tier (e.g. "linux_kernel_enforced")
        #[arg(long)]
        require_enforcement_tier: Option<String>,

        /// Require kernel-loader signatures on kernel enforcement payloads.
        #[arg(long, default_value_t = false)]
        require_kernel_loader_signatures: bool,
    },

    /// Publish a signed run receipt as a SignedEnvelope to NATS (AegisNet)
    PublishReceipt {
        /// NATS server URL
        #[arg(long, env = "NATS_URL", default_value = "nats://aegisnet-nats.aegisnet.svc.cluster.local:4222")]
        nats_url: String,

        /// Subject to publish to
        #[arg(long, default_value = "aegis.spine.envelope.run_receipt.v1")]
        subject: String,

        /// Hex-encoded 32-byte Ed25519 seed for issuer (should match the receipt signer)
        #[arg(long, env = "AEGISCTL_SEED_HEX")]
        seed_hex: String,

        /// Path to receipt JSON file
        #[arg(long)]
        receipt_file: String,
    },

    /// Verify a run receipt via AegisNet proofs API (fetch envelope + verify inclusion + policy)
    ReceiptVerifyAegisnet {
        /// Proofs API base URL (e.g. http://aegisnet-proofs-api.aegisnet.svc.cluster.local:8080)
        #[arg(long, env = "AEGISNET_PROOFS_URL")]
        proofs_url: String,

        /// Envelope hash to verify (mutually exclusive with --run-id)
        #[arg(long)]
        envelope_hash: Option<String>,

        /// Run ID to verify (resolved via proofs API index; mutually exclusive with --envelope-hash)
        #[arg(long)]
        run_id: Option<String>,

        /// Optional policy JSON file to compare against receipt.policy_hash
        #[arg(long)]
        policy_file: Option<String>,

        /// Require an enforcement tier (e.g. "linux_kernel_enforced")
        #[arg(long)]
        require_enforcement_tier: Option<String>,

        /// Require kernel-loader signatures on kernel enforcement payloads.
        #[arg(long, default_value_t = false)]
        require_kernel_loader_signatures: bool,
    },
}

fn normalize_seed_hex(seed: &str) -> String {
    seed.trim().strip_prefix("0x").unwrap_or(seed.trim()).to_string()
}

fn read_json_file(path: &str) -> Result<Value> {
    let bytes = std::fs::read(path).with_context(|| format!("failed to read {}", path))?;
    Ok(serde_json::from_slice(&bytes)?)
}

fn canonical_sha256_hex(value: &Value) -> Result<String> {
    let bytes = spine::canonical_json_bytes(value)?;
    Ok(sha256_hex(&bytes))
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

async fn fetch_envelope_by_hash(proofs_url: &str, envelope_hash: &str) -> Result<Value> {
    let url = format!(
        "{}/v1/envelopes/{}",
        proofs_url.trim_end_matches('/'),
        urlencoding::encode(envelope_hash),
    );
    http_get_json(&url).await
}

async fn fetch_run_receipt_envelope_by_run_id(proofs_url: &str, run_id: &str) -> Result<Value> {
    let url = format!(
        "{}/v1/run-receipts/by-run-id/{}",
        proofs_url.trim_end_matches('/'),
        urlencoding::encode(run_id),
    );
    http_get_json(&url).await
}

async fn fetch_policy_envelope_by_hash(proofs_url: &str, policy_hash: &str) -> Result<Value> {
    let url = format!(
        "{}/v1/policies/by-hash/{}",
        proofs_url.trim_end_matches('/'),
        urlencoding::encode(policy_hash),
    );
    http_get_json(&url).await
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

async fn http_get_inclusion_proof(proofs_url: &str, envelope_hash: &str, checkpoint_seq: u64) -> Result<Value> {
    let url = format!(
        "{}/v1/proofs/inclusion?checkpoint_seq={}&envelope_hash={}",
        proofs_url.trim_end_matches('/'),
        checkpoint_seq,
        urlencoding::encode(envelope_hash),
    );
    http_get_json(&url).await
}

fn verify_checkpoint_witnesses(checkpoint_envelope: &Value) -> Result<(Value, Value)> {
    let fact = checkpoint_envelope
        .get("fact")
        .context("checkpoint envelope missing fact")?;

    let log_id = fact.get("log_id").and_then(|v| v.as_str()).context("missing log_id")?;
    let checkpoint_seq = fact.get("checkpoint_seq").and_then(|v| v.as_u64()).context("missing checkpoint_seq")?;
    let prev_checkpoint_hash = fact.get("prev_checkpoint_hash").and_then(|v| v.as_str()).map(|s| s.to_string());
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

    for w in witnesses {
        let witness_node_id = w.get("witness_node_id").and_then(|v| v.as_str()).context("witness missing witness_node_id")?;
        let sig = w.get("signature").and_then(|v| v.as_str()).context("witness missing signature")?;
        let ok = checkpoint::verify_witness_signature(&statement, witness_node_id, sig)?;
        if !ok {
            return Err(anyhow::anyhow!("witness signature invalid: {witness_node_id}"));
        }
    }

    Ok((statement, fact.clone()))
}

fn verify_inclusion_proof(
    proof_json: &Value,
    checkpoint_fact: &Value,
) -> Result<()> {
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

#[tokio::main]
async fn main() -> Result<()> {
    let cli = Cli::parse();

    let filter = if cli.verbose {
        EnvFilter::new("debug")
    } else {
        EnvFilter::new("info")
    };

    fmt().with_env_filter(filter).with_target(false).init();

    match cli.command {
        Commands::Publish { nats_url, subject, seed_hex, count } => {
            let keypair = match seed_hex {
                Some(seed) => Keypair::from_hex(&normalize_seed_hex(&seed))?,
                None => Keypair::generate(),
            };
            let issuer = spine::issuer_from_keypair(&keypair);
            let client = nats::connect(&nats_url).await?;

            let mut seq = 1u64;
            let mut prev: Option<String> = None;
            let mut hashes: Vec<String> = Vec::new();

            for i in 0..count {
                let fact = json!({
                    "schema": "aegis.spine.fact.heartbeat.v1",
                    "fact_id": format!("hb_{}", uuid::Uuid::new_v4()),
                    "node_id": issuer,
                    "status": "healthy",
                    "sent_at": spine::now_rfc3339(),
                    "n": i,
                });

                let env = spine::build_signed_envelope(&keypair, seq, prev.clone(), fact, spine::now_rfc3339())?;
                let env_bytes = serde_json::to_vec(&env)?;
                let env_hash = env.get("envelope_hash").and_then(|v| v.as_str()).context("missing envelope_hash")?.to_string();

                client.publish(subject.clone(), env_bytes.into()).await?;

                hashes.push(env_hash.clone());
                prev = Some(env_hash);
                seq += 1;
            }

            println!("{}", serde_json::to_string_pretty(&json!({ "published": hashes }))?);
        }

        Commands::E2e { nats_url, proofs_url, seed_hex, count, wait_sec } => {
            // 1) publish
            let keypair = match seed_hex {
                Some(seed) => Keypair::from_hex(&normalize_seed_hex(&seed))?,
                None => Keypair::generate(),
            };
            let issuer = spine::issuer_from_keypair(&keypair);
            let client = nats::connect(&nats_url).await?;

            let subject = "aegis.spine.envelope.heartbeat.v1";
            let mut seq = 1u64;
            let mut prev: Option<String> = None;
            let mut hashes: Vec<String> = Vec::new();

            for i in 0..count {
                let fact = json!({
                    "schema": "aegis.spine.fact.heartbeat.v1",
                    "fact_id": format!("hb_{}", uuid::Uuid::new_v4()),
                    "node_id": issuer,
                    "status": "healthy",
                    "sent_at": spine::now_rfc3339(),
                    "n": i,
                });

                let env = spine::build_signed_envelope(&keypair, seq, prev.clone(), fact, spine::now_rfc3339())?;
                let env_hash = env.get("envelope_hash").and_then(|v| v.as_str()).context("missing envelope_hash")?.to_string();
                client.publish(subject.to_string(), serde_json::to_vec(&env)?.into()).await?;

                hashes.push(env_hash.clone());
                prev = Some(env_hash);
                seq += 1;
            }

            info!("published {} envelopes; waiting for checkpoint...", hashes.len());

            // 2) poll for checkpoint that commits the last published envelope
            let last = hashes.last().context("no envelopes published")?.clone();
            let deadline = tokio::time::Instant::now() + Duration::from_secs(wait_sec);
            let checkpoint_envelope = loop {
                if tokio::time::Instant::now() > deadline {
                    return Err(anyhow::anyhow!("timed out waiting for checkpoint"));
                }

                let url = format!("{}/v1/checkpoints/latest", proofs_url.trim_end_matches('/'));
                let latest = match http_get_json(&url).await {
                    Ok(v) => v,
                    Err(_) => {
                        tokio::time::sleep(Duration::from_millis(500)).await;
                        continue;
                    }
                };

                let fact = latest.get("fact").unwrap_or(&Value::Null);
                let tree_size = fact.get("tree_size").and_then(|v| v.as_u64()).unwrap_or(0);
                let checkpoint_seq = fact.get("checkpoint_seq").and_then(|v| v.as_u64()).unwrap_or(0);

                if tree_size >= count && checkpoint_seq > 0 {
                    break latest;
                }

                tokio::time::sleep(Duration::from_millis(500)).await;
            };
            let (_, checkpoint_fact) = verify_checkpoint_witnesses(&checkpoint_envelope)?;
            let checkpoint_seq = checkpoint_fact.get("checkpoint_seq").and_then(|v| v.as_u64()).context("missing checkpoint_seq")?;

            // 3) fetch inclusion proof
            let proof = http_get_inclusion_proof(&proofs_url, &last, checkpoint_seq).await?;

            // 4) verify inclusion proof against checkpoint root
            verify_inclusion_proof(&proof, &checkpoint_fact)?;

            println!(
                "{}",
                serde_json::to_string_pretty(&json!({
                    "status": "PASS",
                    "checkpoint_seq": checkpoint_seq,
                    "tree_size": checkpoint_fact.get("tree_size").and_then(|v| v.as_u64()).unwrap_or(0),
                    "envelope_hash": last,
                }))?
            );
        }

        Commands::PolicyHash { policy_file } => {
            let policy = read_json_file(&policy_file)?;
            let h = canonical_sha256_hex(&policy)?;
            println!("{}", serde_json::to_string_pretty(&json!({ "policy_hash": h }))?);
        }

        Commands::ReceiptVerify {
            receipt_file,
            policy_file,
            require_enforcement_tier,
            require_kernel_loader_signatures,
        } => {
            let receipt = read_json_file(&receipt_file)?;
            let ok = verify_run_receipt_signature(&receipt)?;
            if !ok {
                return Err(anyhow::anyhow!("receipt signature invalid"));
            }

            if let Some(required) = require_enforcement_tier {
                let tier = receipt
                    .get("enforcement_tier")
                    .and_then(|v| v.as_str())
                    .context("receipt missing enforcement_tier")?;
                if tier != required {
                    return Err(anyhow::anyhow!(
                        "enforcement tier mismatch: receipt={} required={}",
                        tier,
                        required
                    ));
                }
            }

            if require_kernel_loader_signatures {
                let net = receipt
                    .get("kernel_network_enforcement")
                    .and_then(|v| v.as_object())
                    .context("receipt missing kernel_network_enforcement")?;
                for key in ["egress", "redirect"] {
                    let result = net
                        .get(key)
                        .context(format!("receipt missing kernel_network_enforcement.{key}"))?;
                    if !kernel_loader::verify_kernel_loader_result_signature(result)? {
                        return Err(anyhow::anyhow!(
                            "kernel-loader signature invalid for kernel_network_enforcement.{key}"
                        ));
                    }
                }
            }

            if let Some(policy_file) = policy_file {
                let policy = read_json_file(&policy_file)?;
                let expected = canonical_sha256_hex(&policy)?;
                let claimed = receipt
                    .get("policy_hash")
                    .and_then(|v| v.as_str())
                    .context("receipt missing policy_hash")?;
                if claimed != expected {
                    return Err(anyhow::anyhow!(
                        "policy hash mismatch: receipt={} computed={}",
                        claimed,
                        expected
                    ));
                }
            }

            println!("{}", serde_json::to_string_pretty(&json!({ "valid": true }))?);
        }

        Commands::PublishReceipt { nats_url, subject, seed_hex, receipt_file } => {
            let keypair = Keypair::from_hex(&normalize_seed_hex(&seed_hex))?;
            let client = nats::connect(&nats_url).await?;
            let receipt = read_json_file(&receipt_file)?;

            let env = spine::build_signed_envelope(
                &keypair,
                1,
                None,
                receipt,
                spine::now_rfc3339(),
            )?;

            let env_hash = env
                .get("envelope_hash")
                .and_then(|v| v.as_str())
                .context("missing envelope_hash")?
                .to_string();

            client
                .publish(subject, serde_json::to_vec(&env)?.into())
                .await?;

            println!("{}", serde_json::to_string_pretty(&json!({ "published": env_hash }))?);
        }

        Commands::ReceiptVerifyAegisnet {
            proofs_url,
            envelope_hash,
            run_id,
            policy_file,
            require_enforcement_tier,
            require_kernel_loader_signatures,
        } => {
            if envelope_hash.is_some() == run_id.is_some() {
                return Err(anyhow::anyhow!("provide exactly one of --envelope-hash or --run-id"));
            }

            let envelope = if let Some(h) = envelope_hash {
                fetch_envelope_by_hash(&proofs_url, &h).await?
            } else {
                fetch_run_receipt_envelope_by_run_id(&proofs_url, run_id.as_deref().unwrap()).await?
            };

            let env_hash = verify_signed_envelope(&envelope)?;
            let receipt = envelope
                .get("fact")
                .context("envelope missing fact")?
                .clone();

            let schema = receipt
                .get("schema")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if schema != "aegis.run_receipt.v1" {
                return Err(anyhow::anyhow!("unexpected receipt schema: {schema}"));
            }

            if !verify_run_receipt_signature(&receipt)? {
                return Err(anyhow::anyhow!("receipt signature invalid"));
            }

            if let Some(required) = require_enforcement_tier {
                let tier = receipt
                    .get("enforcement_tier")
                    .and_then(|v| v.as_str())
                    .context("receipt missing enforcement_tier")?;
                if tier != required {
                    return Err(anyhow::anyhow!(
                        "enforcement tier mismatch: receipt={} required={}",
                        tier,
                        required
                    ));
                }
            }

            if require_kernel_loader_signatures {
                let net = receipt
                    .get("kernel_network_enforcement")
                    .and_then(|v| v.as_object())
                    .context("receipt missing kernel_network_enforcement")?;
                for key in ["egress", "redirect"] {
                    let result = net
                        .get(key)
                        .context(format!("receipt missing kernel_network_enforcement.{key}"))?;
                    if !kernel_loader::verify_kernel_loader_result_signature(result)? {
                        return Err(anyhow::anyhow!(
                            "kernel-loader signature invalid for kernel_network_enforcement.{key}"
                        ));
                    }
                }
            }

            // Optional policy verification.
            let claimed_policy_hash = receipt
                .get("policy_hash")
                .and_then(|v| v.as_str())
                .unwrap_or("");
            if let Some(policy_file) = policy_file {
                let policy = read_json_file(&policy_file)?;
                let expected = canonical_sha256_hex(&policy)?;
                let claimed = hash::normalize_hash_hex(claimed_policy_hash)
                    .unwrap_or_else(|| claimed_policy_hash.to_string());
                if claimed != expected {
                    return Err(anyhow::anyhow!(
                        "policy hash mismatch: receipt={} computed={}",
                        claimed,
                        expected
                    ));
                }
            } else if let Some(claimed_policy_hash) = hash::normalize_hash_hex(claimed_policy_hash) {
                let policy_env =
                    fetch_policy_envelope_by_hash(&proofs_url, &claimed_policy_hash).await?;
                let _policy_env_hash = verify_signed_envelope(&policy_env)?;
                let fact = policy_env.get("fact").context("policy envelope missing fact")?;
                let fact_schema = fact.get("schema").and_then(|v| v.as_str()).unwrap_or("");
                if fact_schema != "aegis.spine.fact.policy.v1" {
                    return Err(anyhow::anyhow!("unexpected policy fact schema: {fact_schema}"));
                }
                let policy_hash = fact
                    .get("policy_hash")
                    .and_then(|v| v.as_str())
                    .unwrap_or("");
                if policy_hash != claimed_policy_hash {
                    return Err(anyhow::anyhow!(
                        "policy envelope hash mismatch: receipt={} envelope={}",
                        claimed_policy_hash,
                        policy_hash
                    ));
                }
                let policy = fact.get("policy").context("policy fact missing policy")?;
                let computed = canonical_sha256_hex(policy)?;
                if computed != claimed_policy_hash {
                    return Err(anyhow::anyhow!(
                        "policy canonical hash mismatch: expected={} computed={}",
                        claimed_policy_hash,
                        computed
                    ));
                }
            }

            // Inclusion proof against latest checkpoint.
            let checkpoint_url = format!("{}/v1/checkpoints/latest", proofs_url.trim_end_matches('/'));
            let checkpoint_envelope = http_get_json(&checkpoint_url).await?;
            let (_statement, checkpoint_fact) = verify_checkpoint_witnesses(&checkpoint_envelope)?;
            let checkpoint_seq = checkpoint_fact
                .get("checkpoint_seq")
                .and_then(|v| v.as_u64())
                .context("missing checkpoint_seq")?;
            let proof = http_get_inclusion_proof(&proofs_url, &env_hash, checkpoint_seq).await?;
            verify_inclusion_proof(&proof, &checkpoint_fact)?;

            println!(
                "{}",
                serde_json::to_string_pretty(&json!({
                    "status": "PASS",
                    "envelope_hash": env_hash,
                    "checkpoint_seq": checkpoint_seq,
                }))?
            );
        }
    }

    Ok(())
}

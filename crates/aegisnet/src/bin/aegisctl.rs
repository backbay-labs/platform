use std::time::Duration;

use anyhow::{Context, Result};
use clap::{Parser, Subcommand};
use cyntra_trust::{CtInclusionProof, Hash, Keypair};
use serde_json::{Value, json};
use tracing::info;
use tracing_subscriber::{EnvFilter, fmt};

use aegisnet::{checkpoint, nats, spine};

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
}

fn normalize_seed_hex(seed: &str) -> String {
    seed.trim().strip_prefix("0x").unwrap_or(seed.trim()).to_string()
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
    }

    Ok(())
}

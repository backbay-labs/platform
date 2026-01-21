use anyhow::{Context, Result};
use clap::Parser;
use futures::StreamExt;
use tokio::signal;
use tracing::info;
use tracing_subscriber::{EnvFilter, fmt};

use aegisnet::{checkpoint, nats, spine};
use cyntra_trust::Keypair;

#[derive(Parser, Debug)]
#[command(name = "aegisnet-witness")]
#[command(about = "AegisNet witness signer (co-signs checkpoint statements)")]
struct Args {
    /// NATS server URL
    #[arg(long, env = "NATS_URL", default_value = "nats://aegisnet-nats.aegisnet.svc.cluster.local:4222")]
    nats_url: String,

    /// NATS subject for checkpoint signature requests
    #[arg(long, default_value = "aegis.spine.witness.sign.v1")]
    request_subject: String,

    /// Hex-encoded 32-byte Ed25519 seed for the witness key
    #[arg(long, env = "AEGISNET_WITNESS_SEED_HEX")]
    witness_seed_hex: String,
}

fn normalize_seed_hex(seed: &str) -> String {
    seed.trim().strip_prefix("0x").unwrap_or(seed.trim()).to_string()
}

#[tokio::main]
async fn main() -> Result<()> {
    fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse()?))
        .with_target(false)
        .init();

    let args = Args::parse();
    let witness_keypair = Keypair::from_hex(&normalize_seed_hex(&args.witness_seed_hex))
        .context("invalid AEGISNET_WITNESS_SEED_HEX")?;
    let witness_node_id = spine::issuer_from_keypair(&witness_keypair);

    info!("starting witness node_id={} nats={}", witness_node_id, args.nats_url);

    let client = nats::connect(&args.nats_url).await?;
    let mut sub = client
        .subscribe(args.request_subject.clone())
        .await
        .context("failed to subscribe")?;

    loop {
        tokio::select! {
            _ = signal::ctrl_c() => {
                break;
            }
            msg = sub.next() => {
                let Some(msg) = msg else { break; };
                let reply = match msg.reply.clone() {
                    Some(r) => r,
                    None => continue,
                };
                let statement: serde_json::Value = match serde_json::from_slice(&msg.payload) {
                    Ok(v) => v,
                    Err(_) => continue,
                };
                let signed = match checkpoint::sign_checkpoint_statement(&witness_keypair, &statement) {
                    Ok(v) => v,
                    Err(_) => continue,
                };
                let payload = serde_json::to_vec(&signed)?;
                client.publish(reply, payload.into()).await?;
            }
        }
    }

    Ok(())
}


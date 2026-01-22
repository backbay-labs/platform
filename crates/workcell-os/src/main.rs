// crates/workcell-os/src/main.rs
use anyhow::Result;
use clap::Parser;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};
use workcell_os::{config::Args, WorkcellOSConfig};

#[tokio::main]
async fn main() -> Result<()> {
    // Initialize tracing
    tracing_subscriber::registry()
        .with(tracing_subscriber::EnvFilter::new(
            std::env::var("RUST_LOG").unwrap_or_else(|_| "workcell_os=debug,info".into()),
        ))
        .with(tracing_subscriber::fmt::layer())
        .init();

    let args = Args::parse();
    let config = WorkcellOSConfig::load(&args.config)?;

    tracing::info!(
        workcell_id = %config.workcell_id,
        workcell_path = %config.workcell_path.display(),
        "Starting workcell-os"
    );

    // TODO: Initialize components and run event loop
    tracing::info!("workcell-os initialized, entering main loop");

    Ok(())
}

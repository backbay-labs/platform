// crates/workcell-os/src/main.rs
use anyhow::Result;
use clap::Parser;
use std::sync::Arc;
use tokio::sync::mpsc;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};
use workcell_os::{
    aegis_emitter::AegisEmitter,
    config::Args,
    frame_streamer::FrameStreamer,
    input_receiver::InputReceiver,
    protocol::CapturedFrame,
    renderer::Renderer,
    WorkcellOSConfig,
};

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
    let config = Arc::new(WorkcellOSConfig::load(&args.config)?);

    tracing::info!(
        workcell_id = %config.workcell_id,
        workcell_path = %config.workcell_path.display(),
        toolchain = ?config.toolchain,
        "Starting workcell-os"
    );

    // Create channels
    let (frame_tx, frame_rx) = mpsc::channel::<CapturedFrame>(10);
    let (input_tx, input_rx) = mpsc::channel(100);
    let (activity_tx, mut activity_rx) = mpsc::channel(100);

    // Initialize Aegis emitter
    let aegis = Arc::new(AegisEmitter::new(&config.workcell_id));

    // Initialize components
    let renderer = Renderer::new(config.clone(), frame_tx, input_rx).await?;
    let frame_streamer = FrameStreamer::new(config.clone(), frame_rx, aegis.clone());
    let input_receiver = InputReceiver::new(config.clone(), input_tx, activity_tx);

    tracing::info!("All components initialized, starting event loops");

    // Run all components concurrently
    tokio::select! {
        result = renderer.run() => {
            tracing::error!(?result, "Renderer exited");
        }
        result = frame_streamer.run() => {
            tracing::error!(?result, "FrameStreamer exited");
        }
        result = input_receiver.run() => {
            tracing::error!(?result, "InputReceiver exited");
        }
        _ = tokio::signal::ctrl_c() => {
            tracing::info!("Received Ctrl+C, shutting down");
        }
    }

    Ok(())
}

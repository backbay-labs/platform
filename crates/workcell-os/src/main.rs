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
    socket::TransportConfig,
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

    // Log platform and transport information
    let transport_type = if cfg!(target_os = "linux") && config.vsock_cid.is_some() {
        "vsock"
    } else {
        "unix"
    };

    tracing::info!(
        workcell_id = %config.workcell_id,
        workcell_path = %config.workcell_path.display(),
        toolchain = ?config.toolchain,
        transport = transport_type,
        vsock_cid = ?config.vsock_cid,
        "Starting workcell-os"
    );

    // Log socket paths/ports for debugging
    let frame_config = TransportConfig::frames(&config.workcell_id, config.vsock_cid);
    let input_config = TransportConfig::input(&config.workcell_id, config.vsock_cid);
    let chat_config = TransportConfig::chat(&config.workcell_id, config.vsock_cid);

    if transport_type == "unix" {
        tracing::info!(
            frame_socket = %frame_config.unix_socket_path().display(),
            input_socket = %input_config.unix_socket_path().display(),
            chat_socket = %chat_config.unix_socket_path().display(),
            "Unix socket paths configured"
        );
    } else {
        tracing::info!(
            frame_port = frame_config.port,
            input_port = input_config.port,
            chat_port = chat_config.port,
            cid = ?config.vsock_cid,
            "Vsock ports configured"
        );
    }

    // Create channels
    let (frame_tx, frame_rx) = mpsc::channel::<CapturedFrame>(10);
    let (input_tx, input_rx) = mpsc::channel(100);
    let (activity_tx, mut _activity_rx) = mpsc::channel::<()>(100);

    // Initialize Aegis emitter
    let aegis = Arc::new(AegisEmitter::new(&config.workcell_id));

    // Initialize components
    // Note: Transports are created lazily inside run() methods,
    // which wait for Origin to connect before starting the main loops.
    let renderer = Renderer::new(config.clone(), frame_tx, input_rx).await?;
    let frame_streamer = FrameStreamer::new(config.clone(), frame_rx, aegis.clone());
    let input_receiver = InputReceiver::new(config.clone(), input_tx, activity_tx);

    tracing::info!("All components initialized, starting event loops");
    tracing::info!("Waiting for Origin to connect...");

    // Run all components concurrently
    // The frame_streamer and input_receiver will block until Origin connects
    tokio::select! {
        result = renderer.run() => {
            match &result {
                Ok(()) => tracing::info!("Renderer exited normally"),
                Err(e) => tracing::error!(error = ?e, "Renderer exited with error"),
            }
            result?;
        }
        result = frame_streamer.run() => {
            match &result {
                Ok(()) => tracing::info!("FrameStreamer exited normally"),
                Err(e) => tracing::error!(error = ?e, "FrameStreamer exited with error"),
            }
            result?;
        }
        result = input_receiver.run() => {
            match &result {
                Ok(()) => tracing::info!("InputReceiver exited normally"),
                Err(e) => tracing::error!(error = ?e, "InputReceiver exited with error"),
            }
            result?;
        }
        _ = tokio::signal::ctrl_c() => {
            tracing::info!("Received Ctrl+C, shutting down");
        }
    }

    tracing::info!("workcell-os shutdown complete");
    Ok(())
}

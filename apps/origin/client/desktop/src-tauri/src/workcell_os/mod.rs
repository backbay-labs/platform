// apps/origin/client/desktop/src-tauri/src/workcell_os/mod.rs
pub mod commands;
pub mod protocol;
pub mod types;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;

use tauri::AppHandle;

// Emitter trait is needed for emit() method
use tauri::Emitter as _;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{UnixListener, UnixStream};
use tokio::sync::{broadcast, mpsc, RwLock};

pub use commands::*;
pub use protocol::*;
pub use types::*;

/// Frame event payload sent to frontend
#[derive(Debug, Clone, serde::Serialize)]
pub struct FrameEventPayload {
    pub workcell_id: String,
    pub metadata: FrameMetadata,
    /// Base64-encoded RGBA data for small frames, or empty if using shared memory
    pub rgba_base64: String,
}

/// Global state for workcell OS connections
pub struct WorkcellOSState {
    connections: RwLock<HashMap<String, Arc<WorkcellConnection>>>,
    app_handle: RwLock<Option<AppHandle>>,
}

/// Connection to a workcell OS instance
struct WorkcellConnection {
    workcell_id: String,
    #[allow(dead_code)] // May be used later for reconnection
    config_path: String,
    frame_count: RwLock<u64>,
    last_frame_time: RwLock<Option<String>>,
    /// Sender for input events to the workcell
    input_tx: mpsc::Sender<InputEvent>,
    /// Sender for chat messages to the workcell
    chat_tx: mpsc::Sender<ChatMessage>,
    /// Signal to stop the connection tasks
    shutdown_tx: broadcast::Sender<()>,
}

impl WorkcellOSState {
    pub fn new() -> Self {
        Self {
            connections: RwLock::new(HashMap::new()),
            app_handle: RwLock::new(None),
        }
    }

    /// Set the app handle for emitting events (call from setup)
    pub async fn set_app_handle(&self, handle: AppHandle) {
        let mut app_handle = self.app_handle.write().await;
        *app_handle = Some(handle);
    }

    pub async fn connect(&self, workcell_id: &str, config_path: &str) -> anyhow::Result<()> {
        let mut connections = self.connections.write().await;

        if connections.contains_key(workcell_id) {
            return Ok(()); // Already connected
        }

        let app_handle = {
            let handle = self.app_handle.read().await;
            handle.clone().ok_or_else(|| anyhow::anyhow!("App handle not set"))?
        };

        // Create channels for communication
        let (input_tx, input_rx) = mpsc::channel::<InputEvent>(64);
        let (chat_tx, chat_rx) = mpsc::channel::<ChatMessage>(32);
        let (shutdown_tx, _) = broadcast::channel::<()>(1);

        let conn = Arc::new(WorkcellConnection {
            workcell_id: workcell_id.to_string(),
            config_path: config_path.to_string(),
            frame_count: RwLock::new(0),
            last_frame_time: RwLock::new(None),
            input_tx,
            chat_tx,
            shutdown_tx: shutdown_tx.clone(),
        });

        // Spawn frame receiver task
        let frame_socket_path = get_frame_socket_path(workcell_id);
        let wc_id = workcell_id.to_string();
        let conn_clone = conn.clone();
        let shutdown_rx = shutdown_tx.subscribe();
        tokio::spawn(async move {
            if let Err(e) = run_frame_receiver(
                &frame_socket_path,
                &wc_id,
                conn_clone,
                app_handle,
                shutdown_rx,
            )
            .await
            {
                tracing::error!(workcell_id = %wc_id, error = %e, "Frame receiver error");
            }
        });

        // Spawn input sender task
        let input_socket_path = get_input_socket_path(workcell_id);
        let wc_id = workcell_id.to_string();
        let shutdown_rx = shutdown_tx.subscribe();
        tokio::spawn(async move {
            if let Err(e) = run_input_sender(&input_socket_path, input_rx, shutdown_rx).await {
                tracing::error!(workcell_id = %wc_id, error = %e, "Input sender error");
            }
        });

        // Spawn chat handler task
        let chat_socket_path = get_chat_socket_path(workcell_id);
        let wc_id = workcell_id.to_string();
        let shutdown_rx = shutdown_tx.subscribe();
        tokio::spawn(async move {
            if let Err(e) = run_chat_handler(&chat_socket_path, chat_rx, shutdown_rx).await {
                tracing::error!(workcell_id = %wc_id, error = %e, "Chat handler error");
            }
        });

        connections.insert(workcell_id.to_string(), conn);
        tracing::info!(workcell_id, "Connected to workcell OS");

        Ok(())
    }

    pub async fn disconnect(&self, workcell_id: &str) -> anyhow::Result<()> {
        let mut connections = self.connections.write().await;
        if let Some(conn) = connections.remove(workcell_id) {
            // Signal shutdown to all tasks
            let _ = conn.shutdown_tx.send(());
            tracing::info!(workcell_id, "Disconnected from workcell OS");
        }
        Ok(())
    }

    pub async fn get_state(&self, workcell_id: &str) -> Option<WorkcellConnectionState> {
        let connections = self.connections.read().await;
        if let Some(conn) = connections.get(workcell_id) {
            let frame_count = *conn.frame_count.read().await;
            let last_frame_time = conn.last_frame_time.read().await.clone();
            Some(WorkcellConnectionState {
                workcell_id: conn.workcell_id.clone(),
                connected: true,
                frame_count,
                last_frame_time,
            })
        } else {
            None
        }
    }

    pub async fn send_input(&self, workcell_id: &str, event: InputEvent) -> anyhow::Result<()> {
        let connections = self.connections.read().await;
        let conn = connections
            .get(workcell_id)
            .ok_or_else(|| anyhow::anyhow!("Not connected to workcell {}", workcell_id))?;

        conn.input_tx
            .send(event)
            .await
            .map_err(|e| anyhow::anyhow!("Failed to send input: {}", e))?;

        Ok(())
    }

    pub async fn send_chat(&self, workcell_id: &str, message: ChatMessage) -> anyhow::Result<()> {
        let connections = self.connections.read().await;
        let conn = connections
            .get(workcell_id)
            .ok_or_else(|| anyhow::anyhow!("Not connected to workcell {}", workcell_id))?;

        conn.chat_tx
            .send(message)
            .await
            .map_err(|e| anyhow::anyhow!("Failed to send chat: {}", e))?;

        Ok(())
    }
}

impl Default for WorkcellOSState {
    fn default() -> Self {
        Self::new()
    }
}

/// Get the Unix socket path for frame streaming (workcell -> Origin)
fn get_frame_socket_path(workcell_id: &str) -> PathBuf {
    PathBuf::from(format!("/tmp/workcell-os-{}-{}.sock", workcell_id, FRAME_PORT))
}

/// Get the Unix socket path for input events (Origin -> workcell)
fn get_input_socket_path(workcell_id: &str) -> PathBuf {
    PathBuf::from(format!("/tmp/workcell-os-{}-{}.sock", workcell_id, INPUT_PORT))
}

/// Get the Unix socket path for chat messages (bidirectional)
fn get_chat_socket_path(workcell_id: &str) -> PathBuf {
    PathBuf::from(format!("/tmp/workcell-os-{}-{}.sock", workcell_id, CHAT_PORT))
}

/// Run the frame receiver task - listens on Unix socket for incoming frames
async fn run_frame_receiver(
    socket_path: &PathBuf,
    workcell_id: &str,
    conn: Arc<WorkcellConnection>,
    app_handle: AppHandle,
    mut shutdown_rx: broadcast::Receiver<()>,
) -> anyhow::Result<()> {
    // Remove existing socket file if present
    let _ = std::fs::remove_file(socket_path);

    // Create the Unix socket listener
    let listener = UnixListener::bind(socket_path)?;
    tracing::info!(path = %socket_path.display(), "Frame receiver listening");

    loop {
        tokio::select! {
            _ = shutdown_rx.recv() => {
                tracing::info!(workcell_id, "Frame receiver shutting down");
                break;
            }
            accept_result = listener.accept() => {
                match accept_result {
                    Ok((stream, _)) => {
                        let wc_id = workcell_id.to_string();
                        let conn_clone = conn.clone();
                        let app_clone = app_handle.clone();
                        let mut shutdown_rx_inner = conn.shutdown_tx.subscribe();
                        tokio::spawn(async move {
                            if let Err(e) = handle_frame_stream(
                                stream,
                                &wc_id,
                                conn_clone,
                                app_clone,
                                &mut shutdown_rx_inner,
                            ).await {
                                tracing::warn!(workcell_id = %wc_id, error = %e, "Frame stream error");
                            }
                        });
                    }
                    Err(e) => {
                        tracing::warn!(workcell_id, error = %e, "Failed to accept connection");
                    }
                }
            }
        }
    }

    // Cleanup socket file
    let _ = std::fs::remove_file(socket_path);
    Ok(())
}

/// Handle a single frame stream connection
async fn handle_frame_stream(
    mut stream: UnixStream,
    workcell_id: &str,
    conn: Arc<WorkcellConnection>,
    app_handle: AppHandle,
    shutdown_rx: &mut broadcast::Receiver<()>,
) -> anyhow::Result<()> {
    tracing::debug!(workcell_id, "Frame stream connected");

    loop {
        tokio::select! {
            _ = shutdown_rx.recv() => {
                break;
            }
            result = read_frame_from_stream(&mut stream) => {
                match result {
                    Ok(Some((metadata, rgba_data))) => {
                        // Update connection stats
                        {
                            let mut count = conn.frame_count.write().await;
                            *count += 1;
                        }
                        {
                            let mut time = conn.last_frame_time.write().await;
                            *time = Some(metadata.timestamp.clone());
                        }

                        // Encode frame data as base64 for transmission
                        // For large frames (> 1MB), we could use shared memory instead
                        let rgba_base64 = if rgba_data.len() > 1024 * 1024 {
                            // Large frame - use base64 with compression hint
                            use base64::Engine;
                            base64::engine::general_purpose::STANDARD.encode(&rgba_data)
                        } else {
                            use base64::Engine;
                            base64::engine::general_purpose::STANDARD.encode(&rgba_data)
                        };

                        // Emit frame event to frontend
                        let payload = FrameEventPayload {
                            workcell_id: workcell_id.to_string(),
                            metadata,
                            rgba_base64,
                        };

                        if let Err(e) = app_handle.emit("workcell_os_frame", &payload) {
                            tracing::warn!(error = %e, "Failed to emit frame event");
                        }
                    }
                    Ok(None) => {
                        // Stream closed cleanly
                        tracing::debug!(workcell_id, "Frame stream closed");
                        break;
                    }
                    Err(e) => {
                        tracing::warn!(workcell_id, error = %e, "Error reading frame");
                        break;
                    }
                }
            }
        }
    }

    Ok(())
}

/// Read a single frame from the stream
/// Wire format: [4 bytes: total_len][4 bytes: meta_len][meta_json][rgba_data]
async fn read_frame_from_stream(
    stream: &mut UnixStream,
) -> anyhow::Result<Option<(FrameMetadata, Vec<u8>)>> {
    // Read total length (4 bytes)
    let mut len_buf = [0u8; 4];
    match stream.read_exact(&mut len_buf).await {
        Ok(_) => {}
        Err(e) if e.kind() == std::io::ErrorKind::UnexpectedEof => return Ok(None),
        Err(e) => return Err(e.into()),
    }
    let total_len = u32::from_le_bytes(len_buf) as usize;

    if total_len < 4 {
        anyhow::bail!("Invalid frame: total_len too small");
    }

    // Read meta length (4 bytes)
    let mut meta_len_buf = [0u8; 4];
    stream.read_exact(&mut meta_len_buf).await?;
    let meta_len = u32::from_le_bytes(meta_len_buf) as usize;

    // Calculate remaining data size
    let remaining = total_len - 4; // total_len includes meta_len bytes but we read them
    if remaining < meta_len {
        anyhow::bail!("Invalid frame: meta_len exceeds remaining data");
    }

    // Read metadata JSON
    let mut meta_buf = vec![0u8; meta_len];
    stream.read_exact(&mut meta_buf).await?;
    let metadata: FrameMetadata = serde_json::from_slice(&meta_buf)?;

    // Read RGBA data
    let rgba_len = remaining - meta_len;
    let mut rgba_data = vec![0u8; rgba_len];
    stream.read_exact(&mut rgba_data).await?;

    Ok(Some((metadata, rgba_data)))
}

/// Run the input sender task - connects to workcell's input socket
async fn run_input_sender(
    socket_path: &PathBuf,
    mut input_rx: mpsc::Receiver<InputEvent>,
    mut shutdown_rx: broadcast::Receiver<()>,
) -> anyhow::Result<()> {
    // Wait for the socket to appear (workcell-os creates it)
    let mut stream: Option<UnixStream> = None;
    let mut retry_count = 0;

    loop {
        tokio::select! {
            _ = shutdown_rx.recv() => {
                tracing::debug!("Input sender shutting down");
                break;
            }
            event = input_rx.recv() => {
                let Some(event) = event else {
                    break;
                };

                // Try to connect if not connected
                if stream.is_none() {
                    match UnixStream::connect(socket_path).await {
                        Ok(s) => {
                            tracing::debug!(path = %socket_path.display(), "Connected to input socket");
                            stream = Some(s);
                            retry_count = 0;
                        }
                        Err(e) => {
                            retry_count += 1;
                            if retry_count <= 5 {
                                tracing::debug!(error = %e, retry = retry_count, "Waiting for input socket");
                            }
                            continue;
                        }
                    }
                }

                // Send the event
                if let Some(ref mut s) = stream {
                    let data = serialize_input(&event)?;
                    if let Err(e) = s.write_all(&data).await {
                        tracing::warn!(error = %e, "Failed to send input event, reconnecting");
                        stream = None;
                    }
                }
            }
        }
    }

    Ok(())
}

/// Run the chat handler task - bidirectional communication
async fn run_chat_handler(
    socket_path: &PathBuf,
    mut chat_rx: mpsc::Receiver<ChatMessage>,
    mut shutdown_rx: broadcast::Receiver<()>,
) -> anyhow::Result<()> {
    // Similar to input sender but bidirectional
    let mut stream: Option<UnixStream> = None;
    let mut retry_count = 0;

    loop {
        tokio::select! {
            _ = shutdown_rx.recv() => {
                tracing::debug!("Chat handler shutting down");
                break;
            }
            message = chat_rx.recv() => {
                let Some(message) = message else {
                    break;
                };

                // Try to connect if not connected
                if stream.is_none() {
                    match UnixStream::connect(socket_path).await {
                        Ok(s) => {
                            tracing::debug!(path = %socket_path.display(), "Connected to chat socket");
                            stream = Some(s);
                            retry_count = 0;
                        }
                        Err(e) => {
                            retry_count += 1;
                            if retry_count <= 5 {
                                tracing::debug!(error = %e, retry = retry_count, "Waiting for chat socket");
                            }
                            continue;
                        }
                    }
                }

                // Send the message
                if let Some(ref mut s) = stream {
                    let json = serde_json::to_vec(&message)?;
                    let len = (json.len() as u32).to_le_bytes();
                    if let Err(e) = s.write_all(&len).await {
                        tracing::warn!(error = %e, "Failed to send chat length, reconnecting");
                        stream = None;
                        continue;
                    }
                    if let Err(e) = s.write_all(&json).await {
                        tracing::warn!(error = %e, "Failed to send chat message, reconnecting");
                        stream = None;
                    }
                }
            }
        }
    }

    Ok(())
}

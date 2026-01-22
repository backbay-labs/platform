// crates/workcell-os/src/renderer.rs
use crate::config::WorkcellOSConfig;
use crate::protocol::{CapturedFrame, WindowRect, AegisEnvelope, InputEvent};
use anyhow::Result;
use std::sync::Arc;
use tokio::sync::{broadcast, mpsc};

/// Renderer manages the wry WebView and frame capture
pub struct Renderer {
    config: Arc<WorkcellOSConfig>,
    frame_tx: mpsc::Sender<CapturedFrame>,
    input_rx: mpsc::Receiver<InputEvent>,
    event_tx: broadcast::Sender<AppEvent>,
    frame_seq: u64,
}

/// Events from the bb-ui React app
#[derive(Debug, Clone)]
pub enum AppEvent {
    WindowStateChanged(Vec<WindowRect>),
    AppLaunched { app_id: String },
    AppClosed { app_id: String },
    ChatMessage { content: String },
    Ready,
}

impl Renderer {
    pub async fn new(
        config: Arc<WorkcellOSConfig>,
        frame_tx: mpsc::Sender<CapturedFrame>,
        input_rx: mpsc::Receiver<InputEvent>,
    ) -> Result<Self> {
        let (event_tx, _) = broadcast::channel(100);

        Ok(Self {
            config,
            frame_tx,
            input_rx,
            event_tx,
            frame_seq: 0,
        })
    }

    /// Get a receiver for app events
    pub fn subscribe_events(&self) -> broadcast::Receiver<AppEvent> {
        self.event_tx.subscribe()
    }

    /// Capture current frame from WebView
    /// NOTE: This is a stub - actual wry screenshot capture requires
    /// platform-specific implementation
    pub fn capture_frame(&mut self) -> CapturedFrame {
        let width = self.config.width;
        let height = self.config.height;

        // Stub: Generate a placeholder frame
        // In production, this would call wry's screenshot API
        let rgba_data = vec![0u8; (width * height * 4) as usize];

        let frame = CapturedFrame {
            seq: self.frame_seq,
            width,
            height,
            rgba_data,
            window_rects: vec![], // Would be queried from React via IPC
            timestamp: chrono::Utc::now().to_rfc3339(),
            aegis_envelope: AegisEnvelope {
                frame_seq: self.frame_seq,
                sha256: String::new(), // Filled by AegisEmitter
                timestamp: String::new(),
                prev_hash: None,
            },
        };

        self.frame_seq += 1;
        frame
    }

    /// Inject an input event into the WebView
    /// NOTE: Stub - actual implementation requires wry IPC
    pub fn inject_input(&self, _event: InputEvent) -> Result<()> {
        // Would send event to React app via wry IPC
        Ok(())
    }

    /// Run the renderer event loop
    pub async fn run(mut self) -> Result<()> {
        tracing::info!("Renderer starting");

        // In production, this would:
        // 1. Create wry WebView with offscreen rendering
        // 2. Load bb-ui React app from bundled assets
        // 3. Set up IPC handlers
        // 4. Run tao event loop

        // For now, just log that we're ready
        let _ = self.event_tx.send(AppEvent::Ready);

        // Keep running until shutdown
        loop {
            tokio::time::sleep(tokio::time::Duration::from_secs(1)).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_renderer_creation() {
        let config = Arc::new(WorkcellOSConfig {
            workcell_id: "test".to_string(),
            workcell_path: std::path::PathBuf::from("/tmp/test"),
            issue_id: "1".to_string(),
            toolchain: Some("claude".to_string()),
            aegis_policy: "default".to_string(),
            vsock_cid: None,
            theme: "gold-steel".to_string(),
            width: 1920,
            height: 1080,
        });

        let (frame_tx, _frame_rx) = mpsc::channel(10);
        let (_input_tx, input_rx) = mpsc::channel(10);

        let renderer = Renderer::new(config, frame_tx, input_rx).await;
        assert!(renderer.is_ok());
    }
}

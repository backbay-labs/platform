# Workcell OS Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build a remote desktop-style UI for Cyntra workcells with wry + bb-ui, streaming raw frames over vsock with full Aegis security integration.

**Architecture:** workcell-os Rust binary runs inside workcells, renders bb-ui React app via wry WebView, captures frames and streams over vsock to Origin Tauri app which displays in canvas. Hybrid input: Origin handles window chrome locally, forwards content input to workcell.

**Tech Stack:** Rust (wry, tokio, vsock), React (bb-ui desktop components), TypeScript, Tauri

**Design Doc:** `docs/plans/2026-01-21-workcell-os-design.md`

---

## Parallel Workstreams

This plan is structured for parallel execution:

| Stream | Focus | Dependencies |
|--------|-------|--------------|
| **A** | workcell-os crate (Rust) | None |
| **B** | Tauri backend modules | None |
| **C** | Origin React components | Stream B (types only) |
| **D** | bb-ui React app (inside wry) | Stream A (IPC contract) |

Streams A and B can start immediately in parallel. Stream C can start after B defines types. Stream D can start after A defines IPC contract.

---

## Stream A: workcell-os Crate

### Task A1: Create crate scaffold

**Files:**
- Create: `crates/workcell-os/Cargo.toml`
- Create: `crates/workcell-os/src/main.rs`
- Create: `crates/workcell-os/src/lib.rs`
- Create: `crates/workcell-os/src/config.rs`

**Step 1: Create Cargo.toml**

```toml
[package]
name = "workcell-os"
version = "0.1.0"
edition = "2021"
description = "Remote desktop UI for Cyntra workcells"

[dependencies]
wry = "0.35"
tao = "0.24"
tokio = { version = "1", features = ["full"] }
serde = { version = "1", features = ["derive"] }
serde_json = "1"
chrono = { version = "0.4", features = ["serde"] }
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["env-filter"] }
anyhow = "1"
clap = { version = "4", features = ["derive"] }
notify = "6"

# vsock support (Linux only, stubbed on macOS)
[target.'cfg(target_os = "linux")'.dependencies]
vsock = "0.4"

[target.'cfg(not(target_os = "linux"))'.dependencies]
# Unix socket fallback for macOS

[dev-dependencies]
tempfile = "3"
```

**Step 2: Create config.rs**

```rust
// crates/workcell-os/src/config.rs
use clap::Parser;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

#[derive(Parser, Debug)]
#[command(name = "workcell-os")]
#[command(about = "Remote desktop UI for Cyntra workcells")]
pub struct Args {
    /// Path to workcell-os.config.json
    #[arg(long)]
    pub config: PathBuf,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkcellOSConfig {
    pub workcell_id: String,
    pub workcell_path: PathBuf,
    pub issue_id: String,
    pub toolchain: Option<String>,
    pub aegis_policy: String,
    #[serde(default)]
    pub vsock_cid: Option<u32>,
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_width")]
    pub width: u32,
    #[serde(default = "default_height")]
    pub height: u32,
}

fn default_theme() -> String {
    "gold-steel".to_string()
}

fn default_width() -> u32 {
    1920
}

fn default_height() -> u32 {
    1080
}

impl WorkcellOSConfig {
    pub fn load(path: &PathBuf) -> anyhow::Result<Self> {
        let content = std::fs::read_to_string(path)?;
        let config: Self = serde_json::from_str(&content)?;
        Ok(config)
    }
}
```

**Step 3: Create lib.rs with module declarations**

```rust
// crates/workcell-os/src/lib.rs
pub mod config;
pub mod protocol;
pub mod renderer;
pub mod frame_streamer;
pub mod input_receiver;
pub mod aegis_emitter;

pub use config::WorkcellOSConfig;
```

**Step 4: Create main.rs entry point**

```rust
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
```

**Step 5: Verify it compiles**

Run: `cd crates && cargo build -p workcell-os`
Expected: Successful compilation

**Step 6: Commit**

```bash
git add crates/workcell-os/
git commit -m "feat(workcell-os): create crate scaffold with config parsing"
```

---

### Task A2: Define protocol types

**Files:**
- Create: `crates/workcell-os/src/protocol.rs`

**Step 1: Create protocol.rs with frame and input types**

```rust
// crates/workcell-os/src/protocol.rs
use serde::{Deserialize, Serialize};

/// A captured frame from the wry WebView
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CapturedFrame {
    /// Monotonic sequence number
    pub seq: u64,
    /// Frame width in pixels
    pub width: u32,
    /// Frame height in pixels
    pub height: u32,
    /// Raw RGBA pixel data (width * height * 4 bytes)
    #[serde(skip)]
    pub rgba_data: Vec<u8>,
    /// Window rectangles for hybrid input routing
    pub window_rects: Vec<WindowRect>,
    /// ISO 8601 timestamp
    pub timestamp: String,
    /// Aegis envelope for this frame
    pub aegis_envelope: AegisEnvelope,
}

/// A window rectangle within the frame
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WindowRect {
    pub id: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub z_index: u32,
    pub is_focused: bool,
}

/// Aegis envelope wrapping frame metadata
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AegisEnvelope {
    pub frame_seq: u64,
    pub sha256: String,
    pub timestamp: String,
    pub prev_hash: Option<String>,
}

/// Input event from Origin to workcell
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum InputEvent {
    MouseMove {
        x: i32,
        y: i32,
        window_id: Option<String>,
    },
    MouseDown {
        x: i32,
        y: i32,
        button: MouseButton,
        window_id: Option<String>,
    },
    MouseUp {
        x: i32,
        y: i32,
        button: MouseButton,
        window_id: Option<String>,
    },
    KeyDown {
        key: String,
        code: String,
        modifiers: Modifiers,
        window_id: Option<String>,
    },
    KeyUp {
        key: String,
        code: String,
        modifiers: Modifiers,
        window_id: Option<String>,
    },
    Scroll {
        x: i32,
        y: i32,
        delta_x: f64,
        delta_y: f64,
        window_id: Option<String>,
    },
}

#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum MouseButton {
    Left,
    Right,
    Middle,
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
pub struct Modifiers {
    pub shift: bool,
    pub ctrl: bool,
    pub alt: bool,
    pub meta: bool,
}

/// Window state update from Origin (hybrid mode)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WindowUpdate {
    pub id: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub is_minimized: bool,
    pub is_maximized: bool,
    pub is_focused: bool,
    pub z_index: u32,
}

/// Chat message (bidirectional)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub id: String,
    pub timestamp: String,
    pub direction: ChatDirection,
    pub content: ChatContent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ChatDirection {
    ToAgent,
    FromAgent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ChatContent {
    Text { text: String },
    Question { text: String, options: Option<Vec<String>> },
    Response { text: String, question_id: String },
    Thought { text: String, confidence: Option<f32> },
    Guidance { text: String },
}

/// Activity level for adaptive frame rate
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ActivityLevel {
    /// 30fps - user is actively interacting
    Active,
    /// 15fps - light activity (scrolling, occasional clicks)
    Light,
    /// 5fps - idle, just keeping display current
    Idle,
}

impl ActivityLevel {
    pub fn frame_interval_ms(&self) -> u64 {
        match self {
            ActivityLevel::Active => 33,  // ~30fps
            ActivityLevel::Light => 66,   // ~15fps
            ActivityLevel::Idle => 200,   // ~5fps
        }
    }
}
```

**Step 2: Update lib.rs to export protocol**

Already declared in Task A1.

**Step 3: Verify it compiles**

Run: `cd crates && cargo build -p workcell-os`
Expected: Successful compilation

**Step 4: Commit**

```bash
git add crates/workcell-os/src/protocol.rs
git commit -m "feat(workcell-os): add protocol types for frames, input, chat"
```

---

### Task A3: Implement Aegis envelope emitter

**Files:**
- Create: `crates/workcell-os/src/aegis_emitter.rs`

**Step 1: Create aegis_emitter.rs**

```rust
// crates/workcell-os/src/aegis_emitter.rs
use crate::protocol::{AegisEnvelope, CapturedFrame};
use sha2::{Digest, Sha256};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::RwLock;

/// Emits Aegis envelopes for frames, maintaining hash chain
pub struct AegisEmitter {
    workcell_id: String,
    seq: AtomicU64,
    prev_hash: RwLock<Option<String>>,
}

impl AegisEmitter {
    pub fn new(workcell_id: &str) -> Self {
        Self {
            workcell_id: workcell_id.to_string(),
            seq: AtomicU64::new(0),
            prev_hash: RwLock::new(None),
        }
    }

    /// Compute SHA-256 hash of frame pixel data
    fn hash_frame_data(data: &[u8]) -> String {
        let mut hasher = Sha256::new();
        hasher.update(data);
        let result = hasher.finalize();
        hex::encode(result)
    }

    /// Create an Aegis envelope for a frame
    pub fn wrap_frame(&self, frame: &CapturedFrame) -> AegisEnvelope {
        let seq = self.seq.fetch_add(1, Ordering::SeqCst);
        let sha256 = Self::hash_frame_data(&frame.rgba_data);
        let timestamp = chrono::Utc::now().to_rfc3339();

        let prev_hash = {
            let guard = self.prev_hash.read().unwrap();
            guard.clone()
        };

        // Update prev_hash for next frame
        {
            let mut guard = self.prev_hash.write().unwrap();
            *guard = Some(sha256.clone());
        }

        AegisEnvelope {
            frame_seq: seq,
            sha256,
            timestamp,
            prev_hash,
        }
    }

    /// Get current sequence number
    pub fn current_seq(&self) -> u64 {
        self.seq.load(Ordering::SeqCst)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_aegis_emitter_hash_chain() {
        let emitter = AegisEmitter::new("test-workcell");

        let frame1 = CapturedFrame {
            seq: 0,
            width: 100,
            height: 100,
            rgba_data: vec![0u8; 100 * 100 * 4],
            window_rects: vec![],
            timestamp: String::new(),
            aegis_envelope: AegisEnvelope {
                frame_seq: 0,
                sha256: String::new(),
                timestamp: String::new(),
                prev_hash: None,
            },
        };

        let env1 = emitter.wrap_frame(&frame1);
        assert_eq!(env1.frame_seq, 0);
        assert!(env1.prev_hash.is_none());
        assert!(!env1.sha256.is_empty());

        let frame2 = CapturedFrame {
            seq: 1,
            width: 100,
            height: 100,
            rgba_data: vec![1u8; 100 * 100 * 4], // Different data
            window_rects: vec![],
            timestamp: String::new(),
            aegis_envelope: AegisEnvelope {
                frame_seq: 0,
                sha256: String::new(),
                timestamp: String::new(),
                prev_hash: None,
            },
        };

        let env2 = emitter.wrap_frame(&frame2);
        assert_eq!(env2.frame_seq, 1);
        assert_eq!(env2.prev_hash, Some(env1.sha256.clone()));
        assert_ne!(env2.sha256, env1.sha256); // Different data = different hash
    }
}
```

**Step 2: Add hex dependency to Cargo.toml**

Add to `[dependencies]`:
```toml
hex = "0.4"
sha2 = "0.10"
```

**Step 3: Run tests**

Run: `cd crates && cargo test -p workcell-os`
Expected: All tests pass

**Step 4: Commit**

```bash
git add crates/workcell-os/
git commit -m "feat(workcell-os): add Aegis envelope emitter with hash chain"
```

---

### Task A4: Implement wry renderer (stub)

**Files:**
- Create: `crates/workcell-os/src/renderer.rs`

**Step 1: Create renderer.rs with wry WebView setup**

```rust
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
```

**Step 2: Verify it compiles**

Run: `cd crates && cargo build -p workcell-os`
Expected: Successful compilation

**Step 3: Run tests**

Run: `cd crates && cargo test -p workcell-os`
Expected: All tests pass

**Step 4: Commit**

```bash
git add crates/workcell-os/src/renderer.rs
git commit -m "feat(workcell-os): add renderer stub with frame capture interface"
```

---

### Task A5: Implement frame streamer

**Files:**
- Create: `crates/workcell-os/src/frame_streamer.rs`

**Step 1: Create frame_streamer.rs**

```rust
// crates/workcell-os/src/frame_streamer.rs
use crate::aegis_emitter::AegisEmitter;
use crate::config::WorkcellOSConfig;
use crate::protocol::{ActivityLevel, CapturedFrame};
use anyhow::Result;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::io::AsyncWriteExt;
use tokio::sync::mpsc;

/// Streams frames over vsock/Unix socket to Origin
pub struct FrameStreamer {
    config: Arc<WorkcellOSConfig>,
    frame_rx: mpsc::Receiver<CapturedFrame>,
    aegis: Arc<AegisEmitter>,
    activity_level: ActivityLevel,
    last_activity: Instant,
}

impl FrameStreamer {
    pub fn new(
        config: Arc<WorkcellOSConfig>,
        frame_rx: mpsc::Receiver<CapturedFrame>,
        aegis: Arc<AegisEmitter>,
    ) -> Self {
        Self {
            config,
            frame_rx,
            aegis,
            activity_level: ActivityLevel::Idle,
            last_activity: Instant::now(),
        }
    }

    /// Update activity level based on time since last input
    fn update_activity_level(&mut self) {
        let elapsed = self.last_activity.elapsed();

        self.activity_level = if elapsed < Duration::from_secs(2) {
            ActivityLevel::Active
        } else if elapsed < Duration::from_secs(10) {
            ActivityLevel::Light
        } else {
            ActivityLevel::Idle
        };
    }

    /// Signal that user activity occurred
    pub fn mark_active(&mut self) {
        self.last_activity = Instant::now();
        self.activity_level = ActivityLevel::Active;
    }

    /// Serialize frame for transmission
    fn serialize_frame(frame: &CapturedFrame) -> Result<Vec<u8>> {
        // Frame wire format:
        // [8 bytes: seq (u64 LE)]
        // [4 bytes: width (u32 LE)]
        // [4 bytes: height (u32 LE)]
        // [4 bytes: envelope_len (u32 LE)]
        // [envelope_len bytes: JSON envelope]
        // [4 bytes: rects_len (u32 LE)]
        // [rects_len bytes: JSON window_rects]
        // [remaining: raw RGBA data]

        let envelope_json = serde_json::to_vec(&frame.aegis_envelope)?;
        let rects_json = serde_json::to_vec(&frame.window_rects)?;

        let total_size = 8 + 4 + 4 + 4 + envelope_json.len() + 4 + rects_json.len() + frame.rgba_data.len();
        let mut buf = Vec::with_capacity(total_size);

        buf.extend_from_slice(&frame.seq.to_le_bytes());
        buf.extend_from_slice(&frame.width.to_le_bytes());
        buf.extend_from_slice(&frame.height.to_le_bytes());
        buf.extend_from_slice(&(envelope_json.len() as u32).to_le_bytes());
        buf.extend_from_slice(&envelope_json);
        buf.extend_from_slice(&(rects_json.len() as u32).to_le_bytes());
        buf.extend_from_slice(&rects_json);
        buf.extend_from_slice(&frame.rgba_data);

        Ok(buf)
    }

    /// Run the frame streaming loop
    pub async fn run(mut self) -> Result<()> {
        tracing::info!("FrameStreamer starting");

        // For now, just log frames we would send
        // In production, this would:
        // 1. Connect to vsock (Linux) or Unix socket (macOS)
        // 2. Stream serialized frames at adaptive rate

        while let Some(mut frame) = self.frame_rx.recv().await {
            self.update_activity_level();

            // Wrap frame with Aegis envelope
            frame.aegis_envelope = self.aegis.wrap_frame(&frame);

            let serialized = Self::serialize_frame(&frame)?;
            tracing::debug!(
                seq = frame.seq,
                size = serialized.len(),
                activity = ?self.activity_level,
                "Would send frame"
            );

            // Sleep based on activity level
            let interval = Duration::from_millis(self.activity_level.frame_interval_ms());
            tokio::time::sleep(interval).await;
        }

        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::AegisEnvelope;

    #[test]
    fn test_frame_serialization() {
        let frame = CapturedFrame {
            seq: 42,
            width: 100,
            height: 100,
            rgba_data: vec![0xFFu8; 100 * 100 * 4],
            window_rects: vec![],
            timestamp: "2026-01-21T00:00:00Z".to_string(),
            aegis_envelope: AegisEnvelope {
                frame_seq: 42,
                sha256: "abc123".to_string(),
                timestamp: "2026-01-21T00:00:00Z".to_string(),
                prev_hash: None,
            },
        };

        let serialized = FrameStreamer::serialize_frame(&frame).unwrap();

        // Verify header
        let seq = u64::from_le_bytes(serialized[0..8].try_into().unwrap());
        let width = u32::from_le_bytes(serialized[8..12].try_into().unwrap());
        let height = u32::from_le_bytes(serialized[12..16].try_into().unwrap());

        assert_eq!(seq, 42);
        assert_eq!(width, 100);
        assert_eq!(height, 100);
    }

    #[test]
    fn test_activity_level_intervals() {
        assert_eq!(ActivityLevel::Active.frame_interval_ms(), 33);
        assert_eq!(ActivityLevel::Light.frame_interval_ms(), 66);
        assert_eq!(ActivityLevel::Idle.frame_interval_ms(), 200);
    }
}
```

**Step 2: Verify it compiles and tests pass**

Run: `cd crates && cargo test -p workcell-os`
Expected: All tests pass

**Step 3: Commit**

```bash
git add crates/workcell-os/src/frame_streamer.rs
git commit -m "feat(workcell-os): add frame streamer with adaptive rate and serialization"
```

---

### Task A6: Implement input receiver

**Files:**
- Create: `crates/workcell-os/src/input_receiver.rs`

**Step 1: Create input_receiver.rs**

```rust
// crates/workcell-os/src/input_receiver.rs
use crate::config::WorkcellOSConfig;
use crate::protocol::InputEvent;
use anyhow::Result;
use std::sync::Arc;
use tokio::io::AsyncReadExt;
use tokio::sync::mpsc;

/// Receives input events from Origin and forwards to renderer
pub struct InputReceiver {
    config: Arc<WorkcellOSConfig>,
    input_tx: mpsc::Sender<InputEvent>,
    activity_tx: mpsc::Sender<()>,
}

impl InputReceiver {
    pub fn new(
        config: Arc<WorkcellOSConfig>,
        input_tx: mpsc::Sender<InputEvent>,
        activity_tx: mpsc::Sender<()>,
    ) -> Self {
        Self {
            config,
            input_tx,
            activity_tx,
        }
    }

    /// Deserialize input event from wire format
    fn deserialize_input(data: &[u8]) -> Result<InputEvent> {
        // Wire format: length-prefixed JSON
        // [4 bytes: len (u32 LE)]
        // [len bytes: JSON]
        if data.len() < 4 {
            anyhow::bail!("Input data too short");
        }

        let len = u32::from_le_bytes(data[0..4].try_into()?) as usize;
        if data.len() < 4 + len {
            anyhow::bail!("Input data truncated");
        }

        let event: InputEvent = serde_json::from_slice(&data[4..4 + len])?;
        Ok(event)
    }

    /// Run the input receiving loop
    pub async fn run(self) -> Result<()> {
        tracing::info!("InputReceiver starting");

        // For now, this is a stub
        // In production, this would:
        // 1. Listen on vsock port 5011 (Linux) or Unix socket (macOS)
        // 2. Deserialize input events
        // 3. Forward to renderer via input_tx
        // 4. Signal activity via activity_tx

        // Keep running until shutdown
        loop {
            tokio::time::sleep(tokio::time::Duration::from_secs(1)).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::Modifiers;

    #[test]
    fn test_input_deserialization() {
        let event = InputEvent::KeyDown {
            key: "a".to_string(),
            code: "KeyA".to_string(),
            modifiers: Modifiers::default(),
            window_id: Some("win-1".to_string()),
        };

        let json = serde_json::to_vec(&event).unwrap();
        let mut data = Vec::new();
        data.extend_from_slice(&(json.len() as u32).to_le_bytes());
        data.extend_from_slice(&json);

        let deserialized = InputReceiver::deserialize_input(&data).unwrap();

        match deserialized {
            InputEvent::KeyDown { key, code, .. } => {
                assert_eq!(key, "a");
                assert_eq!(code, "KeyA");
            }
            _ => panic!("Wrong event type"),
        }
    }
}
```

**Step 2: Verify it compiles and tests pass**

Run: `cd crates && cargo test -p workcell-os`
Expected: All tests pass

**Step 3: Commit**

```bash
git add crates/workcell-os/src/input_receiver.rs
git commit -m "feat(workcell-os): add input receiver with deserialization"
```

---

### Task A7: Wire up main.rs with all components

**Files:**
- Modify: `crates/workcell-os/src/main.rs`

**Step 1: Update main.rs to initialize and run all components**

```rust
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
```

**Step 2: Verify it compiles**

Run: `cd crates && cargo build -p workcell-os`
Expected: Successful compilation

**Step 3: Commit**

```bash
git add crates/workcell-os/src/main.rs
git commit -m "feat(workcell-os): wire up all components in main entry point"
```

---

## Stream B: Tauri Backend Modules

### Task B1: Create workcell_os module structure

**Files:**
- Create: `apps/origin/client/desktop/src-tauri/src/workcell_os/mod.rs`
- Create: `apps/origin/client/desktop/src-tauri/src/workcell_os/protocol.rs`
- Create: `apps/origin/client/desktop/src-tauri/src/workcell_os/types.rs`
- Modify: `apps/origin/client/desktop/src-tauri/src/main.rs` (add module)

**Step 1: Create types.rs**

```rust
// apps/origin/client/desktop/src-tauri/src/workcell_os/types.rs
use serde::{Deserialize, Serialize};

/// Frame data sent to frontend (without raw pixels - those go via shared memory or base64)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FrameMetadata {
    pub seq: u64,
    pub width: u32,
    pub height: u32,
    pub window_rects: Vec<WindowRect>,
    pub timestamp: String,
    pub aegis_envelope: AegisEnvelope,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WindowRect {
    pub id: String,
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub z_index: u32,
    pub is_focused: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AegisEnvelope {
    pub frame_seq: u64,
    pub sha256: String,
    pub timestamp: String,
    pub prev_hash: Option<String>,
}

/// Input event to send to workcell
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum InputEvent {
    MouseMove { x: i32, y: i32, window_id: Option<String> },
    MouseDown { x: i32, y: i32, button: String, window_id: Option<String> },
    MouseUp { x: i32, y: i32, button: String, window_id: Option<String> },
    KeyDown { key: String, code: String, modifiers: Modifiers, window_id: Option<String> },
    KeyUp { key: String, code: String, modifiers: Modifiers, window_id: Option<String> },
    Scroll { x: i32, y: i32, delta_x: f64, delta_y: f64, window_id: Option<String> },
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Modifiers {
    pub shift: bool,
    pub ctrl: bool,
    pub alt: bool,
    pub meta: bool,
}

/// Chat message
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChatMessage {
    pub id: String,
    pub timestamp: String,
    pub direction: String,
    pub content: ChatContent,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum ChatContent {
    Text { text: String },
    Question { text: String, options: Option<Vec<String>> },
    Response { text: String, question_id: String },
    Thought { text: String, confidence: Option<f32> },
    Guidance { text: String },
}

/// Connection state for a workcell
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WorkcellConnectionState {
    pub workcell_id: String,
    pub connected: bool,
    pub frame_count: u64,
    pub last_frame_time: Option<String>,
}
```

**Step 2: Create protocol.rs**

```rust
// apps/origin/client/desktop/src-tauri/src/workcell_os/protocol.rs
use super::types::*;
use anyhow::Result;

/// Ports for vsock/Unix socket communication
pub const FRAME_PORT: u32 = 5010;
pub const INPUT_PORT: u32 = 5011;
pub const CHAT_PORT: u32 = 5012;

/// Deserialize a frame from wire format
pub fn deserialize_frame(data: &[u8]) -> Result<(FrameMetadata, Vec<u8>)> {
    // Wire format:
    // [8 bytes: seq (u64 LE)]
    // [4 bytes: width (u32 LE)]
    // [4 bytes: height (u32 LE)]
    // [4 bytes: envelope_len (u32 LE)]
    // [envelope_len bytes: JSON envelope]
    // [4 bytes: rects_len (u32 LE)]
    // [rects_len bytes: JSON window_rects]
    // [remaining: raw RGBA data]

    if data.len() < 20 {
        anyhow::bail!("Frame data too short");
    }

    let seq = u64::from_le_bytes(data[0..8].try_into()?);
    let width = u32::from_le_bytes(data[8..12].try_into()?);
    let height = u32::from_le_bytes(data[12..16].try_into()?);
    let envelope_len = u32::from_le_bytes(data[16..20].try_into()?) as usize;

    let envelope_end = 20 + envelope_len;
    if data.len() < envelope_end + 4 {
        anyhow::bail!("Frame data truncated at envelope");
    }

    let envelope: AegisEnvelope = serde_json::from_slice(&data[20..envelope_end])?;

    let rects_len = u32::from_le_bytes(data[envelope_end..envelope_end + 4].try_into()?) as usize;
    let rects_end = envelope_end + 4 + rects_len;

    if data.len() < rects_end {
        anyhow::bail!("Frame data truncated at rects");
    }

    let window_rects: Vec<WindowRect> = serde_json::from_slice(&data[envelope_end + 4..rects_end])?;

    let rgba_data = data[rects_end..].to_vec();

    let metadata = FrameMetadata {
        seq,
        width,
        height,
        window_rects,
        timestamp: envelope.timestamp.clone(),
        aegis_envelope: envelope,
    };

    Ok((metadata, rgba_data))
}

/// Serialize an input event for transmission
pub fn serialize_input(event: &InputEvent) -> Result<Vec<u8>> {
    let json = serde_json::to_vec(event)?;
    let mut data = Vec::with_capacity(4 + json.len());
    data.extend_from_slice(&(json.len() as u32).to_le_bytes());
    data.extend_from_slice(&json);
    Ok(data)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_input_serialization_roundtrip() {
        let event = InputEvent::KeyDown {
            key: "Enter".to_string(),
            code: "Enter".to_string(),
            modifiers: Modifiers { shift: true, ..Default::default() },
            window_id: Some("win-1".to_string()),
        };

        let serialized = serialize_input(&event).unwrap();
        assert!(serialized.len() > 4);

        // Verify length prefix
        let len = u32::from_le_bytes(serialized[0..4].try_into().unwrap()) as usize;
        assert_eq!(len, serialized.len() - 4);
    }
}
```

**Step 3: Create mod.rs**

```rust
// apps/origin/client/desktop/src-tauri/src/workcell_os/mod.rs
pub mod protocol;
pub mod types;

use std::collections::HashMap;
use std::sync::Arc;
use tokio::sync::RwLock;

pub use types::*;

/// Global state for workcell OS connections
pub struct WorkcellOSState {
    connections: RwLock<HashMap<String, WorkcellConnection>>,
}

struct WorkcellConnection {
    workcell_id: String,
    config_path: String,
    frame_count: u64,
    // In production: actual socket handles
}

impl WorkcellOSState {
    pub fn new() -> Self {
        Self {
            connections: RwLock::new(HashMap::new()),
        }
    }

    pub async fn connect(&self, workcell_id: &str, config_path: &str) -> anyhow::Result<()> {
        let mut connections = self.connections.write().await;

        if connections.contains_key(workcell_id) {
            return Ok(()); // Already connected
        }

        // TODO: Actually spawn workcell-os and connect
        let conn = WorkcellConnection {
            workcell_id: workcell_id.to_string(),
            config_path: config_path.to_string(),
            frame_count: 0,
        };

        connections.insert(workcell_id.to_string(), conn);
        tracing::info!(workcell_id, "Connected to workcell OS");

        Ok(())
    }

    pub async fn disconnect(&self, workcell_id: &str) -> anyhow::Result<()> {
        let mut connections = self.connections.write().await;
        connections.remove(workcell_id);
        tracing::info!(workcell_id, "Disconnected from workcell OS");
        Ok(())
    }

    pub async fn get_state(&self, workcell_id: &str) -> Option<WorkcellConnectionState> {
        let connections = self.connections.read().await;
        connections.get(workcell_id).map(|conn| WorkcellConnectionState {
            workcell_id: conn.workcell_id.clone(),
            connected: true,
            frame_count: conn.frame_count,
            last_frame_time: None,
        })
    }

    pub async fn send_input(&self, workcell_id: &str, event: InputEvent) -> anyhow::Result<()> {
        let connections = self.connections.read().await;
        if !connections.contains_key(workcell_id) {
            anyhow::bail!("Not connected to workcell {}", workcell_id);
        }

        // TODO: Actually send via socket
        tracing::debug!(workcell_id, ?event, "Would send input event");
        Ok(())
    }

    pub async fn send_chat(&self, workcell_id: &str, message: ChatMessage) -> anyhow::Result<()> {
        let connections = self.connections.read().await;
        if !connections.contains_key(workcell_id) {
            anyhow::bail!("Not connected to workcell {}", workcell_id);
        }

        // TODO: Actually send via socket
        tracing::debug!(workcell_id, ?message, "Would send chat message");
        Ok(())
    }
}

impl Default for WorkcellOSState {
    fn default() -> Self {
        Self::new()
    }
}
```

**Step 4: Add module to main.rs**

Add to imports in `apps/origin/client/desktop/src-tauri/src/main.rs`:
```rust
mod workcell_os;
```

And add state to Tauri builder:
```rust
.manage(workcell_os::WorkcellOSState::new())
```

**Step 5: Verify it compiles**

Run: `cd apps/origin/client/desktop && bun run tauri build --debug` (or just check with cargo)
Expected: Successful compilation

**Step 6: Commit**

```bash
git add apps/origin/client/desktop/src-tauri/src/workcell_os/
git add apps/origin/client/desktop/src-tauri/src/main.rs
git commit -m "feat(origin): add workcell_os Tauri backend module with types and state"
```

---

### Task B2: Add Tauri commands

**Files:**
- Create: `apps/origin/client/desktop/src-tauri/src/workcell_os/commands.rs`
- Modify: `apps/origin/client/desktop/src-tauri/src/workcell_os/mod.rs`
- Modify: `apps/origin/client/desktop/src-tauri/src/main.rs`

**Step 1: Create commands.rs**

```rust
// apps/origin/client/desktop/src-tauri/src/workcell_os/commands.rs
use super::{ChatMessage, InputEvent, WorkcellConnectionState, WorkcellOSState};
use tauri::State;

#[tauri::command]
pub async fn connect_workcell_os(
    workcell_id: String,
    config_path: String,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String> {
    state
        .connect(&workcell_id, &config_path)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn disconnect_workcell_os(
    workcell_id: String,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String> {
    state
        .disconnect(&workcell_id)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn get_workcell_os_state(
    workcell_id: String,
    state: State<'_, WorkcellOSState>,
) -> Result<Option<WorkcellConnectionState>, String> {
    Ok(state.get_state(&workcell_id).await)
}

#[tauri::command]
pub async fn send_workcell_input(
    workcell_id: String,
    event: InputEvent,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String> {
    state
        .send_input(&workcell_id, event)
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn send_workcell_chat(
    workcell_id: String,
    message: ChatMessage,
    state: State<'_, WorkcellOSState>,
) -> Result<(), String> {
    state
        .send_chat(&workcell_id, message)
        .await
        .map_err(|e| e.to_string())
}
```

**Step 2: Export commands in mod.rs**

Add to `apps/origin/client/desktop/src-tauri/src/workcell_os/mod.rs`:
```rust
pub mod commands;

pub use commands::*;
```

**Step 3: Register commands in main.rs**

Add to the `.invoke_handler(tauri::generate_handler![...])` in main.rs:
```rust
workcell_os::connect_workcell_os,
workcell_os::disconnect_workcell_os,
workcell_os::get_workcell_os_state,
workcell_os::send_workcell_input,
workcell_os::send_workcell_chat,
```

**Step 4: Verify it compiles**

Run: `cd apps/origin/client/desktop/src-tauri && cargo build`
Expected: Successful compilation

**Step 5: Commit**

```bash
git add apps/origin/client/desktop/src-tauri/src/workcell_os/
git add apps/origin/client/desktop/src-tauri/src/main.rs
git commit -m "feat(origin): add Tauri commands for workcell OS connection and input"
```

---

## Stream C: Origin React Components

### Task C1: Create WorkcellOSView component structure

**Files:**
- Create: `apps/origin/client/desktop/src/features/workcell-os/index.ts`
- Create: `apps/origin/client/desktop/src/features/workcell-os/types.ts`
- Create: `apps/origin/client/desktop/src/features/workcell-os/WorkcellOSView.tsx`
- Create: `apps/origin/client/desktop/src/features/workcell-os/WorkcellOSView.css`

**Step 1: Create types.ts**

```typescript
// apps/origin/client/desktop/src/features/workcell-os/types.ts

export interface FrameMetadata {
  seq: number;
  width: number;
  height: number;
  windowRects: WindowRect[];
  timestamp: string;
  aegisEnvelope: AegisEnvelope;
}

export interface WindowRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  isFocused: boolean;
}

export interface AegisEnvelope {
  frameSeq: number;
  sha256: string;
  timestamp: string;
  prevHash: string | null;
}

export interface InputEvent {
  type: 'MouseMove' | 'MouseDown' | 'MouseUp' | 'KeyDown' | 'KeyUp' | 'Scroll';
  x?: number;
  y?: number;
  button?: string;
  key?: string;
  code?: string;
  modifiers?: Modifiers;
  deltaX?: number;
  deltaY?: number;
  windowId?: string | null;
}

export interface Modifiers {
  shift: boolean;
  ctrl: boolean;
  alt: boolean;
  meta: boolean;
}

export interface ChatMessage {
  id: string;
  timestamp: string;
  direction: 'toAgent' | 'fromAgent';
  content: ChatContent;
}

export type ChatContent =
  | { type: 'Text'; text: string }
  | { type: 'Question'; text: string; options?: string[] }
  | { type: 'Response'; text: string; questionId: string }
  | { type: 'Thought'; text: string; confidence?: number }
  | { type: 'Guidance'; text: string };

export interface WorkcellConnectionState {
  workcellId: string;
  connected: boolean;
  frameCount: number;
  lastFrameTime: string | null;
}

export type WorkcellOSState = 'disconnected' | 'connecting' | 'connected' | 'error';
```

**Step 2: Create WorkcellOSView.css**

```css
/* apps/origin/client/desktop/src/features/workcell-os/WorkcellOSView.css */

.workcell-os-view {
  position: relative;
  width: 100%;
  height: 100%;
  background: var(--bb-color-desktop-bg, #0a0a0a);
  overflow: hidden;
}

.workcell-os-view__canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  image-rendering: pixelated;
}

.workcell-os-view__overlay {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.workcell-os-view__overlay--interactive {
  pointer-events: auto;
}

.workcell-os-view__loading {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  background: var(--bb-color-desktop-bg, #0a0a0a);
  color: var(--bb-color-text-secondary, #888);
}

.workcell-os-view__loading-spinner {
  width: 48px;
  height: 48px;
  border: 3px solid var(--bb-color-accent, #d4a84b);
  border-top-color: transparent;
  border-radius: 50%;
  animation: workcell-os-spin 1s linear infinite;
}

@keyframes workcell-os-spin {
  to {
    transform: rotate(360deg);
  }
}

.workcell-os-view__error {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1rem;
  background: var(--bb-color-desktop-bg, #0a0a0a);
  color: var(--bb-color-destructive, #ef4444);
}

.workcell-os-view__error-message {
  max-width: 400px;
  text-align: center;
}

.workcell-os-view__reconnect-btn {
  padding: 0.5rem 1rem;
  background: var(--bb-color-accent, #d4a84b);
  color: var(--bb-color-window-bg, #111);
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-family: var(--bb-font-body, 'Rajdhani', sans-serif);
}

.workcell-os-view__reconnect-btn:hover {
  opacity: 0.9;
}

/* Debug overlay */
.workcell-os-view__debug {
  position: absolute;
  top: 8px;
  right: 8px;
  padding: 8px 12px;
  background: rgba(0, 0, 0, 0.8);
  border: 1px solid var(--bb-color-accent, #d4a84b);
  border-radius: 4px;
  font-family: var(--bb-font-mono, 'JetBrains Mono', monospace);
  font-size: 11px;
  color: var(--bb-color-text-secondary, #888);
}

.workcell-os-view__debug-item {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
}

.workcell-os-view__debug-label {
  color: var(--bb-color-text-tertiary, #666);
}

.workcell-os-view__debug-value {
  color: var(--bb-color-accent, #d4a84b);
}
```

**Step 3: Create WorkcellOSView.tsx**

```tsx
// apps/origin/client/desktop/src/features/workcell-os/WorkcellOSView.tsx
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { invoke } from '@tauri-apps/api/tauri';
import type { InputEvent, WorkcellOSState, FrameMetadata } from './types';
import './WorkcellOSView.css';

interface WorkcellOSViewProps {
  workcellId: string;
  configPath: string;
  showDebug?: boolean;
}

export function WorkcellOSView({
  workcellId,
  configPath,
  showDebug = false
}: WorkcellOSViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<WorkcellOSState>('disconnected');
  const [error, setError] = useState<string | null>(null);
  const [frameCount, setFrameCount] = useState(0);
  const [fps, setFps] = useState(0);
  const lastFrameTimeRef = useRef<number>(Date.now());
  const frameCountRef = useRef(0);

  // Connect to workcell OS
  const connect = useCallback(async () => {
    setState('connecting');
    setError(null);

    try {
      await invoke('connect_workcell_os', { workcellId, configPath });
      setState('connected');
    } catch (err) {
      setState('error');
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [workcellId, configPath]);

  // Disconnect from workcell OS
  const disconnect = useCallback(async () => {
    try {
      await invoke('disconnect_workcell_os', { workcellId });
    } catch (err) {
      console.error('Failed to disconnect:', err);
    }
    setState('disconnected');
  }, [workcellId]);

  // Send input event to workcell
  const sendInput = useCallback(async (event: InputEvent) => {
    if (state !== 'connected') return;

    try {
      await invoke('send_workcell_input', { workcellId, event });
    } catch (err) {
      console.error('Failed to send input:', err);
    }
  }, [workcellId, state]);

  // Handle mouse events
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    sendInput({
      type: 'MouseMove',
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
    });
  }, [sendInput]);

  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    sendInput({
      type: 'MouseDown',
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
      button: e.button === 0 ? 'left' : e.button === 2 ? 'right' : 'middle',
    });
  }, [sendInput]);

  const handleMouseUp = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    sendInput({
      type: 'MouseUp',
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
      button: e.button === 0 ? 'left' : e.button === 2 ? 'right' : 'middle',
    });
  }, [sendInput]);

  // Handle keyboard events
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLCanvasElement>) => {
    sendInput({
      type: 'KeyDown',
      key: e.key,
      code: e.code,
      modifiers: {
        shift: e.shiftKey,
        ctrl: e.ctrlKey,
        alt: e.altKey,
        meta: e.metaKey,
      },
    });
  }, [sendInput]);

  const handleKeyUp = useCallback((e: React.KeyboardEvent<HTMLCanvasElement>) => {
    sendInput({
      type: 'KeyUp',
      key: e.key,
      code: e.code,
      modifiers: {
        shift: e.shiftKey,
        ctrl: e.ctrlKey,
        alt: e.altKey,
        meta: e.metaKey,
      },
    });
  }, [sendInput]);

  // Handle scroll events
  const handleWheel = useCallback((e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    sendInput({
      type: 'Scroll',
      x: Math.round(e.clientX - rect.left),
      y: Math.round(e.clientY - rect.top),
      deltaX: e.deltaX,
      deltaY: e.deltaY,
    });
  }, [sendInput]);

  // Connect on mount
  useEffect(() => {
    connect();
    return () => {
      disconnect();
    };
  }, [connect, disconnect]);

  // FPS counter
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      const elapsed = (now - lastFrameTimeRef.current) / 1000;
      setFps(Math.round(frameCountRef.current / elapsed));
      frameCountRef.current = 0;
      lastFrameTimeRef.current = now;
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  // Render loading state
  if (state === 'connecting') {
    return (
      <div className="workcell-os-view">
        <div className="workcell-os-view__loading">
          <div className="workcell-os-view__loading-spinner" />
          <span>Connecting to workcell...</span>
        </div>
      </div>
    );
  }

  // Render error state
  if (state === 'error') {
    return (
      <div className="workcell-os-view">
        <div className="workcell-os-view__error">
          <span className="workcell-os-view__error-message">
            {error || 'Failed to connect to workcell'}
          </span>
          <button
            type="button"
            className="workcell-os-view__reconnect-btn"
            onClick={connect}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="workcell-os-view">
      <canvas
        ref={canvasRef}
        className="workcell-os-view__canvas"
        tabIndex={0}
        onMouseMove={handleMouseMove}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onWheel={handleWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {showDebug && (
        <div className="workcell-os-view__debug">
          <div className="workcell-os-view__debug-item">
            <span className="workcell-os-view__debug-label">State:</span>
            <span className="workcell-os-view__debug-value">{state}</span>
          </div>
          <div className="workcell-os-view__debug-item">
            <span className="workcell-os-view__debug-label">Frames:</span>
            <span className="workcell-os-view__debug-value">{frameCount}</span>
          </div>
          <div className="workcell-os-view__debug-item">
            <span className="workcell-os-view__debug-label">FPS:</span>
            <span className="workcell-os-view__debug-value">{fps}</span>
          </div>
        </div>
      )}
    </div>
  );
}
```

**Step 4: Create index.ts**

```typescript
// apps/origin/client/desktop/src/features/workcell-os/index.ts
export { WorkcellOSView } from './WorkcellOSView';
export type * from './types';
```

**Step 5: Commit**

```bash
git add apps/origin/client/desktop/src/features/workcell-os/
git commit -m "feat(origin): add WorkcellOSView React component with input handling"
```

---

## Stream D: bb-ui React App (Inside wry)

### Task D1: Create React app scaffold

**Files:**
- Create: `crates/workcell-os/ui/package.json`
- Create: `crates/workcell-os/ui/vite.config.ts`
- Create: `crates/workcell-os/ui/tsconfig.json`
- Create: `crates/workcell-os/ui/index.html`
- Create: `crates/workcell-os/ui/src/main.tsx`
- Create: `crates/workcell-os/ui/src/App.tsx`

**Step 1: Create package.json**

```json
{
  "name": "workcell-os-ui",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "@backbay/bb-ui": "workspace:*",
    "react": "^18.2.0",
    "react-dom": "^18.2.0"
  },
  "devDependencies": {
    "@types/react": "^18.2.0",
    "@types/react-dom": "^18.2.0",
    "@vitejs/plugin-react": "^4.2.0",
    "typescript": "^5.3.0",
    "vite": "^5.0.0"
  }
}
```

**Step 2: Create vite.config.ts**

```typescript
// crates/workcell-os/ui/vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: resolve(__dirname, 'index.html'),
    },
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
});
```

**Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "useDefineForClassFields": true,
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["src"],
  "references": [{ "path": "./tsconfig.node.json" }]
}
```

**Step 4: Create index.html**

```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Workcell OS</title>
    <style>
      * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
      }
      html, body, #root {
        width: 100%;
        height: 100%;
        overflow: hidden;
        background: #0a0a0a;
      }
    </style>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

**Step 5: Create main.tsx**

```tsx
// crates/workcell-os/ui/src/main.tsx
import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
```

**Step 6: Create App.tsx (stub)**

```tsx
// crates/workcell-os/ui/src/App.tsx
import React from 'react';

export function App() {
  return (
    <div style={{
      width: '100%',
      height: '100%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: '#0a0a0a',
      color: '#d4a84b',
      fontFamily: 'Cinzel, serif',
      fontSize: '24px',
    }}>
      Workcell OS
    </div>
  );
}
```

**Step 7: Commit**

```bash
git add crates/workcell-os/ui/
git commit -m "feat(workcell-os): add React app scaffold for bb-ui desktop"
```

---

## Checkpoint: Phase 1 Complete

After completing all tasks in Streams A, B, C, D:

**Verify:**
1. `cd crates && cargo build -p workcell-os` - compiles
2. `cd apps/origin/client/desktop/src-tauri && cargo build` - compiles
3. `cd crates/workcell-os/ui && bun install && bun run build` - builds

**What's built:**
- workcell-os crate with frame capture, streaming, input handling (stubs)
- Tauri backend with connection management and commands
- React WorkcellOSView component
- bb-ui React app scaffold

**Next phases** (not detailed here):
- Phase 2: Real wry rendering + actual socket connections
- Phase 3: Implement all 10 apps in bb-ui
- Phase 4: MCP tool + telemetry bridge
- Phase 5: Aegis security integration
- Phase 6: Polish and optimization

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
    /// Base64-encoded Ed25519 signature of "frame_seq:sha256:timestamp"
    pub signature: String,
    /// Base64-encoded Ed25519 public key for verification
    pub public_key: String,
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

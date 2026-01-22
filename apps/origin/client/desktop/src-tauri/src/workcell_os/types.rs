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

/// Aegis envelope for frame verification
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AegisEnvelope {
    pub frame_seq: u64,
    pub sha256: String,
    pub timestamp: String,
    pub prev_hash: Option<String>,
    /// Base64-encoded Ed25519 signature
    pub signature: String,
    /// Base64-encoded Ed25519 public key
    pub public_key: String,
}

/// Guard violation event from workcell
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GuardViolation {
    pub id: String,
    pub guard_name: String,
    pub severity: String, // "warning", "block", "critical"
    pub action: String,
    pub resource: String,
    pub message: String,
    pub timestamp: String,
}

/// Permission request for user escalation
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionRequest {
    pub id: String,
    pub guard_name: String,
    pub action: String,
    pub resource: String,
    pub severity: String,
    pub message: String,
    pub timestamp: String,
}

/// Permission response from user
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PermissionResponse {
    pub request_id: String,
    pub decision: String, // "grant_once", "grant_session", "deny_once", "deny_session"
    pub timestamp: String,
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

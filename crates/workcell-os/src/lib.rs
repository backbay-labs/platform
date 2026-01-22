// crates/workcell-os/src/lib.rs
//! workcell-os: Remote desktop UI for Cyntra workcells
//!
//! This crate provides a wry-based WebView renderer that:
//! - Loads the bb-ui React app for desktop OS UI
//! - Captures frames for streaming to the Origin app
//! - Injects input events from the Origin app
//! - Emits Aegis envelopes for security auditing
//! - Handles bidirectional chat between agent and user

pub mod aegis_emitter;
pub mod chat_handler;
pub mod config;
pub mod frame_streamer;
pub mod guard;
pub mod input_receiver;
pub mod protocol;
pub mod renderer;
pub mod socket;
pub mod telemetry_bridge;

// Re-export main types for convenience
pub use config::WorkcellOSConfig;
pub use protocol::{
    ActivityLevel,
    AegisEnvelope,
    CapturedFrame,
    ChatContent,
    ChatDirection,
    ChatMessage,
    InputEvent,
    Modifiers,
    MouseButton,
    WindowRect,
    WindowUpdate,
};
pub use renderer::{AppEvent, Renderer, RendererCommand};
pub use telemetry_bridge::{
    TelemetryBridge,
    TelemetryBridgeConfig,
    TelemetryEvent,
    TelemetryWatchHandle,
    WorkcellEvent,
};
pub use chat_handler::{
    AgentMessage,
    ChatEvent,
    ChatHandler,
    UserMessage,
    create_guidance,
    create_response,
    deserialize_agent_message,
    serialize_user_message,
};

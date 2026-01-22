// crates/workcell-os/src/lib.rs
//! workcell-os: Remote desktop UI for Cyntra workcells
//!
//! This crate provides a wry-based WebView renderer that:
//! - Loads the bb-ui React app for desktop OS UI
//! - Captures frames for streaming to the Origin app
//! - Injects input events from the Origin app
//! - Emits Aegis envelopes for security auditing

pub mod config;
pub mod protocol;
pub mod renderer;
pub mod frame_streamer;
pub mod input_receiver;
pub mod aegis_emitter;
pub mod socket;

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

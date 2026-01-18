//! Aegis Shell Library
//!
//! Provides secure execution environments for AI agents with:
//!
//! - **Runners**: Execute agents in various isolation modes (rWasm, MicroVM, Local)
//! - **IRM**: Inline Reference Monitors for policy enforcement during execution
//! - **Adapters**: Integration with different AI agent toolchains
//! - **Config**: Policy and configuration management
//!
//! # Architecture
//!
//! ```text
//! ┌─────────────────────────────────────────────────────────────┐
//! │  aegis-shell CLI                                            │
//! └──────────────────────────┬──────────────────────────────────┘
//!                            │
//!                            ▼
//! ┌─────────────────────────────────────────────────────────────┐
//! │  Runner (WasmRunner | MicroVmRunner | LocalRunner)          │
//! │  - Manages execution lifecycle                              │
//! │  - Generates receipts                                       │
//! └──────────────────────────┬──────────────────────────────────┘
//!                            │
//!                            ▼
//! ┌─────────────────────────────────────────────────────────────┐
//! │  IRM (Inline Reference Monitor)                             │
//! │  - Intercepts host calls                                    │
//! │  - Enforces policy                                          │
//! │  - Emits telemetry                                          │
//! └──────────────────────────┬──────────────────────────────────┘
//!                            │
//!                            ▼
//! ┌─────────────────────────────────────────────────────────────┐
//! │  Adapter (ClaudeAdapter | CodexAdapter | ...)               │
//! │  - Agent-specific integration                               │
//! │  - I/O handling                                             │
//! └─────────────────────────────────────────────────────────────┘
//! ```

pub mod adapter;
pub mod config;
pub mod error;
pub mod irm;
pub mod proxy;
pub mod report;
pub mod runner;
pub mod workspace;

pub use error::{Result, ShellError};

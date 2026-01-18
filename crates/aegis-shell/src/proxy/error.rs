//! Error types for the proxy module

use std::net::SocketAddr;

use thiserror::Error;

/// Result type for proxy operations
pub type Result<T> = std::result::Result<T, ProxyError>;

/// Errors that can occur in proxy operations
#[derive(Error, Debug)]
pub enum ProxyError {
    /// Failed to bind to an address
    #[error("Failed to bind to {addr}: {source}")]
    BindFailed {
        addr: SocketAddr,
        #[source]
        source: std::io::Error,
    },

    /// Daemon is not available
    #[error("Daemon unavailable at {url}: {reason}")]
    DaemonUnavailable { url: String, reason: String },

    /// Daemon is required but not running
    #[error("Aegis daemon is required for this operation but is not running")]
    DaemonRequired,

    /// Invalid configuration
    #[error("Invalid proxy configuration: {0}")]
    InvalidConfig(String),

    /// Proxy is unhealthy
    #[error("Proxy unhealthy: {reason}")]
    Unhealthy {
        reason: String,
        #[source]
        source: Option<Box<dyn std::error::Error + Send + Sync>>,
    },

    /// Failed to register a run with the proxy
    #[error("Failed to register run: {0}")]
    RegistrationFailed(String),

    /// Operation requires elevated privileges
    #[error("Operation requires elevated privileges: {0}")]
    PrivilegesRequired(String),

    /// Platform not supported
    #[error("Platform not supported: {0}")]
    UnsupportedPlatform(String),

    /// IO error
    #[error(transparent)]
    Io(#[from] std::io::Error),

    /// HTTP error
    #[error(transparent)]
    Http(#[from] reqwest::Error),

    /// JSON serialization/deserialization error
    #[error(transparent)]
    Json(#[from] serde_json::Error),
}

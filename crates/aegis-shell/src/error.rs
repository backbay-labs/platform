//! Error types for Aegis Shell

use std::path::PathBuf;

use thiserror::Error;

/// Result type for Aegis Shell operations
pub type Result<T> = std::result::Result<T, ShellError>;

/// Errors that can occur in Aegis Shell
#[derive(Error, Debug)]
pub enum ShellError {
    /// Configuration error
    #[error("Configuration error: {0}")]
    Config(String),

    /// Policy error
    #[error("Policy error: {0}")]
    Policy(String),

    /// Policy file not found
    #[error("Policy file not found: {0}")]
    PolicyNotFound(PathBuf),

    /// Invalid policy file
    #[error("Invalid policy file: {0}")]
    InvalidPolicy(String),

    /// Runner error
    #[error("Runner error: {0}")]
    Runner(String),

    /// Execution failed
    #[error("Execution failed: {0}")]
    Execution(String),

    /// Agent not found
    #[error("Agent not found: {0}")]
    AgentNotFound(String),

    /// Agent adapter error
    #[error("Adapter error: {0}")]
    Adapter(String),

    /// IRM (Inline Reference Monitor) error
    #[error("IRM error: {0}")]
    Irm(String),

    /// Policy violation
    #[error("Policy violation: {guard} - {reason}")]
    Violation {
        guard: String,
        reason: String,
        severity: ViolationSeverity,
    },

    /// Invalid arguments
    #[error("Invalid arguments: {0}")]
    InvalidArgs(String),

    /// IO error
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    /// Serialization error
    #[error("Serialization error: {0}")]
    Serialization(#[from] serde_json::Error),

    /// YAML error
    #[error("YAML error: {0}")]
    Yaml(#[from] serde_yaml::Error),

    /// Receipt error
    #[error("Receipt error: {0}")]
    Receipt(String),

    /// Ledger error
    #[error("Ledger error: {0}")]
    Ledger(String),

    /// MicroVM error
    #[error("MicroVM error: {0}")]
    MicroVm(String),

    /// Wasm compilation error
    #[error("Wasm compilation error: {0}")]
    WasmCompilation(String),

    /// Timeout
    #[error("Execution timeout after {0} seconds")]
    Timeout(u64),

    /// Not implemented
    #[error("Not implemented: {0}")]
    NotImplemented(String),

    /// Internal error
    #[error("Internal error: {0}")]
    Internal(String),

    /// Policy violation (simple version)
    #[error("Policy violation: {0}")]
    PolicyViolation(String),
}

/// Severity of a policy violation
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ViolationSeverity {
    /// Low severity - warning only
    Low,
    /// Medium severity - may block operation
    Medium,
    /// High severity - blocks operation
    High,
    /// Critical severity - terminates execution
    Critical,
}

impl std::fmt::Display for ViolationSeverity {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            ViolationSeverity::Low => write!(f, "low"),
            ViolationSeverity::Medium => write!(f, "medium"),
            ViolationSeverity::High => write!(f, "high"),
            ViolationSeverity::Critical => write!(f, "critical"),
        }
    }
}

impl From<aegis_daemon::error::Severity> for ViolationSeverity {
    fn from(severity: aegis_daemon::error::Severity) -> Self {
        match severity {
            aegis_daemon::error::Severity::Low => ViolationSeverity::Low,
            aegis_daemon::error::Severity::Medium => ViolationSeverity::Medium,
            aegis_daemon::error::Severity::High => ViolationSeverity::High,
            aegis_daemon::error::Severity::Critical => ViolationSeverity::Critical,
        }
    }
}

impl From<aegis_daemon::error::AegisError> for ShellError {
    fn from(err: aegis_daemon::error::AegisError) -> Self {
        match err {
            aegis_daemon::error::AegisError::Policy(msg) => ShellError::Policy(msg),
            aegis_daemon::error::AegisError::MicroVm(msg) => ShellError::MicroVm(msg),
            aegis_daemon::error::AegisError::Ledger(e) => ShellError::Ledger(e.to_string()),
            aegis_daemon::error::AegisError::Io(e) => ShellError::Io(e),
            other => ShellError::Runner(other.to_string()),
        }
    }
}

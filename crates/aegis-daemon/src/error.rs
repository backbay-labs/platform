//! Error types for the Aegis daemon

use thiserror::Error;

#[derive(Error, Debug)]
pub enum AegisError {
    #[error("Configuration error: {0}")]
    Config(String),

    #[error("Policy violation: {guard} - {reason}")]
    PolicyViolation {
        guard: String,
        reason: String,
        severity: Severity,
    },

    #[error("Ledger error: {0}")]
    Ledger(#[from] rusqlite::Error),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),

    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("Server error: {0}")]
    Server(String),

    #[error("Attestation error: {0}")]
    Attestation(String),

    #[error("MicroVM error: {0}")]
    MicroVm(String),

    #[error("Policy error: {0}")]
    Policy(String),

    #[error("Run not found: {0}")]
    RunNotFound(String),

    #[error("Invalid run state: {0}")]
    InvalidRunState(String),

    #[error("Replication error: {0}")]
    Replication(String),
}

/// Severity level for policy violations
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Low,
    Medium,
    High,
    Critical,
}

impl std::fmt::Display for Severity {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Severity::Low => write!(f, "low"),
            Severity::Medium => write!(f, "medium"),
            Severity::High => write!(f, "high"),
            Severity::Critical => write!(f, "critical"),
        }
    }
}

pub type Result<T> = std::result::Result<T, AegisError>;

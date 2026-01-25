//! Error types for Lark.

use thiserror::Error;

/// Result type for Lark operations.
pub type Result<T> = std::result::Result<T, LarkError>;

/// Errors that can occur in Lark.
#[derive(Error, Debug, Clone, PartialEq)]
pub enum LarkError {
    /// Lexer error - invalid token.
    #[error("lexer error at position {position}: {message}")]
    Lexer { position: usize, message: String },

    /// Parser error - unexpected token or structure.
    #[error("parse error: {0}")]
    Parse(String),

    /// Type error - incompatible types in operation.
    #[error("type error: {0}")]
    Type(String),

    /// Length error - mismatched array lengths.
    #[error("length error: {0}")]
    Length(String),

    /// Rank error - incompatible array ranks.
    #[error("rank error: {0}")]
    Rank(String),

    /// Domain error - value out of valid domain.
    #[error("domain error: {0}")]
    Domain(String),

    /// Undefined variable or function.
    #[error("undefined: {0}")]
    Undefined(String),

    /// Feature not yet implemented.
    #[error("not implemented: {0}")]
    NotImplemented(String),
}

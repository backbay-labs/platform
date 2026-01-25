//! Error types for Lark with span-aware error reporting.

use ariadne::{Color, Label, Report, ReportKind, Source};
use std::ops::Range;
use thiserror::Error;

/// A span in the source code (byte range).
pub type Span = Range<usize>;

/// Result type for Lark operations.
pub type Result<T> = std::result::Result<T, LarkError>;

/// Errors that can occur in Lark.
#[derive(Error, Debug, Clone, PartialEq)]
pub enum LarkError {
    /// Lexer error - invalid token.
    #[error("lexer error at position {position}: {message}")]
    Lexer { position: usize, message: String },

    /// Parser error - unexpected token or structure.
    #[error("parse error: {message}")]
    Parse { span: Option<Span>, message: String },

    /// Type error - incompatible types in operation.
    #[error("type error: {message}")]
    Type { span: Option<Span>, message: String },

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

    /// Compile error - IR compilation failure.
    #[error("compile error: {0}")]
    Compile(String),
}

impl LarkError {
    /// Create a parse error (convenience constructor).
    pub fn parse(message: impl Into<String>) -> Self {
        LarkError::Parse {
            span: None,
            message: message.into(),
        }
    }

    /// Create a parse error with span.
    pub fn parse_at(span: Span, message: impl Into<String>) -> Self {
        LarkError::Parse {
            span: Some(span),
            message: message.into(),
        }
    }

    /// Create a type error (convenience constructor).
    pub fn type_error(message: impl Into<String>) -> Self {
        LarkError::Type {
            span: None,
            message: message.into(),
        }
    }

    /// Create a type error with span.
    pub fn type_error_at(span: Span, message: impl Into<String>) -> Self {
        LarkError::Type {
            span: Some(span),
            message: message.into(),
        }
    }

    /// Get the span of this error, if any.
    pub fn span(&self) -> Option<&Span> {
        match self {
            LarkError::Lexer { .. } => None, // Lexer errors use position field directly
            LarkError::Parse { span, .. } => span.as_ref(),
            LarkError::Type { span, .. } => span.as_ref(),
            _ => None,
        }
    }

    /// Print a pretty error report to stderr using ariadne.
    pub fn report(&self, source: &str, filename: &str) {
        let (kind, message, span) = match self {
            LarkError::Lexer { position, message } => {
                let span = *position..*position + 1;
                (ReportKind::Error, format!("lexer error: {}", message), Some(span))
            }
            LarkError::Parse { span, message } => {
                (ReportKind::Error, format!("parse error: {}", message), span.clone())
            }
            LarkError::Type { span, message } => {
                (ReportKind::Error, format!("type error: {}", message), span.clone())
            }
            LarkError::Length(msg) => (ReportKind::Error, format!("length error: {}", msg), None),
            LarkError::Rank(msg) => (ReportKind::Error, format!("rank error: {}", msg), None),
            LarkError::Domain(msg) => (ReportKind::Error, format!("domain error: {}", msg), None),
            LarkError::Undefined(name) => {
                (ReportKind::Error, format!("undefined: {}", name), None)
            }
            LarkError::NotImplemented(msg) => {
                (ReportKind::Error, format!("not implemented: {}", msg), None)
            }
            LarkError::Compile(msg) => {
                (ReportKind::Error, format!("compile error: {}", msg), None)
            }
        };

        // Build the report
        let mut builder = Report::build(kind, filename, span.as_ref().map(|s| s.start).unwrap_or(0));

        if let Some(span) = span {
            builder = builder
                .with_message(&message)
                .with_label(
                    Label::new((filename, span.clone()))
                        .with_message(&message)
                        .with_color(Color::Red),
                );
        } else {
            builder = builder.with_message(&message);
        }

        // Print to stderr
        builder
            .finish()
            .eprint((filename, Source::from(source)))
            .unwrap_or_else(|_| eprintln!("error: {}", self));
    }

    /// Format the error as a string with source context.
    pub fn format(&self, source: &str, filename: &str) -> String {
        let mut buf = Vec::new();

        let (kind, message, span) = match self {
            LarkError::Lexer { position, message } => {
                let span = *position..*position + 1;
                (ReportKind::Error, format!("lexer error: {}", message), Some(span))
            }
            LarkError::Parse { span, message } => {
                (ReportKind::Error, format!("parse error: {}", message), span.clone())
            }
            LarkError::Type { span, message } => {
                (ReportKind::Error, format!("type error: {}", message), span.clone())
            }
            LarkError::Length(msg) => (ReportKind::Error, format!("length error: {}", msg), None),
            LarkError::Rank(msg) => (ReportKind::Error, format!("rank error: {}", msg), None),
            LarkError::Domain(msg) => (ReportKind::Error, format!("domain error: {}", msg), None),
            LarkError::Undefined(name) => {
                (ReportKind::Error, format!("undefined: {}", name), None)
            }
            LarkError::NotImplemented(msg) => {
                (ReportKind::Error, format!("not implemented: {}", msg), None)
            }
            LarkError::Compile(msg) => {
                (ReportKind::Error, format!("compile error: {}", msg), None)
            }
        };

        let mut builder = Report::build(kind, filename, span.as_ref().map(|s| s.start).unwrap_or(0));

        if let Some(span) = span {
            builder = builder
                .with_message(&message)
                .with_label(
                    Label::new((filename, span.clone()))
                        .with_message(&message)
                        .with_color(Color::Red),
                );
        } else {
            builder = builder.with_message(&message);
        }

        builder
            .finish()
            .write((filename, Source::from(source)), &mut buf)
            .unwrap_or_else(|_| ());

        String::from_utf8(buf).unwrap_or_else(|_| format!("error: {}", self))
    }
}

// Backward compatibility: allow creating LarkError::Parse from a string
impl From<String> for LarkError {
    fn from(s: String) -> Self {
        // Try to determine which error type based on content
        if s.starts_with("parse") || s.starts_with("expected") || s.starts_with("unexpected") {
            LarkError::parse(s)
        } else {
            LarkError::NotImplemented(s)
        }
    }
}

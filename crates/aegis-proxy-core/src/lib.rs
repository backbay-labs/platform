//! Aegis Proxy Core
//!
//! Shared utilities for network proxy implementations:
//! - DNS query parsing and NXDOMAIN response generation
//! - TLS SNI extraction from ClientHello
//! - Domain and IP pattern matching for policy enforcement
//! - Shared logging types for connection tracking

pub mod dns;
pub mod log;
pub mod policy;
pub mod sni;

pub use dns::{build_nxdomain_response, parse_dns_query};
pub use log::{Action, ConnectionLogEntry, Protocol};
pub use policy::{is_host_allowed, matches_domain};
pub use sni::{extract_sni, is_tls_client_hello};

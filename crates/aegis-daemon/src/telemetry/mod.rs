//! Telemetry Module
//!
//! Provides kernel-level event ingestion from:
//! - auditd logs (syscall audit events)
//! - eBPF tracepoints (future)
//!
//! Events are attributed to runs via cgroup/scope mapping and
//! recorded in the ledger for provenance.

pub mod auditd;
pub mod cgroup;

pub use auditd::AuditdIngestor;
pub use cgroup::CgroupMapper;

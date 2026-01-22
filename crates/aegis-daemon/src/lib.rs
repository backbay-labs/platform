//! Aegis daemon library exports for integration tests and reuse.

pub mod anchor;
pub mod attestation;
pub mod config;
pub mod consensus;
pub mod enforcement;
pub mod error;
pub mod guards;
pub mod incident;
pub mod kernel_loader;
pub mod ledger;
pub mod policy;
pub mod proxy;
pub mod replicator;
pub mod run_policy;
pub mod run_store;
pub mod satellite;
pub mod telemetry;
pub mod tripwire;
pub mod witness;

#[cfg(test)]
mod red_team;

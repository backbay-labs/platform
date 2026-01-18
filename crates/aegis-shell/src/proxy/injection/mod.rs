//! Environment injection module for Aegis Shell
//!
//! This module provides different strategies for injecting proxy configuration
//! into agent subprocess environments. Each strategy offers different levels
//! of isolation and platform compatibility.
//!
//! # Strategies
//!
//! - **Standard**: Sets `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` environment variables.
//!   Works on all platforms, relies on applications honoring these variables.
//!
//! - **DnsOverride**: Extends Standard by also creating a custom resolv.conf file
//!   and setting `RESOLV_CONF` (Linux) to redirect DNS queries through the proxy.
//!
//! - **Namespace**: Uses Linux network namespaces for complete network isolation.
//!   Requires elevated privileges and only works on Linux.
//!
//! # Example
//!
//! ```ignore
//! use aegis_shell::proxy::injection::{create_injector, InjectorKind};
//!
//! let injector = create_injector(InjectorKind::Standard);
//!
//! let mut cmd = tokio::process::Command::new("claude");
//! injector.prepare(&mut cmd, &endpoint, "run-123").await?;
//!
//! // ... execute command ...
//!
//! injector.cleanup("run-123").await?;
//! ```

pub mod dns_override;
pub mod namespace;
pub mod standard;

use std::sync::Arc;

use async_trait::async_trait;

use super::endpoint::ProxyEndpoint;
use super::error::ProxyError;

/// Result type for injector operations
pub type Result<T> = std::result::Result<T, ProxyError>;

/// Trait for environment injection strategies
///
/// Implementors of this trait provide different mechanisms for injecting
/// proxy configuration into subprocess environments.
#[async_trait]
pub trait EnvironmentInjector: Send + Sync {
    /// Prepare a command with proxy environment configuration
    ///
    /// This method modifies the command to include necessary environment
    /// variables, configuration files, or namespace setup for the proxy.
    ///
    /// # Arguments
    ///
    /// * `cmd` - The command to modify
    /// * `endpoint` - The proxy endpoint configuration
    /// * `run_id` - Unique identifier for this run (used for cleanup)
    async fn prepare(
        &self,
        cmd: &mut tokio::process::Command,
        endpoint: &ProxyEndpoint,
        run_id: &str,
    ) -> Result<()>;

    /// Clean up any resources created during prepare
    ///
    /// This should remove temporary files, namespaces, or other resources
    /// that were created for the run.
    ///
    /// # Arguments
    ///
    /// * `run_id` - The run identifier to clean up
    async fn cleanup(&self, run_id: &str) -> Result<()>;

    /// Get the name of this injector strategy
    fn name(&self) -> &'static str;
}

/// Available injector strategies
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum InjectorKind {
    /// Standard environment variable injection
    #[default]
    Standard,
    /// DNS override with custom resolv.conf
    DnsOverride,
    /// Linux network namespace isolation
    Namespace,
}

impl InjectorKind {
    /// Convert from the config enum
    pub fn from_config(strategy: super::config::InjectionStrategy) -> Self {
        match strategy {
            super::config::InjectionStrategy::Standard => InjectorKind::Standard,
            super::config::InjectionStrategy::DnsOverride => InjectorKind::DnsOverride,
            super::config::InjectionStrategy::Namespace => InjectorKind::Namespace,
        }
    }
}

/// Create an injector instance for the given strategy
///
/// # Arguments
///
/// * `kind` - The type of injector to create
///
/// # Returns
///
/// An `Arc<dyn EnvironmentInjector>` that can be used to prepare commands
pub fn create_injector(kind: InjectorKind) -> Arc<dyn EnvironmentInjector> {
    match kind {
        InjectorKind::Standard => Arc::new(standard::StandardInjector),
        InjectorKind::DnsOverride => Arc::new(dns_override::DnsOverrideInjector::new()),
        InjectorKind::Namespace => Arc::new(namespace::NamespaceInjector::new()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_injector_kind_from_config() {
        use super::super::config::InjectionStrategy;

        assert_eq!(
            InjectorKind::from_config(InjectionStrategy::Standard),
            InjectorKind::Standard
        );
        assert_eq!(
            InjectorKind::from_config(InjectionStrategy::DnsOverride),
            InjectorKind::DnsOverride
        );
        assert_eq!(
            InjectorKind::from_config(InjectionStrategy::Namespace),
            InjectorKind::Namespace
        );
    }

    #[test]
    fn test_create_injector() {
        let standard = create_injector(InjectorKind::Standard);
        assert_eq!(standard.name(), "standard");

        let dns = create_injector(InjectorKind::DnsOverride);
        assert_eq!(dns.name(), "dns_override");

        let namespace = create_injector(InjectorKind::Namespace);
        assert_eq!(namespace.name(), "namespace");
    }
}

//! Network namespace injection strategy
//!
//! This module provides the most isolated injection strategy by using Linux
//! network namespaces to completely control the network environment of the
//! subprocess.
//!
//! # Platform Support
//!
//! This strategy is **Linux-only**. On other platforms, it will return an
//! `UnsupportedPlatform` error.
//!
//! # Requirements
//!
//! - Linux kernel with network namespace support
//! - Elevated privileges (root or CAP_NET_ADMIN capability)
//! - The `ip` command (iproute2 package)
//!
//! # How it Works
//!
//! 1. Creates a new network namespace for the run
//! 2. Creates a veth pair (virtual ethernet) connecting the namespace to the host
//! 3. Configures routing in the namespace to send all traffic through the proxy
//! 4. Executes the agent in the namespace
//! 5. Cleans up the namespace on completion
//!
//! # Security Benefits
//!
//! - Complete network isolation: the agent cannot access any network resources
//!   not explicitly allowed by the proxy
//! - No reliance on environment variables: works with any application
//! - Prevents DNS leaks and other bypass techniques

use async_trait::async_trait;
use tracing::debug;
#[cfg(target_os = "linux")]
use tracing::warn;

use super::{EnvironmentInjector, ProxyEndpoint, ProxyError, Result};

/// Network namespace injector
///
/// Uses Linux network namespaces for complete network isolation.
/// This is the most secure injection strategy but requires elevated
/// privileges and is Linux-only.
pub struct NamespaceInjector {
    /// Whether to log warnings about missing capabilities
    #[cfg(target_os = "linux")]
    warn_on_missing_caps: bool,
}

impl NamespaceInjector {
    /// Create a new namespace injector
    #[cfg(target_os = "linux")]
    pub fn new() -> Self {
        Self {
            warn_on_missing_caps: true,
        }
    }

    /// Create a new namespace injector
    #[cfg(not(target_os = "linux"))]
    pub fn new() -> Self {
        Self {}
    }

    /// Create a new namespace injector without warning logs
    #[cfg(target_os = "linux")]
    pub fn quiet() -> Self {
        Self {
            warn_on_missing_caps: false,
        }
    }

    /// Create a new namespace injector without warning logs
    #[cfg(not(target_os = "linux"))]
    pub fn quiet() -> Self {
        Self {}
    }
}

impl Default for NamespaceInjector {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl EnvironmentInjector for NamespaceInjector {
    #[cfg(target_os = "linux")]
    async fn prepare(
        &self,
        cmd: &mut tokio::process::Command,
        endpoint: &ProxyEndpoint,
        run_id: &str,
    ) -> Result<()> {
        debug!(run_id, "Preparing network namespace injection");

        // TODO: Implement full network namespace setup
        //
        // The implementation would involve:
        //
        // 1. Create network namespace:
        //    ip netns add aegis-{run_id}
        //
        // 2. Create veth pair:
        //    ip link add veth-aegis-{run_id} type veth peer name veth-ns-{run_id}
        //
        // 3. Move one end into namespace:
        //    ip link set veth-ns-{run_id} netns aegis-{run_id}
        //
        // 4. Configure addresses:
        //    ip addr add 10.200.{n}.1/30 dev veth-aegis-{run_id}
        //    ip netns exec aegis-{run_id} ip addr add 10.200.{n}.2/30 dev veth-ns-{run_id}
        //
        // 5. Bring up interfaces:
        //    ip link set veth-aegis-{run_id} up
        //    ip netns exec aegis-{run_id} ip link set veth-ns-{run_id} up
        //    ip netns exec aegis-{run_id} ip link set lo up
        //
        // 6. Set default route through proxy:
        //    ip netns exec aegis-{run_id} ip route add default via 10.200.{n}.1
        //
        // 7. Configure iptables to REDIRECT traffic to proxy:
        //    iptables -t nat -A PREROUTING -i veth-aegis-{run_id} -p tcp --dport 80 -j REDIRECT --to-port {proxy_port}
        //    iptables -t nat -A PREROUTING -i veth-aegis-{run_id} -p tcp --dport 443 -j REDIRECT --to-port {proxy_port}
        //
        // 8. Wrap command execution in namespace:
        //    ip netns exec aegis-{run_id} {command}

        // For now, check if we have the necessary capabilities and return an error
        // indicating this is not yet implemented

        // Check if we're running as root or have CAP_NET_ADMIN
        let uid = unsafe { libc::getuid() };
        if uid != 0 {
            if self.warn_on_missing_caps {
                warn!(
                    "Namespace injection requires root privileges. \
                     Consider using 'standard' or 'dns_override' injection strategies."
                );
            }
            return Err(ProxyError::PrivilegesRequired(
                "Namespace injection requires root or CAP_NET_ADMIN capability".to_string(),
            ));
        }

        // Return not implemented for now
        Err(ProxyError::UnsupportedPlatform(
            "Namespace injection is not yet implemented. Use 'standard' or 'dns_override' instead."
                .to_string(),
        ))
    }

    #[cfg(not(target_os = "linux"))]
    async fn prepare(
        &self,
        _cmd: &mut tokio::process::Command,
        _endpoint: &ProxyEndpoint,
        run_id: &str,
    ) -> Result<()> {
        debug!(run_id, "Namespace injection requested on non-Linux platform");

        Err(ProxyError::UnsupportedPlatform(
            "Network namespace injection is only available on Linux. \
             Use 'standard' or 'dns_override' injection strategies instead."
                .to_string(),
        ))
    }

    #[cfg(target_os = "linux")]
    async fn cleanup(&self, run_id: &str) -> Result<()> {
        debug!(run_id, "Cleaning up network namespace");

        // TODO: Implement cleanup:
        //
        // 1. Remove iptables rules:
        //    iptables -t nat -D PREROUTING -i veth-aegis-{run_id} ...
        //
        // 2. Delete veth pair (will be auto-deleted when namespace is removed):
        //    ip link del veth-aegis-{run_id}
        //
        // 3. Delete network namespace:
        //    ip netns del aegis-{run_id}

        Ok(())
    }

    #[cfg(not(target_os = "linux"))]
    async fn cleanup(&self, _run_id: &str) -> Result<()> {
        // No cleanup needed on non-Linux platforms
        Ok(())
    }

    fn name(&self) -> &'static str {
        "namespace"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_namespace_injector_name() {
        let injector = NamespaceInjector::new();
        assert_eq!(injector.name(), "namespace");
    }

    #[tokio::test]
    async fn test_namespace_injector_on_current_platform() {
        let injector = NamespaceInjector::quiet();
        let mut cmd = tokio::process::Command::new("echo");
        let endpoint = ProxyEndpoint::default();

        let result = injector.prepare(&mut cmd, &endpoint, "test-run").await;

        // Should fail on all platforms (not implemented on Linux, unsupported elsewhere)
        assert!(result.is_err());

        let err = result.unwrap_err();
        match err {
            ProxyError::UnsupportedPlatform(_) => {
                // Expected
            }
            ProxyError::PrivilegesRequired(_) => {
                // Also expected on Linux when not root
            }
            _ => panic!("Unexpected error type: {:?}", err),
        }
    }

    #[tokio::test]
    async fn test_namespace_injector_cleanup() {
        let injector = NamespaceInjector::new();

        // Cleanup should always succeed (no-op for now)
        injector.cleanup("test-run").await.unwrap();
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn test_namespace_injector_quiet_mode() {
        let injector = NamespaceInjector::quiet();
        assert!(!injector.warn_on_missing_caps);

        let default_injector = NamespaceInjector::new();
        assert!(default_injector.warn_on_missing_caps);
    }

    #[cfg(not(target_os = "linux"))]
    #[test]
    fn test_namespace_injector_quiet_mode() {
        // On non-Linux, both variants are the same (no warn_on_missing_caps field)
        let _injector = NamespaceInjector::quiet();
        let _default_injector = NamespaceInjector::new();
        // Just verify they can be created without panicking
    }
}

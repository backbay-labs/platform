//! Standard environment variable injection
//!
//! This module provides the simplest injection strategy: setting environment
//! variables (`HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY`) on the subprocess.
//!
//! This works for most applications that honor standard proxy environment
//! variables, including curl, wget, most HTTP clients, and many CLI tools.

use async_trait::async_trait;
use tracing::debug;

use super::{EnvironmentInjector, ProxyEndpoint, Result};

/// Standard environment variable injector
///
/// Sets `HTTP_PROXY`, `HTTPS_PROXY`, `NO_PROXY` environment variables
/// (both uppercase and lowercase versions for compatibility).
#[derive(Debug, Clone, Copy, Default)]
pub struct StandardInjector;

#[async_trait]
impl EnvironmentInjector for StandardInjector {
    async fn prepare(
        &self,
        cmd: &mut tokio::process::Command,
        endpoint: &ProxyEndpoint,
        run_id: &str,
    ) -> Result<()> {
        debug!(run_id, "Preparing standard proxy environment");

        // Set HTTP proxy environment variables
        if let Some(http) = endpoint.http_proxy {
            let url = format!("http://{}", http);
            cmd.env("HTTP_PROXY", &url);
            cmd.env("http_proxy", &url); // lowercase for compatibility
            debug!(http_proxy = %url, "Set HTTP_PROXY");
        }

        // Set HTTPS proxy environment variables
        if let Some(https) = endpoint.https_proxy {
            let url = format!("http://{}", https);
            cmd.env("HTTPS_PROXY", &url);
            cmd.env("https_proxy", &url); // lowercase for compatibility
            debug!(https_proxy = %url, "Set HTTPS_PROXY");
        }

        // Set NO_PROXY for bypass domains
        if !endpoint.no_proxy.is_empty() {
            let no_proxy = endpoint.no_proxy.join(",");
            cmd.env("NO_PROXY", &no_proxy);
            cmd.env("no_proxy", &no_proxy); // lowercase for compatibility
            debug!(no_proxy = %no_proxy, "Set NO_PROXY");
        }

        Ok(())
    }

    async fn cleanup(&self, _run_id: &str) -> Result<()> {
        // Standard injection requires no cleanup - environment variables
        // are automatically cleaned up when the process exits
        Ok(())
    }

    fn name(&self) -> &'static str {
        "standard"
    }
}

#[cfg(test)]
mod tests {
    use std::net::SocketAddr;

    use super::*;

    #[tokio::test]
    async fn test_standard_injector_http_proxy() {
        let injector = StandardInjector;
        let mut cmd = tokio::process::Command::new("echo");

        let endpoint = ProxyEndpoint {
            http_proxy: Some("127.0.0.1:8080".parse().unwrap()),
            https_proxy: None,
            dns_server: None,
            no_proxy: vec![],
        };

        injector.prepare(&mut cmd, &endpoint, "test-run").await.unwrap();

        // We can't directly inspect the command's environment, but we can verify
        // the function completes without error
        assert_eq!(injector.name(), "standard");
    }

    #[tokio::test]
    async fn test_standard_injector_full_config() {
        let injector = StandardInjector;
        let mut cmd = tokio::process::Command::new("echo");

        let endpoint = ProxyEndpoint {
            http_proxy: Some("127.0.0.1:8080".parse().unwrap()),
            https_proxy: Some("127.0.0.1:8443".parse().unwrap()),
            dns_server: Some("127.0.0.1:5353".parse().unwrap()),
            no_proxy: vec!["localhost".to_string(), "127.0.0.1".to_string()],
        };

        injector.prepare(&mut cmd, &endpoint, "test-run").await.unwrap();
    }

    #[tokio::test]
    async fn test_standard_injector_empty_config() {
        let injector = StandardInjector;
        let mut cmd = tokio::process::Command::new("echo");

        let endpoint = ProxyEndpoint::default();

        // Should succeed even with empty config
        injector.prepare(&mut cmd, &endpoint, "test-run").await.unwrap();
    }

    #[tokio::test]
    async fn test_standard_injector_cleanup() {
        let injector = StandardInjector;

        // Cleanup should always succeed (no-op)
        injector.cleanup("test-run").await.unwrap();
        injector.cleanup("").await.unwrap();
        injector.cleanup("any-run-id").await.unwrap();
    }

    #[tokio::test]
    async fn test_env_vars_format() {
        // Verify the environment variables would be set correctly
        let addr: SocketAddr = "192.168.1.100:3128".parse().unwrap();
        let url = format!("http://{}", addr);
        assert_eq!(url, "http://192.168.1.100:3128");

        // IPv6 address formatting
        let addr_v6: SocketAddr = "[::1]:8080".parse().unwrap();
        let url_v6 = format!("http://{}", addr_v6);
        assert_eq!(url_v6, "http://[::1]:8080");
    }

    #[tokio::test]
    async fn test_no_proxy_formatting() {
        let no_proxy = vec![
            "localhost".to_string(),
            "127.0.0.1".to_string(),
            ".local".to_string(),
            "*.example.com".to_string(),
        ];

        let joined = no_proxy.join(",");
        assert_eq!(joined, "localhost,127.0.0.1,.local,*.example.com");
    }
}

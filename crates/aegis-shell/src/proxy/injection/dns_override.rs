//! DNS override injection strategy
//!
//! This module extends the standard environment variable injection by also
//! creating a custom resolv.conf file that redirects DNS queries through
//! the Aegis proxy DNS server.
//!
//! This is useful for applications that make DNS queries directly rather
//! than relying on the system resolver.
//!
//! # Platform Support
//!
//! - **Linux**: Sets `RESOLV_CONF` environment variable to override the
//!   default `/etc/resolv.conf` location.
//! - **macOS**: DNS configuration requires system-level changes (scutil),
//!   which is not supported by this simple override. Standard injection
//!   is recommended instead.
//! - **Windows**: Uses different DNS configuration mechanisms. Not supported.

use std::path::PathBuf;

use async_trait::async_trait;
use tokio::fs;
use tracing::{debug, warn};

use super::{EnvironmentInjector, ProxyEndpoint, Result};

/// DNS override injector
///
/// Creates a temporary resolv.conf file with the proxy's DNS server
/// and sets environment variables to use it.
pub struct DnsOverrideInjector {
    /// Directory for temporary resolv.conf files
    temp_dir: PathBuf,
}

impl DnsOverrideInjector {
    /// Create a new DNS override injector
    ///
    /// Uses `/tmp` as the base directory for temporary files.
    pub fn new() -> Self {
        Self {
            temp_dir: PathBuf::from("/tmp"),
        }
    }

    /// Create a new DNS override injector with a custom temp directory
    pub fn with_temp_dir(temp_dir: PathBuf) -> Self {
        Self { temp_dir }
    }

    /// Get the path to the resolv.conf file for a run
    fn resolv_conf_path(&self, run_id: &str) -> PathBuf {
        self.temp_dir.join(format!("aegis-resolv-{}.conf", run_id))
    }

    /// Generate the content for the resolv.conf file
    fn generate_resolv_conf(&self, endpoint: &ProxyEndpoint) -> Option<String> {
        let dns_server = endpoint.dns_server?;

        let mut content = String::new();
        content.push_str("# Aegis Shell DNS override\n");
        content.push_str("# This file is auto-generated and will be deleted after the run\n\n");

        // Add the custom nameserver
        // For IPv6, the address should be without brackets in resolv.conf
        let addr = dns_server.ip();
        content.push_str(&format!("nameserver {}\n", addr));

        // Add standard options for better DNS behavior
        content.push_str("\n# Options\n");
        content.push_str("options timeout:2\n");
        content.push_str("options attempts:3\n");
        content.push_str("options rotate\n");

        Some(content)
    }
}

impl Default for DnsOverrideInjector {
    fn default() -> Self {
        Self::new()
    }
}

#[async_trait]
impl EnvironmentInjector for DnsOverrideInjector {
    async fn prepare(
        &self,
        cmd: &mut tokio::process::Command,
        endpoint: &ProxyEndpoint,
        run_id: &str,
    ) -> Result<()> {
        debug!(run_id, "Preparing DNS override proxy environment");

        // First, apply standard environment variable injection
        if let Some(http) = endpoint.http_proxy {
            let url = format!("http://{}", http);
            cmd.env("HTTP_PROXY", &url);
            cmd.env("http_proxy", &url);
        }

        if let Some(https) = endpoint.https_proxy {
            let url = format!("http://{}", https);
            cmd.env("HTTPS_PROXY", &url);
            cmd.env("https_proxy", &url);
        }

        if !endpoint.no_proxy.is_empty() {
            let no_proxy = endpoint.no_proxy.join(",");
            cmd.env("NO_PROXY", &no_proxy);
            cmd.env("no_proxy", &no_proxy);
        }

        // Now handle DNS override if a DNS server is configured
        if let Some(content) = self.generate_resolv_conf(endpoint) {
            let resolv_path = self.resolv_conf_path(run_id);

            // Write the resolv.conf file
            fs::write(&resolv_path, &content).await?;
            debug!(path = %resolv_path.display(), "Created custom resolv.conf");

            // Set platform-specific environment variables
            #[cfg(target_os = "linux")]
            {
                // On Linux, glibc respects RESOLV_CONF environment variable
                // This works for most applications that use glibc's resolver
                cmd.env("RESOLV_CONF", &resolv_path);
                debug!("Set RESOLV_CONF for Linux");
            }

            #[cfg(target_os = "macos")]
            {
                // macOS doesn't support RESOLV_CONF override
                // DNS configuration requires scutil or system configuration changes
                // Log a warning and continue with standard injection only
                warn!(
                    "DNS override is not fully supported on macOS. \
                     Only HTTP_PROXY/HTTPS_PROXY will be effective. \
                     Consider using 'standard' injection strategy instead."
                );
            }

            #[cfg(not(any(target_os = "linux", target_os = "macos")))]
            {
                warn!(
                    "DNS override is not supported on this platform. \
                     Only HTTP_PROXY/HTTPS_PROXY will be effective."
                );
            }

            // Also set RES_OPTIONS for applications using older resolver libraries
            #[cfg(target_os = "linux")]
            {
                cmd.env(
                    "RES_OPTIONS",
                    format!("nameserver={}", endpoint.dns_server.unwrap().ip()),
                );
            }
        } else {
            debug!("No DNS server configured, skipping resolv.conf creation");
        }

        Ok(())
    }

    async fn cleanup(&self, run_id: &str) -> Result<()> {
        let resolv_path = self.resolv_conf_path(run_id);

        if resolv_path.exists() {
            debug!(path = %resolv_path.display(), "Removing custom resolv.conf");
            fs::remove_file(&resolv_path).await?;
        }

        Ok(())
    }

    fn name(&self) -> &'static str {
        "dns_override"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn test_dns_override_injector_with_dns() {
        let temp_dir = tempfile::tempdir().unwrap();
        let injector = DnsOverrideInjector::with_temp_dir(temp_dir.path().to_path_buf());

        let endpoint = ProxyEndpoint {
            http_proxy: Some("127.0.0.1:8080".parse().unwrap()),
            https_proxy: Some("127.0.0.1:8443".parse().unwrap()),
            dns_server: Some("127.0.0.1:5353".parse().unwrap()),
            no_proxy: vec!["localhost".to_string()],
        };

        let mut cmd = tokio::process::Command::new("echo");
        injector.prepare(&mut cmd, &endpoint, "test-run").await.unwrap();

        // Verify resolv.conf was created
        let resolv_path = injector.resolv_conf_path("test-run");
        assert!(resolv_path.exists());

        // Verify content
        let content = fs::read_to_string(&resolv_path).await.unwrap();
        assert!(content.contains("nameserver 127.0.0.1"));
        assert!(content.contains("# Aegis Shell DNS override"));

        // Clean up
        injector.cleanup("test-run").await.unwrap();
        assert!(!resolv_path.exists());
    }

    #[tokio::test]
    async fn test_dns_override_injector_without_dns() {
        let temp_dir = tempfile::tempdir().unwrap();
        let injector = DnsOverrideInjector::with_temp_dir(temp_dir.path().to_path_buf());

        let endpoint = ProxyEndpoint {
            http_proxy: Some("127.0.0.1:8080".parse().unwrap()),
            https_proxy: None,
            dns_server: None, // No DNS server
            no_proxy: vec![],
        };

        let mut cmd = tokio::process::Command::new("echo");
        injector.prepare(&mut cmd, &endpoint, "test-run").await.unwrap();

        // Verify no resolv.conf was created
        let resolv_path = injector.resolv_conf_path("test-run");
        assert!(!resolv_path.exists());
    }

    #[test]
    fn test_generate_resolv_conf() {
        let injector = DnsOverrideInjector::new();

        // With DNS server
        let endpoint = ProxyEndpoint {
            http_proxy: None,
            https_proxy: None,
            dns_server: Some("8.8.8.8:53".parse().unwrap()),
            no_proxy: vec![],
        };

        let content = injector.generate_resolv_conf(&endpoint).unwrap();
        assert!(content.contains("nameserver 8.8.8.8"));
        assert!(content.contains("options timeout:2"));
        assert!(content.contains("options attempts:3"));

        // Without DNS server
        let endpoint_no_dns = ProxyEndpoint::default();
        assert!(injector.generate_resolv_conf(&endpoint_no_dns).is_none());
    }

    #[test]
    fn test_generate_resolv_conf_ipv6() {
        let injector = DnsOverrideInjector::new();

        let endpoint = ProxyEndpoint {
            http_proxy: None,
            https_proxy: None,
            dns_server: Some("[::1]:53".parse().unwrap()),
            no_proxy: vec![],
        };

        let content = injector.generate_resolv_conf(&endpoint).unwrap();
        // IPv6 address should be without brackets in resolv.conf
        assert!(content.contains("nameserver ::1"));
    }

    #[tokio::test]
    async fn test_cleanup_nonexistent() {
        let temp_dir = tempfile::tempdir().unwrap();
        let injector = DnsOverrideInjector::with_temp_dir(temp_dir.path().to_path_buf());

        // Should not error when cleaning up non-existent file
        injector.cleanup("nonexistent-run").await.unwrap();
    }

    #[test]
    fn test_resolv_conf_path() {
        let injector = DnsOverrideInjector::new();
        let path = injector.resolv_conf_path("run-123");
        assert_eq!(path, PathBuf::from("/tmp/aegis-resolv-run-123.conf"));

        let custom_injector = DnsOverrideInjector::with_temp_dir(PathBuf::from("/var/run/aegis"));
        let custom_path = custom_injector.resolv_conf_path("run-456");
        assert_eq!(
            custom_path,
            PathBuf::from("/var/run/aegis/aegis-resolv-run-456.conf")
        );
    }

    #[test]
    fn test_injector_name() {
        let injector = DnsOverrideInjector::new();
        assert_eq!(injector.name(), "dns_override");
    }
}

//! Proxy endpoint configuration and display

use std::fmt;
use std::net::SocketAddr;

/// Represents the network endpoints for the proxy
///
/// This struct holds the addresses that agents should use to route
/// their traffic through the Aegis proxy.
#[derive(Debug, Clone, Default)]
pub struct ProxyEndpoint {
    /// HTTP proxy address (for HTTP_PROXY environment variable)
    pub http_proxy: Option<SocketAddr>,
    /// HTTPS proxy address (for HTTPS_PROXY environment variable)
    pub https_proxy: Option<SocketAddr>,
    /// DNS server address (for custom DNS resolution)
    pub dns_server: Option<SocketAddr>,
    /// Domains/hosts to bypass the proxy (for NO_PROXY environment variable)
    pub no_proxy: Vec<String>,
}

impl ProxyEndpoint {
    /// Create a new empty proxy endpoint
    pub fn new() -> Self {
        Self::default()
    }

    /// Create a proxy endpoint with HTTP and HTTPS proxy on the same address
    pub fn with_http_proxy(addr: SocketAddr) -> Self {
        Self {
            http_proxy: Some(addr),
            https_proxy: Some(addr),
            ..Default::default()
        }
    }

    /// Check if any proxy is configured
    pub fn is_configured(&self) -> bool {
        self.http_proxy.is_some() || self.https_proxy.is_some() || self.dns_server.is_some()
    }

    /// Get environment variables to set for this proxy configuration
    pub fn env_vars(&self) -> Vec<(String, String)> {
        let mut vars = Vec::new();

        if let Some(addr) = self.http_proxy {
            vars.push(("HTTP_PROXY".to_string(), format!("http://{}", addr)));
            vars.push(("http_proxy".to_string(), format!("http://{}", addr)));
        }

        if let Some(addr) = self.https_proxy {
            vars.push(("HTTPS_PROXY".to_string(), format!("http://{}", addr)));
            vars.push(("https_proxy".to_string(), format!("http://{}", addr)));
        }

        if !self.no_proxy.is_empty() {
            let no_proxy = self.no_proxy.join(",");
            vars.push(("NO_PROXY".to_string(), no_proxy.clone()));
            vars.push(("no_proxy".to_string(), no_proxy));
        }

        vars
    }
}

impl fmt::Display for ProxyEndpoint {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let mut parts = Vec::new();

        if let Some(addr) = self.http_proxy {
            parts.push(format!("http_proxy={}", addr));
        }
        if let Some(addr) = self.https_proxy {
            if self.http_proxy != self.https_proxy {
                parts.push(format!("https_proxy={}", addr));
            }
        }
        if let Some(addr) = self.dns_server {
            parts.push(format!("dns={}", addr));
        }
        if !self.no_proxy.is_empty() {
            parts.push(format!("no_proxy=[{}]", self.no_proxy.join(",")));
        }

        if parts.is_empty() {
            write!(f, "ProxyEndpoint(none)")
        } else {
            write!(f, "ProxyEndpoint({})", parts.join(", "))
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_proxy_endpoint_display() {
        let endpoint = ProxyEndpoint::default();
        assert_eq!(format!("{}", endpoint), "ProxyEndpoint(none)");

        let endpoint = ProxyEndpoint::with_http_proxy("127.0.0.1:8080".parse().unwrap());
        let display = format!("{}", endpoint);
        assert!(display.contains("http_proxy=127.0.0.1:8080"));
    }

    #[test]
    fn test_env_vars() {
        let endpoint = ProxyEndpoint {
            http_proxy: Some("127.0.0.1:8080".parse().unwrap()),
            https_proxy: Some("127.0.0.1:8080".parse().unwrap()),
            dns_server: None,
            no_proxy: vec!["localhost".to_string(), "127.0.0.1".to_string()],
        };

        let vars = endpoint.env_vars();
        assert!(vars.iter().any(|(k, v)| k == "HTTP_PROXY" && v == "http://127.0.0.1:8080"));
        assert!(vars.iter().any(|(k, v)| k == "NO_PROXY" && v == "localhost,127.0.0.1"));
    }
}

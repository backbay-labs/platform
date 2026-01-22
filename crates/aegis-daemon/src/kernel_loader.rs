//! Kernel Loader Client
//!
//! Client for communicating with the aegis-kernel-loader privileged service.
//! Used to apply AppArmor profiles, nftables rules, and systemd scope properties.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::UnixStream;
use tracing::{debug, warn};
use uuid::Uuid;

use crate::error::{AegisError, Result};
use crate::policy::EgressMode;
use crate::run_policy::{AppArmorProfile, NftablesRuleset};

use cyntra_trust::{Keypair, canonicalize_json, sha256};

/// Default kernel loader socket path
const DEFAULT_SOCKET: &str = "/run/aegis-kernel-loader/kernel-loader.sock";

const KERNEL_LOADER_RPC_DOMAIN: &[u8] = b"AegisKernelLoaderRpcV1";

#[derive(Clone)]
struct KernelLoaderAuth {
    keypair: Keypair,
    public_key_hex: String,
}

/// Client for the aegis-kernel-loader service
pub struct KernelLoaderClient {
    socket_path: PathBuf,
    timeout_secs: u64,
    auth: Option<KernelLoaderAuth>,
}

impl KernelLoaderClient {
    /// Create a new kernel loader client
    pub fn new(socket_path: Option<PathBuf>) -> Self {
        Self {
            socket_path: socket_path.unwrap_or_else(|| PathBuf::from(DEFAULT_SOCKET)),
            timeout_secs: 30,
            auth: None,
        }
    }

    /// Enable signed RPC requests to the kernel loader.
    pub fn with_auth(mut self, keypair: Keypair, public_key_hex: String) -> Self {
        self.auth = Some(KernelLoaderAuth {
            keypair,
            public_key_hex,
        });
        self
    }

    /// Check if the kernel loader is available
    pub fn is_available(&self) -> bool {
        self.socket_path.exists()
    }

    fn signing_bytes(
        method: &str,
        params: &serde_json::Value,
        id: i64,
        timestamp_ms: u64,
        nonce: &str,
    ) -> Result<Vec<u8>> {
        let to_sign = serde_json::json!({
            "jsonrpc": "2.0",
            "method": method,
            "params": params,
            "id": id,
            "timestamp_ms": timestamp_ms,
            "nonce": nonce,
        });
        let canonical = canonicalize_json(&to_sign)
            .map_err(|e| AegisError::Policy(format!("Failed to canonicalize auth payload: {}", e)))?;
        let digest = sha256(canonical.as_bytes());

        let mut msg = Vec::with_capacity(KERNEL_LOADER_RPC_DOMAIN.len() + 1 + 32);
        msg.extend_from_slice(KERNEL_LOADER_RPC_DOMAIN);
        msg.push(0x00);
        msg.extend_from_slice(digest.as_bytes());
        Ok(msg)
    }

    /// Send an RPC request to the kernel loader
    async fn send_request(
        &self,
        method: &str,
        params: serde_json::Value,
    ) -> Result<serde_json::Value> {
        let id: i64 = 1;
        let mut request = serde_json::json!({
            "jsonrpc": "2.0",
            "method": method,
            "params": params,
            "id": id
        });

        if let Some(auth) = &self.auth {
            let timestamp_ms = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_err(|e| AegisError::Policy(format!("System time error: {}", e)))?
                .as_millis() as u64;
            let nonce = Uuid::new_v4().to_string();

            let sign_bytes = Self::signing_bytes(method, &request["params"], id, timestamp_ms, &nonce)?;
            let signature = auth.keypair.sign(&sign_bytes).to_hex_prefixed();

            request["auth"] = serde_json::json!({
                "public_key_hex": auth.public_key_hex.clone(),
                "timestamp_ms": timestamp_ms,
                "nonce": nonce,
                "signature": signature,
            });
        }

        let stream = tokio::time::timeout(
            std::time::Duration::from_secs(self.timeout_secs),
            UnixStream::connect(&self.socket_path),
        )
        .await
        .map_err(|_| AegisError::Policy("Kernel loader connection timeout".into()))?
        .map_err(|e| AegisError::Policy(format!("Failed to connect to kernel loader: {}", e)))?;

        let (reader, mut writer) = stream.into_split();
        let mut reader = BufReader::new(reader);

        // Write request
        let request_json = serde_json::to_string(&request)? + "\n";
        writer.write_all(request_json.as_bytes()).await
            .map_err(|e| AegisError::Policy(format!("Failed to send request: {}", e)))?;

        // Read response
        let mut line = String::new();
        tokio::time::timeout(
            std::time::Duration::from_secs(self.timeout_secs),
            reader.read_line(&mut line),
        )
        .await
        .map_err(|_| AegisError::Policy("Kernel loader response timeout".into()))?
        .map_err(|e| AegisError::Policy(format!("Failed to read response: {}", e)))?;

        let response: RpcResponse = serde_json::from_str(&line)?;

        if let Some(error) = response.error {
            return Err(AegisError::Policy(format!(
                "Kernel loader error {}: {}",
                error.code, error.message
            )));
        }

        Ok(response.result.unwrap_or(serde_json::Value::Null))
    }

    /// Apply an AppArmor profile
    pub async fn apply_apparmor(
        &self,
        run_id: &str,
        profile: &AppArmorProfile,
    ) -> Result<()> {
        if !self.is_available() {
            warn!("Kernel loader not available, skipping AppArmor application");
            return Ok(());
        }

        debug!("Applying AppArmor profile {} for run {}", profile.name, run_id);

        let params = serde_json::json!({
            "run_id": run_id,
            "profile_content": profile.content,
            "replace": true
        });

        self.send_request("kernel.apply_apparmor", params).await?;
        debug!("Applied AppArmor profile for run {}", run_id);

        Ok(())
    }

    /// Remove an AppArmor profile
    pub async fn remove_apparmor(&self, profile_name: &str) -> Result<()> {
        if !self.is_available() {
            return Ok(());
        }

        debug!("Removing AppArmor profile {}", profile_name);

        let params = serde_json::json!({
            "profile_name": profile_name
        });

        self.send_request("kernel.remove_apparmor", params).await?;

        Ok(())
    }

    /// Apply an nftables ruleset
    pub async fn apply_nftables(
        &self,
        run_id: &str,
        ruleset: &NftablesRuleset,
    ) -> Result<()> {
        if !self.is_available() {
            warn!("Kernel loader not available, skipping nftables application");
            return Ok(());
        }

        debug!("Applying nftables ruleset for run {}", run_id);

        let params = serde_json::json!({
            "run_id": run_id,
            "ruleset_content": ruleset.content,
            "table_name": ruleset.table
        });

        self.send_request("kernel.apply_nftables", params).await?;
        debug!("Applied nftables ruleset for run {}", run_id);

        Ok(())
    }

    /// Apply per-run cgroup-scoped egress filtering via nftables template (kernel.apply_nftables_cgroup_egress).
    ///
    /// This is intended as a safer alternative to uploading arbitrary nftables rulesets.
    pub async fn apply_nftables_cgroup_egress(
        &self,
        run_id: &str,
        mode: EgressMode,
        allowed_destinations: Vec<String>,
        loopback_tcp_ports: Vec<u16>,
        loopback_udp_ports: Vec<u16>,
    ) -> Result<serde_json::Value> {
        if !self.is_available() {
            warn!("Kernel loader not available, skipping cgroup-scoped nftables application");
            return Ok(serde_json::json!({
                "status": "skipped",
                "reason": "kernel_loader_unavailable",
            }));
        }

        debug!(
            "Applying cgroup-scoped nftables egress rules for run {} (mode={:?}, allowed_destinations={})",
            run_id,
            mode,
            allowed_destinations.len()
        );

        let params = serde_json::json!({
            "run_id": run_id,
            "mode": mode,
            "allowed_destinations": allowed_destinations,
            "loopback_tcp_ports": loopback_tcp_ports,
            "loopback_udp_ports": loopback_udp_ports,
        });

        self.send_request("kernel.apply_nftables_cgroup_egress", params)
            .await
    }

    /// Apply per-run cgroup-scoped transparent redirect to the local proxy (kernel.apply_nftables_cgroup_redirect).
    pub async fn apply_nftables_cgroup_redirect(
        &self,
        run_id: &str,
        enabled: bool,
        dns_port: Option<u16>,
        proxy_port: Option<u16>,
    ) -> Result<serde_json::Value> {
        if !self.is_available() {
            warn!("Kernel loader not available, skipping cgroup-scoped nftables redirect");
            return Ok(serde_json::json!({
                "status": "skipped",
                "reason": "kernel_loader_unavailable",
            }));
        }

        debug!(
            "Applying cgroup-scoped nftables redirect for run {} (enabled={}, dns_port={:?}, proxy_port={:?})",
            run_id, enabled, dns_port, proxy_port
        );

        let params = serde_json::json!({
            "run_id": run_id,
            "enabled": enabled,
            "dns_port": dns_port,
            "proxy_port": proxy_port,
        });

        self.send_request("kernel.apply_nftables_cgroup_redirect", params)
            .await
    }

    /// Remove an nftables table
    pub async fn remove_nftables(&self, table_name: &str) -> Result<()> {
        if !self.is_available() {
            return Ok(());
        }

        debug!("Removing nftables table {}", table_name);

        let params = serde_json::json!({
            "table_name": table_name,
            "family": "inet"
        });

        self.send_request("kernel.remove_nftables", params).await?;

        Ok(())
    }

    /// Modify systemd scope properties (for IPAddressAllow/Deny during isolation)
    pub async fn modify_scope(
        &self,
        run_id: &str,
        properties: Vec<ScopeProperty>,
    ) -> Result<()> {
        if !self.is_available() {
            warn!("Kernel loader not available, skipping scope modification");
            return Ok(());
        }

        debug!("Modifying scope for run {} with {} properties", run_id, properties.len());

        let params = serde_json::json!({
            "run_id": run_id,
            "properties": properties
        });

        self.send_request("kernel.modify_scope", params).await?;

        Ok(())
    }

    /// Check kernel loader health
    pub async fn health(&self) -> Result<HealthResponse> {
        if !self.is_available() {
            return Ok(HealthResponse {
                status: "unavailable".into(),
                is_root: false,
                tools: ToolsAvailable {
                    apparmor_parser: false,
                    nft: false,
                    systemctl: false,
                },
            });
        }

        let result = self.send_request("kernel.health", serde_json::json!({})).await?;
        Ok(serde_json::from_value(result)?)
    }
}

/// Scope property for systemd modification
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ScopeProperty {
    pub name: String,
    pub value: String,
}

/// Health check response
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HealthResponse {
    pub status: String,
    pub is_root: bool,
    pub tools: ToolsAvailable,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ToolsAvailable {
    pub apparmor_parser: bool,
    pub nft: bool,
    pub systemctl: bool,
}

/// RPC response wrapper
#[derive(Debug, Deserialize)]
struct RpcResponse {
    #[allow(dead_code)]
    jsonrpc: String,
    result: Option<serde_json::Value>,
    error: Option<RpcError>,
    #[allow(dead_code)]
    id: i64,
}

#[derive(Debug, Deserialize)]
struct RpcError {
    code: i32,
    message: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_client_new() {
        let client = KernelLoaderClient::new(None);
        assert_eq!(client.socket_path, PathBuf::from(DEFAULT_SOCKET));
    }

    #[test]
    fn test_client_custom_socket() {
        let client = KernelLoaderClient::new(Some(PathBuf::from("/custom/socket.sock")));
        assert_eq!(client.socket_path, PathBuf::from("/custom/socket.sock"));
    }
}

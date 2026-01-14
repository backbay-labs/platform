//! Kernel Loader Client
//!
//! Client for communicating with the aegis-kernel-loader privileged service.
//! Used to apply AppArmor profiles, nftables rules, and systemd scope properties.

use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader};
use tokio::net::UnixStream;
use tracing::{debug, warn};

use crate::error::{AegisError, Result};
use crate::run_policy::{AppArmorProfile, NftablesRuleset};

/// Default kernel loader socket path
const DEFAULT_SOCKET: &str = "/run/aegis/kernel-loader.sock";

/// Client for the aegis-kernel-loader service
pub struct KernelLoaderClient {
    socket_path: PathBuf,
    timeout_secs: u64,
}

impl KernelLoaderClient {
    /// Create a new kernel loader client
    pub fn new(socket_path: Option<PathBuf>) -> Self {
        Self {
            socket_path: socket_path.unwrap_or_else(|| PathBuf::from(DEFAULT_SOCKET)),
            timeout_secs: 30,
        }
    }

    /// Check if the kernel loader is available
    pub fn is_available(&self) -> bool {
        self.socket_path.exists()
    }

    /// Send an RPC request to the kernel loader
    async fn send_request(
        &self,
        method: &str,
        params: serde_json::Value,
    ) -> Result<serde_json::Value> {
        let request = serde_json::json!({
            "jsonrpc": "2.0",
            "method": method,
            "params": params,
            "id": 1
        });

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

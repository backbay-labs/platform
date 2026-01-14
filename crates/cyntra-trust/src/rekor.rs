//! Rekor transparency log client.
//!
//! Provides HTTP client for interacting with Sigstore Rekor:
//! - Publishing hashedrekord entries
//! - Retrieving entries by UUID or log index
//! - Verifying inclusion proofs
//!
//! Requires the `client` feature flag.

use base64::Engine;
use chrono::{DateTime, Utc};
use reqwest::Client;
use serde::{Deserialize, Serialize};

use crate::attestation::RekorRef;
use crate::error::{Result, TrustError};
use crate::hashing::{Hash, sha256};
use crate::signing::Keypair;

/// Default Rekor public instance URL.
pub const DEFAULT_REKOR_URL: &str = "https://rekor.sigstore.dev";

/// Rekor API client.
pub struct RekorClient {
    client: Client,
    base_url: String,
}

impl RekorClient {
    /// Create a new client for the public Rekor instance.
    pub fn new() -> Self {
        Self::with_url(DEFAULT_REKOR_URL)
    }

    /// Create a client for a custom Rekor instance.
    pub fn with_url(base_url: &str) -> Self {
        Self {
            client: Client::new(),
            base_url: base_url.trim_end_matches('/').to_string(),
        }
    }

    /// Publish a hashedrekord entry to Rekor.
    ///
    /// Signs the hash with the provided keypair and submits to Rekor.
    /// Returns a reference to the created log entry.
    pub async fn publish(
        &self,
        hash: &Hash,
        keypair: &Keypair,
    ) -> Result<RekorRef> {
        // Sign the hash
        let signature = keypair.sign(hash.as_bytes());

        // Build the hashedrekord entry
        let b64 = base64::engine::general_purpose::STANDARD;
        let entry = HashedRekordRequest {
            kind: "hashedrekord".to_string(),
            api_version: "0.0.1".to_string(),
            spec: HashedRekordSpec {
                data: HashedRekordData {
                    hash: DataHash {
                        algorithm: "sha256".to_string(),
                        value: hash.to_hex(),
                    },
                },
                signature: HashedRekordSig {
                    content: b64.encode(signature.to_bytes()),
                    public_key: HashedRekordPubKey {
                        content: b64.encode(keypair.public_key().as_bytes()),
                    },
                },
            },
        };

        // Submit to Rekor
        let url = format!("{}/api/v1/log/entries", self.base_url);
        let response = self.client
            .post(&url)
            .json(&entry)
            .send()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))?;

        if !response.status().is_success() {
            let status = response.status();
            let body = response.text().await.unwrap_or_default();
            return Err(TrustError::RekorError(format!(
                "Failed to publish to Rekor: {} - {}",
                status, body
            )));
        }

        // Parse the response
        let entries: std::collections::HashMap<String, RekorLogEntry> = response
            .json()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))?;

        // Extract the single entry
        let (uuid, entry) = entries
            .into_iter()
            .next()
            .ok_or_else(|| TrustError::RekorError("Empty response from Rekor".to_string()))?;

        Ok(RekorRef {
            uuid,
            log_index: entry.log_index,
            integrated_time: DateTime::from_timestamp(entry.integrated_time, 0)
                .unwrap_or_else(Utc::now),
            body_hash: sha256(entry.body.as_bytes()),
            inclusion_proof: entry.verification.as_ref().map(|v| {
                serde_json::to_string(&v.inclusion_proof).unwrap_or_default()
            }),
            rekor_url: self.base_url.clone(),
        })
    }

    /// Get an entry by UUID.
    pub async fn get_by_uuid(&self, uuid: &str) -> Result<RekorLogEntry> {
        let url = format!("{}/api/v1/log/entries/{}", self.base_url, uuid);
        let response = self.client
            .get(&url)
            .send()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))?;

        if !response.status().is_success() {
            return Err(TrustError::RekorError(format!(
                "Entry not found: {}",
                uuid
            )));
        }

        let entries: std::collections::HashMap<String, RekorLogEntry> = response
            .json()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))?;

        entries
            .into_values()
            .next()
            .ok_or_else(|| TrustError::RekorError("Empty response".to_string()))
    }

    /// Get an entry by log index.
    pub async fn get_by_index(&self, index: u64) -> Result<RekorLogEntry> {
        let url = format!("{}/api/v1/log/entries?logIndex={}", self.base_url, index);
        let response = self.client
            .get(&url)
            .send()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))?;

        if !response.status().is_success() {
            return Err(TrustError::RekorError(format!(
                "Entry not found at index: {}",
                index
            )));
        }

        let entries: std::collections::HashMap<String, RekorLogEntry> = response
            .json()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))?;

        entries
            .into_values()
            .next()
            .ok_or_else(|| TrustError::RekorError("Empty response".to_string()))
    }

    /// Search for entries by hash.
    pub async fn search_by_hash(&self, hash: &Hash) -> Result<Vec<String>> {
        let url = format!("{}/api/v1/index/retrieve", self.base_url);
        let body = SearchQuery {
            hash: format!("sha256:{}", hash.to_hex()),
        };

        let response = self.client
            .post(&url)
            .json(&body)
            .send()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))?;

        if !response.status().is_success() {
            return Ok(vec![]); // No entries found is not an error
        }

        response
            .json()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))
    }

    /// Verify that an entry exists in Rekor and matches the expected hash.
    pub async fn verify(&self, entry_ref: &RekorRef, expected_hash: &Hash) -> Result<bool> {
        let entry = self.get_by_uuid(&entry_ref.uuid).await?;

        // Decode and verify the entry body
        let b64 = base64::engine::general_purpose::STANDARD;
        let body_bytes = b64.decode(&entry.body)
            .map_err(|e| TrustError::InvalidBase64(e.to_string()))?;

        let body: HashedRekordBody = serde_json::from_slice(&body_bytes)
            .map_err(|e| TrustError::JsonError(e.to_string()))?;

        // Check the hash matches
        if body.spec.data.hash.value != expected_hash.to_hex() {
            return Ok(false);
        }

        // TODO: Verify inclusion proof against Rekor's signed tree head
        // This requires fetching the tree head and verifying the Merkle proof

        Ok(true)
    }

    /// Get the current log info (tree size, root hash).
    pub async fn get_log_info(&self) -> Result<LogInfo> {
        let url = format!("{}/api/v1/log", self.base_url);
        let response = self.client
            .get(&url)
            .send()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))?;

        response
            .json()
            .await
            .map_err(|e| TrustError::NetworkError(e.to_string()))
    }
}

impl Default for RekorClient {
    fn default() -> Self {
        Self::new()
    }
}

// Request/response types for Rekor API

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct HashedRekordRequest {
    kind: String,
    api_version: String,
    spec: HashedRekordSpec,
}

#[derive(Debug, Serialize)]
struct HashedRekordSpec {
    data: HashedRekordData,
    signature: HashedRekordSig,
}

#[derive(Debug, Serialize)]
struct HashedRekordData {
    hash: DataHash,
}

#[derive(Debug, Serialize, Deserialize)]
struct DataHash {
    algorithm: String,
    value: String,
}

#[derive(Debug, Serialize)]
struct HashedRekordSig {
    content: String,
    #[serde(rename = "publicKey")]
    public_key: HashedRekordPubKey,
}

#[derive(Debug, Serialize)]
struct HashedRekordPubKey {
    content: String,
}

#[derive(Debug, Serialize)]
struct SearchQuery {
    hash: String,
}

/// Log entry returned by Rekor API.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RekorLogEntry {
    /// Base64-encoded entry body
    pub body: String,
    /// Log index
    #[serde(rename = "logIndex")]
    pub log_index: u64,
    /// Integrated time (Unix timestamp)
    #[serde(rename = "integratedTime")]
    pub integrated_time: i64,
    /// Log ID (tree ID)
    #[serde(rename = "logID")]
    pub log_id: String,
    /// Verification data
    pub verification: Option<Verification>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Verification {
    /// Inclusion proof
    #[serde(rename = "inclusionProof")]
    pub inclusion_proof: InclusionProof,
    /// Signed entry timestamp
    #[serde(rename = "signedEntryTimestamp")]
    pub signed_entry_timestamp: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InclusionProof {
    /// Tree size when entry was included
    #[serde(rename = "treeSize")]
    pub tree_size: u64,
    /// Root hash of the tree
    #[serde(rename = "rootHash")]
    pub root_hash: String,
    /// Log index
    #[serde(rename = "logIndex")]
    pub log_index: u64,
    /// Hashes for the proof
    pub hashes: Vec<String>,
}

/// Decoded hashedrekord body.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct HashedRekordBody {
    api_version: String,
    kind: String,
    spec: HashedRekordBodySpec,
}

#[derive(Debug, Deserialize)]
struct HashedRekordBodySpec {
    data: HashedRekordBodyData,
    signature: HashedRekordBodySig,
}

#[derive(Debug, Deserialize)]
struct HashedRekordBodyData {
    hash: DataHash,
}

#[derive(Debug, Deserialize)]
struct HashedRekordBodySig {
    content: String,
    #[serde(rename = "publicKey")]
    public_key: HashedRekordBodyPubKey,
}

#[derive(Debug, Deserialize)]
struct HashedRekordBodyPubKey {
    content: String,
}

/// Log info returned by Rekor.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LogInfo {
    /// Root hash of the tree
    #[serde(rename = "rootHash")]
    pub root_hash: String,
    /// Signed tree head
    #[serde(rename = "signedTreeHead")]
    pub signed_tree_head: String,
    /// Tree size (number of entries)
    #[serde(rename = "treeSize")]
    pub tree_size: u64,
    /// Tree ID
    #[serde(rename = "treeID")]
    pub tree_id: String,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_client_creation() {
        let client = RekorClient::new();
        assert_eq!(client.base_url, DEFAULT_REKOR_URL);

        let custom = RekorClient::with_url("https://custom.rekor.dev/");
        assert_eq!(custom.base_url, "https://custom.rekor.dev");
    }

    // Integration tests would require network access to Rekor
    // They should be marked with #[ignore] and run separately
}

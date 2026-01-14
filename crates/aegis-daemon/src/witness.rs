//! Witness Protocol
//!
//! Remote witness service for attestation and liveness challenges.

use std::time::Duration;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use tracing::{debug, info, warn};

use crate::attestation::TpmAttestation;
use crate::config::WitnessConfig;
use crate::error::{AegisError, Result};

/// Witness client for attestation and challenge responses
#[derive(Clone)]
pub struct WitnessClient {
    config: WitnessConfig,
    client: reqwest::Client,
}

impl WitnessClient {
    pub fn new(config: WitnessConfig) -> Self {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        Self { config, client }
    }

    pub fn challenge_interval(&self) -> Duration {
        Duration::from_secs(self.config.challenge_interval_seconds)
    }

    /// Send an attestation to the witness endpoint
    pub async fn attest(&self, ledger_root: &str, incident_id: Option<String>) -> Result<()> {
        if !self.config.enabled {
            return Ok(());
        }

        let quote = match TpmAttestation::generate_quote(ledger_root) {
            Some(quote) => quote,
            None => {
                warn!("TPM quote unavailable; skipping witness attestation");
                return Ok(());
            }
        };

        let attestation = WitnessAttestation {
            node_id: self.config.node_id.clone(),
            tpm_quote: quote,
            ledger_root: ledger_root.to_string(),
            incident_id,
            timestamp: Utc::now(),
        };

        let mut request = self.client.post(&self.config.endpoint).json(&attestation);
        if let Some(token) = &self.config.auth_token {
            request = request.bearer_auth(token);
        }

        let response = request.send().await
            .map_err(|e| AegisError::Attestation(format!("Witness request failed: {}", e)))?;

        if !response.status().is_success() {
            return Err(AegisError::Attestation(format!(
                "Witness rejected attestation: {}",
                response.status()
            )));
        }

        info!("Witness attestation submitted");
        Ok(())
    }

    /// Respond to a witness challenge with a fresh TPM quote
    pub async fn respond_challenge(
        &self,
        challenge: WitnessChallenge,
        ledger_root: &str,
    ) -> Result<ChallengeResponse> {
        let quote = TpmAttestation::generate_quote(&challenge.nonce)
            .ok_or_else(|| AegisError::Attestation("Failed to generate TPM quote".to_string()))?;

        debug!("Responded to witness challenge");
        Ok(ChallengeResponse {
            tpm_quote: quote,
            ledger_root: ledger_root.to_string(),
        })
    }
}

/// Attestation request to witness
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WitnessAttestation {
    /// Node identifier
    pub node_id: String,
    /// TPM quote with nonce = ledger_root
    pub tpm_quote: crate::attestation::TpmQuote,
    /// Current ledger root hash
    pub ledger_root: String,
    /// Active incident (if any)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub incident_id: Option<String>,
    /// Timestamp
    pub timestamp: DateTime<Utc>,
}

/// Witness challenge (verify liveness)
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WitnessChallenge {
    /// Random nonce for fresh quote
    pub nonce: String,
    /// Challenge expiry
    pub expires_at: DateTime<Utc>,
}

/// Challenge response to witness
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ChallengeResponse {
    /// Fresh TPM quote with challenge nonce
    pub tpm_quote: crate::attestation::TpmQuote,
    /// Current ledger root
    pub ledger_root: String,
}

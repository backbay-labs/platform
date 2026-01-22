use std::path::Path;

use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};

fn default_witness_quorum() -> usize {
    1
}

/// Trust bundle for "mesh-grade" verification.
///
/// This is intentionally conservative: when a list is non-empty, values must be
/// present in that list (explicit allowlist). When a list is empty, the bundle
/// does not constrain that dimension (MVP/dev mode).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrustBundle {
    /// Optional schema tag for forwards compatibility (not enforced today).
    #[serde(default)]
    pub schema: Option<String>,

    /// Allowed log IDs (checkpoint operator node IDs).
    #[serde(default)]
    pub allowed_log_ids: Vec<String>,

    /// Allowed witness node IDs for checkpoint co-signing.
    #[serde(default)]
    pub allowed_witness_node_ids: Vec<String>,

    /// Allowed run receipt signer node IDs.
    #[serde(default)]
    pub allowed_receipt_signer_node_ids: Vec<String>,

    /// Allowed kernel-loader signer node IDs for per-run enforcement templates.
    #[serde(default)]
    pub allowed_kernel_loader_signer_node_ids: Vec<String>,

    /// Required run receipt enforcement tiers (reject best-effort receipts).
    ///
    /// When non-empty, receipts must include an `enforcement_tier` and it must match
    /// one of these values (e.g. "linux_kernel_enforced").
    #[serde(default)]
    pub required_receipt_enforcement_tiers: Vec<String>,

    /// Require kernel-loader signatures on kernel enforcement payloads included in receipts.
    ///
    /// When enabled, verifiers must check `kernel_network_enforcement.*.kernel_loader_signature`
    /// and reject receipts that omit them.
    #[serde(default)]
    pub require_kernel_loader_signatures: bool,

    /// Required number of *distinct* allowed witness signatures on a checkpoint.
    #[serde(default = "default_witness_quorum")]
    pub witness_quorum: usize,
}

impl TrustBundle {
    pub fn load(path: impl AsRef<Path>) -> Result<Self> {
        let bytes = std::fs::read(&path)
            .with_context(|| format!("failed to read trust bundle: {}", path.as_ref().display()))?;
        let bundle: Self = serde_json::from_slice(&bytes).context("invalid trust bundle JSON")?;
        bundle.validate().context("invalid trust bundle")?;
        Ok(bundle)
    }

    pub fn validate(&self) -> Result<()> {
        if self.witness_quorum == 0 {
            anyhow::bail!("witness_quorum must be >= 1");
        }

        // A quorum without an allowlist is trivially Sybil-able; require explicit
        // membership when asking for >1 witness.
        if self.witness_quorum > 1 && self.allowed_witness_node_ids.is_empty() {
            anyhow::bail!("witness_quorum > 1 requires allowed_witness_node_ids");
        }

        if !self.allowed_witness_node_ids.is_empty()
            && self.witness_quorum > self.allowed_witness_node_ids.len()
        {
            anyhow::bail!(
                "witness_quorum ({}) exceeds allowed_witness_node_ids ({})",
                self.witness_quorum,
                self.allowed_witness_node_ids.len()
            );
        }

        if self.require_kernel_loader_signatures && self.allowed_kernel_loader_signer_node_ids.is_empty()
        {
            anyhow::bail!("require_kernel_loader_signatures requires allowed_kernel_loader_signer_node_ids");
        }

        Ok(())
    }

    pub fn log_id_allowed(&self, log_id: &str) -> bool {
        self.allowed_log_ids.is_empty() || self.allowed_log_ids.iter().any(|v| v == log_id)
    }

    pub fn witness_allowed(&self, witness_node_id: &str) -> bool {
        self.allowed_witness_node_ids.is_empty()
            || self
                .allowed_witness_node_ids
                .iter()
                .any(|v| v == witness_node_id)
    }

    pub fn receipt_signer_allowed(&self, signer_node_id: &str) -> bool {
        self.allowed_receipt_signer_node_ids.is_empty()
            || self
                .allowed_receipt_signer_node_ids
                .iter()
                .any(|v| v == signer_node_id)
    }

    pub fn kernel_loader_signer_allowed(&self, signer_node_id: &str) -> bool {
        self.allowed_kernel_loader_signer_node_ids.is_empty()
            || self
                .allowed_kernel_loader_signer_node_ids
                .iter()
                .any(|v| v == signer_node_id)
    }

    pub fn receipt_enforcement_tier_allowed(&self, tier: &str) -> bool {
        self.required_receipt_enforcement_tiers.is_empty()
            || self.required_receipt_enforcement_tiers.iter().any(|v| v == tier)
    }
}

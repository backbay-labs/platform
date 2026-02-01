//! RunReceipt types and signing

use serde::{Deserialize, Serialize};
use serde_json::Value as JsonValue;

use crate::error::Result;
use crate::signing::{Keypair, PublicKey, Signature, verify_signature};
use crate::hashing::{Hash, sha256, keccak256};

/// Risk classification level
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RiskLevel {
    Low,
    Medium,
    High,
    Critical,
}

/// Universe identifier
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct UniverseRef {
    pub id: String,
    pub name: String,
}

/// World identifier
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct WorldRef {
    pub id: String,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub version: Option<String>,
}

/// Run identifier
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RunRef {
    pub id: String,
    /// ISO-8601 timestamp string (kept as string for cross-language hash stability).
    pub timestamp: String,
    pub git_sha: String,
    /// Toolchain identifier (open string; do not treat unknown values as errors).
    pub toolchain: String,
}

/// Artifact hashes
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Artifacts {
    pub manifest_hash: Hash,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub proof_hash: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub primary_asset_hash: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ledger_root: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bundle_hash: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bundle_uri: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bundle_size_bytes: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub bundle_sig: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub ipfs_cid: Option<String>,
}

/// Verdict result
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Verdict {
    pub passed: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub gate_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scores: Option<JsonValue>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub threshold: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub risk_classification: Option<RiskLevel>,
}

/// Play session stream reference
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PlayStream {
    pub provider: String,
    pub room_id: String,
}

/// Play session metadata
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PlaySession {
    pub title_id: String,
    pub session_id: String,
    pub mode: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub engine: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub engine_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub scenario_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub park_name: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub save_base_hash: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub save_final_hash: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub control_api_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub control_api_hash: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub capability_grants_hash: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub asset_pack_hash: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub stream: Option<PlayStream>,
}

/// Violation reference
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ViolationRef {
    pub guard: String,
    pub severity: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub action: Option<String>,
}

/// System attestation from NixOS/Aegis daemon
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SystemAttestation {
    /// NixOS system closure hash (from nix-store --query --hash /run/current-system)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nixos_system_hash: Option<String>,
    /// Hash of NixOS flake.lock for reproducibility
    #[serde(skip_serializing_if = "Option::is_none")]
    pub nixos_config_hash: Option<String>,
    /// Kernel version
    pub kernel_version: String,
    /// Aegis daemon version
    pub aegis_daemon_version: String,
    /// System boot timestamp
    #[serde(skip_serializing_if = "Option::is_none")]
    pub boot_timestamp: Option<String>,
    /// Hardware ID (TPM attestation if available)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hardware_id: Option<String>,
    /// CPU model for environment fingerprinting
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cpu_model: Option<String>,
    /// When attestation was collected
    pub attested_at: String,
}

impl SystemAttestation {
    /// Check if running on NixOS
    pub fn is_nixos(&self) -> bool {
        self.nixos_system_hash.is_some()
    }
}

/// Aegis ledger root for verifiable execution
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AegisLedgerRef {
    /// Merkle root of event hashes
    pub ledger_root: String,
    /// Number of events in the run
    pub event_count: usize,
    /// Number of policy violations
    pub violation_count: usize,
}

/// Provenance information
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Provenance {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub kernel_version: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub provider: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub provider_attestation: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub policy_hash: Option<Hash>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lease_hash: Option<Hash>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub violations: Vec<ViolationRef>,
    /// System attestation from Aegis daemon
    #[serde(skip_serializing_if = "Option::is_none")]
    pub system_attestation: Option<SystemAttestation>,
    /// Aegis ledger root for verifiable execution trail
    #[serde(skip_serializing_if = "Option::is_none")]
    pub aegis_ledger: Option<AegisLedgerRef>,
}

/// RunReceipt v2 (unsigned)
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct RunReceipt {
    pub version: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub receipt_id: Option<String>,
    pub universe: UniverseRef,
    pub world: WorldRef,
    pub run: RunRef,
    pub artifacts: Artifacts,
    pub verdict: Verdict,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub play: Option<PlaySession>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub provenance: Option<Provenance>,
}

impl RunReceipt {
    /// Serialize to canonical JSON (sorted keys, no extra whitespace)
    pub fn to_canonical_json(&self) -> Result<String> {
        // NOTE: canonical JSON for hashing/signatures should reflect only the hashable receipt core.
        // Any appended references (attestations, transparency logs, signatures, etc.) must live
        // outside the hashable receipt, otherwise onchain anchoring becomes circular.
        let value = serde_json::to_value(self)?;
        crate::canonical_json::canonicalize(&value)
    }

    /// Compute SHA-256 hash of canonical JSON
    pub fn hash_sha256(&self) -> Result<Hash> {
        let canonical = self.to_canonical_json()?;
        Ok(sha256(canonical.as_bytes()))
    }

    /// Compute Keccak-256 hash of canonical JSON (for Ethereum)
    pub fn hash_keccak256(&self) -> Result<Hash> {
        let canonical = self.to_canonical_json()?;
        Ok(keccak256(canonical.as_bytes()))
    }
}

/// Signatures on a receipt
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Signatures {
    pub kernel: Signature,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub verifier: Option<Signature>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub provider: Option<Signature>,
}

/// Signed RunReceipt
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct SignedRunReceipt {
    pub receipt: RunReceipt,
    pub signatures: Signatures,
}

impl SignedRunReceipt {
    /// Sign a receipt with the kernel keypair
    pub fn sign(receipt: RunReceipt, kernel_keypair: &Keypair) -> Result<Self> {
        let canonical = receipt.to_canonical_json()?;
        let kernel_sig = kernel_keypair.sign(canonical.as_bytes());

        Ok(Self {
            receipt,
            signatures: Signatures {
                kernel: kernel_sig,
                verifier: None,
                provider: None,
            },
        })
    }

    /// Add verifier signature
    pub fn add_verifier_signature(&mut self, verifier_keypair: &Keypair) -> Result<()> {
        let canonical = self.receipt.to_canonical_json()?;
        self.signatures.verifier = Some(verifier_keypair.sign(canonical.as_bytes()));
        Ok(())
    }

    /// Add provider signature
    pub fn add_provider_signature(&mut self, provider_keypair: &Keypair) -> Result<()> {
        let canonical = self.receipt.to_canonical_json()?;
        self.signatures.provider = Some(provider_keypair.sign(canonical.as_bytes()));
        Ok(())
    }

    /// Verify all signatures
    pub fn verify(&self, public_keys: &PublicKeySet) -> VerificationResult {
        let canonical = match self.receipt.to_canonical_json() {
            Ok(c) => c,
            Err(e) => {
                return VerificationResult {
                    valid: false,
                    kernel_sig_valid: false,
                    verifier_sig_valid: None,
                    provider_sig_valid: None,
                    errors: vec![format!("Failed to serialize receipt: {}", e)],
                };
            }
        };
        let message = canonical.as_bytes();

        let mut result = VerificationResult {
            valid: true,
            kernel_sig_valid: false,
            verifier_sig_valid: None,
            provider_sig_valid: None,
            errors: vec![],
        };

        // Verify kernel signature (required)
        result.kernel_sig_valid = verify_signature(
            &public_keys.kernel,
            message,
            &self.signatures.kernel,
        );
        if !result.kernel_sig_valid {
            result.valid = false;
            result.errors.push("Invalid kernel signature".to_string());
        }

        // Verify verifier signature (optional)
        if let (Some(sig), Some(pk)) = (&self.signatures.verifier, &public_keys.verifier) {
            let valid = verify_signature(pk, message, sig);
            result.verifier_sig_valid = Some(valid);
            if !valid {
                result.valid = false;
                result.errors.push("Invalid verifier signature".to_string());
            }
        }

        // Verify provider signature (optional)
        if let (Some(sig), Some(pk)) = (&self.signatures.provider, &public_keys.provider) {
            let valid = verify_signature(pk, message, sig);
            result.provider_sig_valid = Some(valid);
            if !valid {
                result.valid = false;
                result.errors.push("Invalid provider signature".to_string());
            }
        }

        result
    }

    /// Serialize to JSON
    pub fn to_json(&self) -> Result<String> {
        Ok(serde_json::to_string_pretty(self)?)
    }

    /// Parse from JSON
    pub fn from_json(json: &str) -> Result<Self> {
        Ok(serde_json::from_str(json)?)
    }
}

/// Set of public keys for verification
#[derive(Clone, Debug)]
pub struct PublicKeySet {
    pub kernel: PublicKey,
    pub verifier: Option<PublicKey>,
    pub provider: Option<PublicKey>,
}

/// Result of receipt verification
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct VerificationResult {
    pub valid: bool,
    pub kernel_sig_valid: bool,
    pub verifier_sig_valid: Option<bool>,
    pub provider_sig_valid: Option<bool>,
    pub errors: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::fs;
    use std::path::PathBuf;

    fn make_test_receipt() -> RunReceipt {
        RunReceipt {
            version: "2.0.0".to_string(),
            receipt_id: Some("test-receipt-001".to_string()),
            universe: UniverseRef {
                id: "universe-001".to_string(),
                name: "Test Universe".to_string(),
            },
            world: WorldRef {
                id: "world-001".to_string(),
                name: "Test World".to_string(),
                version: Some("1.0.0".to_string()),
            },
            run: RunRef {
                id: "run-001".to_string(),
                timestamp: "2026-01-01T00:00:00Z".to_string(),
                git_sha: "0123456789abcdef0123456789abcdef01234567".to_string(),
                toolchain: "claude".to_string(),
            },
            artifacts: Artifacts {
                manifest_hash: Hash::zero(),
                proof_hash: Some(Hash::zero()),
                primary_asset_hash: None,
                ledger_root: None,
                bundle_hash: None,
                bundle_uri: None,
                bundle_size_bytes: None,
                bundle_sig: None,
                ipfs_cid: None,
            },
            verdict: Verdict {
                passed: true,
                gate_id: Some("gate-001".to_string()),
                scores: Some(json!({"overall": 1.0})),
                threshold: Some(0.7),
                risk_classification: Some(RiskLevel::Low),
            },
            play: None,
            provenance: Some(Provenance {
                kernel_version: Some("0.1.0".to_string()),
                provider: Some("local".to_string()),
                provider_attestation: None,
                policy_hash: Some(Hash::zero()),
                lease_hash: None,
                violations: vec![],
                system_attestation: None,
                aegis_ledger: None,
            }),
        }
    }

    #[test]
    fn test_sign_and_verify() {
        let receipt = make_test_receipt();
        let kernel_kp = Keypair::generate();

        let signed = SignedRunReceipt::sign(receipt, &kernel_kp).unwrap();

        let keys = PublicKeySet {
            kernel: kernel_kp.public_key(),
            verifier: None,
            provider: None,
        };

        let result = signed.verify(&keys);
        assert!(result.valid);
        assert!(result.kernel_sig_valid);
    }

    #[test]
    fn test_sign_with_verifier() {
        let receipt = make_test_receipt();
        let kernel_kp = Keypair::generate();
        let verifier_kp = Keypair::generate();

        let mut signed = SignedRunReceipt::sign(receipt, &kernel_kp).unwrap();
        signed.add_verifier_signature(&verifier_kp).unwrap();

        let keys = PublicKeySet {
            kernel: kernel_kp.public_key(),
            verifier: Some(verifier_kp.public_key()),
            provider: None,
        };

        let result = signed.verify(&keys);
        assert!(result.valid);
        assert!(result.kernel_sig_valid);
        assert_eq!(result.verifier_sig_valid, Some(true));
    }

    #[test]
    fn test_wrong_key_fails() {
        let receipt = make_test_receipt();
        let kernel_kp = Keypair::generate();
        let wrong_kp = Keypair::generate();

        let signed = SignedRunReceipt::sign(receipt, &kernel_kp).unwrap();

        let keys = PublicKeySet {
            kernel: wrong_kp.public_key(),  // Wrong key!
            verifier: None,
            provider: None,
        };

        let result = signed.verify(&keys);
        assert!(!result.valid);
        assert!(!result.kernel_sig_valid);
        assert!(result.errors.contains(&"Invalid kernel signature".to_string()));
    }

    #[test]
    fn test_canonical_json_deterministic() {
        let receipt = make_test_receipt();
        let json1 = receipt.to_canonical_json().unwrap();
        let json2 = receipt.to_canonical_json().unwrap();
        assert_eq!(json1, json2);
    }

    #[test]
    fn test_canonical_json_sorted() {
        let receipt = make_test_receipt();
        let json = receipt.to_canonical_json().unwrap();

        // Check that keys appear in alphabetical order
        // "artifacts" should come before "provenance"
        let artifacts_pos = json.find("\"artifacts\"").unwrap();
        let provenance_pos = json.find("\"provenance\"").unwrap();
        assert!(artifacts_pos < provenance_pos);
    }

    #[test]
    fn test_serialization_roundtrip() {
        let receipt = make_test_receipt();
        let kernel_kp = Keypair::generate();
        let signed = SignedRunReceipt::sign(receipt, &kernel_kp).unwrap();

        let json = signed.to_json().unwrap();
        let restored = SignedRunReceipt::from_json(&json).unwrap();

        let keys = PublicKeySet {
            kernel: kernel_kp.public_key(),
            verifier: None,
            provider: None,
        };

        let result = restored.verify(&keys);
        assert!(result.valid);
    }

    #[test]
    fn test_receipt_hash_conformance_vector_v2() {
        let repo_root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
        let vector_path = repo_root.join("docs/architecture/test-vectors/run-receipt-v2.vector.json");
        let expected_path =
            repo_root.join("docs/architecture/test-vectors/run-receipt-v2.expected.json");

        let vector: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(vector_path).unwrap()).unwrap();
        let expected: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(expected_path).unwrap()).unwrap();

        let expected_canonical = expected["canonical_json"].as_str().unwrap();
        let expected_hash = expected["receipt_hash_sha256"].as_str().unwrap();

        let canonical = crate::canonical_json::canonicalize(&vector).unwrap();
        assert_eq!(canonical, expected_canonical);

        let actual_hash = crate::hashing::sha256(canonical.as_bytes()).to_hex_prefixed();
        assert_eq!(actual_hash, expected_hash);
    }
}

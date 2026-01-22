//! System Attestation
//!
//! Provides NixOS system hash and hardware attestation for RunReceipts.
//! 
//! TPM 2.0 attestation support (v2):
//! - Retrieves PCR values for boot measurement
//! - Generates quotes bound to ledger root
//! - Provides hardware identity via TPM EK

use std::process::Command;

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tempfile::Builder as TempDirBuilder;
use tracing::{debug, info, warn};

use crate::error::Result;

/// System attestation data for inclusion in RunReceipts
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemAttestation {
    /// NixOS system closure hash (nix-store --query --hash /run/current-system)
    pub nixos_system_hash: Option<String>,
    /// Hash of flake.lock for reproducibility
    pub nixos_config_hash: Option<String>,
    /// Kernel version
    pub kernel_version: String,
    /// Aegis daemon version
    pub aegis_daemon_version: String,
    /// System boot timestamp
    pub boot_timestamp: Option<DateTime<Utc>>,
    /// Hardware ID (TPM-based if available)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hardware_id: Option<String>,
    /// CPU model for environment fingerprinting
    #[serde(skip_serializing_if = "Option::is_none")]
    pub cpu_model: Option<String>,
    /// TPM attestation (if TPM 2.0 available)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tpm_attestation: Option<TpmAttestation>,
    /// Attestation timestamp
    pub attested_at: DateTime<Utc>,
}

/// TPM 2.0 attestation data
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TpmAttestation {
    /// TPM manufacturer
    pub manufacturer: String,
    /// TPM firmware version
    pub firmware_version: String,
    /// PCR values for boot measurement (PCR 0-7)
    pub pcr_values: Vec<PcrValue>,
    /// TPM quote (signed attestation of PCRs + nonce)
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quote: Option<TpmQuote>,
    /// Measured boot verification status
    pub measured_boot_verified: bool,
}

/// Individual PCR register value
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PcrValue {
    /// PCR index (0-23)
    pub index: u8,
    /// Hash algorithm (SHA256)
    pub algorithm: String,
    /// Digest value (hex encoded)
    pub digest: String,
}

/// TPM quote structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TpmQuote {
    /// Nonce used (typically ledger root hash)
    pub nonce: String,
    /// Quoted PCR selection
    pub pcr_selection: Vec<u8>,
    /// Quote signature (base64 encoded)
    pub signature: String,
    /// Attestation data (base64 encoded)
    pub attestation_data: String,
    /// When the quote was generated
    pub quoted_at: DateTime<Utc>,
}

impl SystemAttestation {
    /// Collect system attestation data
    pub fn collect() -> Result<Self> {
        let nixos_system_hash = get_nixos_system_hash();
        let nixos_config_hash = get_nixos_config_hash();
        let kernel_version = get_kernel_version();
        let boot_timestamp = get_boot_timestamp();
        let cpu_model = get_cpu_model();
        let tpm_attestation = TpmAttestation::collect();
        let hardware_id = tpm_attestation.as_ref().map(|t| t.get_hardware_id());

        Ok(Self {
            nixos_system_hash,
            nixos_config_hash,
            kernel_version,
            aegis_daemon_version: env!("CARGO_PKG_VERSION").to_string(),
            boot_timestamp,
            hardware_id,
            cpu_model,
            tpm_attestation,
            attested_at: Utc::now(),
        })
    }

    /// Collect with a quote bound to a specific nonce (e.g., ledger root)
    pub fn collect_with_quote(nonce: &str) -> Result<Self> {
        let mut attestation = Self::collect()?;
        
        // Generate TPM quote bound to nonce
        if let Some(ref mut tpm) = attestation.tpm_attestation {
            tpm.quote = TpmAttestation::generate_quote(nonce);
        }
        
        Ok(attestation)
    }

    /// Create a minimal attestation for non-NixOS systems
    pub fn minimal() -> Self {
        Self {
            nixos_system_hash: None,
            nixos_config_hash: None,
            kernel_version: get_kernel_version(),
            aegis_daemon_version: env!("CARGO_PKG_VERSION").to_string(),
            boot_timestamp: get_boot_timestamp(),
            hardware_id: None,
            cpu_model: get_cpu_model(),
            tpm_attestation: None,
            attested_at: Utc::now(),
        }
    }

    /// Check if running on NixOS
    pub fn is_nixos(&self) -> bool {
        self.nixos_system_hash.is_some()
    }

    /// Check if TPM attestation is available
    pub fn has_tpm(&self) -> bool {
        self.tpm_attestation.is_some()
    }

    /// Check if measured boot is verified
    pub fn measured_boot_verified(&self) -> bool {
        self.tpm_attestation
            .as_ref()
            .map(|t| t.measured_boot_verified)
            .unwrap_or(false)
    }

    /// Get a hash of this attestation for inclusion in receipts
    pub fn hash(&self) -> String {
        let json = serde_json::to_string(self).unwrap_or_default();
        let mut hasher = Sha256::new();
        hasher.update(json.as_bytes());
        format!("{:x}", hasher.finalize())
    }
}

impl TpmAttestation {
    /// Collect TPM attestation data
    pub fn collect() -> Option<Self> {
        // Check if TPM device exists
        if !std::path::Path::new("/dev/tpm0").exists() 
            && !std::path::Path::new("/dev/tpmrm0").exists() {
            debug!("No TPM device found");
            return None;
        }

        info!("TPM device detected, collecting attestation");

        // Get TPM info using tpm2-tools
        let (manufacturer, firmware_version) = get_tpm_info().unwrap_or_else(|| {
            ("Unknown".to_string(), "Unknown".to_string())
        });

        // Read PCR values
        let pcr_values = read_pcr_values();

        // Check measured boot status
        let measured_boot_verified = verify_measured_boot(&pcr_values);

        Some(Self {
            manufacturer,
            firmware_version,
            pcr_values,
            quote: None, // Generated on demand with nonce
            measured_boot_verified,
        })
    }

    /// Generate a TPM quote bound to a nonce
    pub fn generate_quote(nonce: &str) -> Option<TpmQuote> {
        let dir = TempDirBuilder::new()
            .prefix("aegis-tpm-quote-")
            .tempdir()
            .ok()?;
        let attest_path = dir.path().join("quote_attest.bin");
        let sig_path = dir.path().join("quote_sig.bin");
        let pcr_path = dir.path().join("quote_pcr.bin");

        // Use tpm2_quote to generate a signed quote
        // PCR selection: PCRs 0-7 (boot measurements)
        let output = Command::new("tpm2_quote")
            .arg("--key-context")
            .arg("/var/lib/aegis/tpm/ak.ctx")
            .arg("--pcr-list")
            .arg("sha256:0,1,2,3,4,5,6,7")
            .arg("--qualification")
            .arg(nonce)
            .arg("--message")
            .arg(&attest_path)
            .arg("--signature")
            .arg(&sig_path)
            .arg("--pcr")
            .arg(&pcr_path)
            .output()
            .ok()?;

        if !output.status.success() {
            warn!("tpm2_quote failed: {}", String::from_utf8_lossy(&output.stderr));
            return None;
        }

        // Read the generated files
        let attestation_data = std::fs::read(attest_path)
            .ok()
            .map(|d| base64_encode(&d))?;
        let signature = std::fs::read(sig_path)
            .ok()
            .map(|d| base64_encode(&d))?;

        info!("Generated TPM quote bound to nonce");

        Some(TpmQuote {
            nonce: nonce.to_string(),
            pcr_selection: vec![0, 1, 2, 3, 4, 5, 6, 7],
            signature,
            attestation_data,
            quoted_at: Utc::now(),
        })
    }

    /// Get a hardware ID derived from TPM endorsement key
    pub fn get_hardware_id(&self) -> String {
        // Read EK public key and hash it for a stable hardware ID
        let dir = match TempDirBuilder::new().prefix("aegis-tpm-ek-").tempdir() {
            Ok(d) => d,
            Err(_) => {
                return format!("tpm:{}:{}", self.manufacturer, self.firmware_version);
            }
        };
        let ek_pub_path = dir.path().join("ek.pub");

        if let Ok(output) = Command::new("tpm2_readpublic")
            .arg("-c")
            .arg("0x81010001")
            .arg("-o")
            .arg(&ek_pub_path)
            .output()
        {
            if output.status.success() {
                if let Ok(ek_pub) = std::fs::read(ek_pub_path) {
                    let mut hasher = Sha256::new();
                    hasher.update(&ek_pub);
                    return format!("tpm:sha256:{:x}", hasher.finalize());
                }
            }
        }
        
        // Fallback: use manufacturer + firmware as identifier
        format!("tpm:{}:{}", self.manufacturer, self.firmware_version)
    }
}

/// Get NixOS system closure hash
fn get_nixos_system_hash() -> Option<String> {
    // Check if we're on NixOS
    if !std::path::Path::new("/run/current-system").exists() {
        debug!("Not running on NixOS (no /run/current-system)");
        return None;
    }

    let output = Command::new("nix-store")
        .args(["--query", "--hash", "/run/current-system"])
        .output()
        .ok()?;

    if output.status.success() {
        let hash = String::from_utf8_lossy(&output.stdout).trim().to_string();
        debug!("NixOS system hash: {}", hash);
        Some(hash)
    } else {
        warn!("Failed to get NixOS system hash");
        None
    }
}

/// Get hash of NixOS flake.lock
fn get_nixos_config_hash() -> Option<String> {
    // Common locations for flake.lock
    let paths = [
        "/etc/nixos/flake.lock",
        "/run/current-system/flake.lock",
    ];

    for path in paths {
        if let Ok(content) = std::fs::read(path) {
            let mut hasher = Sha256::new();
            hasher.update(&content);
            let hash = format!("{:x}", hasher.finalize());
            debug!("NixOS config hash from {}: {}", path, hash);
            return Some(hash);
        }
    }

    None
}

/// Get kernel version
fn get_kernel_version() -> String {
    std::fs::read_to_string("/proc/version")
        .map(|v| {
            // Extract just the version number
            v.split_whitespace()
                .nth(2)
                .unwrap_or(&v)
                .to_string()
        })
        .unwrap_or_else(|_| "unknown".to_string())
}

/// Get system boot timestamp
fn get_boot_timestamp() -> Option<DateTime<Utc>> {
    // Read uptime and compute boot time
    let uptime_str = std::fs::read_to_string("/proc/uptime").ok()?;
    let uptime_secs: f64 = uptime_str
        .split_whitespace()
        .next()?
        .parse()
        .ok()?;

    let boot_time = Utc::now() - chrono::Duration::seconds(uptime_secs as i64);
    Some(boot_time)
}

/// Get CPU model
fn get_cpu_model() -> Option<String> {
    let cpuinfo = std::fs::read_to_string("/proc/cpuinfo").ok()?;
    
    for line in cpuinfo.lines() {
        if line.starts_with("model name") {
            return line.split(':').nth(1).map(|s| s.trim().to_string());
        }
    }

    None
}

/// Get TPM manufacturer and firmware version
fn get_tpm_info() -> Option<(String, String)> {
    let output = Command::new("tpm2_getcap")
        .args(["properties-fixed"])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut manufacturer = String::new();
    let mut firmware = String::new();

    for line in stdout.lines() {
        if line.contains("TPM2_PT_MANUFACTURER") {
            // Extract manufacturer string
            if let Some(val) = line.split(':').nth(1) {
                manufacturer = val.trim().to_string();
            }
        } else if line.contains("TPM2_PT_FIRMWARE_VERSION") {
            if let Some(val) = line.split(':').nth(1) {
                firmware = val.trim().to_string();
            }
        }
    }

    if manufacturer.is_empty() {
        manufacturer = "Unknown".to_string();
    }
    if firmware.is_empty() {
        firmware = "Unknown".to_string();
    }

    Some((manufacturer, firmware))
}

/// Read PCR values (PCRs 0-7 for boot measurement)
fn read_pcr_values() -> Vec<PcrValue> {
    let mut pcr_values = Vec::new();

    // Try to read PCRs using tpm2_pcrread
    let output = Command::new("tpm2_pcrread")
        .args(["sha256:0,1,2,3,4,5,6,7"])
        .output();

    match output {
        Ok(output) if output.status.success() => {
            let stdout = String::from_utf8_lossy(&output.stdout);
            
            // Parse output format:
            // sha256:
            //   0 : 0x...
            //   1 : 0x...
            for line in stdout.lines() {
                let line = line.trim();
                if let Some((idx_str, digest)) = line.split_once(':') {
                    if let Ok(index) = idx_str.trim().parse::<u8>() {
                        let digest = digest.trim().trim_start_matches("0x").to_string();
                        pcr_values.push(PcrValue {
                            index,
                            algorithm: "sha256".to_string(),
                            digest,
                        });
                    }
                }
            }
        }
        _ => {
            debug!("Failed to read PCR values");
        }
    }

    pcr_values
}

/// Verify measured boot based on PCR values
fn verify_measured_boot(pcr_values: &[PcrValue]) -> bool {
    // Basic verification: check that PCRs 0-7 are not all zeros
    // (indicates boot measurements were recorded)
    
    if pcr_values.is_empty() {
        return false;
    }

    let all_zeros = pcr_values.iter().all(|pcr| {
        pcr.digest.chars().all(|c| c == '0')
    });

    if all_zeros {
        warn!("All PCR values are zero - measured boot may not be configured");
        return false;
    }

    // Check that critical PCRs (0, 2, 7) have non-zero values
    // PCR 0: BIOS/firmware
    // PCR 2: Option ROM code
    // PCR 7: Secure boot state
    let critical_pcrs = [0, 2, 7];
    for idx in critical_pcrs {
        if let Some(pcr) = pcr_values.iter().find(|p| p.index == idx) {
            if pcr.digest.chars().all(|c| c == '0') {
                debug!("Critical PCR {} is zero", idx);
                return false;
            }
        }
    }

    true
}

/// Base64 encode bytes
fn base64_encode(data: &[u8]) -> String {
    // Simple base64 encoding (could use base64 crate for better impl)
    const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    
    let mut result = Vec::with_capacity(4 * (data.len() + 2) / 3);
    
    for chunk in data.chunks(3) {
        let b0 = chunk[0] as usize;
        let b1 = chunk.get(1).copied().unwrap_or(0) as usize;
        let b2 = chunk.get(2).copied().unwrap_or(0) as usize;
        
        result.push(ALPHABET[b0 >> 2]);
        result.push(ALPHABET[((b0 & 0x03) << 4) | (b1 >> 4)]);
        
        if chunk.len() > 1 {
            result.push(ALPHABET[((b1 & 0x0f) << 2) | (b2 >> 6)]);
        } else {
            result.push(b'=');
        }
        
        if chunk.len() > 2 {
            result.push(ALPHABET[b2 & 0x3f]);
        } else {
            result.push(b'=');
        }
    }
    
    String::from_utf8(result).unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_minimal_attestation() {
        let attestation = SystemAttestation::minimal();
        assert!(!attestation.kernel_version.is_empty());
        assert!(!attestation.aegis_daemon_version.is_empty());
        assert!(attestation.tpm_attestation.is_none());
    }

    #[test]
    fn test_attestation_hash() {
        let attestation = SystemAttestation::minimal();
        let hash = attestation.hash();
        assert!(!hash.is_empty());
        assert_eq!(hash.len(), 64); // SHA-256 hex length
    }

    #[test]
    fn test_collect_attestation() {
        let attestation = SystemAttestation::collect().unwrap();
        // On most dev machines, we won't have NixOS or TPM
        // but kernel version should always work
        assert!(!attestation.kernel_version.is_empty());
    }

    #[test]
    fn test_base64_encode() {
        assert_eq!(base64_encode(b"hello"), "aGVsbG8=");
        assert_eq!(base64_encode(b"hi"), "aGk=");
        assert_eq!(base64_encode(b"a"), "YQ==");
    }

    #[test]
    fn test_tpm_attestation_methods() {
        let tpm = TpmAttestation {
            manufacturer: "TestMfg".to_string(),
            firmware_version: "1.0.0".to_string(),
            pcr_values: vec![
                PcrValue {
                    index: 0,
                    algorithm: "sha256".to_string(),
                    digest: "abc123".to_string(),
                },
            ],
            quote: None,
            measured_boot_verified: true,
        };
        
        let hw_id = tpm.get_hardware_id();
        assert!(hw_id.starts_with("tpm:"));
    }

    #[test]
    fn test_verify_measured_boot() {
        // Empty PCRs should fail
        assert!(!verify_measured_boot(&[]));
        
        // All zeros should fail
        let zero_pcrs = vec![
            PcrValue { index: 0, algorithm: "sha256".to_string(), digest: "0000".to_string() },
        ];
        assert!(!verify_measured_boot(&zero_pcrs));
        
        // Valid PCRs should pass
        let valid_pcrs = vec![
            PcrValue { index: 0, algorithm: "sha256".to_string(), digest: "abc123".to_string() },
            PcrValue { index: 2, algorithm: "sha256".to_string(), digest: "def456".to_string() },
            PcrValue { index: 7, algorithm: "sha256".to_string(), digest: "789ghi".to_string() },
        ];
        assert!(verify_measured_boot(&valid_pcrs));
    }
}

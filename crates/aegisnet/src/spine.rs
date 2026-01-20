use anyhow::{anyhow, Result};
use chrono::{DateTime, Utc};
use cyntra_trust::{Hash, Keypair, canonicalize_json, sha256, sha256_hex};
use serde_json::{Value, json};

pub const ENVELOPE_SCHEMA_V1: &str = "aegis.spine.envelope.v1";

pub fn now_rfc3339() -> String {
    DateTime::<Utc>::from(Utc::now()).to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

pub fn issuer_from_keypair(keypair: &Keypair) -> String {
    format!("aegis:ed25519:{}", keypair.public_key().to_hex())
}

pub fn parse_node_id_pubkey_hex(node_id: &str) -> Result<String> {
    let prefix = "aegis:ed25519:";
    if !node_id.starts_with(prefix) {
        return Err(anyhow!("invalid node_id (expected {prefix}...): {node_id}"));
    }
    let rest = &node_id[prefix.len()..];
    if rest.is_empty() {
        return Err(anyhow!("invalid node_id (missing pubkey hex): {node_id}"));
    }
    Ok(rest.to_string())
}

pub fn canonical_json_bytes(value: &Value) -> Result<Vec<u8>> {
    let canonical = canonicalize_json(value)?;
    Ok(canonical.into_bytes())
}

pub fn envelope_signing_bytes(envelope_without_hash_and_sig: &Value) -> Result<Vec<u8>> {
    canonical_json_bytes(envelope_without_hash_and_sig)
}

pub fn compute_envelope_hash_hex(envelope_without_hash_and_sig: &Value) -> Result<String> {
    let bytes = envelope_signing_bytes(envelope_without_hash_and_sig)?;
    Ok(sha256_hex(&bytes))
}

pub fn compute_envelope_hash(envelope_without_hash_and_sig: &Value) -> Result<Hash> {
    let bytes = envelope_signing_bytes(envelope_without_hash_and_sig)?;
    Ok(sha256(&bytes))
}

pub fn sign_envelope(keypair: &Keypair, envelope_without_hash_and_sig: &Value) -> Result<(String, String)> {
    let bytes = envelope_signing_bytes(envelope_without_hash_and_sig)?;
    let envelope_hash = sha256_hex(&bytes);
    let signature = keypair.sign(&bytes).to_hex_prefixed();
    Ok((envelope_hash, signature))
}

pub fn build_signed_envelope(
    keypair: &Keypair,
    seq: u64,
    prev_envelope_hash: Option<String>,
    fact: Value,
    issued_at: String,
) -> Result<Value> {
    let issuer = issuer_from_keypair(keypair);

    let unsigned = json!({
        "schema": ENVELOPE_SCHEMA_V1,
        "issuer": issuer,
        "seq": seq,
        "prev_envelope_hash": prev_envelope_hash,
        "issued_at": issued_at,
        "capability_token": Value::Null,
        "fact": fact,
    });

    let (envelope_hash, signature) = sign_envelope(keypair, &unsigned)?;

    let mut signed = unsigned;
    signed["envelope_hash"] = json!(envelope_hash);
    signed["signature"] = json!(signature);
    Ok(signed)
}

pub fn extract_envelope_hash(payload: &[u8]) -> Result<String> {
    let v: Value = serde_json::from_slice(payload)?;
    let envelope_hash = v
        .get("envelope_hash")
        .and_then(|h| h.as_str())
        .ok_or_else(|| anyhow!("missing envelope_hash"))?;
    Ok(envelope_hash.to_string())
}

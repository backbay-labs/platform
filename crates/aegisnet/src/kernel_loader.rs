use anyhow::{Context, Result};
use cyntra_trust::{PublicKey, Signature, canonicalize_json, sha256};
use serde_json::Value;

use crate::spine;

pub const KERNEL_LOADER_RESULT_DOMAIN: &[u8] = b"AegisKernelLoaderResultV1";

pub fn kernel_loader_result_signing_bytes(unsigned_result: &Value) -> Result<Vec<u8>> {
    let canonical =
        canonicalize_json(unsigned_result).context("canonicalize kernel-loader result")?;
    let digest = sha256(canonical.as_bytes());

    let mut msg = Vec::with_capacity(KERNEL_LOADER_RESULT_DOMAIN.len() + 1 + 32);
    msg.extend_from_slice(KERNEL_LOADER_RESULT_DOMAIN);
    msg.push(0x00);
    msg.extend_from_slice(digest.as_bytes());
    Ok(msg)
}

pub fn verify_kernel_loader_result_signature(result: &Value) -> Result<bool> {
    let obj = result
        .as_object()
        .context("kernel-loader result must be a JSON object")?;
    let signer_node_id = obj
        .get("kernel_loader_signer_node_id")
        .and_then(|v| v.as_str())
        .context("missing kernel_loader_signer_node_id")?;
    let signature_hex = obj
        .get("kernel_loader_signature")
        .and_then(|v| v.as_str())
        .context("missing kernel_loader_signature")?;

    let signer_pubkey_hex = spine::parse_node_id_pubkey_hex(signer_node_id)
        .context("invalid kernel_loader_signer_node_id")?;
    let pubkey = PublicKey::from_hex(&signer_pubkey_hex)
        .context("invalid kernel-loader signer public key")?;

    let sig = Signature::from_hex(signature_hex).context("invalid kernel-loader signature")?;

    let mut unsigned_obj = obj.clone();
    unsigned_obj.remove("kernel_loader_signature");

    let unsigned = Value::Object(unsigned_obj);
    let msg = kernel_loader_result_signing_bytes(&unsigned)?;
    Ok(pubkey.verify(&msg, &sig))
}


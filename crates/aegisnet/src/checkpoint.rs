use anyhow::{anyhow, Result};
use cyntra_trust::{Hash, Keypair, PublicKey, Signature, canonicalize_json, sha256};
use serde_json::{Value, json};

use crate::spine::{issuer_from_keypair, parse_node_id_pubkey_hex};

pub const CHECKPOINT_STATEMENT_SCHEMA_V1: &str = "aegis.spine.checkpoint_statement.v1";

pub fn checkpoint_statement(
    log_id: &str,
    checkpoint_seq: u64,
    prev_checkpoint_hash: Option<String>,
    merkle_root: String,
    tree_size: u64,
    issued_at: String,
) -> Value {
    json!({
        "schema": CHECKPOINT_STATEMENT_SCHEMA_V1,
        "log_id": log_id,
        "checkpoint_seq": checkpoint_seq,
        "prev_checkpoint_hash": prev_checkpoint_hash,
        "merkle_root": merkle_root,
        "tree_size": tree_size,
        "issued_at": issued_at,
    })
}

pub fn checkpoint_hash(statement: &Value) -> Result<Hash> {
    let canonical = canonicalize_json(statement)?;
    Ok(sha256(canonical.as_bytes()))
}

pub fn checkpoint_witness_message(checkpoint_hash: &Hash) -> Vec<u8> {
    let mut msg = Vec::with_capacity("AegisNetCheckpointHashV1".len() + 1 + 32);
    msg.extend_from_slice(b"AegisNetCheckpointHashV1");
    msg.push(0x00);
    msg.extend_from_slice(checkpoint_hash.as_bytes());
    msg
}

pub fn sign_checkpoint_statement(keypair: &Keypair, statement: &Value) -> Result<Value> {
    let hash = checkpoint_hash(statement)?;
    let msg = checkpoint_witness_message(&hash);
    let signature = keypair.sign(&msg).to_hex_prefixed();
    let witness_node_id = issuer_from_keypair(keypair);

    Ok(json!({
        "schema": "aegis.spine.witness_signature.v1",
        "witness_node_id": witness_node_id,
        "checkpoint_hash": hash.to_hex_prefixed(),
        "signature": signature,
    }))
}

pub fn verify_witness_signature(
    statement: &Value,
    witness_node_id: &str,
    signature_hex: &str,
) -> Result<bool> {
    let pubkey_hex = parse_node_id_pubkey_hex(witness_node_id)?;
    let pubkey = PublicKey::from_hex(&pubkey_hex)?;
    let signature = Signature::from_hex(signature_hex)
        .map_err(|_| anyhow!("invalid witness signature hex"))?;

    let hash = checkpoint_hash(statement)?;
    let msg = checkpoint_witness_message(&hash);
    Ok(pubkey.verify(&msg, &signature))
}

# Cyntra AegisNet MVP Loop (Plane B, Kubernetes)

**Status:** Draft  
**Date:** 2026-01-20  
**Scope:** Plane‑B (regional backbone) MVP that makes the Spine log **verifiable** inside a cluster.

This document is an “operator’s view” of a minimal AegisNet Spine loop:

1. **Publish** signed envelopes (facts) on canonical subjects
2. **Checkpoint** the ordered envelope-hash log with an RFC6962 Merkle root
3. **Witness** co-sign the checkpoint statement
4. **Prove** inclusion for any envelope hash at a checkpoint
5. **Verify** (client) witness signatures + Merkle inclusion proofs

Normative formats live in:
- `docs/specs/cyntra-aegis-spine.md` (§6.3 subjects, §7 envelope/facts, §7.6.7 checkpoints/proofs)

---

## 1) Canonical Subjects (Plane‑B)

Canonical fact envelopes:

- `aegis.spine.envelope.<fact_kind>.v1`
  - `fact_kind ∈ {incident, run, node_attestation, policy_delta, artifact_pointer, revocation, log_checkpoint, heartbeat}`

Proof request/reply (optional for MVP; HTTP is fine):

- `aegis.spine.proof.inclusion.v1`
- `aegis.spine.proof.consistency.v1`

MVP implementation detail (this repo):

- `aegis.spine.log.leaf.v1` — ordered append-only log of **envelope hashes** (payload = 32 raw bytes)
  - This is the log that gets Merkle‑checkpointed.

---

## 2) What Gets Checkpointed

The checkpointed log is an **ordered sequence** of leaf bytes:

- `leaf_bytes = envelope_hash_bytes` (32 bytes, raw)
- `LeafHash = SHA256(0x00 || leaf_bytes)`
- `NodeHash = SHA256(0x01 || left || right)`

The checkpoint fact (`aegis.spine.fact.log_checkpoint.v1`) commits to the first `tree_size` leaves via `merkle_root`.

---

## 3) Services (MVP)

### 3.1 Checkpointer (log operator)

Responsibilities:

- subscribe to `aegis.spine.envelope.>` (or consume from a JetStream stream in a later hardening pass)
- append **new** envelope hashes into the ordered log (JetStream stream)
- emit `aegis.spine.fact.log_checkpoint.v1` envelopes periodically
- request witness co-signatures before publishing checkpoints

### 3.2 Witness signer

Responsibilities:

- accept checkpoint statement signing requests
- sign `checkpoint_hash = SHA256(CCJ(checkpoint_statement))` using domain separation:
  - `b"AegisNetCheckpointHashV1" || 0x00 || checkpoint_hash_bytes`

### 3.3 Proofs API

Responsibilities:

- serve inclusion proofs for `(checkpoint_seq, envelope_hash)`
- (later) serve consistency proofs between checkpoints

---

## 4) What “Verification” Means (Client)

A client verifying that an envelope hash is committed at a checkpoint MUST:

1. Fetch the checkpoint (`aegis.spine.fact.log_checkpoint.v1`)
2. Rebuild the `checkpoint_statement` from the checkpoint fields and compute `checkpoint_hash`
3. Verify witness signatures over the domain-separated checkpoint hash
4. Fetch the inclusion proof for `(checkpoint_seq, envelope_hash)`
5. Verify inclusion proof (RFC6962 semantics) against the checkpoint’s `merkle_root`

Optional (recommended) hardening:

- verify **consistency** between successive checkpoints from the same `log_id`
- enforce a trust policy for which witness IDs are acceptable (allowlist / quorum)


# AegisNet Architecture

> Verifiable Log System on Kubernetes

AegisNet is a lightweight, cryptographically verifiable log system that makes the Aegis Spine log auditable in-cluster. It combines NATS + JetStream for message ordering with RFC 6962 (Certificate Transparency) Merkle tree proofs for cryptographic verification.

---

## High-Level Architecture

![High-Level Architecture](docs/diagrams/01-high-level-architecture.svg)

**Components:**
- **NATS JetStream** - Replayable message bus providing ordered delivery
- **Checkpointer** - Orders log entries, builds Merkle trees, emits checkpoints
- **Witness** - Co-signs checkpoint statements with independent key
- **Proofs API** - HTTP service for checkpoint retrieval and inclusion proofs
- **JetStream Storage** - Persistent streams and KV buckets for log data

---

## Service Components

### 1. Checkpointer

The **Checkpointer** is the central orchestrator that orders log entries and emits cryptographically signed checkpoints.

![Checkpointer Service](docs/diagrams/02-checkpointer.svg)

**Configuration:**
| Parameter | Default | Description |
|-----------|---------|-------------|
| `--checkpoint-every` | 10 | Min leaves before new checkpoint |
| `--checkpoint-interval-sec` | 5 | Timer between checkpoint checks |
| `--witness-timeout-sec` | 5 | Witness RPC timeout |
| `--log-seed-hex` | (secret) | Ed25519 seed for log identity |

**Resources:** CPU 100m-500m, Memory 128Mi-512Mi

---

### 2. Witness

The **Witness** provides independent co-signatures on checkpoint statements.

![Witness Service](docs/diagrams/03-witness.svg)

**Wire Format:**
```json
{
  "schema": "aegis.spine.witness_signature.v1",
  "witness_node_id": "aegis:ed25519:<pubkey-hex>",
  "checkpoint_hash": "0x...",
  "signature": "0x..."
}
```

**Resources:** CPU 50m-250m, Memory 64Mi-256Mi

---

### 3. Proofs API

The **Proofs API** serves HTTP endpoints for checkpoint retrieval and RFC 6962 inclusion proof verification.

![Proofs API Service](docs/diagrams/04-proofs-api.svg)

**Endpoints:**
| Method | Path | Description |
|--------|------|-------------|
| GET | `/healthz` | Health check |
| GET | `/v1/checkpoints/latest` | Latest checkpoint envelope |
| GET | `/v1/checkpoints/:seq` | Checkpoint by sequence |
| GET | `/v1/proofs/inclusion` | RFC 6962 inclusion proof |
| GET | `/v1/logs/:log_id/checkpoints/*` | Log-scoped queries |

**Inclusion Proof Response:**
```json
{
  "schema": "aegis.spine.proof.inclusion.v1",
  "log_id": "aegis:ed25519:...",
  "checkpoint_seq": 123,
  "tree_size": 456,
  "log_index": 455,
  "envelope_hash": "0x...",
  "audit_path": ["0x...", "0x...", ...]
}
```

**Resources:** CPU 50m-500m, Memory 128Mi-512Mi

---

## Data Flow

### End-to-End Verification Flow

![End-to-End Flow](docs/diagrams/05-e2e-flow.svg)

**Steps:**
1. **Envelope Submission** - Client publishes signed envelope to NATS
2. **Log Ordering** - Checkpointer extracts hash, appends to stream, indexes
3. **Checkpoint Emission** - Timer triggers Merkle build, witness signing, checkpoint publish
4. **Client Verification** - Fetch checkpoint, verify witness sig, fetch + verify inclusion proof

---

## Cryptographic Trust Model

![Trust Model](docs/diagrams/06-trust-model.svg)

**Trust Anchors:**
- **Log Operator** (`aegis:ed25519:<pubkey>`): Signs checkpoint envelopes
- **Witness(es)** (`aegis:ed25519:<pubkey>`): Co-sign checkpoint statements
- **Clients**: Verify via embedded public keys in issuer/witness_node_id fields

**Algorithms:**
- **Signing**: Ed25519
- **Hashing**: SHA-256
- **Merkle Trees**: RFC 6962 (Certificate Transparency)

**Future Anchoring:** Rekor, EAS, Solana (currently null)

---

## NATS Subject Hierarchy

![NATS Subjects](docs/diagrams/07-nats-subjects.svg)

| Subject | Direction | Purpose |
|---------|-----------|---------|
| `aegis.spine.envelope.>` | Subscribe | All signed envelope submissions |
| `aegis.spine.envelope.heartbeat.v1` | Publish | Heartbeat facts |
| `aegis.spine.envelope.log_checkpoint.v1` | Publish | Checkpoint envelopes |
| `aegis.spine.log.leaf.v1` | Publish | Log leaf appends |
| `aegis.spine.witness.sign.v1` | RPC | Checkpoint signing requests |

---

## JetStream Resources

![JetStream Resources](docs/diagrams/08-jetstream-resources.svg)

| Resource | Type | Replicas | Purpose |
|----------|------|----------|---------|
| `AEGISNET_LOG` | Stream | 3 | Ordered log of envelope hashes |
| `AEGISNET_LOG_INDEX` | KV Bucket | 3 | envelope_hash → log_seq mapping |
| `AEGISNET_CHECKPOINTS` | KV Bucket | 3 | Checkpoint storage (latest + by seq) |

---

## Kubernetes Deployment

![Kubernetes Deployment](docs/diagrams/09-k8s-deployment.svg)

**Namespace:** `aegisnet`

**Deployments:**
| Service | Replicas | Node Selector |
|---------|----------|---------------|
| aegisnet-checkpointer | 1 | `workload: cpu` |
| aegisnet-witness | 1 | `workload: cpu` |
| aegisnet-proofs-api | 1 | `workload: cpu` |

**Image:** `398351901373.dkr.ecr.us-east-1.amazonaws.com/aegisnet:sha-<7-char>`

**Secrets:**
- `aegisnet-log-key` - Ed25519 seed for checkpointer
- `aegisnet-witness-key` - Ed25519 seed for witness

---

## Observability

![Observability](docs/diagrams/10-observability.svg)

### Prometheus Alerts

**NATS Alerts:**
- `AegisNetNatsUnhealthy` - Server health endpoint down
- `AegisNetJetStreamStorageHigh` - Storage > 80%
- `AegisNetJetStreamMemoryHigh` - Memory > 80%
- `AegisNetJetStreamApiErrors` - API errors in 10m window
- `AegisNetNatsSlowConsumers` - Slow consumer backlog

**SPIRE Alerts:**
- `AegisNetSpireIssuanceProbeFailed` - SVID probe failing

---

## Testing

![Testing](docs/diagrams/11-smoketest.svg)

### Smoketest v1: NATS/JetStream
- Validates NATS connectivity
- Creates stream with 3 replicas
- Publish/consume round-trip
- Replica sync verification

### Smoketest v2: E2E Verification
- Publishes 10 signed envelopes
- Polls for checkpoint (max 120s)
- Fetches inclusion proof
- Verifies witness signature
- Verifies RFC 6962 proof

---

## Data Structures

### SignedEnvelope (`aegis.spine.envelope.v1`)

```json
{
  "schema": "aegis.spine.envelope.v1",
  "issuer": "aegis:ed25519:<pubkey-hex>",
  "seq": 1,
  "prev_envelope_hash": "0x..." | null,
  "issued_at": "2026-01-21T12:00:00Z",
  "capability_token": null,
  "fact": { /* schema-specific */ },
  "envelope_hash": "0x...",
  "signature": "0x..."
}
```

### CheckpointStatement (`aegis.spine.checkpoint_statement.v1`)

```json
{
  "schema": "aegis.spine.checkpoint_statement.v1",
  "log_id": "aegis:ed25519:<log-pubkey>",
  "checkpoint_seq": 123,
  "prev_checkpoint_hash": "0x..." | null,
  "merkle_root": "0x...",
  "tree_size": 456,
  "issued_at": "2026-01-21T12:00:00Z"
}
```

### CheckpointFact (`aegis.spine.fact.log_checkpoint.v1`)

```json
{
  "schema": "aegis.spine.fact.log_checkpoint.v1",
  "fact_id": "cp_<uuid>",
  "log_id": "aegis:ed25519:...",
  "checkpoint_seq": 123,
  "prev_checkpoint_hash": "0x..." | null,
  "merkle_root": "0x...",
  "tree_size": 456,
  "included_heads": [],
  "witnesses": [
    { "witness_node_id": "aegis:ed25519:...", "signature": "0x..." }
  ],
  "anchors": { "rekor": null, "eas": null, "solana": null },
  "issued_at": "2026-01-21T12:00:00Z"
}
```

---

## Future Roadmap

| Feature | Status | Description |
|---------|--------|-------------|
| Witness Quorum | Planned | Multi-witness with threshold policy |
| Key Rotation | Planned | Automated key lifecycle management |
| Consistency Proofs | Planned | RFC 9162 Section 6 between checkpoints |
| JetStream Consumer | Planned | Replay semantics vs direct subscribe |
| NATS ACLs | Planned | Subject allowlists bound to SPIFFE IDs |
| Durable Storage | Planned | S3/RDS backup for recovery |
| SPIRE Key Provisioning | Planned | Replace raw K8s secrets |
| External Anchoring | Planned | Rekor, EAS, Solana timestamps |

---

## Related Documentation

- **Specs:** `docs/specs/cyntra-aegis-spine.md`
- **Trust Infrastructure:** `docs/specs/cyntra-aegis-trust-infrastructure.md`
- **Range Protocol:** `docs/specs/cyntra-aegisnet-range-cluster.md`
- **Rust Crates:** `crates/aegisnet/`, `crates/cyntra-trust/`

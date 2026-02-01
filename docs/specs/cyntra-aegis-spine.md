# Cyntra Aegis Spine Specification v1

**Status:** Draft RFC  
**Version:** 0.1.0  
**Date:** 2026-01-13  
**Audience:** Aegis OS / Aegis Net contributors, security architects, networking engineers

**Related:**
- `docs/specs/cyntra-aegis-net-design-axioms.md` (top-level invariants: privacy, authority, transparency)
- `docs/specs/cyntra-aegis-trust-infrastructure.md` (identity, attestations, transparency)
- `docs/specs/cyntra-aegis-defender-swarm.md` (Anchor + Satellites incident pipeline)
- `docs/specs/cyntra-network-protocol.md` (libp2p gossip patterns, receipt propagation)

---

## 0. Executive Summary

3FS (or any regional high-performance vault) is a **trusted-cluster** store for *large* artifacts.  
The **Aegis Spine** is the **always-on global substrate** that lets Aegis nodes:

1. discover peers across churn/NAT/partitions,
2. authenticate and (optionally) hardware-attest,
3. route messages reliably (pubsub + request/response), and
4. replicate **small, signed “truth”** and **hash pointers** to big blobs.

The spine is **not** a filesystem and does **not** “mount the world over WAN”.

**One-line definition:** An attested identity mesh + gossip/pubsub + a signed transparency log of security facts and artifact hashes.

**Design invariants:** `docs/specs/cyntra-aegis-net-design-axioms.md` (privacy, capability gating, transparency, anti-brick doctrine).

To support **permissionless public verification**, **private guild enclaves**, and **regional high-throughput backbones** at the same time, Aegis Net is treated as **multiple network planes** connected by **translation gateways**. The envelope/fact layer is stable across planes; only transport/membership differs.

---

## 1. Goals and Non-Goals

### 1.1 Goals

- **Global reach:** nodes can join from edge networks, behind NAT, with intermittent connectivity.
- **Trustable replication:** “facts” are signed; falsification requires key compromise or attestation break.
- **Minimal payloads:** the spine moves facts + pointers, not bulk datasets by default.
- **Partition tolerance:** nodes continue enforcing locally and reconcile later (eventual sync).
- **Multi-plane operation:** run public mesh + regional backbones + private enclaves with translation gateways, without changing fact schemas.

### 1.2 Non-Goals

- Global filesystem semantics (POSIX consistency, WAN RDMA mounts, etc.).
- Bulk replication of training data/checkpoints by default.
- Strong total ordering of all events globally (we use signed partial order + optional anchoring).
- Full BFT consensus for all facts (future optional layer).

---

## 2. Terminology and Conventions

### 2.1 Normative language

The key words **MUST**, **SHOULD**, **MAY** are to be interpreted as in RFC 2119.

### 2.2 Terms

- **Node:** an `aegis-daemon` instance participating in Aegis Net.
- **Region / Cluster:** an operational domain with a fast local vault (e.g., 3FS).
- **Vault:** a high-throughput local store for blobs (3FS/object store). Not globally mounted.
- **Fact:** a small, structured claim (incident/policy/attestation/artifact pointer/revocation).
- **Envelope:** a signed wrapper around a fact (identity, sequencing, replay protection).
- **Truth Log:** an append-only set of envelopes; globally replicated via the spine.
- **Capability Token:** a short-lived authorization proof for actions and data access.

---

## 3. Aegis Net Stack (Layer 0 + Spine Functional Layers)

**Layer 0 is where protection happens.** Layers 1–4 are the **spine functional layers** that move signed facts and capability grants.

### 3.1 Layer 0 — Aegis OS (Host Integrity + Enforcement)

This is the trusted substrate that actually enforces security on a node.

**Responsibilities**
- Kernel boundary enforcement (AppArmor/seccomp/systemd/nftables).
- Tool mediation and run policy checks (guards).
- Egress control (proxy/NAT) and attribution of activity to a `run_id`.
- Tamper-evident local logging (execution ledger) and incident lifecycle.
- Generation of node/run attestations for publication into the spine.

**Repo alignment**
- `crates/aegis-daemon/src/{server.rs,run_policy.rs,policy.rs,ledger.rs,incident.rs,attestation.rs,proxy.rs,microvm.rs}`

### 3.2 Layer 1 — Identity & Attestation (Trust Root)

**Responsibilities**
- Node identity keys (primary).
- Optional hardware / boot / environment attestations (TPM quotes, NixOS hashes, SPIFFE).
- Capability tokens for permissions (“may publish incidents”, “may fetch artifact X”).

**Repo alignment**
- Signing primitives: `crates/cyntra-trust` (Ed25519, canonical hashes).
- System attestation collection: `crates/aegis-daemon/src/attestation.rs`.

### 3.3 Layer 2 — Secure Transport (Encrypted Lanes)

**Responsibilities**
- Encrypted sessions (QUIC/TLS or WireGuard).
- Short-lived session keys; periodic rekey.
- Peer authentication bound to Layer 1 identity.

### 3.4 Layer 3 — Routing + Membership (Decentralized Glue)

**Responsibilities**
- Peer discovery (DHT / rendezvous / bootstrap list).
- NAT traversal where possible; graceful fallback to relays/gateways.
- PubSub for propagation; request/response for catch-up and blob pointer discovery.

### 3.5 Layer 4 — Truth Log + Content Addressing (Trustable State)

**Responsibilities**
- Append-only log of **signed facts**.
- Content addressing (hashes/CIDs) for all referenced artifacts.
- Optional anchoring to external transparency/settlement systems (Rekor/EAS/Solana).

**Key property**
- Attackers can’t “just lie”: they must forge signatures, steal keys, or break attestation.

---

## 4. Network Planes (Truth Mesh + Sheriff Backbones + Enclaves)

You can deploy **all three** (public permissionless-ish mesh + private guild enclaves + regional high-throughput backbones) if you treat them as **planes with translation gateways**, not as mutually exclusive networks.

**Normative requirement:** All planes MUST carry the same Layer 4 envelope/fact format. Gateways MUST NOT rewrite already-signed envelopes (filter/forward is allowed; mutation is not).

### 4.1 Plane A — Public “Truth Mesh” (libp2p)

Permissionless, global, resilient — but intentionally **low bandwidth / high integrity**.

It carries:
- signed incident claims (often **redacted + committed**),
- revocations (“key K is quarantined”),
- policy commitments (“policy hash P was applied to node/cluster N at time T”),
- artifact pointers (content hash + fetch endpoints + capability required),
- log checkpoints (Merkle roots + witness signatures).

It does **not** carry:
- bulk telemetry streams,
- raw customer data,
- filesystem mounts over WAN.

### 4.2 Plane B — Regional “Sheriff Hiveminds” (NATS)

Inside a region/organization/cluster, NATS is the high-throughput nervous system for:
- swarm job orchestration,
- streaming telemetry and correlation,
- response automation,
- replayable event streams (for forensics and training).

This plane can remain private while still participating in Plane A through **selective disclosure** via gateways.

### 4.3 Plane C — Private Enclaves (WireGuard)

For institutions that require strict control (critical infrastructure, military, cyber guilds):
- a WireGuard overlay provides a sealed operational plane,
- membership is explicitly administered,
- the enclave can publish **commitments and attestations** to Plane A without exposing sensitive details.

### 4.4 Translation Gateways (Plane Bridges)

Gateways bridge:
- NATS ⇄ libp2p (regional sheriff ⇄ public truth mesh),
- WireGuard enclave ⇄ libp2p (private ⇄ public disclosure),
- Vault gateways ⇄ workcells (blob fetch by hash with capability enforcement).

**Gateway requirements**
- MUST verify envelope hashes and signatures before forwarding.
- MUST enforce disclosure policy (what may be bridged publicly vs kept private).
- SHOULD rate-limit and apply spam/Sybil defenses at Plane A boundaries.
- SHOULD persist an audit log of bridged envelopes and decisions (tamper-evident if possible).
- MAY add *new* envelopes (e.g., a checkpoint co-signature) but MUST NOT mutate existing signed envelopes.

### 4.5 Sheriff clusters as a first-class role

A **Sheriff Cluster** is an operational unit that:
- runs Aegis OS nodes + a regional backbone (NATS),
- holds a regional vault (3FS/object store) for evidence and artifacts,
- issues signed verdicts (revocations, policy commitments, incident summaries),
- publishes accountability checkpoints into Plane A.

For accountability, sheriffs SHOULD publish (at minimum):
- policy hashes (commitments),
- revocation decisions,
- log checkpoints (see §7.6.7).

Clients can choose which sheriffs to trust (allowlist, web-of-trust, stake/reputation).

---

## 5. Identity, Node IDs, and Capability Tokens

### 5.1 Node identity

- Each node MUST have a long-lived Ed25519 identity keypair.
- The **NodeId** MUST be derived from the Ed25519 public key:
  - `node_id = "aegis:ed25519:" + hex(pubkey)`

This matches the existing `cyntra-trust` key model and keeps identifiers self-certifying.

### 5.2 Node attestation (optional but first-class)

A node MAY attach an attestation bundle to prove boot integrity and environment state.

- Minimum attestation SHOULD include: kernel version, `aegis-daemon` version, boot time.
- If TPM is available, a node SHOULD provide a quote bound to a nonce (see §6.4).

**Repo alignment:** `SystemAttestation::collect_with_quote()` exists in `crates/aegis-daemon/src/attestation.rs`.

### 5.3 Capability tokens

The spine uses capability tokens for:
- publishing privileged facts (policy changes, revocations),
- accessing protected artifact locations,
- joining restricted meshes.

**Format (v1):** CCJ v1 canonical JSON + Ed25519 signature.  
**Canonicalization:** `docs/specs/cyntra-canonical-json.md` (RFC 8785 / JCS).

**Token fields**
- `token_id` (UUID)
- `issuer` (NodeId or governance identity)
- `subject` (NodeId)
- `scopes` (list of strings, e.g. `["facts:publish:incident", "artifact:fetch:<hash>"]`)
- `constraints` (optional: regions, topic allowlist, max_rate)
- `not_before`, `expires_at`
- `revocation_id` (optional link to a revocation fact)
- `signature` (Ed25519 over canonical token JSON without `signature`)

Tokens SHOULD be short-lived (minutes–hours). Revocations MUST be propagated via the truth log (see §8.5).

### 5.4 Identity storage and rotation

- Node identity private keys MUST be stored in a way appropriate for the deployment:
  - Preferred: HSM/TPM-backed key storage (non-exportable).
  - Acceptable: encrypted at rest on disk with OS permissions + measured boot protections.
- Nodes SHOULD support **overlapping key rotation**:
  - publish `revocation` for old key (or mark as “retiring”),
  - publish a `node_attestation` under the new key,
  - accept both keys for a grace window.

### 5.5 Trust root distribution

The spine MUST define how a node decides “who is allowed to participate”.

Minimum viable approaches (choose one per deployment):
- **Allowlist:** an allowlist of NodeIds (static or TUF-updated).
- **Join tokens:** an operator-issued capability token required to connect/publish.
- **SPIFFE/SPIRE:** workload identities validated against a trust domain.
- **Stake / reputation:** sybil resistance via economic gating (future).

---

## 6. Transport and Membership (Plane Implementations)

These transport/membership implementations can be deployed simultaneously; translation gateways bridge planes (see §4.4).

### 6.1 Plane A (libp2p + QUIC)

**Required capabilities**
- DHT-based discovery with bootstrap peers.
- PubSub (gossipsub) for fact propagation.
- Request/response for catch-up:
  - “give me missing envelopes for node X from seq N..M”
  - “give me artifact pointer for hash H”
- NAT traversal (hole punching) where supported; relay fallback.

**Protocol IDs (suggested)**
- `/aegis/spine/facts/1.0.0` (pubsub topic + message framing)
- `/aegis/spine/sync/1.0.0` (request/response catch-up)
- `/aegis/spine/attest/1.0.0` (optional attestation exchange)

### 6.2 Plane C (WireGuard + control plane + gossip)

WireGuard provides encrypted links; it does *not* provide:
- discovery/membership,
- pubsub distribution,
- attest-gated joining.

**Required additions**
- Aegis control plane issues join tokens only to attested nodes.
- A gossip membership layer runs over the overlay.
- PubSub + request/response run over the overlay (TCP/UDP).

This plane is the best “ops-first” onramp: the spine remains logically decentralized even if membership is administered.

### 6.3 Plane B (NATS + gateways)

Plane B is a **regional high-throughput plane**: orchestration + telemetry + replay.

**AuthN (recommended v1)**
- Transport: TLS for encryption (server-auth at minimum; mTLS optional).
- Client identity: NATS **NKeys + user JWTs** (short-lived) minted by the regional sheriff control plane.
  - This gives per-user publish/subscribe permissions without relying on IP allowlists.
  - Node identities MAY be bound to Aegis `node_id` via an explicit mapping in the JWT claims.

**AuthZ**
- NATS server MUST enforce subject-level permissions (publish/subscribe allowlists).
- Aegis components MUST ALSO enforce **end-to-end envelope verification** (CCJ hash + Ed25519 signature + capability token) for any security-critical subject.
  - NATS authz is necessary but not sufficient: bridges MUST assume the NATS fabric can be misconfigured.

#### 6.3.1 Subject taxonomy (recommended v1)

Use dot-separated subjects. Keep the “bridgeable spine” subset explicit.

**Bridgeable spine subjects (signed envelopes and proofs)**
- `aegis.spine.envelope.<fact_kind>.v1`  
  - `fact_kind ∈ {incident, run, node_attestation, policy_delta, artifact_pointer, revocation, log_checkpoint, heartbeat}`
- `aegis.spine.heads.v1` (head announcements)
- `aegis.spine.sync.request.v1` / `aegis.spine.sync.response.v1` (catch-up)
- `aegis.spine.proof.inclusion.v1` / `aegis.spine.proof.consistency.v1` (log proofs)

**Regional sheriff subjects (NOT bridgeable by default)**
- `aegis.sheriff.telemetry.v1.>` (high-volume streams)
- `aegis.sheriff.jobs.v1.>` (orchestration queues)
- `aegis.sheriff.actions.v1.>` (automation / response actions)
- `aegis.sheriff.forensics.v1.>` (evidence bundle coordination)

JetStream streams SHOULD be configured so that `aegis.spine.>` subjects are replayable with backpressure.

#### 6.3.2 Capability → subjects (normative mapping, v1)

Capability tokens are expressed in Aegis scopes (see §5.3) and MUST map to NATS subject permissions.

Recommended mapping:
- `facts:publish:<fact_kind>` ⇒ publish permission on `aegis.spine.envelope.<fact_kind>.v1`
- `facts:subscribe:<fact_kind>` ⇒ subscribe permission on `aegis.spine.envelope.<fact_kind>.v1`
- `facts:subscribe:revocations` ⇒ subscribe permission on `aegis.spine.envelope.revocation.v1` (high priority)
- `log:publish_checkpoint` ⇒ publish permission on `aegis.spine.envelope.log_checkpoint.v1`
- `log:serve_proofs` ⇒ reply permission on `aegis.spine.proof.>` (request/reply)

Gateways MUST enforce this mapping at the edge even if NATS is permissive.

#### 6.3.3 Bridge filtering rules (NATS ⇄ libp2p / enclave)

A translation gateway is a **policy enforcement point**. It MUST:
- Allowlist subjects it will bridge (default-deny).
- Verify every bridged envelope:
  - CCJ v1 hashing (`docs/specs/cyntra-canonical-json.md`)
  - Ed25519 signature validity
  - capability scope validity (issuer authorized for that `fact_kind`)
- Apply disclosure policy:
  - incident facts MAY be reduced to commitments (hash pointers) for public mesh
  - private metadata MUST NOT be bridged to Plane A by default
- Enforce quotas:
  - payload size limits (e.g., 256 KiB)
  - per-issuer and per-subject rate limits
  - dedupe by `envelope_hash`
- Record an audit trail (local ledger event) for all bridged messages.

### 6.4 Session binding to attestation (anti-replay / anti-impersonation)

When hardware attestation is used, a node SHOULD bind it to a session nonce:

1. Peer A sends `nonce_A` (random 32 bytes).
2. Peer B returns an attestation quote over `H(nonce_A || session_id || ledger_head_hash)`.
3. Peer A verifies quote + freshness window.

This prevents replay of old quotes and ties the node’s claim to a live session and current log head.

### 6.5 Peer authentication handshake (application layer)

Even when Layer 2 provides encryption (QUIC/WireGuard/mTLS), the spine SHOULD perform an application handshake to:
- exchange capability tokens,
- exchange optional attestations,
- negotiate topic permissions and rate limits,
- bind liveness to a nonce.

**`NodeHello` (v1)**
```json
{
  "schema": "aegis.spine.hello.v1",
  "node_id": "aegis:ed25519:<hex_pubkey>",
  "region": "region-a",
  "addresses": ["<transport-specific address strings>"],
  "attestation": null,
  "capability_token": null,
  "nonce": "0x…",
  "sent_at": "2026-01-13T00:00:00Z",
  "signature": "0x…"
}
```

**`NodeHelloAck` (v1)**
```json
{
  "schema": "aegis.spine.hello_ack.v1",
  "accepted": true,
  "reason": null,
  "echo_nonce": "0x…",
  "peer_nonce": "0x…",
  "topic_allowlist": ["aegis/spine/facts/v1", "aegis/spine/revocations/v1"],
  "rate_limits": {"facts_per_minute": 600, "sync_bytes_per_minute": 10485760},
  "sent_at": "2026-01-13T00:00:00Z",
  "signature": "0x…"
}
```

**Rules**
- `node_id` MUST match the public key used to verify `signature`.
- If `accepted=false`, the peer MUST close the session.
- If a `capability_token` is required by policy, peers MUST reject missing/expired tokens.

### 6.6 Topic layout (pubsub)

Planes that support pubsub MUST provide topic separation at least as follows:

- `aegis/spine/facts/v1` (default: all envelopes, low priority)
- `aegis/spine/policy/v1` (policy deltas; medium priority)
- `aegis/spine/artifacts/v1` (artifact pointers; medium priority)
- `aegis/spine/revocations/v1` (revocations; **high priority**)
- `aegis/spine/checkpoints/v1` (log checkpoints; high integrity)
- `aegis/spine/heads/v1` (head announcements for anti-entropy)

Publish/subscribe permissions SHOULD be enforced via capability scopes, e.g.:
- `facts:publish:*`, `facts:publish:incident`
- `policy:publish`
- `revocation:publish`
- `log:publish_checkpoint`

---

## 7. Fact and Envelope Schemas (Layer 4)

### 7.1 Envelope overview

All spine payloads are **facts inside signed envelopes**.

**Design constraints**
- Envelopes MUST be immutable and content-addressed (`envelope_hash`).
- Duplicate delivery MUST be safe (idempotent by hash).
- Ordering MUST be representable as a per-node append-only chain (seq + prev hash).

### 7.2 `SignedEnvelope` schema (v1)

```json
{
  "schema": "aegis.spine.envelope.v1",
  "issuer": "aegis:ed25519:<hex_pubkey>",
  "seq": 42,
  "prev_envelope_hash": "0x…",
  "envelope_hash": "0x…",
  "issued_at": "2026-01-13T00:00:00Z",
  "capability_token": null,
  "fact": {
    "schema": "aegis.spine.fact.incident.v1",
    "fact_id": "inc_…",
    "body": { }
  },
  "signature": "0x…"
}
```

**Hashing**
- `envelope_hash` MUST be `sha256(CCJ(envelope_without_signature_and_envelope_hash))`.
- `signature` MUST be Ed25519 over the same CCJ bytes.

### 7.3 Per-node chaining

- `seq` MUST be monotonic for a given `issuer`.
- `prev_envelope_hash` MUST link to the prior envelope in the issuer’s chain (or null for genesis).

This creates a tamper-evident per-node log while allowing global replication as a set of chains.

### 7.4 Fact classes (minimum set)

Implementations SHOULD support the following fact types:

1. **Incident**: `aegis.spine.fact.incident.v1`  
2. **Run attestation / receipt pointer**: `aegis.spine.fact.run.v1`  
3. **Node attestation**: `aegis.spine.fact.node_attestation.v1`  
4. **Policy delta**: `aegis.spine.fact.policy_delta.v1`  
5. **Artifact pointer**: `aegis.spine.fact.artifact_pointer.v1`  
6. **Revocation**: `aegis.spine.fact.revocation.v1`  
7. **Log checkpoint**: `aegis.spine.fact.log_checkpoint.v1`  
8. **Heartbeat / liveness** (optional): `aegis.spine.fact.heartbeat.v1`

The spine MUST treat all facts as opaque JSON at the transport layer; validation happens at the application layer.

### 7.5 Canonical JSON and hashing rules

All signature and hash computations MUST use **CCJ v1**:
- CCJ v1 is **RFC 8785 (JCS)** canonical JSON: `docs/specs/cyntra-canonical-json.md`.
- In particular, number formatting MUST match ECMAScript `JSON.stringify()` (not Rust/Python defaults).

Hashes SHOULD be encoded as `0x`-prefixed hex (32 bytes).
Signatures SHOULD be encoded as `0x`-prefixed hex (Ed25519 signature bytes).

### 7.6 Fact body schemas (recommended v1 set)

This section defines *recommended* v1 bodies for each fact class. Implementations MAY add fields but MUST NOT remove or rename fields within a schema version.

#### 7.6.1 Incident fact (`aegis.spine.fact.incident.v1`)

Goal: replicate **incident truth** globally while keeping payloads small. Large evidence bundles MUST be referenced by hash pointers.

```json
{
  "schema": "aegis.spine.fact.incident.v1",
  "fact_id": "inc_…",
  "incident_id": "inc_…",
  "origin": "aegis:ed25519:<hex_pubkey>",
  "escalation_level": "confirmed_breach",
  "outcome": "ongoing",
  "trigger": {
    "hypothesis": "decoy_access",
    "initial_confidence": 1.0,
    "timestamp": "2026-01-13T00:00:00Z",
    "source_satellite": "tripwire",
    "report_id": "rep_…"
  },
  "affected_runs": ["run_…"],
  "anchor_actions": ["isolate", "revoke_secrets", "snapshot"],
  "ledger": {
    "local_ledger_root": "0x…",
    "spine_head_hash": "0x…"
  },
  "evidence": {
    "forensics_bundle_hash": "0x…",
    "artifact_pointer_hashes": ["0x…"]
  },
  "issued_at": "2026-01-13T00:00:00Z",
  "updated_at": "2026-01-13T00:00:00Z"
}
```

**Repo alignment**
- This maps onto `crates/aegis-daemon/src/incident.rs` (`IncidentEpisode`) with optional redaction.

#### 7.6.2 Run fact (`aegis.spine.fact.run.v1`)

Goal: publish “proof-of-it-happened” for a run with pointers to receipts and bundles.

```json
{
  "schema": "aegis.spine.fact.run.v1",
  "fact_id": "runfact_…",
  "run_id": "run_…",
  "receipt": {
    "receipt_hash": "0x…",
    "receipt_uri": null,
    "signed_receipt_inline": null
  },
  "artifacts": {
    "bundle_hash": "0x…",
    "bundle_pointer_hash": "0x…"
  },
  "aegis_ledger": {
    "ledger_root": "0x…",
    "event_count": 123,
    "violation_count": 0
  },
  "system_attestation_hash": "0x…",
  "issued_at": "2026-01-13T00:00:00Z"
}
```

Rules:
- If `signed_receipt_inline` is present, it MUST be a `cyntra-trust::SignedRunReceipt`-compatible JSON object.
- Otherwise `receipt_uri` MUST point to content-addressed storage whose hash equals `receipt_hash`.

#### 7.6.3 Node attestation fact (`aegis.spine.fact.node_attestation.v1`)

```json
{
  "schema": "aegis.spine.fact.node_attestation.v1",
  "fact_id": "na_…",
  "node_id": "aegis:ed25519:<hex_pubkey>",
  "system_attestation": {
    "nixos_system_hash": null,
    "nixos_config_hash": null,
    "kernel_version": "6.x",
    "aegis_daemon_version": "…",
    "boot_timestamp": "2026-01-13T00:00:00Z",
    "hardware_id": null,
    "cpu_model": null,
    "attested_at": "2026-01-13T00:00:00Z"
  },
  "tpm_quote": null,
  "issued_at": "2026-01-13T00:00:00Z"
}
```

#### 7.6.4 Policy delta fact (`aegis.spine.fact.policy_delta.v1`)

Policy deltas are modeled as explicit operations against a base policy hash.

```json
{
  "schema": "aegis.spine.fact.policy_delta.v1",
  "fact_id": "pd_…",
  "scope": "global",
  "base_policy_hash": "0x…",
  "delta_ops": [
    {"op": "add", "path": "/egress/allowed_domains", "value": "example.com"},
    {"op": "remove", "path": "/capabilities/publishers", "value": "aegis:ed25519:…"}
  ],
  "new_policy_hash": "0x…",
  "issued_at": "2026-01-13T00:00:00Z"
}
```

Rules:
- Deltas MUST be rejected if `base_policy_hash` is unknown and no full snapshot is provided.
- Nodes SHOULD retain LKG policy (last-known-good) and roll back on invalid deltas.

#### 7.6.5 Revocation fact (`aegis.spine.fact.revocation.v1`)

```json
{
  "schema": "aegis.spine.fact.revocation.v1",
  "fact_id": "rv_…",
  "revocation_id": "rv_…",
  "targets": [
    {"type": "node_id", "value": "aegis:ed25519:…"},
    {"type": "token_id", "value": "tok_…"}
  ],
  "reason": "key_compromise",
  "severity": "critical",
  "effective_at": "2026-01-13T00:00:00Z",
  "expires_at": null
}
```

#### 7.6.6 Heartbeat fact (`aegis.spine.fact.heartbeat.v1`) (optional)

```json
{
  "schema": "aegis.spine.fact.heartbeat.v1",
  "fact_id": "hb_…",
  "node_id": "aegis:ed25519:…",
  "region": "region-a",
  "status": "healthy",
  "heads": [{"issuer": "aegis:ed25519:…", "seq": 123, "head_hash": "0x…"}],
  "sent_at": "2026-01-13T00:00:00Z"
}
```

#### 7.6.7 Log checkpoint fact (`aegis.spine.fact.log_checkpoint.v1`)

Goal: provide **verifiable proof of publication** and **anti-history-rewrite** accountability, without leaking sensitive evidence. A checkpoint commits to a set of envelopes via a Merkle root and is optionally co-signed by independent witnesses.

```json
{
  "schema": "aegis.spine.fact.log_checkpoint.v1",
  "fact_id": "cp_…",
  "log_id": "aegis:ed25519:<hex_pubkey>",
  "checkpoint_seq": 42,
  "prev_checkpoint_hash": "0x…",
  "merkle_root": "0x…",
  "tree_size": 12345,
  "included_heads": [
    {"issuer": "aegis:ed25519:…", "seq": 123, "head_hash": "0x…"}
  ],
  "witnesses": [
    {"witness_node_id": "aegis:ed25519:…", "signature": "0x…"}
  ],
  "anchors": {
    "rekor": null,
    "eas": null,
    "solana": null
  },
  "issued_at": "2026-01-13T00:00:00Z"
}
```

Rules:
- `log_id` identifies the checkpoint issuer (often a sheriff cluster or gateway operating a transparency log).
- `checkpoint_seq` MUST be monotonic per `log_id`, and `prev_checkpoint_hash` SHOULD hash-chain checkpoints to make rewriting detectable.
- Witnesses SHOULD sign a canonical “checkpoint statement” that excludes the `witnesses` array to allow incremental co-signing.
- The `log_id` operator SHOULD serve Merkle inclusion proofs for any referenced envelope hash at a given checkpoint (out-of-band: HTTP, request/response, or NATS stream).

##### 7.6.7.1 Merkle tree algorithm (normative, v1)

Aegis log checkpoints MUST use an **append-only Merkle tree** compatible with **RFC 6962 (Certificate Transparency)**, using **SHA-256** and domain separation:

- `LeafHash(leaf_bytes) = SHA256(0x00 || leaf_bytes)`
- `NodeHash(left,right) = SHA256(0x01 || left || right)`

**Leaf bytes (v1):**
- `leaf_bytes` MUST be the 32-byte `envelope_hash` (raw bytes, not hex string).
- The log is an **ordered append-only sequence** of these leaves. Each leaf has a 0-based `log_index`.

**Tree size and checkpoint meaning:**
- `tree_size` is the number of leaves committed by the checkpoint.
- `merkle_root` commits to the **prefix** `leaves[0..tree_size-1]`.
- Checkpoint verifiers SHOULD require a **consistency proof** between successive checkpoints (see §7.6.7.3) when comparing checkpoints from the same `log_id`.

##### 7.6.7.2 Checkpoint statement and witness signing (normative, v1)

To enable incremental co-signing, witnesses sign a derived statement object that excludes `witnesses` and excludes any mutable anchoring metadata.

**Checkpoint statement object (v1)**
```json
{
  "schema": "aegis.spine.checkpoint_statement.v1",
  "log_id": "aegis:ed25519:<hex_pubkey>",
  "checkpoint_seq": 42,
  "prev_checkpoint_hash": "0x…",
  "merkle_root": "0x…",
  "tree_size": 12345,
  "issued_at": "2026-01-13T00:00:00Z"
}
```

**Canonicalization and hashing**
- `checkpoint_statement_bytes = CCJ(checkpoint_statement)` (CCJ v1: `docs/specs/cyntra-canonical-json.md`)
- `checkpoint_hash = sha256(checkpoint_statement_bytes)`
- `prev_checkpoint_hash` MUST equal the prior checkpoint’s `checkpoint_hash` (or `null` for genesis).

**Witness signature message (domain separated)**
- `message = b"AegisNetCheckpointHashV1" || 0x00 || checkpoint_hash_bytes`
  - where `0x00` is a single literal NUL byte.
- `signature = Ed25519.sign(witness_sk, message)`

##### 7.6.7.3 Proof formats (normative, v1)

The log operator MUST be able to serve:

**Inclusion proof** for a leaf (envelope hash) at a checkpoint:
```json
{
  "schema": "aegis.spine.proof.inclusion.v1",
  "log_id": "aegis:ed25519:<hex_pubkey>",
  "checkpoint_seq": 42,
  "tree_size": 12345,
  "log_index": 234,
  "envelope_hash": "0x…",
  "audit_path": ["0x…", "0x…"]
}
```

Verification (RFC 6962 semantics):
- verifier recomputes `leaf_hash = LeafHash(envelope_hash_bytes)`
- verifier rebuilds the root using `audit_path`, `log_index`, and `tree_size`
- verifier compares against the checkpoint’s `merkle_root`

**Consistency proof** between two checkpoints from the same `log_id`:
```json
{
  "schema": "aegis.spine.proof.consistency.v1",
  "log_id": "aegis:ed25519:<hex_pubkey>",
  "from_tree_size": 12000,
  "to_tree_size": 12345,
  "consistency_path": ["0x…", "0x…"]
}
```

Verification MUST follow RFC 6962 consistency proof verification.

##### 7.6.7.4 Serving proofs (recommended)

For v1, the log operator SHOULD expose at least one of:
- HTTP: `GET /v1/logs/{log_id}/checkpoints/{checkpoint_seq}/proofs/inclusion?envelope_hash=0x…`
- NATS: request/reply on `aegis.spine.proof.inclusion.v1` / `aegis.spine.proof.consistency.v1`.
- libp2p request/response under `/aegis/spine/logproofs/1.0.0` (public mesh).

### 7.7 Envelope validation (receiver algorithm)

Upon receiving a `SignedEnvelope`, a node MUST:
1. Reject if `schema` is unknown (unless configured for “store-unknown”).
2. Recompute `envelope_hash` from canonical JSON and compare.
3. Verify Ed25519 signature against `issuer`.
4. Enforce capability scope if `capability_token` is present/required.
5. Check `(issuer, seq)` monotonicity:
   - accept if `seq == last_seq + 1` and `prev_envelope_hash` matches expected,
   - otherwise store as “out-of-order” and trigger catch-up.
6. Detect forks: two different envelopes with same `(issuer, seq)` MUST trigger an incident.

---

## 8. What the Spine Moves (and What It Never Moves)

### 8.1 MUST move (small, sharp objects)

- **Signed event envelopes**: incidents, detections, denials, decisions.
- **Policy deltas**: capability/policy allowlists and run constraints.
- **Artifact pointers**: hashes + locations + access capabilities.
- **Revocations**: kill tokens, quarantine nodes, key rotations.
- **Log checkpoints**: Merkle roots + witness signatures for public accountability.

### 8.2 MUST NOT move by default

- WAN-mounted filesystems and “mount my vault globally”.
- Raw bulky training data / checkpoints by default.
- High-volume raw telemetry streams (audit logs) by default.

### 8.3 Artifact pointers (v1)

Artifact pointers reference blobs stored elsewhere (regional vaults, object stores, IPFS).

```json
{
  "schema": "aegis.spine.fact.artifact_pointer.v1",
  "fact_id": "ap_…",
  "artifact_hash": "0x…",
  "size_bytes": 123456,
  "media_type": "application/x-tar",
  "locations": [
    {"kind": "3fs", "uri": "3fs://region-a/vault/bundles/<hash>", "region": "region-a", "priority": 10},
    {"kind": "https", "uri": "https://vault.example.com/bundles/<hash>", "region": "region-a", "priority": 5}
  ],
  "access": {
    "capability_token": "0x…"
  },
  "issued_at": "2026-01-13T00:00:00Z"
}
```

Consumers MUST verify `artifact_hash` after fetch. Locations MAY be stale; hash verification is the source of truth.

### 8.4 Policy deltas (v1)

Policy deltas are small updates to:
- node capabilities (who can publish what),
- run policy constraints (egress allowlists, forbidden paths),
- revocation lists.

Policy facts MUST be authorized by a capability token with scope `policy:publish`.

### 8.5 Revocations (v1)

Revocations invalidate:
- node keys (key compromise),
- capability tokens,
- artifact access grants,
- nodes (quarantine).

Revocation facts SHOULD be broadcast with high priority and MUST be applied immediately on receipt.

### 8.6 Vault integration (3FS and other blob stores)

The spine treats blob storage as **external, regional, and replaceable**.

**Blob lifecycle**
1. Producer creates a blob (bundle/forensics pack), computes `sha256(blob)`.
2. Producer stores blob in its regional vault (e.g., `3fs://region-a/.../<hash>`).
3. Producer publishes an `artifact_pointer` fact with:
   - `artifact_hash`,
   - one or more `locations`,
   - an access capability token (if required).
4. Consumers fetch blob from a location they can reach, then verify hash.

**Cross-region replication**
- The spine MAY be paired with **vault bridge nodes** that watch for `artifact_pointer` facts and mirror blobs between regions on policy.
- Mirroring policy MUST be explicit (allowlist by schema/type/hash prefixes) to avoid accidental bulk replication.

---

## 9. Reconciliation and Offline Operation

### 9.1 Eventual sync model

The spine is designed for intermittent connectivity:
- Nodes MUST log locally first.
- Nodes SHOULD opportunistically gossip envelopes when connected.
- Nodes MUST support catch-up by requesting missing sequences per issuer.

### 9.2 Conflict handling

Because each issuer has a single chain:
- forks indicate key compromise or software bug.
- forks MUST trigger an incident and require human/governance resolution.

Receivers SHOULD store competing heads but MUST NOT silently discard either branch.

### 9.3 Anti-entropy: heads and sync (request/response)

Nodes SHOULD periodically publish head announcements on `aegis/spine/heads/v1`:

```json
{
  "schema": "aegis.spine.head_announcement.v1",
  "issuer": "aegis:ed25519:…",
  "seq": 123,
  "head_hash": "0x…",
  "sent_at": "2026-01-13T00:00:00Z",
  "signature": "0x…"
}
```

If a receiver detects it is missing envelopes, it issues a sync request:

```json
{
  "schema": "aegis.spine.sync_request.v1",
  "issuer": "aegis:ed25519:…",
  "from_seq": 100,
  "to_seq": 123,
  "max_bytes": 1048576
}
```

The responder returns:

```json
{
  "schema": "aegis.spine.sync_response.v1",
  "issuer": "aegis:ed25519:…",
  "from_seq": 100,
  "envelopes": [ { "schema": "aegis.spine.envelope.v1", "…": "…" } ],
  "done": false
}
```

### 9.4 Retention and pruning

Nodes MUST store enough history to:
- validate and catch up peers (at least recent N envelopes per issuer),
- support forensic audit and external anchoring windows.

Nodes MAY prune:
- low-value/expired heartbeats,
- stale artifact pointers whose blobs are no longer retained.

Pruning MUST NOT break hash validation for envelopes retained; if pruning removes intermediate sequences, nodes SHOULD publish a `log_checkpoint` fact (see §7.6.7) or rely on external anchoring.

---

## 10. Mapping to `aegis-daemon` Modules (Implementation Surfaces)

This section ties the spine spec to concrete code surfaces in `crates/aegis-daemon/src/`.

### 10.1 `server.rs` (local control + spine status)

Add local RPC methods (Unix socket) to control and introspect the spine:

- `aegis.spine.status` → peer count, last sync time, head hashes
- `aegis.spine.publish_fact` → publish a signed envelope
- `aegis.spine.request_catchup` → pull missing envelopes for an issuer
- `aegis.spine.get_fact` → fetch by `envelope_hash`
- `aegis.spine.rotate_identity` → key rotation workflow (writes revocation + new key)

The local RPC remains the Anchor control surface; the spine transport runs as a background subsystem.

### 10.2 `policy.rs` + `run_policy.rs` (policy deltas and capability enforcement)

- Treat received `policy_delta` facts as inputs to the existing LKG policy pipeline:
  - validate → compile → activate (`RunPolicy` already models this lifecycle).
- Enforce publish permissions via capability tokens.
- Emit a local incident if an unauthorized policy delta is observed.

### 10.3 `ledger.rs` (truth log storage and verification)

The existing ledger is optimized for **execution telemetry**.

For the spine, implement a separate append-only store (can share SQLite) that:
- stores envelopes by `envelope_hash`,
- indexes by `(issuer, seq)`,
- tracks per-issuer head(s) and detects forks,
- can produce a Merkle root over a set of envelope hashes for anchoring.

### 10.4 `attestation.rs` (node and run attestations)

- Extend `SystemAttestation` usage to produce `node_attestation` and `run` facts.
- Bind TPM quotes to:
  - session nonce (for peer handshakes),
  - current spine head hash and/or local ledger root (for evidence continuity).

### 10.5 `microvm.rs` (workcell networking and artifact fetch)

MicroVMs SHOULD remain isolated from the public internet:
- Aegis host participates in the spine; guests do not (default).
- Guests fetch artifacts through host-mediated channels:
  - host validates artifact hashes and enforces capability scopes.
- Policy deltas that restrict egress MUST be enforceable at the microVM NAT/proxy boundary.
- For single-host scale (many microVMs), provision guest roots via copy-on-write layering (shared signed base + per-run ephemeral overlays); see `docs/specs/cyntra-aegis-local-vault.md`.

### 10.6 `replicator.rs` (legacy → spine adapter)

The current HTTP replicator can be treated as a **plane adapter**:
- Plane B (regional): replicate to a regional collector (HTTP/NATS gateway).
- Plane A (public): replace collector with pubsub + request/response.

---

## 11. Security Considerations (Minimum Threat Model)

### 11.1 Threats addressed

- **Lying nodes:** mitigated by signatures + optional attestation.
- **Replay/injection:** mitigated by envelope hashes, per-issuer seq, and session nonces.
- **Partition attacks:** nodes keep operating locally; reconciliation catches up.
- **Key compromise:** revocation facts propagate; forks trigger incidents.

### 11.2 Threats to explicitly plan for

- **Sybil / spam:** require join tokens, allowlists, or staking; enforce rate limits per peer.
- **Eclipse attacks:** multiple bootstrap sources; periodic peer rotation; witness anchoring.
- **Metadata leakage:** minimize payloads; optionally encrypt sensitive fact bodies end-to-end.

---

## 12. Implementation Phases (Pragmatic Rollout)

### Phase 0 — Single domain (today)
- Local ledger + receipts + system attestation (existing).
- Optional centralized replication via `replicator.rs` (existing).

### Phase 1 — MVP: Public truth + signed envelopes
- Implement envelope + capability token signing/verification (Layer 1 + Layer 4).
- Bring up Plane A (libp2p) topics: `revocations`, `policy commitments`, `incident claims`, `log checkpoints`.
- Implement head announcements + catch-up sync for churn/partitions.

### Phase 2 — Regional sheriff backbone + vault gateway
- Bring up Plane B (NATS) for high-throughput orchestration + telemetry + replay.
- Ship a translation gateway (NATS ⇄ libp2p) with disclosure policy + rate limiting + audit logging.
- Stand up a by-hash blob gateway in front of 3FS/object storage (capability-gated fetch).

### Phase 3 — Private enclaves + selective disclosure
- Bring up Plane C (WireGuard) for sealed operator networks.
- Add an enclave ⇄ public gateway to publish only commitments/attestations while keeping raw evidence private.

### Phase 4 — Witness checkpoints + external anchoring
- Add witness co-signing for `log_checkpoint` facts (multi-witness “can’t rewrite history”).
- Periodically anchor checkpoint roots to Rekor/EAS/Solana (see trust infra spec) for timestamping and censorship resistance.

---

## 13. What To Optimize First (You Can Run All Three)

Pick your initial optimization target; the other planes can be added without changing the signed fact format:

- **Global incident truth + revocations first:** prioritize Plane A + `revocation` + `log_checkpoint` + basic Sybil/rate limits.
- **Company sheriff cluster + 3FS vault first:** prioritize Plane B + artifact pointers + vault by-hash gateway + disclosure policies.
- **Full swarm orchestration first:** prioritize NATS streams + run attribution + automated response loops (publish commitments to Plane A later).

This spec intentionally keeps Layer 4 stable across planes so you can add gateways and new transports without reformatting “truth”.

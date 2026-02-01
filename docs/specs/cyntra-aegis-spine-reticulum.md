# Cyntra Aegis Spine — Reticulum Transport Profile v0.1

**Status:** Draft RFC  
**Version:** 0.1.0  
**Date:** 2026-01-20  
**Audience:** Aegis Net implementers, gateway engineers, security reviewers

**Related (normative specs live here):**
- `docs/specs/cyntra-aegis-spine.md` (Layer 4 envelope/fact schemas; heads + sync; checkpoint proofs)
- `docs/specs/cyntra-aegis-net-design-axioms.md` (subsidiarity, anti-panopticon, “commitments not telemetry”)
- `docs/specs/cyntra-aegis-trust-infrastructure.md` (identity roots, attestations, anchoring layers)
- `docs/architecture/aegis-net.md` (Aegis Net overview and threat model)
- `docs/specs/cyntra-network-protocol.md` (libp2p “Plane A” proposal; current gossip framing)

---

## 0. Executive Summary

This document defines a **transport profile** that lets the existing **Aegis Spine** protocol (signed envelopes + small facts) run over the **Reticulum networking stack** as an additional “Plane A” option.

Key points:

- **Nothing about truth changes.** The **Layer 4 envelope/fact format** from `docs/specs/cyntra-aegis-spine.md` stays the same. Reticulum is “just another lane”.
- **Reticulum is used where libp2p + TCP aren’t enough:** low bandwidth (down to ~5 bps), intermittent connectivity, heterogeneous carriers (LoRa / packet radio / serial / WiFi / TCP/UDP), and hostile/disconnected environments.
- **Primary value:** reliable dissemination of **small signed commitments** (revocations, checkpoints, incident summaries, receipt pointers) and **catch-up sync** for the truth log when the internet is unavailable.
- **Integration approach (v0.1):** run a **Reticulum adapter / gateway** (initially in Python, because Reticulum is Python-native) that bridges:
  - Reticulum ⇄ Aegis Spine store (envelopes, heads, sync)
  - optionally Reticulum ⇄ Plane B (NATS) and/or Reticulum ⇄ Plane A (libp2p)

This profile is intentionally conservative: it optimizes for **verifiability, payload minimalism, and offline safety** over throughput.

---

## 1. Scope and Non‑Goals

### 1.1 Scope (what this spec defines)

- How to carry **Aegis Spine objects** over Reticulum:
  - `SignedEnvelope` (`aegis.spine.envelope.v1`)
  - `head_announcement` (`aegis.spine.head_announcement.v1`)
  - `sync_request` / `sync_response` (`aegis.spine.sync_request.v1`, `aegis.spine.sync_response.v1`)
  - (optional) proof request/response for checkpoint inclusion/consistency proofs
- Identity binding between:
  - Aegis Spine `issuer` (`aegis:ed25519:<hex_pubkey>`)
  - Reticulum destinations/addresses used for transport
- A minimal gossip + anti-entropy scheme suitable for:
  - point-to-point links
  - opportunistic store-and-forward delivery (via LXMF semantics)
- Gateway behavior: forwarding rules, disclosure policy hooks, rate limits, and audit logging expectations.

### 1.2 Non-goals (explicitly out of scope)

- Bulk artifact replication or “mount the vault over WAN”. Reticulum carries **facts + pointers**, not blobs.
- Replacing Plane B (regional NATS) or Plane C (private enclave/WireGuard).
- Defining new on-chain settlement or attestation semantics (covered elsewhere).
- Achieving global total order or BFT consensus for all facts (not required for Spine v1).

---

## 2. Why Reticulum is Relevant to Aegis Net

Reticulum’s design aligns with Aegis Net axioms:

- **Local-first enforcement, global-later coordination:** nodes keep enforcing locally; the network spreads small signed facts.
- **Heterogeneous carriers:** Reticulum can ride whatever links exist (LoRa, packet radio, TCP/UDP, etc.).
- **Intermittent connectivity:** store-and-forward messaging semantics fit `docs/specs/cyntra-aegis-spine.md`’s eventual sync model.
- **Cryptography-first:** Reticulum provides encrypted sessions and robust routing without central coordination; Aegis adds application-layer verifiability via signed envelopes.

Pragmatically: Reticulum becomes the “last-mile” and “no-internet” lane for distributing **revocations**, **checkpoints**, and **incident truth**.

---

## 3. Requirements (Transport Profile)

These requirements are additive to `docs/specs/cyntra-aegis-spine.md`.

### 3.1 Functional requirements

1. **Envelope immutability preserved:** gateways MUST NOT rewrite already-signed envelopes.
2. **Idempotent delivery:** duplicate delivery MUST be safe (dedupe by `envelope_hash`).
3. **Eventual reconciliation:** nodes MUST be able to catch up missing `(issuer, seq)` ranges when connectivity returns.
4. **Prioritization:** `revocation` facts MUST be delivered before low-value envelopes (eg heartbeats).
5. **Multi-plane compatibility:** the same envelope can traverse Reticulum and other planes without translation.

### 3.2 Environmental requirements

1. **Works on low bandwidth:** design SHOULD assume links down to ~5 bps and small MTU (≈500 bytes).
2. **Works during partitions:** must not require global connectivity to function safely.
3. **Gateway deployability:** must support “radio gateway” deployments (eg a single node bridging LoRa ↔ IP ↔ NATS).

### 3.3 Security requirements

1. **Treat Reticulum as untrusted transport:** all Spine receiver validation MUST still run (hash, signature, capability, fork detection).
2. **Spam and Sybil controls:** receivers/gateways MUST rate-limit and MUST support allowlist/trust-bundle filtering.
3. **No panopticon:** default payloads remain **commitments + pointers**, not raw evidence.
4. **Bounded revocation bypass:** if revocations are allowed to bypass normal rate limits, implementations MUST enforce a separate revocation bucket and size cap to prevent abuse.

---

## 4. Architecture: Adding a Reticulum Plane

### 4.1 Plane taxonomy (aligned with `cyntra-aegis-spine.md`)

This spec introduces **Plane A‑R (Reticulum)** as an additional public-ish truth mesh option:

- **Plane A‑L (libp2p):** internet-friendly public mesh (proposed in `docs/specs/cyntra-network-protocol.md`).
- **Plane A‑R (Reticulum):** off-grid / low bandwidth / heterogeneous carrier mesh.
- **Plane B (NATS):** regional high-throughput backbone.
- **Plane C (WireGuard):** private enclave overlay for institutions/operators.

All planes carry the same Layer 4 objects; only membership, routing, and transport differ.

### 4.2 Components

**Aegis Spine Store (normative concept)**
- Durable storage of envelopes by `envelope_hash`
- Index by `(issuer, seq)` and head tracking
- Fork detection and incident emission hooks

**Reticulum Adapter (new)**
- Runs Reticulum stack and exposes:
  - send envelope(s)
  - receive envelope(s)
  - head announcements
  - sync request/response
- Maintains a small peer set and bandwidth budgets

**Translation Gateway (optional, but expected)**
- Bridges Plane A‑R ⇄ Plane B and/or Plane A‑L
- Enforces disclosure policy, rate limits, audit logging

### 4.3 Deployment sketches

**Edge node (offline-capable)**
```
aegis-daemon (Anchor + ledger + spine store)
   │ unix socket / grpc
Reticulum adapter (Plane A‑R)
   │ LoRa / serial / tcp / udp
Reticulum network
```

**Radio gateway (cluster boundary)**
```
Reticulum (LoRa/packet radio)  ⇄  Reticulum adapter/gateway  ⇄  NATS (Plane B)
                                         │
                                   spine store + checkpoint operator (optional)
```

---

## 5. Identity and Addressing

### 5.1 Aegis identity (unchanged)

Per `docs/specs/cyntra-aegis-spine.md`:
- `issuer` MUST be `aegis:ed25519:<hex_pubkey>`
- Envelopes are signed with Ed25519 over CCJ bytes

### 5.2 Reticulum transport identities

Reticulum uses its own identity/addressing to route packets over the network.

This profile supports two keying models:

**Model A (recommended for MVP): separate keys**
- Aegis Ed25519 identity remains the truth identity.
- Reticulum identity is a transport keyset.
- Binding is established by publishing the Reticulum destination info inside a **signed Aegis Spine fact**.

**Model B (optional): derived key material**
- Derive Reticulum key material from the Aegis Ed25519 seed (or vice versa).
- Simplifies key management but requires careful verification against Reticulum’s key model.

Model A is simpler operationally and imposes fewer assumptions about Reticulum internals.

### 5.3 Binding Aegis NodeId ⇄ Reticulum destination

To make “which Reticulum address belongs to which Aegis issuer” verifiable, a node SHOULD include Reticulum transport metadata in a signed spine publication.

Recommended approach (backwards-compatible): extend the existing **node attestation fact** (`aegis.spine.fact.node_attestation.v1`) with an optional `transports` object:

```json
{
  "schema": "aegis.spine.fact.node_attestation.v1",
  "fact_id": "na_…",
  "node_id": "aegis:ed25519:<hex_pubkey>",
  "system_attestation": { "…": "…" },
  "tpm_quote": null,
  "transports": {
    "reticulum": {
      "profile": "aegis.spine.reticulum.v1",
      "destination_hash": "0x…",
      "announce_period_secs": 300,
      "supports": ["envelopes", "heads", "sync", "proofs"]
    }
  },
  "issued_at": "2026-01-13T00:00:00Z"
}
```

Rules:
- `destination_hash` MUST be treated as advisory until verified by successful message exchange.
- If a `revocation` exists for `node_id`, receivers MUST stop trusting this mapping.

---

## 6. Reticulum Transport Mapping

This section maps Spine primitives to Reticulum mechanisms. It stays deliberately API-agnostic; implementers should translate this to concrete Reticulum calls (eg destination announces, point-to-point sends, LXMF messages).

### 6.1 Spine object classes carried over Reticulum

The Reticulum plane MUST carry the following objects as-is (same schema, same validation):

- `aegis.spine.envelope.v1` (SignedEnvelope)
- `aegis.spine.head_announcement.v1`
- `aegis.spine.sync_request.v1`
- `aegis.spine.sync_response.v1`

Optional:
- `aegis.spine.proof.inclusion.v1`
- `aegis.spine.proof.consistency.v1`

### 6.2 Message types and priority

Reticulum carriers are low-bandwidth by default. Implementations MUST implement priority scheduling:

1. **Revocations** (`aegis.spine.fact.revocation.v1`)
2. **Log checkpoints** (`aegis.spine.fact.log_checkpoint.v1`)
3. **Incidents** (`aegis.spine.fact.incident.v1`)
4. **Policy deltas** (`aegis.spine.fact.policy_delta.v1`)
5. **Run facts / receipt pointers** (`aegis.spine.fact.run.v1`)
6. **Node attestations** (`aegis.spine.fact.node_attestation.v1`)
7. **Heartbeats / liveness** (`aegis.spine.fact.heartbeat.v1`) (optional / droppable)

### 6.3 Encoding guidelines (MTU-aware)

Reticulum’s minimum supported MTU is small (≈500 bytes). To remain functional on minimal links:

- Envelopes transmitted over Reticulum SHOULD be encoded compactly.
- Fact bodies SHOULD avoid long URIs; prefer hashes + short location hints.
- Implementations SHOULD support at least one compact encoding:
  - CBOR of the JSON object, or
  - zstd-compressed canonical JSON bytes, or
  - a purpose-built compact binary envelope that can be deterministically expanded into the canonical JSON object for hashing/signature verification.
- Implementations MUST ensure payloads are deliverable over small MTUs:
  - either by keeping each transmitted message under a configured `max_payload_bytes`, or
  - by fragmenting and reassembling larger messages at the transport overlay layer.

**Reference implementation notes (this repo)**
- Optional zlib framing: prefix `Z1` + zlib-compressed UTF-8 JSON bytes.
- Optional fragmentation framing: prefix `F1` + fixed header + chunks.
- Receivers MUST bound decompression and reassembly buffers to avoid DoS via zip bombs or fragment floods.

**Normative constraint (public plane safety):**
- A node MUST be able to validate an envelope from a decoded JSON value; the transport MUST NOT require access to the original sender bytes to verify.

This keeps the truth layer independent of the transport encoding.

### 6.4 Head announcements

The spine uses `head_announcement` objects for anti-entropy.

Reticulum implementations SHOULD piggyback head announcements onto periodic “presence/announce” mechanisms where available, by encoding:
- `(issuer, seq, head_hash, sent_at, signature)`

Receivers use these announcements to decide whether to request catch-up.

### 6.5 Sync (catch-up) over intermittent links

Sync uses the same semantics as `docs/specs/cyntra-aegis-spine.md`:

1. Receiver detects it is behind for `issuer` (via head announcement or by observing out-of-order envelopes).
2. Receiver sends a `sync_request` asking for `from_seq..to_seq` with a `max_bytes` budget.
3. Sender responds with one or more `sync_response` messages containing envelopes.

Reticulum implementations MUST chunk responses to fit local link budgets:
- keep each `sync_response` deliverable under a configurable `max_payload_bytes`:
  - either by limiting the encoded `sync_response` bytes, or
  - by enabling fragmentation/reassembly at the transport overlay layer
- set `done=false` until completion

Implementations SHOULD treat `sync_request.max_bytes` as a budget for the **encoded** `sync_response` bytes (including container overhead and optional compression framing), not just the sum of per-envelope JSON lengths.

### 6.6 Dedupe, replay safety, and fork detection

Receivers MUST:
- dedupe by `envelope_hash`
- enforce per-issuer monotonic `seq` and `prev_envelope_hash` continuity
- treat forks (same `(issuer, seq)` with different hashes) as incidents

In practice, “treat as incident” means emitting an `aegis.spine.fact.incident.v1` (or a deployment-specific incident schema) that records the forked issuer/seq and conflicting envelope hashes, so the fork propagates as truth.

Reticulum does not remove the need for these checks.

---

## 7. Gossip Strategy (Reticulum‑Friendly)

Reticulum does not assume a “topic pubsub” API in the way libp2p gossipsub does. This profile therefore standardizes a minimal, transport-agnostic gossip overlay:

### 7.1 Peer set model

Each node maintains a small `fanout` set (e.g., 3–10 peers), chosen from:
- known trusted peers (allowlist/trust bundle)
- recently observed peers with good delivery performance
- gateway peers (if present)

### 7.2 Forwarding rules (safe defaults)

On receiving a valid envelope that is new (unknown `envelope_hash`):

- store it
- forward it to a subset of `fanout` peers (excluding the peer it came from)
- do not forward heartbeats unless configured

Implementations SHOULD rate-limit forwarding and SHOULD not forward envelopes that fail validation.

### 7.3 Anti-spam budgets

Gateways and nodes SHOULD implement:
- per-peer token buckets (bytes/sec and envelopes/sec)
- maximum “unknown issuer” storage quota
- “revocation always allowed” exception (still validated)

---

## 8. Gateway Requirements (Reticulum ⇄ Other Planes)

Any gateway bridging Plane A‑R to other planes MUST:

1. **Verify before forward:** validate envelope hash + signature + capability token (if required) before publishing onward.
2. **Never mutate signed envelopes:** forward or drop only.
3. **Apply disclosure policy:** allow/deny by `fact.schema`, issuer, or policy.
4. **Rate-limit and dedupe:** dedupe by `envelope_hash` and enforce bandwidth budgets.
5. **Audit log:** persist a local, tamper-evident log of:
   - forwarded envelope hashes
   - drop reasons
   - rate limit events

**Reference implementation notes (this repo)**
- The scaffold uses JSONL + hash-chained entries (`prev_hash`/`hash`) for basic tamper evidence.

Recommended gateway bridging pairs:
- Reticulum ⇄ NATS (Plane B)
- Reticulum ⇄ libp2p (Plane A‑L)

---

## 9. Security Considerations (Reticulum Plane)

### 9.1 Threats addressed by design

- Message tampering / injection: prevented by envelope hash + Ed25519 signatures.
- Replay: benign due to idempotence by hash; still rate-limited.
- Partition operation: nodes continue locally and reconcile later via sync.

### 9.2 Threats that remain (and required mitigations)

- **Sybil flooding:** require local trust bundles / allowlists for “trusted processing”; apply rate limits.
- **Eclipse attacks:** maintain diverse peers; prefer multiple gateways; periodically rotate fanout.
- **Metadata leakage:** keep fact bodies minimal; consider encrypting sensitive fact bodies end-to-end if needed (transport encryption alone may not be enough).
- **Key compromise:** use `revocation` facts and enforce fork detection; consider TPM-backed keys where available.

### 9.3 Privacy posture

This profile reinforces the axiom: **commitments + pointers, not telemetry**.

Even though Reticulum encrypts transport links, the Spine MUST still assume that:
- payloads may eventually become public (gateways, logs, operator disclosure),
- therefore only minimal facts should traverse the public plane.

---

## 10. Implementation Roadmap (Suggested)

### Phase 0 — Prototype adapter (developer mode)

- Implement Reticulum adapter as a sidecar process.
- Carry `SignedEnvelope` and `head_announcement` objects.
- Store envelopes locally; no gateway bridging yet.

Acceptance:
- two nodes exchange envelopes; envelope validation passes; dedupe works.

### Phase 1 — Sync + prioritization

- Implement `sync_request` / `sync_response` over the Reticulum plane.
- Implement prioritization (revocations first) and strict bandwidth budgets.

Acceptance:
- node can go offline, then rejoin and catch up to peers.

### Phase 2 — Gateway to Plane B / Plane A‑L

- Add Reticulum ⇄ NATS gateway (regional cluster ingestion / egress).
- Optional: add Reticulum ⇄ libp2p gateway for public internet bridging.

Acceptance:
- envelopes created in a NATS cluster propagate to an off-grid node over Reticulum and validate.

### Phase 3 — Hardened ops + radio deployments

- Add operational tooling: config, metrics, health checks, key storage recommendations.
- Validate on constrained carriers (LoRa, serial) and under partition scenarios.

---

## 11. Open Questions / Research Tasks

- What is the most robust “head announcement piggyback” mechanism in Reticulum across carriers?
- What are the practical payload size constraints for:
  - direct packet sends,
  - link-based sessions,
  - LXMF store-and-forward messages?
- Should the Reticulum plane define a compact binary envelope to guarantee “≤500 bytes” delivery for high-priority facts?
- How should gateways expose Merkle proof serving over Reticulum (if needed), without turning proofs into a DoS vector?

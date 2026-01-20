# Protocol Surface Map — Backbay Verified Autonomy

**Status:** Draft  
**Version:** 0.1.0  
**Audience:** protocol implementers, security reviewers, external verifiers

**Canonical framing (read these first):**
- `docs/philosophy/08-implementation-mapping.md`
- `docs/specs/backbay/attestation-chain.md`
- `docs/specs/backbay/run-receipt.md`

---

## 0. Purpose

This document inventories **every major Web3 / security / protocol surface** in this repo and maps it to the Backbay **Verified Autonomy** model:

- components and trust boundaries,
- data formats and flows,
- what is safety-critical vs advisory, and
- how each surface binds to **`receiptHash`** (the primary cryptographic commitment).

The goal is that a reader can answer:
1. **Where do attestations live?**
2. **How are they verified?**
3. **What’s the minimum trust basis?**

…without reading code.

---

## 1. Terminology and alignment rules (MUST)

These rules match the Backbay specs and are enforced in the map below.

### 1.1 `receiptHash` vs `receiptId`

- **`receiptHash` (preferred, security-critical):** the SHA-256 hash of the canonical RunReceipt JSON (CCJ v1 / RFC 8785). This is what chains/logs commit to and what verifiers recompute.
- **`receiptId` / `receipt_id` (legacy/UI-only):** a stable identifier for display, indexing, or internal UX. It MUST NOT be treated as a cryptographic binding.

### 1.2 `run.toolchain` is an open string

`run.toolchain` is a **string**, not a closed enum. Unknown toolchains MUST be treated as valid and parseable.

### 1.3 `verdict.scores` is opaque

`verdict.scores` may be nested and pipeline-specific. The only portable, safety-critical verdict field is:
- **`verdict.passed`**

---

## 2. Protocol surface table (inventory)

Legend:
- **Inputs/Outputs** are “protocol-relevant” (schemas, hashes, receipts, attestations, pointers).
- **Trust assumptions** name what must be trusted for the surface to be meaningful.
- **`receiptHash` binding** states whether the surface computes/attests/stores/verifies the `receiptHash` directly, or only links to it indirectly.

| Surface | Repo path(s) | What it does | Inputs / Outputs | Trust assumptions | `receiptHash` binding |
|---|---|---|---|---|---|
| **Canonical JSON (CCJ v1 / RFC 8785)** | `docs/specs/cyntra-canonical-json.md`<br>`crates/cyntra-trust/src/canonical_json.rs`<br>`kernel/src/cyntra/trust/primitives/canonical_json.py`<br>`packages/membrane/src/lib/canonical.ts` | Makes receipt hashing/signing stable across Rust/Python/TS. | **In:** JSON value<br>**Out:** canonical JSON bytes/string | Same canonicalization across languages; reject non-JSON types (e.g., `undefined`, non-finite numbers). | **Direct:** `receiptHash = SHA256(CCJ(receipt))` depends on CCJ correctness. |
| **RunReceipt spec (hashing + invariants)** | `docs/specs/backbay/run-receipt.md` | Defines RunReceipt minimal attestable object; hashing rules and interpretation constraints. | **In:** RunReceipt JSON (`version`, `universe`, `world`, `run`, `artifacts`, `verdict`)<br>**Out:** `receiptHash` (SHA-256; plus optional Keccak-256) | Verifiers interpret spec consistently; only `verdict.passed` is safety-critical; `toolchain` open string. | **Direct:** defines how to compute `receiptHash`. |
| **RunReceipt schemas + types (cross-language)** | `kernel/schemas/cyntra/run_receipt.schema.json`<br>`kernel/schemas/cyntra/signed_run_receipt.schema.json`<br>`packages/membrane/src/types/receipt.ts`<br>`crates/cyntra-trust/src/receipt.rs`<br>`kernel/src/cyntra/trust/membrane/receipt.py` | Enforces structural compatibility across producers/consumers. | **In:** JSON receipts / signed envelopes<br>**Out:** validated receipt object; canonical bytes for hashing/signing | Schema drift risk; consumers must not hardcode `toolchain` enums; treat `scores` as opaque. | **Direct:** fields included in receipt JSON are committed by `receiptHash`. |
| **Proof bundle spec (run replay pack)** | `docs/specs/backbay/proof-bundle.md` | Defines `.cyntra/runs/<run_id>/` as a self-contained verification bundle. | **In:** `manifest.json`, `receipt.json`, optional `proof.json`<br>**Out:** deterministic verification procedure for L0 | Integrity depends on hashing rules and completeness; availability is separate from integrity. | **Direct + indirect:** `receiptHash` commits to `artifacts.manifest_hash` / `proof_hash` / `ledger_root` (when present). |
| **Bundle construction + hashing (kernel primitives)** | `kernel/src/cyntra/trust/primitives/bundle.py`<br>`kernel/src/cyntra/trust/primitives/envelope.py` | Produces/verifies bundle manifests and proof pointers used by higher layers. | **In:** run directory files<br>**Out:** `manifest_hash`, `proof_hash`, optional bundle pointers | Trust local filesystem reads; deterministic serialization recommended to avoid drift. | **Indirect:** outputs are committed via RunReceipt fields → `receiptHash`. |
| **Local verification (L0)** | `docs/specs/backbay/proof-bundle.md`<br>`packages/verify/README.md` | Verifies bundle integrity and recomputes `receiptHash`; reruns gates if needed. | **In:** proof bundle + expected hashes/keys<br>**Out:** pass/fail + mismatch reasons | Determinism of gates; correct hashing; correct key distribution. | **Direct:** recompute and compare `receiptHash`. |
| **Browser verification (WASM)** | `packages/verify/`<br>`crates/cyntra-trust-wasm/`<br>`packages/verify-react/` | Runs receipt hashing + signature verification in-browser; fetches chain attestations. | **In:** receipt (or hash) + public keys + chain refs<br>**Out:** verified flags per layer | Trust WASM build/release; trust chain RPC endpoints unless using trustless light clients. | **Direct:** computes `receiptHash` from receipt; verifies attestations that commit to it. |
| **Trust primitives (Rust + Python bindings)** | `crates/cyntra-trust/`<br>`crates/cyntra-trust-py/` | Shared crypto primitives: hashing, Ed25519, Merkle proofs, receipt signing/verification (used by kernel and browser). | **In:** bytes / receipts / leaf hashes<br>**Out:** hashes, signatures, Merkle roots/proofs, verification results | Trust the implementation and build pipeline; ensure consistent serialization and hex encoding conventions. | **Direct:** implements `receiptHash` computation and verification logic across environments. |
| **Attestation chain spec (portable references)** | `docs/specs/backbay/attestation-chain.md`<br>`crates/cyntra-trust/src/attestation.rs`<br>`kernel/src/cyntra/trust/attestation/schemas.py` | Defines `AttestationBundle` that binds multi-chain references to one `receiptHash`. | **In:** `receiptHash` + chain-specific refs<br>**Out:** `AttestationBundle` JSON | Verifiers must implement per-chain verification rules; “bundle is a container”, not a proof by itself. | **Direct:** bundle has `receipt_hash` / `receiptHash` field as the primary key. |
| **Multi-chain attestation pipeline (kernel)** | `kernel/src/cyntra/trust/attestation/pipeline.py` | Orchestrates publication and verification of attestations across multiple backends (Rekor/EAS/Solana), producing a portable bundle. | **In:** `receiptHash` (+ optional receipt metadata per chain)<br>**Out:** `AttestationBundle` + per-chain success/failure | Chain backends must be correctly configured; key custody for publishing; verifiers must still validate each ref. | **Direct:** pipeline input/output is keyed by `receiptHash`. |
| **Rekor (Sigstore transparency log / L1)** | `crates/cyntra-trust/src/rekor.rs`<br>`kernel/src/cyntra/trust/attestation/rekor.py`<br>`packages/verify/src/fetchers/rekor.ts` | Publishes and verifies a transparency log entry committing to `receiptHash`. | **In:** `receiptHash` + signer key<br>**Out:** `RekorRef { uuid, log_index, body_hash, inclusion_proof? }` | Trust Rekor append-only properties + inclusion proof verification; trust signer key custody. | **Direct:** Rekor entry payload is the `receiptHash` (hashedrekord). |
| **EAS on Base (public attestation / L2)** | `packages/membrane/src/lib/eas.ts`<br>`packages/membrane/src/types/attestation.ts`<br>`packages/verify/src/fetchers/eas.ts` | Mints/verifies EAS attestations that commit to receipt metadata and `receiptHash`. | **In:** RunReceipt (canonicalized) + CID pointer + EAS schema UID<br>**Out:** EAS UID + decoded fields (`receiptHash`, `manifestHash`, `passed`, …) | Trust chain finality and RPC correctness; trust schema UID and allowed attester set. | **Direct:** EAS schema includes `receiptHash: bytes32` and commits it onchain. |
| **Membrane publish API (bridge: offchain → onchain pointers)** | `packages/membrane/src/server.ts`<br>`packages/membrane/src/routes/publish.ts` | Uploads proof bundle to IPFS, then produces EAS attestation pointing at it. | **In:** run bundle path / receipt + artifacts<br>**Out:** IPFS CID + EAS UID (and/or offchain signature) | Trust Membrane operator key custody; trust IPFS gateway availability (integrity comes from CIDs). | **Direct:** Membrane computes `receiptHash` from canonical receipt to populate EAS. |
| **Kernel → Membrane client (publish + verify)** | `kernel/src/cyntra/trust/membrane/client.py` | Kernel-side HTTP client that calls Membrane to publish bundles and verify EAS attestations. | **In:** `.cyntra/runs/<run_id>/` (or receipt + CID)<br>**Out:** `{ cid, attestation_uid }` and decoded attestation fields | Trust Membrane availability and API integrity; do not treat Membrane responses as proofs without independent verification. | **Indirect → direct:** Membrane mints EAS attestations that commit to `receiptHash`; client is the invocation surface. |
| **IPFS / w3up upload** | `packages/membrane/src/lib/ipfs.ts`<br>`packages/membrane/src/routes/upload.ts` | Content-addressed storage for proof bundles and artifacts. | **In:** files/dirs<br>**Out:** CID + gateway URL | Availability is not guaranteed by CID; gateways can censor or be unavailable. | **Indirect:** CID is referenced by EAS attestation; receiptHash must be verified against fetched bundle contents. |
| **Herodotus storage proof tooling (EAS → Starknet)** | `packages/membrane/src/lib/herodotus.ts`<br>`packages/membrane/src/routes/crosschain.ts` | Computes EAS mapping slots and requests proofs that an attestation exists at a given EVM block. | **In:** EAS UID + chain/block/contract<br>**Out:** proof task + proven storage slot value | Trust Herodotus proof system + destination verifier contract; handle finality/reorg assumptions. | **Indirect:** proves existence of an EAS UID; semantic binding to `receiptHash` comes from the EAS schema/data. |
| **Starknet / Dojo attestation verifier (onchain consumption)** | `packages/bb-dojo/src/systems/attestation_verifier.cairo`<br>`docs/specs/backbay/starknet-crosschain-verification.md` | On Starknet, verifies Herodotus “storage proven” fact and records a VerifiedAttestation for worlds to consume. | **In:** EAS UID + artifacts CID + manifest hash + `passed` + source block<br>**Out:** `VerifiedAttestation(attestation_uid, …)` stored in Dojo ECS | Trust Starknet consensus; trust Facts Registry correctness; optional checks (schema binding) must be enforced to avoid “exists but wrong schema”. | **Indirect:** Dojo stores EAS UID; consumers MUST treat the EAS UID’s `receiptHash` as the cryptographic binding (not the Dojo record itself). |
| **Starknet / Dojo verified registry + quality gating** | `packages/bb-dojo/src/systems/verified_registry.cairo` | Enforces quality tiers / verified registration in an onchain world registry. | **In:** asset refs + attestation UID/record<br>**Out:** “verified” status gating world actions | Trust that upstream verification path is sound; world policies must treat “verified” as the output of a defined verifier set. | **Indirect:** verified tier ultimately derives from an attestation that commits to `receiptHash`. |
| **Solana Aegis Registry (receipt anchoring / L3)** | `infra/solana/programs/aegis_registry/src/lib.rs`<br>`kernel/src/cyntra/trust/settlement/idl/aegis_registry.json` | Posts a receipt commitment and accepts verifier attestations; finalizes to Verified/Quarantined. | **In:** `receipt_hash`, `manifest_hash`, `policy_hash`, `bundle_hash`, `ledger_root`, `bundle_uri`<br>**Out:** onchain account status + verifier attestation records | Trust Solana consensus/finality; trust that posted hashes were computed from spec-defined bytes; verifier keys must be meaningfully gated (stake/credentials). | **Direct:** PDA seed and onchain fields commit to `receipt_hash` (i.e., `receiptHash`). |
| **Solana Aegis Staking (verifier collateral)** | `infra/solana/programs/aegis_staking/src/lib.rs` | Stakes/unbonds/slashes verifiers; provides objective penalties (e.g., double-sign). | **In:** stake txs; slashing proofs (conflicting attestations)<br>**Out:** stake state, jail/slash events | Trust proof rules (objective and replayable); avoid subjective slashing. | **Indirect:** slashing proofs are about conflicting attestations on the same `receiptHash`. |
| **Solana Aegis Fee Market (tasks + escrow)** | `infra/solana/programs/aegis_fee_market/src/lib.rs` | Creates offers and tasks; escrows bounty; pays out based on verification quorum. | **In:** `manifest_hash`, `policy_hash`, `bundle_requirements_hash`, `receipt_hash` (completion)<br>**Out:** task state transitions + payouts | Trust task policies and verifier selection; escrow rules must be deterministic and auditable. | **Indirect → direct:** task completion binds to `receipt_hash`, enabling downstream verification. |
| **Solana Aegis Incident (security reporting)** | `infra/solana/programs/aegis_incident/src/lib.rs` | Reports/triages/verifies incidents; supports encrypted incident bundles and decrypt grants. | **In:** `bundle_hash`, `policy_hash`, IOC hashes, optional bounty<br>**Out:** incident status + grants + payout | Trust verifier votes and decrypt grant policy; incident bundles should be integrity-addressed. | **Indirect:** incident bundles can reference the affected `receiptHash` via IOC hashes or explicit links (implementation-dependent). |
| **Marketplace API (offchain control plane)** | `docs/specs/openapi/aegis-marketplace.yaml`<br>`kernel/src/cyntra/infra/api/routes/marketplace.py` | HTTP control plane for offers/tasks/incidents (dev in-memory; production targets Solana). | **In:** offer/task/incident JSON; task completion includes `receipt_hash`<br>**Out:** queueing and lifecycle state | Trust API auth (SAS keys / signatures) and rate limits; offchain store is not authoritative for settlement. | **Direct for tasks:** completion posts `receipt_hash`; mirrors onchain commitment model. |
| **Kernel settlement clients (Solana)** | `kernel/src/cyntra/trust/settlement/solana.py`<br>`kernel/src/cyntra/trust/settlement/anchor_client.py`<br>`kernel/src/cyntra/trust/settlement/idl/*.json` | Posts commitments / reads onchain state from the kernel side. | **In:** `receiptHash` + hashes + URIs<br>**Out:** tx signatures, fetched account data | Trust RPC endpoint; key custody for submitter roles. | **Direct:** submits `receipt_hash` and associated hash commitments. |
| **Membrane identity + auth (SIWE + linking)** | `packages/membrane/src/routes/auth.ts`<br>`packages/membrane/src/routes/identity.ts` | Wallet auth and linked identities (EVM ↔ Starknet); used to bind actions to accounts. | **In:** signatures/nonces/addresses<br>**Out:** sessions + identity linkage records | Trust signature verification correctness; session storage integrity; replay protection. | **Indirect:** can determine who is allowed to publish/attest receipts, but does not itself commit to `receiptHash`. |
| **Starknet controller/session bridge** | `packages/membrane/src/routes/controller.ts`<br>`packages/membrane/src/routes/starknet.ts` | Bridges Cartridge Controller flows and Starknet signature verification for UX. | **In:** Starknet signatures/session params<br>**Out:** controller sessions + verified signatures | Trust controller provider; treat sessions as authorization hints, not proofs of `receiptHash` integrity. | **Indirect:** used to authorize operations that later commit to `receiptHash`. |
| **SPIFFE workload identity (offchain-first trust)** | `kernel/src/cyntra/trust/primitives/spiffe.py` | Models SPIFFE IDs and SVID retrieval for mTLS identity between kernel/workcells/verifiers. | **In:** SPIRE agent/bundle<br>**Out:** X.509 SVIDs and trust bundles | Trust SPIRE agent + trust domain governance; rotate and scope identities correctly. | **Indirect:** SPIFFE identities can sign or gate publication of receipts/attestations; binding comes when those identities sign a receipt or attestation about a `receiptHash`. |
| **Aegis policy model (runtime enforcement contract)** | `docs/specs/backbay/aegis-policy.md`<br>`crates/aegis-daemon/src/config.rs`<br>`kernel/src/cyntra/trust/aegis/guards/*`<br>`kernel/src/cyntra/trust/aegis/engine.py`<br>`kernel/src/cyntra/trust/aegis/client.py` | Defines deny-by-default policy and event model for enforcement (local guard evaluation + daemon-backed enforcement). | **In:** policy config + events<br>**Out:** allow/deny + violation actions + logged decisions | Trust enforcement boundary; policy versioning/hashing must be correct. | **Indirect:** `policy_hash` (when included) is committed via RunReceipt → `receiptHash`. |
| **Aegis OS system attestation (NixOS/TPM)** | `crates/aegis-daemon/src/attestation.rs`<br>`crates/cyntra-trust/src/receipt.rs`<br>`kernel/src/cyntra/trust/aegis/client.py` | Collects host/environment evidence (Nix closure hashes, kernel version, optional TPM quotes) for inclusion in receipts. | **In:** host config state + optional nonce (e.g., `ledger_root`)<br>**Out:** `SystemAttestation` (and optional TPM quote) | Trust the measurement source (TPM/Nix); treat “measured boot verified” as an additional signal, not a replacement for receipt verification. | **Indirect → direct:** when included in receipt provenance, its fields are committed by `receiptHash`. |
| **Aegis OS event ledger (tamper-evident)** | `crates/aegis-daemon/src/ledger.rs`<br>`kernel/src/cyntra/trust/ledger/events.py` | Hash-chained event log; produces a ledger root for runs. | **In:** execution events + guard results<br>**Out:** `ledger_root`, `violation_count`, event hashes | Trust ledger implementation and storage; root algorithm must be documented for verifiers. | **Indirect → direct:** ledger root is included in receipt artifacts/provenance → committed by `receiptHash` when present. |
| **Isolation + microVM workcells (Aegis OS boundary)** | `crates/aegis-daemon/src/microvm.rs`<br>`crates/aegis-microvm-supervisor/`<br>`docs/plans/aegis-microvm-first-v1.md` | High-assurance execution boundary for workcells and network/FS enforcement. | **In:** run policies + images + vsock messages<br>**Out:** contained execution + evidence (ledger, artifacts) | Trust virtualization boundary; supply-chain integrity of images; measured boot when available. | **Indirect:** improves confidence that a `receiptHash` corresponds to policy-compliant execution; commitment remains the receipt. |
| **Aegis Net “spine” (identity mesh + truth log replication)** | `docs/specs/cyntra-aegis-spine.md`<br>`docs/specs/cyntra-aegis-spine-reticulum.md`<br>`docs/specs/cyntra-aegis-trust-infrastructure.md` | Defines control/data planes for moving **small signed facts + pointers**, not bulk data. | **In:** signed envelopes, capability tokens, checkpoints<br>**Out:** replicated truth log; peer discovery; routing | Trust identity roots (keys/SPIFFE); spam/Sybil defenses; selective disclosure boundaries. | **Indirect:** spine disseminates `receiptHash` commitments and their attestations; it does not redefine the commitment. |
| **CNP trails gossip (stigmergic coordination)** | `kernel/src/cyntra/trust/network/protocols/trails.py`<br>`kernel/src/cyntra/trust/network/store/trails.py`<br>`kernel/src/cyntra/trust/network/schemas.py` | Shares signed “what worked” trails across peers without sharing full code. | **In:** `Trail { receipt_hash, action/outcome metadata }`<br>**Out:** trail announcements/queries/citations | Trust signature verification; protect privacy (trails must not leak secrets); treat trails as advisory signals. | **Indirect:** trails link to a `receipt_hash` as provenance, but do not attest to it. |
| **CCIP federation stubs (cross-chain anchoring)** | `kernel/src/cyntra/trust/federation/anchors.py`<br>`kernel/src/cyntra/trust/federation/ccip.py` | Builds Merkle roots over many `receiptHash` values for batch anchoring (future). | **In:** list of receipts/hashes<br>**Out:** Merkle root + CCIP message payload | Trust Merkle algorithm + anchoring transport; message formats must be stable for external verifiers. | **Direct:** root commits to a set of `receiptHash` leaves. |
| **Experimental: Lit (encryption / selective disclosure)** | `packages/membrane/src/lib/lit.ts`<br>`packages/membrane/src/routes/lit.ts` | Encrypts payloads and manages access control via Lit Protocol. | **In:** plaintext + access policy<br>**Out:** ciphertext + policy metadata | Trust Lit network; key disclosure rules; avoid leaking secrets in encrypted bundles’ metadata. | **Indirect:** encrypted bundles may be referenced from receipts; commitment should be to hashes, not plaintext. |
| **Experimental: Tableland (indexing)** | `packages/membrane/src/lib/tableland.ts`<br>`packages/membrane/src/routes/tableland.ts` | Indexes runs/receipts into a queryable table (discovery layer). | **In:** receipt metadata / pointers<br>**Out:** table rows + IDs | Trust Tableland correctness/availability; indexing is advisory and can be reconstructed from primary sources. | **Indirect:** stores/queries `receiptHash` as an index key; not a commitment source. |
| **Experimental: Bacalhau (distributed compute jobs)** | `packages/membrane/src/lib/bacalhau.ts`<br>`packages/membrane/src/routes/bacalhau.ts` | Bridges to distributed compute job execution (compute market). | **In:** job specs + inputs<br>**Out:** job IDs + outputs/pointers | Trust Bacalhau execution environment; ensure outputs are committed into receipts via hashes. | **Indirect:** compute outputs should be hashed into proof bundles/receipts to bind them to `receiptHash`. |
| **Experimental: ENS resolution** | `packages/membrane/src/lib/ens.ts`<br>`packages/membrane/src/routes/ens.ts` | Resolves ENS names for identity/UX. | **In:** ENS name<br>**Out:** resolved address | Trust ENS resolution; treat as UI convenience, not a security root. | **None:** no direct `receiptHash` relationship. |
| **Membrane subgraph (EAS indexing)** | `packages/membrane/subgraph/` | Optional indexing of EAS attestations for discovery/analytics. | **In:** onchain EAS events<br>**Out:** queryable graph data | Trust indexer correctness; clients should verify against chain state when security-critical. | **Indirect:** indexes `receiptHash`-bound attestations; not a commitment source. |

---

## 3. Minimum trust basis (what you must trust to verify)

At the minimum (L0-only verification), a verifier must trust:
- SHA-256 hashing and CCJ v1 canonicalization (to recompute `receiptHash`),
- file hashing of the proof bundle (`manifest.json` rules),
- deterministic gate reruns for the chosen pipeline (or acceptance of recorded results as advisory).

For higher tiers:
- **Rekor:** trust Rekor’s append-only log properties + inclusion verification rules.
- **EAS/Base:** trust Base finality (or your chosen confirmation policy), and that the attestation schema binds `receiptHash`.
- **Solana:** trust program IDs, account decoding, and quorum rules; treat only commitments and vote outcomes as onchain facts.
- **Starknet cross-chain:** trust the Facts Registry verification and finality assumptions for the source block.

---

## 4. Where attestations live (answer key)

- **In the run folder:** `.cyntra/runs/<run_id>/` may include an `attestation_bundle.json` (portable multi-chain references).
- **Rekor:** entries in the Sigstore Rekor transparency log (referenced by `uuid` / `log_index`).
- **EAS (Base):** attestations stored in the EAS contract mapping `attestations[uid]`.
- **Solana:** `aegis_registry` program accounts keyed (PDA) by `receipt_hash`.
- **Starknet/Dojo:** a `VerifiedAttestation` record keyed by EAS `attestation_uid` (proof of existence + cached metadata).

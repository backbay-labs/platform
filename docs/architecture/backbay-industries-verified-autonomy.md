# Backbay Industries — Verified Autonomous Production (Repo Alignment)

This document connects the **Backbay Industries** idea (“build anything, run anywhere, prove everything”) to the code and specs in this monorepo (currently branded across **Cyntra**, **Glia**, and **Backbay**).

> Note: there is no `seb3` string in the repo; this doc treats “seb3” as “web3”.

**If you’re here to implement (not just read):**
- Architecture: `docs/architecture/backbay-platform-architecture.md`
- Specs (contracts): `docs/specs/backbay/README.md`
- Vision → code map: `docs/philosophy/08-implementation-mapping.md`

---

## Product Map (Idea → Repo)

| Backbay idea | What it is | Where it lives (code) | Where it lives (docs) |
|---|---|---|---|
| **Backbay Kernel** | Orchestration (runs, workcells, gates, proofs) | `kernel/`, `crates/cyntra-cli/`, `crates/cyntra-core/` | `docs/specs/cyntra_spec.md` |
| **Backbay Fabs** | Deterministic artifact pipelines (3D + code) | `fab/`, `kernel/src/cyntra/fab/` | `docs/specs/fab_spec_summary.md` |
| **Backbay Agents** | Toolchains + isolated workcells | `kernel/src/cyntra/core/adapters/`, `.workcells/` | `docs/architecture/workcell-templates-rfc.md` |
| **Backbay Aegis (OS)** | Host enforcement + microVM workcells + ledger | `crates/aegis-daemon/`, `crates/aegis-*/` | `docs/plans/aegis-microvm-first-v1.md`, `docs/specs/cyntra-aegis-kernel-enforcement.md` |
| **Backbay Aegis Net** | Identity/attestation mesh + marketplace + proof distribution | `kernel/src/cyntra/trust/`, `kernel/src/cyntra/infra/api/routes/marketplace.py` | `docs/specs/cyntra-aegis-spine.md`, `docs/specs/cyntra-aegis-trust-infrastructure.md`, `docs/specs/openapi/aegis-marketplace.yaml` |
| **Web3 / Settlement** | Public anchoring + cross-chain verification | `packages/membrane/`, `packages/bb-dojo/`, `packages/verify/`, `kernel/src/cyntra/trust/*` | `docs/specs/cyntra-network-protocol.md`, `docs/specs/cyntra-aegis-trust-infrastructure.md` |

---

## “Prove Everything”: Receipts, Proof Bundles, and Verification

**Backbay contracts (what “verification” means in this repo)**
- Receipt format + hashing: `docs/specs/backbay/run-receipt.md`
- Proof bundle layout + hashing rules: `docs/specs/backbay/proof-bundle.md`
- Attestation references (Rekor/EAS/Solana): `docs/specs/backbay/attestation-chain.md`
- Aegis enforcement policy model: `docs/specs/backbay/aegis-policy.md`

**Canonical receipts + cryptography**
- Receipt types + hashing/signatures: `crates/cyntra-trust/src/receipt.rs`, `crates/cyntra-trust/src/canonical_json.rs`
- Multi-chain attestation references (Rekor/EAS/Solana): `crates/cyntra-trust/src/attestation.rs`
- Browser verification (WASM): `packages/verify/README.md`, `crates/cyntra-trust-wasm/`

**Aegis execution provenance**
- Aegis ledger roots and system attestation fields: `crates/cyntra-trust/src/receipt.rs`
- Aegis daemon enforcement + telemetry ledger: `crates/aegis-daemon/`
- Kernel integration points (tool checks + event recording): `kernel/src/cyntra/infra/mcp/server.py`, `kernel/src/cyntra/core/providers/local/provider.py`

---

## Web3 Surfaces (Starknet / EAS / Solana / Rekor)

### Starknet (Dojo + identity + verification)

**Onchain game/world registry (Dojo)**
- Cairo ECS contracts: `packages/bb-dojo/`
  - Verified asset registry: `packages/bb-dojo/src/systems/verified_registry.cairo`
  - EAS-on-Base → Starknet proof verifier (Herodotus): `packages/bb-dojo/src/systems/attestation_verifier.cairo`

**Wallet/session UX (Cartridge Controller)**
- Godot template integration: `fab/library/vault/godot/templates/fab_game_template/project/scripts/FabController.gd`
- Origin desktop UI: `apps/origin/client/desktop/src/components/wallet/WalletConnectButton.tsx`

**Starknet signature verification + controller bridge**
- Membrane routes: `packages/membrane/src/routes/starknet.ts`, `packages/membrane/src/routes/controller.ts`
- Cross-chain proof API: `packages/membrane/src/routes/crosschain.ts`

### EAS on Base (attestations as “receipts”)

**Publish + attest service**
- Membrane server: `packages/membrane/src/server.ts`
- EAS implementation: `packages/membrane/src/lib/eas.ts`
- Kernel-side client: `kernel/src/cyntra/trust/membrane/client.py`
- Onchain indexing (optional): `packages/membrane/subgraph/`

**Cross-chain verification path**
- Starknet proof tooling (Herodotus): `packages/membrane/src/lib/herodotus.ts` and `packages/bb-dojo/src/systems/attestation_verifier.cairo`
- Chain identity helpers: `packages/membrane/src/routes/ens.ts`, `packages/membrane/src/routes/auth.ts`, `packages/membrane/src/routes/identity.ts`

### Solana (Aegis verifier economy / settlement)

**Spec-level design**
- Solana settlement + verifier economy: `docs/specs/cyntra-aegis-trust-infrastructure.md`

**On-chain programs + clients**
- Solana programs: `infra/solana/` (see `infra/solana/programs/`)
- Deployment IDs (devnet): `infra/solana/program_ids.json`
- Settlement client stubs: `kernel/src/cyntra/trust/settlement/solana.py`, `kernel/src/cyntra/trust/settlement/anchor_client.py`
- Browser chain fetcher: `packages/verify/src/fetchers/solana.ts`

### Rekor (Sigstore transparency log)

- Rust client (feature-gated): `crates/cyntra-trust/src/rekor.rs`
- Python pipeline: `kernel/src/cyntra/trust/attestation/rekor.py`
- Spec context: `docs/specs/cyntra-aegis-trust-infrastructure.md`

---

## Aegis OS / Aegis Net (Security + Protocol Surfaces)

### Aegis OS (local enforcement)

- **Policy + guards** (tool calls, secret leaks, filesystem, etc.): `crates/aegis-daemon/src/guards/`
- **Network egress mediation** (DNS/HTTP filtering, per-run allowlists): `crates/aegis-daemon/src/proxy.rs`
- **MicroVM workcells** (Firecracker supervisor boundary + vsock protocol): `crates/aegis-daemon/src/microvm.rs`, `crates/aegis-agent/`, `crates/aegis-microvm-supervisor/`, `docs/plans/aegis-microvm-first-v1.md`
- **Tamper-evident logging** (hash-chained ledger + replication): `crates/aegis-daemon/src/ledger.rs`, `crates/aegis-daemon/src/replicator.rs`
- **Witness/attestation loop** (TPM quotes + liveness challenges): `crates/aegis-daemon/src/witness.rs`

### Aegis Net (protocol + marketplace surfaces)

- Marketplace API spec + implementation: `docs/specs/openapi/aegis-marketplace.yaml`, `kernel/src/cyntra/infra/api/routes/marketplace.py`
- Network protocol spec (CNP): `docs/specs/cyntra-network-protocol.md`
- Early libp2p trail gossip prototype: `kernel/src/cyntra/trust/network/`
- Research grounding: `research/aegis-net-agentic-fabs/whitepaper.md`

---

## Naming Notes (Why Cyntra/Glia/Backbay appear together)

- **Cyntra**: the orchestration kernel + trust primitives (runs, gates, receipts).
- **Glia**: repo/package namespace used for some app + Web3 layers (e.g. `@glia/membrane`).
- **Backbay**: the umbrella brand and flagship surfaces (e.g. `apps/backbay/`, “Backbay Imperium”).

This doc uses **Backbay** as the product-level framing, while keeping existing code identifiers intact.

---

## Common Confusions

- “AEGIS” also appears in the bundled Freeciv data as a unit name (“AEGIS Cruiser”); it is unrelated to Backbay Aegis security: `apps/imperium/game/freeciv/`.

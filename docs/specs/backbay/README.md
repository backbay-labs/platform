# Backbay Implementation Specs

These documents translate the Backbay philosophy (“verified autonomous production”) into **implementable contracts**: schemas, invariants, APIs, and file layouts.

**Read this in order:**
1. `docs/philosophy/README.md` (why Backbay exists)
2. `docs/architecture/backbay-platform-architecture.md` (how the system hangs together)
3. The specs below (what to build / what to conform to)

---

## Spec Index (v0)

| Spec | Status | What it defines |
|---|---|---|
| `docs/specs/backbay/run-receipt.md` | Draft | Canonical receipt object, hashing/signatures, chain anchoring identifiers |
| `docs/specs/backbay/proof-bundle.md` | Draft | On-disk proof bundle layout under `.cyntra/runs/<run_id>/` and hashing rules |
| `docs/specs/backbay/aegis-policy.md` | Draft | Security policy model, guard evaluation, event model (Aegis OS) |
| `docs/specs/backbay/attestation-chain.md` | Draft | Rekor/EAS/Solana attestation chain semantics and verification rules |
| `docs/specs/backbay/starknet-crosschain-verification.md` | Draft | Base(EAS) → Starknet(Dojo) verification via Herodotus storage proofs |
| `docs/specs/backbay/marketplace.md` | Draft | Marketplace semantics for offers/tasks/incidents (ties to OpenAPI) |
| `docs/specs/backbay/lens-console-primitives.md` | Draft | Lens + console primitives, disclosure model, and MVP flow |
| `docs/specs/backbay/lens-activity-lens.md` | Draft | Activity Lens windows, panes, evidence, and action flow |

---

## Repo Alignment (What already exists)

Backbay is implemented across multiple packages/namespaces:

- **Kernel orchestration (Cyntra):** `kernel/` and `crates/cyntra-*/`
- **Aegis OS (enforcement + microVMs):** `crates/aegis-*/`
- **Web3 bridge (Membrane):** `packages/membrane/`
- **Starknet/Dojo world registry:** `packages/bb-dojo/`
- **Solana settlement programs:** `infra/solana/`
- **Browser verification:** `packages/verify/`

For a “where is this in code?” map, see:
- `docs/philosophy/08-implementation-mapping.md`
- `docs/architecture/backbay-industries-verified-autonomy.md`

---

## Conformance Levels (Pragmatic)

Backbay is designed as a layered verification system. These specs intentionally support partial adoption:

- **L0 (Local-only):** deterministic runs + proof bundle + local verification
- **L1 (Transparency):** Rekor logging / audit-time verification
- **L2 (Public attestation):** EAS (Base) anchoring of receipt commitments
- **L3 (Settlement/market):** Solana verifier economy + staking/slashing

Each spec calls out what is required at each level.

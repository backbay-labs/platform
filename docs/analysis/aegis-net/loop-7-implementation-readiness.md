# Loop 7 - Implementation Readiness (What Exists vs What’s Imagined)

Date: 2026-01-24

This loop is a reality check: map the “verified autonomous production markets” thesis onto what exists in `glia-fab` today, identify engineering footguns, and outline an MVP that produces publishable evidence.

Primary inputs (code + spec):
- Receipts + canonicalization:
  - `docs/specs/backbay/run-receipt.md`
  - `docs/specs/cyntra-canonical-json.md`
  - `crates/cyntra-trust/src/canonical_json.rs`
  - `crates/cyntra-trust/src/receipt.rs`
  - `kernel/schemas/cyntra/run_receipt.schema.json`
- Proof bundles:
  - `docs/specs/backbay/proof-bundle.md`
- Trust infra “readiness”:
  - `docs/specs/cyntra-aegis-trust-infrastructure.md`

## 0) Readiness matrix (blunt)

Based on repo reality (schemas + Rust primitives exist; settlement economy mostly draft):

- L0 (local, offchain): RECEIPTS + BUNDLES
  - Strongest today. There is a concrete receipt schema, canonicalization rules, hashing/signing code, and a proof bundle layout.

- L1 (offchain trust): IDENTITY + TRANSPARENCY + ATTESTATIONS
  - Partially specified; some components exist (Rekor clients, trust registry abstractions).
  - Deployment/ops details are not yet “one command and it works”.

- L2/L3 (onchain): PUBLIC COMMITMENTS + SETTLEMENT + STAKING
  - Spec-heavy, but implementation appears draft in multiple places.
  - There is drift across parameter tables and chain choices.

Translation: your shortest path to credibility is to double down on L0/L1 and publish deterministic benchmarks + replayer tooling, then add chains.

## 1) What is concretely implemented (and good)

### 1.1 CCJ v1 canonical JSON

`crates/cyntra-trust/src/canonical_json.rs` implements RFC 8785/JCS-style canonicalization and includes test vectors matching `docs/specs/cyntra-canonical-json.md`.

This is a big deal because cross-language signature verification usually dies on:
- float formatting,
- Unicode escaping,
- and object key ordering.

You’ve already encoded those footguns into tests, which is exactly the right move.

### 1.2 Receipt hashing/signing

`crates/cyntra-trust/src/receipt.rs`:
- hashes `RunReceipt` via `H256(CCJ(R))`,
- signs `CCJ(R)` with Ed25519,
- and explicitly warns against making signatures/attestations part of the hashable receipt (avoid circularity).

This supports the "receipt as portable commitment" claim.

### 1.3 Proof bundle layout

`docs/specs/backbay/proof-bundle.md` sets a pragmatic, checkable contract:
- `manifest.json` hashes every file
- `receipt.json` commits to the manifest hash
- replay procedure is defined locally

This is the core of "verification cheaper than dispute" because it makes verification mechanically repeatable.

## 2) Engineering footguns that can quietly kill trust

### 2.1 Numeric-string keys and JS enumeration hazards

`docs/specs/cyntra-canonical-json.md` calls out a real hazard:
- Some JS runtimes reorder integer-like keys during `JSON.stringify`.

If any component relies on naïve object sorting/stringifying, receipt hashes won’t verify and the system fragments.

Action:
- keep the CCJ vector tests in CI across Rust/Python/TS,
- and ban schemas that allow numeric-string keys in hashed objects (or enforce strict canonicalization always).

### 2.2 Floats in committed objects

Receipts allow floats (`threshold`, arbitrary `scores`).
Even if CCJ is correct, floats introduce:
- accidental nondeterminism (tiny drift across runs),
- and incentives to “game by decimals”.

Action:
- for any metric that affects acceptance, quantize to fixed precision or integer scale.
- keep raw float diagnostics out of the committed core, or treat them purely advisory.

### 2.3 “Deterministic replay” is not a given

The papers lean on replay economics, but determinism varies by domain:
- CI tests are often deterministic (if inputs pinned).
- GPU render pipelines are frequently not (drivers, hardware, floating point).

Action:
- publish a “T1 eligibility list” of job families with measured replay stability.
- for the rest, treat as sampling/audit tiers and admit the cost.

### 2.4 Data availability and access control

Bundles referenced by `bundle_uri` can be:
- withheld,
- selectively served,
- or made to expire during challenge windows.

Action:
- define and enforce a DA obligation (even offchain initially):
  - availability window,
  - replication requirements,
  - and objective evidence of retrievability.

## 3) The MVP that yields publishable evidence (minimal, credible)

If the goal is “paper gets published” + “finance audience takes it seriously”, the MVP should be:

1) A benchmark pack
- curated set of proof bundles that outsiders can fetch,
- with deterministic expected verdicts and artifact hashes.

2) A verifier harness / replayer
- one command to verify: bundle integrity -> receipt hash -> rerun gates -> compare verdict.

3) A measurement report generator
- produces distributions:
  - replay cost ratio (verification cost / production cost),
  - replay success rate,
  - dispute simulation outcomes (synthetic fraud injection),
  - and bundle availability SLOs.

4) A readiness table
- “what is implemented vs planned” with dates and repo paths.

This is the shortest path to converting the thesis into something underwritten by data.

## 4) Suggested “evidence-first” repo deliverables (concrete)

Not specifying exact paths beyond this analysis, but conceptually:
- `tools/verify-bundle` (CLI) that:
  - validates `manifest.json`,
  - recomputes receipt hash,
  - verifies signatures,
  - runs the canonical gate set in a pinned environment.

- `benchmarks/aegis-net-v1/` containing:
  - sample bundles,
  - expected outputs,
  - scripts to reproduce.

This aligns with the whitepaper Appendix C “publish benchmarks outsiders can rerun”.

## 5) What not to overbuild before the MVP is real

If you build the onchain economy before the benchmark pack exists, you risk:
- tokenomics discourse replacing empirical verification economics,
- parameter drift across docs becoming a reputational liability,
- and capital products (tranches/insurance) being priced without loss curves.

The credible sequence is the opposite:
- prove the verification substrate first, then financialize it.


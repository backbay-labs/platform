# Aegis Net - Three-Phase Plan (Synthesized)

Date: 2026-01-24

This plan synthesizes loops 1-11 into a single execution sequence.
The governing idea: *prove verification economics first; financialize later*.

If you do this in reverse, you will get trapped in tokenomics discourse and/or sell underpriced risk.

## Map to analysis loops

- Core model + critiques: [loop-1](./loop-1-core-model.md), [loop-2](./loop-2-red-team.md)
- Improvements + capital lens: [loop-3](./loop-3-evolutions.md), [loop-4](./loop-4-capital-markets-brief.md)
- Formal/mechanism/stress: [loop-5](./loop-5-formal-model.md), [loop-6](./loop-6-mechanism-design.md), [loop-8](./loop-8-stress-tests.md)
- Scope/publishing/GTM: [loop-9](./loop-9-v1-cut.md), [loop-10](./loop-10-publishing-pack.md), [loop-11](./loop-11-gtm-flywheel.md)

## Canonical primitives referenced by this plan

- Receipts: [RunReceipt spec](../../specs/backbay/run-receipt.md) (see [canonicalization](../../specs/backbay/run-receipt.md#1-canonicalization-and-hashing-must))
- Bundles: [Proof bundle spec](../../specs/backbay/proof-bundle.md) (see [verification procedure](../../specs/backbay/proof-bundle.md#6-verification-procedure-local-l0))
- Canonical JSON: [CCJ v1](../../specs/cyntra-canonical-json.md)
- Thesis + metrics: [Working paper](../../../research/aegis-net-agentic-fabs/whitepaper.md) (see [Appendix C benchmarks](../../../research/aegis-net-agentic-fabs/whitepaper.md#appendix-c-benchmarks-how-this-becomes-frontier-instead-of-marketing))

## Phase 1 - Evidence Substrate + Benchmarks (Make Verification Real)

Objective:
- Establish Aegis Net’s core credibility: third parties can verify work from portable artifacts, cheaply and reproducibly, for a narrow set of job families.

Deliverables (must-haves):
- Receipt + bundle contract stabilized:
  - `RunReceipt` hashing/signing (CCJ v1 / RFC 8785)
  - proof bundle layout + `manifest.json` hashing rules
- Verifier harness (“replayer”) for 2-3 job families:
  - validates bundle integrity -> recomputes `receiptHash` -> reruns gates -> outputs verdict report
- Public (or partner-private) benchmark corpus of proof bundles:
  - expected verdicts + expected hashes where possible
- Measurement report generator publishing distributions:
  - replay success rate + replay cost ratio by job family
  - time-to-verify distributions
  - bundle availability SLOs (multi-region fetch success during a window)
- Readiness table (“implemented vs planned”) with repo paths and dates.

Primary loop dependencies:
- [loop-7-implementation-readiness](./loop-7-implementation-readiness.md)
- [loop-10-publishing-pack](./loop-10-publishing-pack.md)

Explicit non-goals (Phase 1):
- no multi-chain settlement
- no complex collateral haircuts / tranches / APY marketing
- no “formal verification” claims without proof artifacts

Gate to exit Phase 1 (what you must be able to show):
- An external party can take a bundle corpus and reproduce:
  - receipt hash verification
  - deterministic gate verdicts (for the chosen job families)
- Published distributions (not single-point claims) support the “verification cheaper than dispute” thesis for the wedge domains.

## Phase 2 - Verification Market + DA + Objective Enforcement (Single Court)

Objective:
- Turn the evidence substrate into a functioning market where verifiers and challengers exist economically, and where the protocol does not rot into rubber-stamping.

Deliverables (must-haves):
- Data availability obligation:
  - explicit availability window for bundles
  - objective evidence of retrievability (multi-fetcher checks) and penalties (DA bond or equivalent)
- Verifier task protocol:
  - OPEN -> CLAIMED -> SUBMITTED -> FINALIZED state machine
  - objective liveness rules (only claimed tasks slashable for liveness)
- Verifier work product requirements:
  - tier-dependent deliverables (replay transcript commitments, checklists)
- Re-verification quality control:
  - random re-verification of PASS verdicts with meaningful penalties for mismatch
  - anti-correlation constraints for quorum selection in T2+
- Challenger incentives:
  - rewards large enough to justify monitoring
  - calibrated challenge bonds to prevent spam without deterring truth
- Choose one “court” for settlement (or remain offchain but court-like):
  - one chain (or one authoritative offchain escrow) where disputes and payouts finalize
  - other rails (if any) are mirroring commitments, not originating disputes

Primary loop dependencies:
- [loop-5-formal-model](./loop-5-formal-model.md)
- [loop-6-mechanism-design](./loop-6-mechanism-design.md)
- [loop-8-stress-tests](./loop-8-stress-tests.md)
- [loop-9-v1-cut](./loop-9-v1-cut.md)

Explicit non-goals (Phase 2):
- do not bridge stake cross-chain
- do not ship underwriting products without empirical loss curves

Gate to exit Phase 2:
- You can demonstrate, with either real usage or controlled experiments:
  - challenger participation exists (not altruism)
  - verifier rubber-stamping is detected and punished
  - DA failures prevent settlement finality (fail-closed, not “oops”)
  - dispute rates by tier are measured and stable enough to model

## Phase 3 - Capitalization + Higher Tiers + Expansion (Financialize Conservatively)

Objective:
- Scale to high-value use cases and allow capital providers to underwrite tiers with empirically grounded risk pricing.

Deliverables (must-haves):
- Loss curves and pricing:
  - empirical dispute/claim rates by job family and tier
  - premium schedules grounded in observed data (not just references)
- Underwriting products (only after loss curves exist):
  - conservative collateral allowlist (start with stable assets), haircut policy, fail-closed oracle rules
  - bounded coverage products (insurance/reserve) with circuit breakers
  - tranching only if you can model correlated loss and liquidity mismatch
- Governance / upgrade safety story that allocators can accept:
  - clear pause powers, timelocks, key management, and incident response runbooks
- Expansion to additional job families gated by benchmark publication:
  - new domains must ship benchmark packs + replay economics before being “high tier”.

Primary loop dependencies:
- [loop-4-capital-markets-brief](./loop-4-capital-markets-brief.md)
- [loop-8-stress-tests](./loop-8-stress-tests.md)
- [loop-11-gtm-flywheel](./loop-11-gtm-flywheel.md)

Gate to declare “Phase 3 complete” (practical):
- A credible allocator can underwrite the system with:
  - measured metrics,
  - clear failure modes + circuit breakers,
  - and bounded downside in stress scenarios.

## Cross-cutting rules (apply to all phases)

- Keep “objective slashing” scope narrow and explicit; arbitrate the rest.
- Treat DA and determinism as protocol-critical, not ancillary.
- Prefer single-court simplicity over multi-chain complexity until the substrate is proven.
- Publish evidence (benchmarks + tools + distributions) as the primary credibility asset.

## Phase 1 Implementation Status

**Implemented** (as of 2026-01-24):

### Benchmark Corpus
- Location: `benchmarks/aegis-net-v1/bundles/`
- 12 test bundles covering 3 job families: minimal gates, code review, fab assets
- All bundles use fixed timestamps for reproducibility
- Generator script: `benchmarks/aegis-net-v1/generate_corpus.py`

### Verification Commands
```bash
# Verify single bundle
cyntra trust verify-bundle <bundle_dir> [--strict] [--json]

# Verify entire corpus with measurement report
cyntra trust verify-corpus <corpus_dir> [--strict] [--json]

# Example:
cyntra trust verify-corpus benchmarks/aegis-net-v1/bundles --json
```

### Report Output
The `verify-corpus` command produces a JSON report with:
- Per-bundle: valid, error_count, warning_count, verification_time_ms, size_bytes, receipt_hash
- Aggregate: total_bundles, passed, failed, pass_rate, total_errors, total_warnings
- Time distribution: min_ms, max_ms, mean_ms, p50_ms, p95_ms

### Reproducibility
- `context.json.run_timestamp` → used for `receipt.json` timestamp
- `context.json.bundle_created_at` → used for `bundle_manifest.json` timestamp
- All hashes computed via CCJ v1 (RFC 8785) canonicalization

### Tests
- Location: `kernel/tests/unit/trust/test_corpus_verification.py`
- 31 tests validating corpus bundles and report schema

### Key Files
| Component | Path |
|-----------|------|
| Corpus bundles | `benchmarks/aegis-net-v1/bundles/` |
| Corpus README | `benchmarks/aegis-net-v1/README.md` |
| Generator script | `benchmarks/aegis-net-v1/generate_corpus.py` |
| Verification tests | `kernel/tests/unit/trust/test_corpus_verification.py` |
| Verifier logic | `kernel/src/cyntra/trust/primitives/verifier.py` |
| CLI commands | `kernel/src/cyntra/infra/cli/main.py` |

---

## Suggested immediate next step (to start Phase 1)

Pick the 2-3 job families for the benchmark corpus and define:
- the deterministic harness (commands/config),
- the bundle contents required,
- and the acceptance criteria you can truly replay.

Everything else stacks on top of that.

# Loop 10 - Publishing Pack (What To Ship So The Paper Lands)

Date: 2026-01-24

This loop is about credibility mechanics: what to publish so that:
- paper reviewers take it seriously,
- finance/crypto allocators can diligence it,
- and the idea is anchored in reproducible artifacts rather than references.

Primary inputs:
- [Working paper](../../../research/aegis-net-agentic-fabs/whitepaper.md) (see [Appendix C benchmarks](../../../research/aegis-net-agentic-fabs/whitepaper.md#appendix-c-benchmarks-how-this-becomes-frontier-instead-of-marketing))
- [Economics whitepaper](../../aegis-net-economics-whitepaper.md) (numeric claims that should be backed by distributions)
- Portable artifacts:
  - [RunReceipt spec](../../specs/backbay/run-receipt.md)
  - [Proof bundle spec](../../specs/backbay/proof-bundle.md)
- MVP path: [loop-7-implementation-readiness](./loop-7-implementation-readiness.md)

## 0) The core publishing constraint

The whitepaper thesis is about *verification economics*.
So the only publishable “proof” is:
- benchmark bundles + a verifier harness + measured distributions.

Everything else (diagrams, citations, tokenomics) is secondary.

## 1) The minimal public artifact set (what to ship)

### 1.1 Benchmark bundle corpus

Ship a small, curated corpus of proof bundles (10-50) that include:
- `receipt.json`
- `manifest.json`
- all needed gate configs
- all needed outputs

Each bundle should include:
- a stable expected verdict (`PASS/FAIL`)
- and (where possible) expected artifact hashes to demonstrate determinism.

### 1.2 Verifier harness (replayer)

One command that:
1) validates `manifest.json` (hashes and path rules),
2) recomputes `receiptHash`,
3) verifies signatures (kernel/verifier where present),
4) reruns the canonical gates in a pinned environment,
5) emits a standardized report (verdict + timing + hashes).

This is the "outsiders can rerun it" credibility move.

### 1.3 Measurement report

Publish distributions, not single point estimates:
- verification/production cost ratio by job family
- replay success rate and replay variance (verdict stability, hash stability)
- time-to-verify and time-to-finality (if settlement simulated)
- mismatch rates under re-verification (rubber-stamping detector)
- bundle availability SLOs (multi-region fetch success over time)

If you can’t measure it, don’t claim it as a parameter.

## 2) What to remove or quarantine (to reduce reviewer skepticism)

### 2.1 Tokenomics and APY language

Any talk of:
- APY ranges,
- tranche structures,
- buybacks,
- “insurance premiums” with precise numbers,
without empirical loss curves will be interpreted as marketing, not science.

Recommendation:
- separate technical paper from “economic product” docs.
- in the paper, state mechanisms + what would be measured, not promotional yields.

### 2.2 Over-claiming T3

Do not call T3 “formal verification” unless you ship:
- formal specs,
- proof artifacts,
- and proof checkers.

Otherwise describe it as "quorum + audited review" and keep it honest.

## 3) The evaluation methodology section you need (paper structure)

Reviewers and allocators both want:
- experimental design,
- reproducibility,
- and falsifiable claims.

Suggested sections:

1) System model (objects + invariants)
- receipt hashing, bundle integrity, determinism envelope.

2) Benchmark suite definition
- job families, inputs, gates, expected outputs.

3) Experimental setup
- pinned environments, hardware notes, determinism controls.

4) Results
- distributions; confidence intervals where meaningful.

5) Threats to validity
- non-determinism sources, sampling bias, domain limitations.

6) Economic interpretation
- how results map to verification market feasibility (not token price).

## 4) “Diligence pack” for finance/crypto readers (separate doc)

Alongside the paper, ship a diligence pack that includes:
- implemented vs planned table with repo paths
- objective slashing scope (what is mechanically provable)
- DA semantics (public vs permissioned verification)
- stress-test report (synthetic + internal game-day runs)
- governance / upgrade model summary (if any onchain components exist)

This converts the concept into something that can be underwritten.

## 5) A publication-driven sequencing constraint

If your paper is meant to land, you must time the build around the artifact set:

- First milestone: benchmark corpus + replayer tool + measurement report (even if small).
- Only then: broaden protocol scope and economics products.

If you invert the sequence (protocol first, evidence later), you will be stuck in endless “trust me, it’ll be verifiable” debates.

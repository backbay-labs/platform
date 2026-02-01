# Aegis Net - Analysis Loops (Internal)

This folder contains non-canonical analysis notes intended to stress-test and evolve the Aegis Net / autonomous production markets thesis.

These docs are written for two audiences:
- protocol implementers (who need crisp invariants + failure modes), and
- capital providers (hedge funds / crypto-native allocators) who care about risk, surfaces, and what is actually measurable.

They are explicitly *not* the protocol spec and should not be treated as authoritative.

## Canonical Inputs (in this repo)

Core thesis + system model:
- [Working paper](../../../research/aegis-net-agentic-fabs/whitepaper.md) (v0.3, 2026-01-13)
- [Economics whitepaper](../../aegis-net-economics-whitepaper.md) (v2.0.0, 2026-01-22)

Protocol + architecture:
- [Protocol spec](../../aegis-net-protocol-spec.md) (v1.0.0, 2026-01-22)
- [Protocol RFC](../../specs/aegis-net-protocol.md) (v1.0.0-draft, 2026-01-22)
- [Technical architecture](../../architecture/aegis-net-technical-architecture.md) (v0.2.0, 2026-01-22)
- [Trust infrastructure spec](../../specs/cyntra-aegis-trust-infrastructure.md) (v1.5.0-draft, 2026-01-12)
- Receipt/bundle primitives:
  - [RunReceipt spec](../../specs/backbay/run-receipt.md) (see [canonicalization](../../specs/backbay/run-receipt.md#1-canonicalization-and-hashing-must))
  - [Proof bundle spec](../../specs/backbay/proof-bundle.md) (see [verification procedure](../../specs/backbay/proof-bundle.md#6-verification-procedure-local-l0))
  - [CCJ v1](../../specs/cyntra-canonical-json.md) (see [test vectors](../../specs/cyntra-canonical-json.md#2-reference-test-vectors-must-match))

## The Loop Files

- [loop-1-core-model](./loop-1-core-model.md)
  - Extracted core model, invariants, and what must be true for the market to work.
- [loop-2-red-team](./loop-2-red-team.md)
  - Adversarial critique: where the design breaks, what can be exploited, and what is currently unproven.
- [loop-3-evolutions](./loop-3-evolutions.md)
  - Concrete improvements and simplifications; maps proposed changes to specific red-team findings.
- [loop-4-capital-markets-brief](./loop-4-capital-markets-brief.md)
  - Capital-provider framing: risk/return, underwriting surfaces, due diligence checklist, and “what’s tradeable”.

- [loop-5-formal-model](./loop-5-formal-model.md)
  - A more explicit system model (variables, invariants, objective vs subjective disputes) and the economic conditions optimistic settlement depends on.
- [loop-6-mechanism-design](./loop-6-mechanism-design.md)
  - Deep dive on verifier selection/task assignment/challenge market design; focuses on preventing rubber-stamping and making challenges economically real.
- [loop-7-implementation-readiness](./loop-7-implementation-readiness.md)
  - What exists in `glia-fab` today vs what’s still draft; engineering footguns; MVP path to a publishable benchmark suite.
- [loop-8-stress-tests](./loop-8-stress-tests.md)
  - Stress scenarios + circuit breakers + monitoring: how the protocol fails under load, volatility, DA failures, and verifier cartel pressure.

- [loop-9-v1-cut](./loop-9-v1-cut.md)
  - Terminology unification + a ruthless “v1 cut” of what must ship first (normative objects/flows) to make the protocol real.
- [loop-10-publishing-pack](./loop-10-publishing-pack.md)
  - What to publish (benchmarks, artifacts, methodology) to make the whitepaper credible to finance/crypto audiences and reviewers.
- [loop-11-gtm-flywheel](./loop-11-gtm-flywheel.md)
  - Wedge + flywheel design: which job families to start with, how to bootstrap verifiers/capital, and what network effects actually look like.

- [three-phase-plan](./three-phase-plan.md)
  - Final synthesis: a single 3-phase plan that integrates the loops into a coherent execution sequence with gates and measurable outputs.

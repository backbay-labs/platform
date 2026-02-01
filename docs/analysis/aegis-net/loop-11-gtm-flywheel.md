# Loop 11 - GTM + Flywheel (How This Becomes A Market, Not A Doc Set)

Date: 2026-01-24

This loop turns the idea into a go-to-market and network effects story that is:
- consistent with the offchain-first architecture,
- consistent with the actual implemented substrate (receipts + bundles),
- and credible to finance/crypto readers (who will not fund “vibes markets”).

Primary inputs:
- [Manifesto](../../philosophy/00-manifesto.md) (see [wedge framing](../../philosophy/00-manifesto.md#the-wedge))
- Capital lens: [loop-4-capital-markets-brief](./loop-4-capital-markets-brief.md)
- Readiness reality check: [loop-7-implementation-readiness](./loop-7-implementation-readiness.md)
- Benchmarks-first thesis: [working paper](../../../research/aegis-net-agentic-fabs/whitepaper.md) (see [Appendix C benchmarks](../../../research/aegis-net-agentic-fabs/whitepaper.md#appendix-c-benchmarks-how-this-becomes-frontier-instead-of-marketing))

## 0) The flywheel you’re actually building

There are two flywheels, and you should separate them:

1) Verification flywheel (core)
- More standardized bundles -> cheaper verification -> more challengers/verifiers -> higher trust -> more buyers -> more bundles.

2) Capital flywheel (secondary)
- More volume + known loss curves -> safer underwriting -> more capital -> higher tiers -> more buyers.

If you try to start with flywheel (2) before (1), you’ll end up selling underpriced risk or narrative yield.

## 1) Wedge selection (job families that make T1 real)

The wedge must satisfy:
- high value of trust,
- high replayability,
- and a path to cheap verification.

Best candidates:

1) Reproducible builds / CI reruns (software)
- deterministic environments are plausible,
- replay is mechanically checkable,
- security orgs already value provenance.

2) Security packs / detector packs (bounded, testable)
- outputs can be validated by deterministic tests and known harnesses,
- high trust premium in enterprise/security contexts.

3) 3D assets (only where determinism holds)
- your manifesto wedge is “creative production”, but renders are often nondeterministic.
- the wedge here should be: deterministic *evaluation* (critics + budgets + import validators), not necessarily pixel-perfect determinism everywhere.

Start with 2-3 job families, publish benchmarks, and expand only when replay stability is measured.

## 2) Cold start: how to bootstrap supply and demand

The spec docs already note a cold start problem.
The practical playbook:

Demand-side anchor:
- one or two anchor buyers (studio/security org) with recurring, high-value jobs
- jobs designed to be replayable and benchmarkable

Supply-side seeding:
- subsidize verifier onboarding for a limited cohort (50-100)
- publish a clear verifier “work product” contract (what they must submit)

Production-side seeding:
- run your own fabs early (or a small set of trusted partners) to avoid lemons-market dynamics in week 1

The goal is not “permissionless on day 1”.
The goal is “credible evidence on day 1, permissionless later”.

## 3) Reputation: keep it tied to objective artifacts

Reputation systems rot when they become social.

The only stable reputation base is:
- receipts + re-verification outcomes + dispute outcomes + availability SLOs.

Design rule:
- a reputation score must be recomputable from the public artifact stream (or at least from audited logs), not from subjective admin tags.

This gives allocators something they can model and underwrite.

## 4) Marketplace microstructure (pricing without degeneracy)

Pricing needs to avoid “race to the bottom”:
- lowest-price verification will tend to be lowest-effort verification.

Mechanisms to avoid degeneracy:
- require tier-specific deliverables (transcript hash, checklist artifacts)
- random re-verification + slashing for mismatch
- anti-correlation quorum selection in T2+
- dynamic fees when verifier supply tightens

This is the core of making the market sustainable.

## 5) Capital providers: what you can honestly sell early

In early phases, you can credibly sell:
- “verification capacity and its fees” (operational yield tied to work performed)

You should not sell early:
- tranche APY narratives without loss curves
- broad “insurance” without claims history

Best early capital product is simple:
- conservative collateral + bounded caps + transparent monitoring

## 6) Expansion path (how to grow without breaking trust)

Expansion should be gated by measured replay stability.

For each new job family:
1) publish a benchmark pack
2) publish replay success/cost distributions
3) only then allow high-tier settlement products

This is “progressive trust”, but applied to markets.

## 7) The clean GTM line for finance/crypto readers

"We’re building a verification market for autonomous production. We start with job families where verification is mechanically replayable and publish benchmark evidence so anyone can reproduce our claims. Once we have stable loss curves and dispute rates, we add underwriting products (collateral, insurance, tranches) conservatively."

That line is credible because it commits to measurement first.

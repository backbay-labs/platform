# Loop 3 - Evolutions (Make It Survive Contact With Reality)

Date: 2026-01-24

This pass proposes design upgrades and simplifications that directly address the Loop 2 red-team findings.

Scope: protocol/mechanism evolution, not code-level implementation details.

## 0) First fix: spec hygiene and a "single source of truth"

Problem: drift across `docs/aegis-net-protocol-spec.md`, `docs/specs/aegis-net-protocol.md`, and `docs/aegis-net-economics-whitepaper.md` makes the system look under-specified.

Proposal:
- Pick one normative parameter table per release (v1, v1.1, ...).
- Put it in one canonical file and import/quote it elsewhere.
- Treat economics numbers as "assumptions" unless backed by measured distributions from real runs.

Concrete approach:
- Create `docs/specs/aegis-net-params.md` as the canonical, versioned parameter table.
- Anything not in that file is non-normative commentary.

## 1) Reframe "settlement": DA + verification, not chain choice

Core insight: the true settlement layer is "can an independent party fetch the bundle and rerun the checks?"

Proposal:
- Treat DA as a first-class protocol obligation with explicit incentives and penalties.
- Separate "bundle availability" from "payout finality".

Mechanism options:
1) DA bond (slashable)
  - Producer posts a bond that is slashable if `bundle_hash` cannot be retrieved during `availability_window_days`.
  - Availability can be defined objectively: e.g., >= N independent fetchers sign "served" receipts at random times.

2) Replication requirement for public-tier jobs
  - For public-tier (T1+ public) jobs, require the bundle be pinned in at least two independent DA systems (e.g., IPFS pin set + an object store).

3) Explicit private-tier semantics
  - If a job is private, admit it: verification is permissioned within a trust domain.
  - Make this a tier/flag, not an implicit reality hidden behind signed URLs.

Maps to Loop 2:
- fixes DA withholding/selective availability issues
- improves challenger viability (third parties can actually verify)

## 2) Make determinism a contract, not an aspiration

Proposal: introduce a formal "determinism envelope" object as part of the job spec and the receipt commitment.

Minimum fields:
- environment digest (container hash / lockfile hash / tool versions)
- seed and deterministic flags (for all verification-critical steps)
- explicit gate commands + config hashes
- banned sources of nondeterminism (time, network calls, unpinned deps) with enforcement mode (deny / log / allow)

New invariant:
- T1 MUST require a determinism envelope strict enough that third-party rerun equivalence is measurable.
- If a job cannot meet this, it is not eligible for T1. It becomes sampling + audit (T2+).

Maps to Loop 2:
- reduces "determinism trap" by narrowing what "cheap verification" claims apply to

## 3) Minimal viable chain architecture: single court, mirrored attestations

Cross-chain is valuable later, but dangerous early.

Proposal (v1):
- One chain is the "court" for disputes and payouts.
- Other chains may mirror *commitments* for discoverability, but cannot originate disputes.

Two viable v1 choices:
1) Base-first (EVM court)
  - Use EAS for receipt commitments; settlement contract for payouts/challenges.
  - Solana is optional for high-throughput attestation mirroring only.

2) Solana-first (SVM court)
  - Use Solana programs for task escrow + verifier economy; optional EVM mirror for discoverability.

Do NOT bridge stake positions in v1.
- Keep collateral local to the court chain.
- Cross-chain stake sync is an oracle/bridge attack surface with weak upside initially.

Maps to Loop 2:
- reduces scope grenade, bridge risk, split liquidity, and dispute coordination ambiguity

## 4) Make verifier laziness expensive with objective mechanisms

You can’t "incentive talk" your way out of rubber-stamping.

Proposal:
- For each tier, define a mandatory audit/replay schedule:
  - T1: deterministic replay required for any verifier signature.
  - T2: structured checklist + random deep audits on a schedule.
  - T3: quorum + additional assertion bonds tied to job value.

Objective enforcement levers:
1) Commit-reveal attestation
  - Verifier first commits to a hash of their verdict + replay transcript hash, then reveals.
  - Reduces adaptive collusion and makes double-sign easier to prove.

2) Random re-verification with slashing
  - A percentage of "PASS" verdicts are re-verified by independent verifiers.
  - If mismatch, original verifier is penalized (severity based on cause).

3) Liveness slashing only for claimed tasks
  - Keep this invariant (already in trust-infra spec): only slash after explicit task claim.

Maps to Loop 2:
- directly addresses verifier laziness and cartel dynamics

## 5) Underwriting: shift security collateral toward stable assets early

Game theory collapses if stake is not valuable during stress.

Proposal:
- v1 collateral allowlist is conservative: USDC + ETH only.
- Everything else (native token, LSTs, SOL) is phased in later behind conservative haircuts.

Also consider:
- per-job assertion bonds proportional to job value (not just tier minimums).
- longer lockups for high-tier jobs where defects can surface after challenge window.

Maps to Loop 2:
- reduces "token crash undermines deterrence"
- reduces oracle/liquidation cascade complexity early

## 6) Rephrase (and narrow) what "objective slashing" means

Objective slashing should be a short list of facts that can be proven mechanically:
- double-signing / equivocation,
- missed deadline after claim,
- bundle unavailability (if defined objectively),
- invalid signatures / malformed attestations,
- deterministic gate mismatch under the declared envelope.

Everything else is arbitration.

Proposal:
- codify this boundary explicitly in the spec.
- price arbitration (and time-to-resolution) as a feature, not a hidden cost.

Maps to Loop 2:
- avoids promising "objective slashing" for disputes that are inherently subjective

## 7) Benchmarks-first credibility: publish the receipts, not just the diagrams

The whitepaper is already aligned: publish benchmarks outsiders can rerun (Appendix C).

Proposal:
- Define a public benchmark pack that ships:
  - a set of proof bundles,
  - a verifier harness,
  - expected deterministic outputs (hashes),
  - and tooling to reproduce the verdict.

Start with 2-3 job families:
- CI rerun equivalence under pinned envs (T1 sweet spot)
- deterministic render + critic stability for 3D assets (if you can actually make it deterministic)
- supply-chain / reproducible build receipts (high credibility with security crowd)

This is the most direct way to:
- validate the 1-5% replay cost claim,
- quantify dispute rates,
- and demonstrate "verification cheaper than dispute" without marketing.


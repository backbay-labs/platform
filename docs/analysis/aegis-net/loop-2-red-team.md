# Loop 2 - Red Team (Holes, Failure Modes, Spec Drift)

Date: 2026-01-24

This is a deliberately skeptical pass over the Aegis Net / autonomous production markets design.

Goal: enumerate where the concept can break in practice, and separate:
- (A) design problems that must be fixed,
- (B) assumptions that must be measured,
- (C) risks that must be accepted and priced.

Primary inputs:
- `research/aegis-net-agentic-fabs/whitepaper.md` (Risks + mitigations, Appendix B/C)
- `docs/aegis-net-economics-whitepaper.md` (parameter claims, tier costs, game theory)
- `docs/aegis-net-protocol-spec.md` (settlement + security model)
- `docs/specs/cyntra-aegis-trust-infrastructure.md` (readiness + data availability)

## 0) First red flag: spec drift / internal inconsistencies

Before adversaries, the biggest risk is *we* can’t keep the story internally consistent. A few examples:

1) Evidence tier parameters conflict:
- Economics WP: T0 has "None" challenge window; T3 has 7-14 days.
- Protocol spec: T0 has 24-72h; T3 has 120-168h.

2) Insurance premium direction conflicts:
- Economics WP: higher tiers lower premiums (T3 ~2.6-3% annual; T1 5-8%).
- Protocol spec parameter table appears to invert this (T0 2.6-4%, T3 8-10%).

3) Bridge choice conflicts:
- Some docs cite LayerZero; others cite CCIP/Wormhole options.

If these are drafts, fine. But for "hedge fund / crypto" readers, parameter drift reads as "hand-wavy tokenomics".
Action: pick one canonical parameter table per release train and treat everything else as non-normative commentary.

## 1) The determinism trap (verification is not always cheaper)

Core thesis depends on: "verification cheaper than dispute" and often "deterministic replay costs 1-5% of production".

Failure mode: many valuable tasks are not deterministically replayable at a cost discount:
- GPU rendering differences across drivers/hardware, non-deterministic kernels, floating-point drift.
- External API dependencies (rate limits, changing data, time-dependent behavior).
- ML model non-determinism (sampling, provider changes, hidden system prompts).
- Large builds/tests where replay == production cost.

Attack sketch:
- Producer targets a job class where replay is expensive or flaky.
- They ship borderline outputs; verifiers face high cost + ambiguity; market converges to "trust the producer" again.

What to measure (needed for credibility):
- replay success rate by job type (same verdict + stable artifact hashes)
- replay cost ratio distribution (not a single point estimate)
- sources of nondeterminism and how often they change verdicts

Mitigation direction:
- Make determinism a declared part of the acceptance criteria ("determinism envelope").
- Restrict T1 to job families where you can actually enforce determinism (and prove it).
- For non-deterministic domains, move to sampling + audit escalation (and admit the cost).

## 2) Data availability is the real settlement layer

If the proof bundle is not retrievable, verification is impossible, and "trustless" collapses.

The trust-infra spec explicitly says DA is not fully implemented yet and implies hybrid storage (S3/GCS + optional IPFS/Arweave).

Failure modes:
- Withholding: producer posts a commitment, then refuses to serve the bundle.
- Selective availability: bundle served to friendly verifiers but not challengers.
- Time-bombed links: signed URLs expire during challenge window.
- Legal takedowns / access controls that make "permissionless verification" false.

Mitigation direction:
- Require a DA bond that is slashable if the bundle is unavailable during `availability_window_days`.
- Define "availability" objectively (N independent fetchers / storage proofs / replication commitments).
- Prefer "content-addressed public by default for public-tier jobs" (IPFS/Arweave) and explicitly scope private-tier jobs.

Hard truth:
- If the system supports private bundles, it is not fully permissionless verification; it's "verifiable inside a trust domain".
That can still be valuable, but it should be named precisely.

## 3) Verifier laziness is a dominant strategy unless enforced

The Economics WP itself notes a scenario where rubber-stamping can be profitable until retroactive attribution is added.

Failure mode:
- If the verifier fee is paid on "submit attestation", not on "performed work", low-effort verification wins.
- If the system can’t reliably attribute downstream failures back to verifiers, the deterrent fails.

Attack sketch:
- A cartel of cheap verifiers rubber-stamps, captures volume, and undercuts honest verifiers.
- Buyers see "verified" stamps but get degraded quality -> market collapse.

Mitigation direction (must be concrete, not vibes):
- Mandatory random re-verification with meaningful slashing.
- Outcome-correlated audits must be operationally real: how do you detect "later fail" for arbitrary jobs?
- Credential gating for higher tiers is not enough; it creates rent-seeking without quality.

## 4) Collusion and bribery are easiest at the margins (T2/T3)

The proposed solution is usually "quorums + stake".
But practical collusion happens when:
- task value is high relative to the stake at risk,
- challenge probability is low (few challengers),
- or challengers lack access to the bundle (DA problem again).

Attack sketch:
- Producer + 3 verifiers collude on a high-value job with low external challenger attention.
- They split the payout; even if caught later, slashing is delayed and may not be collectible if stake is withdrawable.

Mitigation direction:
- Tie stake lock time to the maximum plausible discovery window for defects, not just the challenge window.
- Use assertion bonds proportional to job value for higher tiers (already hinted in some docs).
- Make challenger rewards large enough that third parties are economically incentivized to monitor.

## 5) "Objective slashing" is hard outside narrow fault classes

Objective slashing is plausible for:
- double-signing,
- missed deadlines after explicitly claiming a task,
- invalid signatures / malformed attestations,
- bundle unavailability (if defined objectively).

But most "quality" disputes are not objective unless the gates are:
- deterministic,
- unambiguous,
- and replayable by any third party.

Risk:
- If you promise objective slashing for subjective disputes, you either (a) silently centralize arbitration, or (b) avoid slashing and lose deterrence.

Mitigation direction:
- Declare which disputes are objectively slashable in v1, and treat the rest as "governed arbitration" (priced accordingly).

## 6) Token/stake value is a hidden assumption

All game theory depends on stake being valuable and liquid enough that slashing matters.

Failure mode:
- If the stake asset is volatile and crashes, the deterrence collapses when you need it most (during stress).
- If stake is the native token and it is thinly traded, it becomes manipulable and reflexive.

Mitigation direction:
- Use stable collateral (USDC) or ETH as primary stake collateral in early phases; apply haircuts aggressively.
- Treat native token as a "governance + fee rebate" asset, not the core security asset, until it has deep liquidity.

## 7) Complexity risk: cross-chain settlement is a scope grenade

Cross-chain is attractive for "market reach", but it introduces:
- bridge trust assumptions,
- split liquidity,
- attack surfaces in messaging/oracles,
- and complicated dispute coordination ("where is the court?").

Mitigation direction:
- Single-chain settlement for v1 (choose Base *or* Solana).
- Multi-chain only for "attestation mirroring" (commitment replication), not for core dispute resolution.

## 8) Negative selection / lemons market dynamics can flip the flywheel

The whitepaper’s lemons-market framing is correct, but the protocol itself can recreate lemons dynamics if:
- high-quality producers stay offchain (they don't need you),
- low-quality producers join because they can game verification,
- buyers treat "receipt present" as sufficient rather than actually verifying.

Mitigation direction:
- Make verification results auditable and easy to consume (one-click reproduce, deterministic harnesses).
- Start with a narrow wedge where verification actually differentiates and is cheap.
- Publish benchmark suites early to establish credibility.

## 9) Regulatory and marketing overhang (for "finance audience")

If you talk about:
- APYs, tranches, insurance premiums, buybacks, etc.
you trigger a reader’s "this is an unregistered financial product" alarm.

Even if offchain-first, a finance audience will ask:
- who is the issuer / counterparty?
- what happens in insolvency?
- what is the legal claim represented by a receipt?

Mitigation direction:
- Separate the technical protocol spec from any token/apy marketing language.
- Be explicit about the "receipt as attestation" model and what is (and is not) a financial claim.

## 10) What would convince a skeptical reader (concrete artifacts)

If you want to convert skepticism into belief, publish (even privately first):
- a deterministic benchmark harness + dataset of runs (receipt + bundle)
- a replay tool that reproduces the verdict end-to-end
- measured distributions: replay cost ratio, dispute rate, verifier error rate
- an explicit list of what is implemented today vs planned ("readiness table")

Without these, the protocol reads as "good taste + references" rather than something underwritten by evidence.


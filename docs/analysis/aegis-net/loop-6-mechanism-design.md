# Loop 6 - Mechanism Design (Verifier + Challenger Markets That Don’t Rot)

Date: 2026-01-24

This loop focuses on the *market microstructure* of Aegis Net:
- how verifiers are selected and paid,
- how challenges work (and why challengers will exist),
- and how to prevent the system from drifting into rubber-stamped reputation theater.

Primary inputs:
- `docs/aegis-net-economics-whitepaper.md` (notably the rubber-stamping analysis)
- `docs/aegis-net-protocol-spec.md` and `docs/specs/aegis-net-protocol.md` (challenge windows, quorum, dispute path)
- `docs/specs/cyntra-aegis-trust-infrastructure.md` (objective liveness, DA boundaries)
- `docs/analysis/aegis-net/loop-2-red-team.md` (failure modes)

## 0) The core problem

You are building a market for *verification work*.

Verification work is weird because:
- it’s hard for buyers to directly observe effort,
- cheap signals (a signature) can be faked,
- and the system collapses if honest verification is outcompeted by lazy verification.

So mechanism design has one overriding objective:
- make "verify for real" the dominant strategy,
- or at least a stable equilibrium, *under realistic audit rates and costs*.

## 1) Verifier selection: who chooses the verifiers?

There are four naive options:

1) Buyer chooses verifiers
- Pro: buyer gets confidence (handpicked experts).
- Con: introduces centralization, bribery vectors, and "VIP verifier" rent extraction.

2) Producer chooses verifiers
- Pro: fast.
- Con: catastrophic; enables collusion and rubber-stamp markets.

3) Verifiers self-assign (open task claiming)
- Pro: scalable; market-driven.
- Con: selection adverse: lowest-effort verifiers win by being cheapest/fastest.

4) Protocol assigns verifiers randomly from eligible set
- Pro: reduces collusion; makes bribery harder.
- Con: requires an eligibility registry + randomness; can create liveness issues.

Recommendation (v1):
- T1: allow open claiming, but require deterministic replay proof artifacts for attestation eligibility.
- T2/T3: protocol-assigned verifier quorum using VRF-style randomness from an eligibility pool, with anti-correlation constraints.

Anti-correlation constraints (to actually reduce collusion):
- don’t pick multiple verifiers from the same operator entity,
- don’t pick from the same AS / region when possible,
- and cap the fraction of stake controlled by any operator in a quorum.

If you don’t do this, "random selection" becomes "randomly pick 3 identities from the same cartel".

## 2) Paying verifiers: why “fee auctions” aren’t enough

The economics WP gestures at Dutch auctions / sealed-bid for verifiers.
Auctions help price discovery, but they do not solve the core issue:
- lowest cost verifiers can be the laziest verifiers.

So the protocol needs an *observable work product* for verification, not just a signature.

What to require as the verifier’s deliverable (tier-dependent):
- T1: replay transcript commitment (hash of logs + deterministic environment digest + gate outputs)
- T2: structured checklist + sampled deep checks, with artifacts committed
- T3: full reproduction package or formal proof artifact (depending on what T3 is meant to be)

Then:
- pay verifiers for delivering the required artifacts,
- slash for mismatches discovered by re-verification,
- and score verifiers by predictive accuracy.

Without a required artifact deliverable, "verification" degenerates into the cheapest signature.

## 3) Make challenger economics explicit (the missing market)

Optimistic settlement assumes someone will challenge bad receipts.
That is only true if challengers can profitably do so.

The system must therefore include a challenger market:

### 3.1 Rewards that justify monitoring

If challengers are expected to monitor, they need:
- a share of slashed stake,
- the challenger bond transfer from the loser,
- and/or explicit "fraud proof bounties" per job class.

If challenger rewards are small or unclear, the protocol is depending on altruism.

### 3.2 Cost control: challenges must be cheap to execute

Challenger cost must be low:
- proof bundles must be fetchable (DA),
- reruns must be standardized (deterministic harness),
- and evidence to win must be objective in a large fraction of disputes.

If challenges are expensive or require privileged access, challengers disappear and collusion becomes profitable.

### 3.3 Spam control: bonds, but calibrated

Challenge bonds prevent spam but also repel challengers if too high.

Better design:
- bond scales with expected verification cost and job value,
- bond is discounted for challengers with strong historical accuracy (reputation as anti-spam),
- and repeated failed challenges escalate bond requirements for that challenger identity.

Fixed ETH-denominated bonds (as seen in some drafts) will behave badly across volatility regimes.

## 4) Commit-reveal and “sealed verdicts” to reduce collusion

Problem: if verifiers reveal verdicts immediately, producers can:
- bribe verifiers after seeing partial results,
- adaptively coordinate based on who is assigned,
- or front-run challenges in ways that hide failure evidence.

Mechanism:
1) Verifier commits: `commit = H(v || transcript_hash || salt)`
2) After commit phase ends, verifier reveals `(v, transcript_hash, salt)`
3) Anyone can verify commit matches reveal.

Benefits:
- reduces adaptive collusion,
- makes equivocation/double-sign provable,
- and allows "blind" assignment without immediately leaking which verifier is on which job (optional).

Downside:
- adds latency and complexity; probably only needed for T2+.

## 5) Re-verification: the only scalable quality control

A stable verification market needs re-verification.
This is basically "quality control on the auditors", which traditional finance already knows you need.

Mechanism:
- Randomly select a fraction `p_a` of PASS attestations for independent re-verification.
- If mismatch, slash original verifier and pay the re-verifier + challenger class.

Crucial: re-verification must be meaningful:
- it must be independent,
- it must have access to the same bundle,
- and it must run the same deterministic harness.

If re-verification is rare or weak, rubber-stamping becomes stable.

## 6) Verifier registries and delegation: principal-agent problems

If you allow stake delegation (capital providers delegating to verifier operators), you create a principal-agent problem:
- operators earn fees now,
- delegators eat tail risk if operators get slashed.

To make delegation safe:
- enforce per-operator exposure caps (avoid “too big to slash”),
- publish operator performance stats (false positives, re-verification mismatch rates),
- require operators to post their own first-loss bond (skin-in-the-game) ahead of delegated stake.

Otherwise the equilibrium becomes "operators chase fees, delegators hold the bag".

## 7) Insurance/tranches: do not sell what you can’t price

Drafts include tranches, APYs, reserve ratios, and insurance premia.
This is tempting but dangerous.

Mechanism-design trap:
- until you have empirical loss curves by tier and job family, any fixed premium schedule is likely underpriced.

Recommendation:
- treat insurance as phase 3+, not phase 1.
- start with:
  - simple mutualized reserve funded by protocol fees,
  - conservative coverage limits,
  - and hard circuit breakers that pause high-tier jobs when dispute rates spike.

This is how you avoid becoming "the protocol that got blown out selling underpriced insurance".

## 8) A v1/v2 cut that reduces risk dramatically

V1: make T1 real
- narrow job families (CI reruns, reproducible builds, deterministic renders only if stable)
- standard verifier harness + transcript commitments
- DA guarantees + DA bonds
- challenger rewards large enough to sustain monitoring
- objective slashing limited to provable faults

V2: widen tiers + add complex products
- broader job families with sampling-based verification (admit arbitration)
- verifier credentialing markets
- structured insurance/tranches once loss curves exist

This avoids the most common protocol failure mode:
shipping the capital markets wrappers before proving the verification substrate.


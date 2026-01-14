# Aegis Net: A Verification-First Economic Protocol for Autonomous Production

*Working Paper (Draft v0.3)*  
*Built from the Cyntra codebase: glia-fab (Kernel + Fab + Aegis OS)*  
*Date: 2026-01-13*  
*Status: working draft; not a solicitation*

## Disclaimer

This document presents a vision, architecture, and market thesis. It is not legal, financial, or tax advice and does not constitute an offer to sell securities, tokens, or any investment product. Any economic mechanisms described are design concepts and are subject to change.

---

## Abstract

We propose Aegis Net, a verification-first economic system where the unit of trade is the verified outcome of a DTF Job (Digital/Transphysical Fabrication). Each DTF Job produces a Run Capsule containing a manifest, artifacts, verifier results, and a ledger root; a Receipt is a signed commitment to that capsule enabling later verification and indexing. Verification is treated as an economic primitive: deterministic reruns are default, audits are reserved for disputes, and higher-assurance service tiers are backed by stake with objective slashing via reproducible fraud proofs. The system is off-chain-first: the Run Capsule is the primary record, while optional public commitments and settlement are supported on Base (EVM home) and Solana (high-throughput home). We ground the design in an operational reference implementation (Cyntra: glia-fab) featuring isolated workcells, Patch+Proof artifacts, deterministic quality gates, and tamper-evident event ledgers. We hypothesize that as autonomous production becomes abundant, the limiting resource shifts toward verification and trust-routing infrastructure.

## Key Contributions

Our contributions are fivefold. First, we define DTF Jobs, Run Capsules, and Receipts as portable units of verified production. Second, we specify a verifier-centric market where compensation is a deterministic function of acceptance criteria, evidentiary tier, and measured verification work, with dispute resolution via reproducible fraud proofs. Third, we specify a multi-chain deployment architecture featuring chain-agnostic receipts with optional public commitments and settlement markets on Base (EVM) and Solana. Fourth, we introduce a multi-asset collateral framework treating stake as insurance capital, normalized through conservative haircut envelopes and fail-closed update rules into fungible stake_units for risk management. Fifth, we ground the protocol design in an operational reference implementation (Cyntra Kernel + Fab + Aegis OS) and present a reproducible empirical evaluation methodology.

## 1. Introduction

Contemporary autonomous agents can execute complex toolchains, modify software repositories, and autonomously iterate toward constraint satisfaction. While this technological advancement significantly reduces the marginal cost of producing superficially plausible artifacts (such as source code, digital assets, and technical reports), it does not correspondingly reduce the cost of establishing trust in their correctness, security, or fitness for purpose.

In environments with insufficient verification infrastructure, the production cost of defective work is systematically lower than the review cost of quality work, creating an adverse selection dynamic analogous to Akerlof’s lemons market [@akerlof1970]. The equilibrium outcome exhibits rising integration costs, elevated security risk, and a fundamental bottleneck in credible delivery assurance.

Aegis Net addresses this market failure by elevating verification to a first-class economic primitive. The fundamental unit of exchange consists of a Run Capsule (containing manifest, artifacts, verifier results, and ledger commitment) paired with a Receipt (a cryptographically signed commitment enabling independent replay and audit).

### 1.1 Design goal

Our design objective is to make verification cheaper than dispute for a large class of jobs, and to price work as a function of evidence strength and verification cost.

### 1.2 Technological Context and Timing

This work is enabled by several converging developments. Autonomous agents now perform reliable tool-use (shell command execution, build orchestration, render pipelines) rather than only text generation. Execution isolation technologies (workcells, microVMs, sandboxed environments) provide attributable computation with enforceable policy boundaries. For verification-critical operations (e.g., builds, test runs, evaluation renders), determinism can be engineered through dependency pinning, fixed random seeds, and controlled environments, and then checked by rerun equivalence and artifact-hash matching. Mature supply-chain integrity primitives (reproducible builds, provenance frameworks, transparency logs) provide a vocabulary for describing and attesting to what happened. Finally, the cost trajectory is asymmetric: production costs are declining faster than trust establishment costs, creating pressure to standardize verification and make it cheap.

Given portable verification artifacts (Run Capsules) and compact commitments (Receipts), markets tend to standardize interfaces for producing, indexing, and replaying runs. Receipt-indexed verification and verifier routing can then emerge as shared infrastructure for trust-minimized production.

---

## 2. Problem Statement

AI output is abundant, but the internet has no universal way to answer what exactly was run, under what constraints (policy, egress, sandbox), which tests and gates were executed, which artifacts were produced and hashed, who verified the claim and at what cost, or whether a third party can replay it without trusting the producer.

Absent cryptographic verification receipts, claims of autonomous production quality remain unverifiable assertions rather than trustworthy infrastructure primitives.

This motivates the design of an exchange unit that encapsulates its own verification evidence.

---

## 3. DTF Jobs (job → capsule → verdict → receipt)

Every Aegis Net job follows the same backbone. A buyer posts a job specification (manifest) defining inputs, policy constraints, acceptance criteria, and required evidence. A producer executes the job inside an isolated workcell and packages the result as a Run Capsule containing artifacts, logs, hashes, configs, determinism parameters, and the verifier-facing evidence required by the manifest. One or more verifiers rerun canonical gates and/or audit the evidence and sign a verdict. A Receipt is then issued as a compact signed commitment that supports later verification and indexing (off-chain-first, optionally publicly anchored).

A Run Capsule is the full replayable evidence package (manifest, artifacts, verifier results, ledger root). A Receipt is a small signed commitment to a Run Capsule, optionally anchored on Base and/or Solana.

Portability means that a Run Capsule can be replayed and verified from its manifest and hashes independent of any particular chain, and that a Receipt can be copied and (optionally) committed on multiple settlement rails without changing its meaning.

We call a job in this system a DTF Job (Digital/Transphysical Fabrication): the same contract applies whether the output is a pull request, a 3D asset, a detector pack, or a physical device—only the evidence changes.

This is the economic engine: pay for outcomes that pass verifiers.

---

**Figure 1.** DTF Job lifecycle (the whole economy in one diagram)

```text
Buyer
  │  job spec (manifest: inputs + policy + acceptance criteria)
  ▼
Producer / Workcell
  │  execution + artifact hashing
  │  Run Capsule (manifest + outputs + logs + configs)
  ▼
Verifier(s)
  │  deterministic reruns / audits / disputes
  ▼
Receipt
  │  portable commitment (offchain-first; optional public anchoring)
  ▼
Market
  ├─ payout (producer)
  ├─ fees (verifiers)
  └─ reputation (receipt-indexed, not identity-marketing)
```

## 4. Run Capsules

If Aegis Net is an economy, the Run Capsule is its atomic unit.

A Run Capsule contains the manifest (job spec, policy envelope, determinism envelope, required gates), the outputs (patches, binaries, assets, reports) with hashes, verification results (gate verdicts with exact configs and timings), lineage links from inputs to derived artifacts, and an audit trail via the ledger root/event chain commitment.

In the reference implementation, the core contracts are `kernel/schemas/manifest.schema.json` (TaskManifest) and `kernel/schemas/proof.schema.json` (PatchProof), with domain-specific proofs, critic reports, and gate verdicts under `kernel/schemas/fab/*`.

### Evidence tiers (how trust becomes a product)

Not all jobs need the same rigor, so evidence is tiered. Tier 0 provides hashes and supports deterministic reruns. Tier 1 adds signed statements about steps performed. Tier 2 adds public commitments (transparency logs or chain commitments) with selective disclosure. Tier 3 requires quorum verification by independent verifiers and supports stake-backed slashing for fraud.

Cheap verification by default. Expensive audits only when needed. That is how the economy scales.

---

## 5. Reference implementation: Cyntra

Cyntra is a local-first development kernel that schedules work from a git-based task graph (“Beads”), dispatches jobs to isolated sandboxes (“workcells”), routes tasks to competing agent toolchains, runs deterministic quality gates under pinned environments and fixed seeds, and archives results as Patch+Proof artifacts.

In this context, a gate is deterministic if repeated runs under the declared determinism envelope produce equivalent verdicts and stable artifact hashes.

It’s a factory that produces evidence, not just outputs.

---

## 6. Trust substrate: Aegis Net

Aegis Net is the trust infrastructure that makes the factory believable. It defines and (where possible) enforces policy constraints such as egress modes, forbidden paths, and tool allowlists; normalizes execution events into a unified ledger event model across providers; maintains tamper-evident history via append-only, hash-chained event logs; and provides attestation hooks for signatures and optional public commitments. It also routes verification work (reruns, audits, and dispute resolution) through verifiers.

Trust is established by evidence and independent corroboration (verifier signatures), not by authority claims.

---

## 7. Digital fabs

A “Digital Fab” is a pipeline that outputs a Run Capsule.

In practice, this includes build cells for reproducible builds and containers and test cells for deterministic CI and coverage receipts. It also includes security cells that produce fuzzing reproducers and triage artifacts, provenance cells that emit supply-chain attestations (in-toto/SLSA-style), 3D asset cells that run deterministic renders with multi-signal critics and gate verdicts, and engine integration cells that validate import, performance budgets, and contract markers.

If a verification procedure is public and cheap enough to run, markets can price outputs by their verified properties; at scale this supports specialized production and verification services.

---

## 8. Physical fabs

Physical work becomes first-class when fabrication is treated as a job with receipts. Inputs are hashed CAD/BOM/firmware; manufacturing steps are recorded as events; test-jig outputs and metrology become gate evidence; and receipts bind a device identity to the claim “this device passed these tests under these conditions.”

The physical world is slower. The economics are identical: pay for outputs that verifiers can confirm.

---

## 9. Economics

### 9.1 Participants

The market has four roles. Buyers post bounties for outcomes (a passing PR, a verified asset, a security pack). Producers (fabs) provide execution capacity and submit Run Capsules. Verifiers rerun gates, audit evidence, and arbitrate disputes. Indexers catalog receipts and reputations for discovery.

### 9.2 Pricing: outcomes + evidence quality

Payments are tied to passing acceptance criteria (the job is correct), evidence strength (the job is believable at the required tier), and verification cost (the job is cheap to check relative to its value).

Operationally, we treat evidence strength as a function of the declared evidence tier (Section 4), verifier quorum requirements, and replayability under the determinism envelope; we treat verification cost as the verifier work required to rerun and audit the capsule (priced as verifier fees).

One simple deterministic payout rule is `producer_payout = B(t, k) − Σ verifier_fee_i − protocol_fee`, where `t` is the required evidence tier and `k` is the required verifier quorum, and where verifier fees correspond to replay/audit work recorded in the Run Capsule. This rule can be recomputed from the Receipt and capsule without trusting the producer.

### 9.3 Why verifiers are the flywheel

If verification is weak, producers can lie profitably.
If verification is strong and rewarded, honest producers win and markets expand.

Verifiers aren’t overhead. They are the foundation of scale.

### 9.4 Fee flows (simplified)

A job has a posted bounty B. When a submission passes verification, the producer receives B net of verifier fees and the protocol fee, and verifiers are paid for reruns and audits performed. The protocol fee funds dispute resolution, public commitments, long-term storage, and ecosystem incentives. When a submission fails, producers can resubmit (or be rate-limited), and verifiers may still be paid for work performed (depending on job rules).

---

## 10. Staking (multi-asset, multi-chain)

Multi-chain and multi-asset staking is feasible, but it introduces material complexity and risk. It should be implemented conservatively and audited as a collateral and risk system.

We treat stake as insurance collateral that backs service claims and enables objective penalties for provable fraud.

### 10.1 What stake is (and what it is not)

* Stake is not a social signal. It is posted collateral backing a quality tier.
* Slashing should not depend on subjective governance. It is triggered by objective, replayable fraud proofs.

### 10.2 Multi-asset staking (design)

Multi-asset staking means the staking vault accepts multiple collateral types (e.g., stablecoins and blue-chip assets), normalized into a single risk measure.

A clean pattern:

* Define an allowlist of collateral assets A = {a1, a2, …}
* For each asset, define a haircut h(a) and pricing source (oracle or on-chain TWAP)
* Compute stake_units = Σ value(a) × h(a)
* Price tiers and job capacity in stake_units, not raw tokens

Why haircuts matter:

* Some collateral is more volatile, less liquid, or easier to manipulate. Haircuts encode reality into math.

How to start safely:

* Phase 1: single-asset stake (e.g., a stablecoin)
* Phase 2: add a small set of high-liquidity assets with conservative haircuts
* Phase 3: only then consider liquid staking tokens / restaking derivatives

#### 10.2.1 Initial collateral set (v0)

We start with a deliberately small allowlist and conservative haircut ranges (an envelope), not a single magic number. The haircut chosen inside the envelope is a function of measured risk and can tighten quickly under stress.

| Rail | Collateral | Symbol | Haircut range `h(a)` (initial envelope) | Notes |
| --- | --- | --- | --- | --- |
| Base (EVM) | USD Coin | USDC | 0.90–0.98 | “Cash-like” collateral; still haircut for issuer/oracle risk |
| Base (EVM) | Wrapped Ether | WETH | 0.40–0.70 | Volatile, high-liquidity; haircut encodes drawdown + liquidation risk |
| Solana | USD Coin | USDC | 0.90–0.98 | Same principle; per-rail risk controls |
| Solana | Solana | SOL | 0.30–0.60 | Volatile; conservative haircut until long-run behavior is measured |


Haircuts are risk parameters:

* must be conservative by default
* must move slowly (bounded per epoch)
* must fail closed (if oracle confidence drops, stop expanding collateral)

This is also why we prefer parallel markets per rail: WETH stays on Base, SOL stays on Solana, and receipts stay chain-agnostic.

#### 10.2.2 Haircut policy (update rule)

We define:

* stake_units = Σ V(a) × h(a)
where V(a) is a conservative valuation (e.g., TWAP-based) and h(a) ∈ [0,1] is the haircut multiplier for asset a.

Each epoch (e.g., daily or weekly), compute an asset risk score R(a) from observable signals:

* Volatility: realized vol over a window (e.g., 30d)
* Drawdown: max drawdown over a window (e.g., 90d)
* Liquidity: on-chain depth / slippage at target liquidation sizes
* Oracle confidence: staleness, divergence, and source agreement
* Chain health: halts, reorg risk, systemic incidents

Map risk to haircut inside the envelope:

* choose an envelope [h_min(a), h_max(a)] (table above)
* compute a normalized stability score S(a) ∈ [0,1] (1 = stable)
* set the target haircut: h_target(a) = h_min(a) + S(a) × (h_max(a) − h_min(a))

Apply bounded-rate changes (tighten fast, loosen slow):

* h_next(a) = clamp(h_current(a) + Δ, h_min(a), h_max(a))
* tightening (risk ↑): allow Δ_down up to, e.g., −0.10 per epoch
* loosening (risk ↓): allow Δ_up up to, e.g., +0.02 per epoch

Fail-closed circuit breakers:

* if oracle confidence < threshold → disable new deposits for that asset and set h(a)=0 for new capacity calculations
* if chain health triggers (halt/reorg incident) → freeze affected markets and require manual review to re-enable

The output of each epoch is a signed “risk parameter update” that can be audited: inputs, computed R/S, chosen h_target, final h_next, and the rationale for any manual overrides.

### 10.3 Multi-chain staking (design)

“Multi-chain” can mean two very different things:

1. Multichain deployment (recommended):
Separate staking + fee markets per chain. Receipts are chain-agnostic. Verifiers choose where to operate.
2. Cross-chain shared stake (dangerous):
One logical stake across chains via bridging and cross-chain messaging. Higher complexity and higher systemic risk.

Our bias:

* Keep receipts portable and chain-agnostic.
* Use chains as settlement rails, not as the source of truth for evidence.
* Avoid mandatory bridges in the critical path.

Our home rails:

* Base (EVM) for the default EVM settlement surface.
* Solana for high-throughput markets where speed and cost dominate.
* EVM broadly as an expansion surface (receipts can be mirrored anywhere), but Base is the canonical “home” rail.

### 10.4 Objective slashing (the non-negotiable)

Slashing must be triggered by proofs that any verifier can check. Examples:

* A verifier signs “pass” but the canonical gate rerun (defined by the job manifest) deterministically fails.
* A producer submits a Run Capsule whose hashes do not match the claimed artifacts.
* Two conflicting signed receipts exist for the same run_id with incompatible outputs.

If slashing depends on subjective judgement, the system becomes governance-heavy and non-deterministic. Objective slashing requires reproducible fraud proofs.

This section describes protocol and market-design primitives (not financial advice).

---

## 11. Multichain commitments

Receipt validity should not depend on any single chain.

So we design receipts to be offchain-first:

* receipts are hashes + signatures + transparency-log style append-only history
* disputes are resolved by replay and audit against the same evidence

On-chain commitments are optional accelerants:

* batch commitments (Merkle roots) on one or many chains
* chain selection per market (EVM, Solana, etc.)
* selective disclosure: public commitments without leaking sensitive evidence

### 11.1 Home rails: Base + Solana

We treat chains as settlement rails:

* Base (EVM home): the default public commitment rail for EVM receipts and ecosystem integrations.
* Solana (high-throughput home): the default rail for fast fee markets, staking markets, and high-frequency verification where latency matters.

Receipts remain chain-agnostic. A receipt can be committed to Base, Solana, both, or neither—without changing its meaning.

### 11.2 Multichain without bridge-dependence

A common failure mode is to build a bridge-first system and defer verification. That tends to increase systemic risk without improving correctness.

We avoid that by:

* keeping truth in the Run Capsule (hashes + replay), not in any chain
* using chains for settlement and public anchoring only
* preferring “parallel markets” (per-chain staking/fee markets) over “shared stake” across chains

This provides multichain settlement without placing bridges on the critical correctness path.

---

## 12. Implementation status

This section summarizes what exists today in the reference codebase:

* Workcells (isolated sandboxes): git worktrees under .workcells/
* Patch+Proof artifacts: manifest.json + proof.json archived under .cyntra/archives/
* Quality gates: code gates (pytest/mypy/ruff) and fab gates (render+critics)
* Deterministic 3D pipeline: canonical renders + critic reports + gate verdict schemas (kernel/schemas/fab/*)
* Aegis event model: normalized ledger events (kernel/src/cyntra/ledger/events.py)
* Aegis runtime enforcement (MVP): guard engine (kernel/src/cyntra/aegis/engine.py)
* Tamper-evident ledger: hash-chained SQLite event log (crates/aegis-daemon/src/ledger.rs)
* Aegis OS + microVM scaffolding: NixOS modules for hardened workbench and Firecracker workcells (aegis-nix/)

If you want to verify the claims in this document, start here:

* docs/architecture/cyntra_architecture_as_is.md (system overview + Patch+Proof formats)
* docs/architecture/execution-everywhere.md (provider execution model + artifact collection)
* docs/specs/cyntra-aegis-trust-infrastructure.md (trust layers, receipts, verifier economy design)
* kernel/schemas/proof.schema.json and kernel/schemas/manifest.schema.json (the core contract)
* kernel/schemas/fab/* (3D gate/critic/asset proof schemas)

What is designed but not fully shipped (yet):

* public transparency anchoring + portable receipts at scale
* open verifier marketplaces + fee markets + staking/slashing settlement
* privacy-preserving proof sharing (selective disclosure / ZK paths)

---

## 13. Go-to-market

Wedge A: Verified 3D asset production for games

The Fab pipeline already expresses the core loop: deterministic evaluation + repair loops + proof artifacts.
Asset quality is expensive to review manually. Run Capsules make it industrial.

Wedge B: Verified code changes (PRs with receipts)

Sell “passable PRs” where the receipt includes:

* tests/lint/typecheck reruns
* policy compliance (egress/paths)
* proof of exact commits built and verified

Wedge C: Security packs as tradeable goods

Detectors, mitigations, and range results become proof-backed packs.
Security shifts from subjective assessment to repeatable evaluation.

---

## 14. Roadmap

Phase 0 — Local-first Run Capsules (now)

* manifests, proofs, deterministic gates, archives, replayability

Phase 1 — Offchain trust layer

* workload identity, signed attestations, transparency-style logs (offchain-first)

Phase 2 — Public commitments (optional)

* batch commitments of receipts to public rails (Base + Solana first)
* selective disclosure for sensitive evidence

Phase 3 — Verifier economy

* open verifier marketplace (rerun/audit/arbitrate)
* stake-backed quality tiers and objective slashing paths (per-rail markets, unified receipts)

Phase 4 — Hybrid digital + physical fabs

* extend the same contract to physical production evidence and receipts

---

## 15. Risks and mitigations

1. Gate gaming
  * Mitigation: multi-signal critics, holdout evaluations, rotating configs, verifier challenges.
2. Verifier collusion
  * Mitigation: quorum verification, random audits, stake-based penalties, adversarial sampling, and economic alignment (make bribery/collusion negative expected value under audit risk and penalties).
3. Privacy leakage
  * Mitigation: commitments over proofs, selective disclosure, strict policy envelopes, redaction.
4. Determinism vs throughput
  * Mitigation: explicit determinism tiers; deterministic for verification-critical steps.
5. Oracle/bridge risk (for multi-asset / cross-chain stake)
  * Mitigation: conservative haircut envelopes with fail-closed updates, oracle diversity, no mandatory bridges in the core path, phased rollout.
6. Regulatory ambiguity (if onchain settlement exists)
  * Mitigation: offchain-first; stablecoin rails; treat receipts as attestations, not financial instruments.

---

## 16. Conclusion

This paper proposes a verification-first production network where the unit of trade is a replayable Run Capsule and the core market is verification. The reference implementation demonstrates the artifact formats, deterministic gates, and tamper-evident logging needed to make verification cheaper than dispute for a large class of digital jobs. The remaining work is primarily economic and operational: defining verifier markets, publishing reproducible benchmarks, and scaling public commitments on Base and Solana without making chains the source of truth.

---

## Appendix A: System Model (Frontier-Style, For Diligence)

This appendix is intentionally written like a research paper. It exists so the manifesto can stay sharp while the system stays checkable.

### A.1 Entities

* Buyer posts a DTF Job with acceptance criteria and evidence requirements.
* Producer executes the job in a constrained workcell and submits a Run Capsule.
* Verifier checks the Run Capsule by replay (deterministic reruns) and/or audit (expensive checks).
* Receipt is a portable commitment to (manifest, outputs, verification, lineage) plus optional public anchoring.

### A.2 Artifacts

Minimum artifacts per run:

* manifest.json: job spec + policy + determinism envelope + required gates
* proof.json: outputs + verification results + metadata
* domain artifacts: render sets, critic reports, SBOMs, reproducers, etc.

In Cyntra (glia-fab), these contracts already exist:

* kernel/schemas/manifest.schema.json
* kernel/schemas/proof.schema.json
* kernel/schemas/fab/*

### A.3 Determinism envelope (why receipts can be replayed)

A job must declare enough to make verification cheaper than dispute:

* pinned tool versions (or container digests)
* fixed seeds and deterministic settings for evaluation steps
* explicit gate commands/config hashes

When possible, treat reproducibility as a first-class acceptance criterion (e.g., reproducible builds as a verification strategy) [@reproducible_builds_definition].

When determinism is not possible (some real-world tasks), the job must declare:

* sampling strategy (what subset is rechecked)
* audit escalation path (who can reproduce, what evidence is required)

### A.4 Receipt hashing (sketch)

A receipt is not “a logo on a chain.” It is a cryptographic binding.

At minimum:

1. canonicalize JSON (sorted keys, stable encoding)
2. hash critical artifacts (manifest, proof summary, artifact hashes)
3. sign the resulting commitment

The chain (if used) stores commitments, not raw sensitive evidence.

---

## Appendix B: Threat Model (What This Must Survive)

### B.1 Adversaries

* Malicious producer: submits fraudulent or low-quality work, attempts to bypass gates, or forges evidence.
* Malicious verifier: rubber-stamps bad work, extorts, or colludes with producers.
* Sybil spammer: floods the network with cheap claims to overwhelm verification.
* Compromised runtime: tries to tamper with logs, steal secrets, or exfiltrate data.

Spam resistance can be privacy-preserving: rate-limit claims without doxxing participants (e.g., Privacy Pass) [@privacy_pass_rfc9577].

### B.2 Non-negotiable properties

* Replayability: a third party can rerun the canonical checks from the same inputs.
* Tamper-evidence: proofs and event history can’t be edited without detection.
* Objective slashing: stake penalties trigger from reproducible fraud proofs, not opinion.
* Policy enforcement: the system must be able to state (and ideally enforce) egress, forbidden paths, and tool constraints.

### B.3 What we do not assume

* honest participants
* trusted networks
* perfect determinism everywhere

We assume only that: verification can be made cheaper than production of convincing lies for a meaningful class of jobs, and that audits can be escalated when it cannot.

---

## Appendix C: Benchmarks (How This Becomes “Frontier” Instead of “Marketing”)

The credibility move is simple: publish benchmarks that outsiders can rerun.

### C.1 Core metrics

* cost per accepted job
* verification/production cost ratio
* dispute rate (by evidence tier)
* time-to-accept
* post-acceptance defect rate (by tier)

### C.2 Initial benchmark suite (examples)

* reproducible build verification
* CI rerun equivalence under pinned envs
* fuzz repro replay determinism
* deterministic render+critic stability for 3D assets
* integration checks (engine import, budgets, contract markers)

These benchmarks exist as artifacts and schemas in the repo; the work is packaging them into a public suite with deterministic harnesses.

---

## References (external grounding)

* Reproducible Builds: https://reproducible-builds.org/
* SLSA: https://slsa.dev/
* in-toto: https://in-toto.io/
* Sigstore/Rekor: https://docs.sigstore.dev/
* Privacy Pass (RFC 9577): https://datatracker.ietf.org/doc/rfc9577/

If exporting with Pandoc, citations are available in references.bib (use --citeproc --bibliography references.bib).

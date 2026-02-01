# Loop 1 - Core Model (What This Actually Is)

Date: 2026-01-24

This is a compressed "model" of Aegis Net / Autonomous Production Markets as described across:
- `research/aegis-net-agentic-fabs/whitepaper.md`
- `docs/aegis-net-economics-whitepaper.md`
- `docs/aegis-net-protocol-spec.md`
- `docs/architecture/aegis-net.md`
- `docs/specs/backbay/run-receipt.md`

The goal is to restate the system as a set of crisp primitives + invariants that can be audited and falsified.

## 0) One sentence

Aegis Net is an offchain-first verification and settlement layer where the unit of exchange is a portable receipt that commits to a replayable evidence bundle ("Run Capsule" / proof bundle), enabling third parties to verify outputs cheaply enough that verification becomes routable and priceable.

## 1) The market thesis (why this exists)

Claim: As autonomous production becomes abundant, the binding constraint is not generation cost; it is *trust establishment* (verification, provenance, compliance, and routing to credible verifiers).

Market implication: A "verification premium" emerges (price differential between a plausible output and a verifiably correct output), and the network that standardizes portable evidence becomes the marketplace substrate.

Non-negotiable: this only works if verification is cheaper than (a) manual review at scale and (b) dispute for a meaningful class of jobs.

## 2) Units and primitives (what is traded)

### 2.1 DTF Job (work contract)

A job spec that defines:
- inputs (content-addressed),
- policy constraints (e.g., egress/forbidden paths/tool allowlists),
- acceptance criteria (deterministic gates when possible),
- and required evidence tier (how much verification is needed).

DTF Job is a *contract for evidence*, not just a request for a file.

### 2.2 Proof Bundle / Run Capsule (evidence package)

Terminology is slightly split across docs:
- "Run Capsule" in `research/aegis-net-agentic-fabs/whitepaper.md`
- "Proof bundle" in `docs/specs/backbay/proof-bundle.md`

Invariant: the capsule/bundle MUST be content-addressed and sufficient for independent verification.

At minimum it includes:
- `receipt.json` (attestable summary)
- `manifest.json` (hashes + sizes of bundle files)
- domain outputs (patches, renders, reports)
- verification evidence (gate outputs, thresholds, configs)
- an execution ledger commitment (optional but important for "what happened" claims)

### 2.3 RunReceipt / Receipt (portable commitment)

In-repo reality: the canonical schema is `kernel/schemas/cyntra/run_receipt.schema.json` and the normative description is `docs/specs/backbay/run-receipt.md`.

Key invariants called out explicitly in `docs/architecture/aegis-net.md`:
- `receiptHash` (hash of canonical JSON) is the security-critical primary key.
- `verdict.passed` is the only universally portable field; `scores` are opaque.
- `run.toolchain` is an open string; consumers MUST accept unknown toolchains.

Receipts can be signed by:
- kernel (producer of the receipt),
- verifier(s),
- and/or provider (execution environment attestation).

### 2.4 Evidence Tiers (pricing of verification rigor)

Across docs, tiers roughly mean:
- T0: self-attestation (signature only)
- T1: deterministic replay (cheap rerun verification)
- T2: audited review (human/credentialed review, structured report)
- T3: formal or quorum verification (highest assurance, stake-backed accountability)

Important: Evidence tiers are not a marketing ladder. They are a mechanism to price (a) verification cost and (b) residual risk, and to specify dispute paths.

## 3) Roles (who participates)

From `research/aegis-net-agentic-fabs/whitepaper.md` and protocol/econ specs:
- Buyer: posts bounties for verified outcomes.
- Producer (fab): executes jobs, emits capsules + receipts.
- Verifier: reruns/audits, signs verdicts, arbitrates disputes.
- Indexer: catalogs receipts and reputations for discovery.
- Capital provider: stakes collateral to underwrite tiers and dispute resolution; earns fees/premia; bears slashing/insurance loss.

## 4) Settlement model (how money moves)

Across specs the "default" is optimistic:
- Producer posts receipt commitment (optionally anchored onchain).
- A challenge window opens.
- If no challenge, settlement finalizes and payouts are split.
- If challenged, dispute resolution reruns gates/audits evidence; bond/slashing enforces honesty.

Critical observation: optimistic settlement is only safe if (1) challengers can cheaply verify and (2) bonds/slashing make dishonest behavior negative EV.

## 5) On-chain vs off-chain (what is the source of truth)

The strongest, most coherent framing in the repo is "offchain-first":
- Offchain: the proof bundle and replay procedure are the source of truth.
- Onchain (optional): public commitments + settlement rails, storing minimal commitments/pointers.

This is consistent with the axiom: "commitments, not telemetry" (`docs/specs/cyntra-aegis-net-design-axioms.md`).

## 6) Determinism envelope (what makes verification cheap)

The determinism envelope is the bridge between "claims" and "checkability":
- pinned tool versions / container digests
- fixed seeds for verification-critical steps
- explicit gate commands + config hashes
- no hidden external dependencies

When determinism is not possible, the job MUST declare a sampling strategy and an escalation path (audit tier).

## 7) What must be measurable (to avoid a narrative trap)

If this system is real, it should be empirically falsifiable via a published benchmark suite (whitepaper Appendix C):
- verification/production cost ratio by job type
- dispute rate by evidence tier
- time-to-accept / time-to-finality distributions
- post-acceptance defect rate by tier (lagging indicator)
- DA/availability SLOs for proof bundles (can verifiers actually fetch?)
- verifier false-positive/false-negative rates (and how they are detected)

If you cannot publish these numbers (even on private corp runs first), then the market story collapses into reputation + marketing.

## 8) The simplest "minimum viable protocol" hiding inside the big design

Even without any chain settlement, Aegis Net has a minimal, deployable core:
1. Standardize receipts + proof bundles (content-addressed, replayable).
2. Standardize canonical hashing/signing (CCJ v1 / RFC 8785).
3. Provide a deterministic verification harness for a narrow job set (e.g., reproducible builds, CI reruns, deterministic renders).
4. Add an offchain verifier market (task assignment + liveness slashing can be objective).
5. Only then add optional public commitments/settlement rails.

This "core" is the part most likely to survive contact with reality.


# Loop 9 - The v1 Cut (Ruthless Scope + Terminology Unification)

Date: 2026-01-24

This loop is about reducing the protocol to a coherent v1 that can be:
- implemented,
- verified by third parties,
- and defended under skeptical finance/crypto diligence.

The theme: *you do not get credit for complexity you cannot operationalize*.

Primary inputs:
- Loops: [loop-1](./loop-1-core-model.md) through [loop-8](./loop-8-stress-tests.md)
- Receipt: [RunReceipt spec](../../specs/backbay/run-receipt.md)
- Bundles: [Proof bundle spec](../../specs/backbay/proof-bundle.md)
- Canonical JSON: [CCJ v1](../../specs/cyntra-canonical-json.md)
- Trust infra: [Trust infrastructure spec](../../specs/cyntra-aegis-trust-infrastructure.md)

## 0) Unify the nouns (stop splitting your own concept)

Across the repo, the same idea is named differently:
- "Run Capsule" (whitepaper) vs "Proof bundle" (Backbay specs)
- "Receipt" vs "RunReceipt" vs "SignedRunReceipt"

Recommendation:
- Use **Proof Bundle** as the filesystem artifact term (what you download).
- Use **RunReceipt** as the canonical JSON object inside that bundle (`receipt.json`). See: [RunReceipt spec](../../specs/backbay/run-receipt.md)
- Use **Receipt Hash** (`receiptHash = H256(CCJ(RunReceipt))`) as the cross-system primary key. See: [hash definition](../../specs/backbay/run-receipt.md#12-receipt-hash)
- Use **Run Capsule** only as a narrative synonym for “proof bundle + receipt + verifier outputs” (non-normative).

This matters because finance/crypto readers equate naming drift with spec drift.

## 1) The v1 truth model (what is actually the source of truth)

V1 must be explicit:
- **Source of truth is offchain**: the proof bundle + deterministic replay procedure.
- Chains (if any) store **commitments and pointers**, not raw evidence.
- A chain can be a "court" for escrow/bonds, but cannot replace replayability.

This is consistent with the axiom “commitments, not telemetry” in: [design axioms](../../specs/cyntra-aegis-net-design-axioms.md#axiom-6-public-truth-is-commitments-witnesses-not-raw-telemetry).

## 2) V1 scope: what MUST exist vs what MUST NOT be required

### 2.1 MUST ship in v1 (non-negotiable)

1) Receipt + bundle standards that third parties can verify
- CCJ v1 canonicalization (RFC 8785) with cross-language tests
- RunReceipt schema stability
- Proof bundle layout + manifest hashing rules

2) Deterministic verifier harness for a narrow job set (T1 reality)
- one command to verify a bundle end-to-end
- measurable replay economics

3) Data availability rules (even if offchain)
- bundle retrievability during challenge window
- objective definition of "unavailable" and consequences

4) A verifier task protocol with objective liveness rules
- OPEN -> CLAIMED -> SUBMITTED -> FINALIZED
- only claimed tasks can incur liveness slashing (objective)

5) A challenger incentive path
- explicit reward for catching bad receipts
- cost to challenge low enough that someone rational will do it

### 2.2 MUST NOT be required in v1 (defer)

These can exist as "future" but should not be in the critical path:
- multi-chain settlement (bridge + oracle surfaces)
- multi-asset collateral with complex haircuts (until loss curves exist)
- insurance tranches marketed with fixed APYs
- formal verification claims that aren’t operational (T3 must be real or it’s marketing)
- privacy-preserving ZK claims (Phase 4+)

If these are included early, they will dominate discussion and distract from the only real moat: replayable verification.

## 3) V1 evidence tiers (simplify)

V1 tiering should map to what is actually enforceable:

- T0: self-attested receipt (signed by producer)
- T1: deterministic replay verification (verifier provides replay transcript hash)
- T2: sampled/audited verification (structured checklist + sampled deep checks)
- T3: reserve for later (only include if you can operationalize it with real deliverables)

Critical: do not sell T3 as “formal verification” unless you can name:
- the formal method,
- the proof artifact,
- and the checker.

Otherwise finance readers will file it as “tokenomics theater”.

## 4) The v1 objective slashing set (be honest)

Objective slashing is not “anything we don’t like”.

In v1, objective slashing should be limited to:
- double-signing / equivocation
- invalid signatures / malformed attestations
- missed deadline for a *claimed* task
- bundle unavailability during an availability window (if defined objectively)
- deterministic gate mismatch under a declared determinism envelope (T1 only)

Everything else is arbitration (and must be priced as such).

## 5) The v1 “court chain” decision

Pick exactly one chain as the court for v1 (or none):
- If you choose a court chain, it handles: escrow, bonds, slashing execution, settlement finality.
- Other chains can mirror commitments, but cannot originate disputes.

The v1 goal is not "be everywhere"; it is "be correct".

## 6) V1 deliverable artifacts (what you can show a skeptic)

For a finance/crypto diligence conversation, v1 should ship:
- a public benchmark bundle set (downloadable proof bundles)
- a deterministic verifier tool (replay harness)
- measured distributions (replay cost ratio, replay success rate, dispute simulation outcomes)
- an explicit “implemented vs planned” table

If you can’t show these, the rest of the protocol is premature.

## 7) The v1 story in one paragraph (what to say)

"Aegis Net standardizes receipts and replayable proof bundles so third parties can verify autonomous production cheaply. V1 is offchain-first: the bundle is the source of truth; optional onchain commitments/bonds exist only to coordinate disputes and payouts. We start with job families that are provably replayable and publish benchmark bundles and tools so outsiders can reproduce our claims."

That story is hard to attack because it is falsifiable.

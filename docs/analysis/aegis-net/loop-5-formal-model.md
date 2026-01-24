# Loop 5 - Formal Model (Make The Claims Checkable)

Date: 2026-01-24

This loop tightens the system into explicit objects, functions, and invariants.
The goal is not "math for marketing"; it’s to make the protocol falsifiable and to clarify what must be objective vs what will require arbitration.

Primary inputs:
- `docs/specs/backbay/run-receipt.md`
- `docs/specs/backbay/proof-bundle.md`
- `docs/specs/cyntra-canonical-json.md`
- `docs/aegis-net-economics-whitepaper.md`
- `docs/aegis-net-protocol-spec.md`
- `docs/specs/aegis-net-protocol.md`
- `research/aegis-net-agentic-fabs/whitepaper.md`

## 0) Notation (minimal)

- Job: `J`
- Determinism envelope: `E`
- Proof bundle (a directory of files + manifest): `B`
- Receipt JSON object: `R`
- Receipt hash (primary key): `hR`
- Bundle hash / manifest hash: `hB` / `hM`
- Verifier set (eligible): `V`
- Selected verifier quorum: `Q ⊆ V`
- Verdict: `v ∈ {PASS, FAIL}`
- Challenge window: `W`

Hash/signature primitives:
- `CCJ(x)` = canonical JSON bytes for `x` (RFC 8785 / JCS; see `docs/specs/cyntra-canonical-json.md`)
- `H256(bytes)` = SHA-256 producing `0x`-hex
- `K256(bytes)` = Keccak-256 producing `0x`-hex
- `Sig_k(bytes)` = Ed25519 signature under key `k`

## 1) The objects (what exists in the world)

### 1.1 Proof bundle `B` (replay pack)

From `docs/specs/backbay/proof-bundle.md`:
- `manifest.json` lists bundle files + hashes
- `receipt.json` is an attestable run summary
- optional: `proof.json`, `ledger.jsonl`, etc.

Bundle integrity check:
1) Hash each file; compare to `manifest.json`
2) Compute `hM = H256(bytes(manifest.json))`
3) Compute `hR = H256(CCJ(R))` (per receipt spec)

Invariant: `R.artifacts.manifest_hash == hM`

If this invariant fails, the bundle and receipt are not bound.

### 1.2 Receipt `R` (portable commitment)

From `docs/specs/backbay/run-receipt.md` and `kernel/schemas/cyntra/run_receipt.schema.json`:
- `R` is the minimum object that answers: what was run, what was produced, did it pass.
- `hR = H256(CCJ(R))` is the primary key (security-critical).

Receipt signature:
- Kernel signature: `Sig_k(CCJ(R))`
- Optional verifier/provider signatures

Critical implementation note:
- CCJ v1 is strict; numeric serialization/Unicode/key ordering can break cross-language verification (`docs/specs/cyntra-canonical-json.md`).

### 1.3 Job `J` (contract for evidence)

Across protocol docs, `J` specifies:
- inputs (content addressed),
- gates/acceptance criteria,
- tier requirements,
- and the determinism envelope `E` (explicitly in the working paper, implicitly elsewhere).

## 2) The verification function (the thing we’re pricing)

Define a verification procedure:

`Verify(J, B, E) -> (v, e)`

Where:
- `v` is pass/fail,
- `e` is evidence output (gate logs, transcript, hashes, etc.)

### 2.1 Determinism property (the heart of T1)

For a job class eligible for deterministic replay:

`Deterministic(J, E)` means that for any two honest verifiers `i, j`:

`Verify(J, B, E).v == Verify(J, B, E).v` with probability ~1

and (optionally stronger):

`Verify(J, B, E).artifacts_hashes == expected_hashes` (stable outputs)

If `Deterministic(J, E)` does not hold, then:
- "objective slashing" for gate mismatch becomes unsafe,
- disputes will require arbitration or probabilistic adjudication,
- and the T1 cost claims become questionable.

This suggests a hard rule:
- T1 MUST be restricted to job families where determinism can be enforced and measured.

## 3) Settlement as a state machine (what’s actually final)

Simplified:

1) Produce: producer generates `B`, `R`, and publishes `hR` plus pointers to `B`.
2) Verify: `Q` runs `Verify(J,B,E)` and posts attestations.
3) Challenge: during `W`, anyone may challenge with a bond.
4) Resolve: if challenged, the protocol defines what evidence constitutes a win.
5) Finalize: funds are released and slashing (if any) executes.

Key: "finality" is not "a transaction happened"; it is "future challengers cannot profitably overturn it".
That is only true if challengers can access evidence and adjudication is well-defined.

## 4) The incentive inequalities (what must be true)

### 4.1 Producer honesty must dominate

Let:
- payout = `P`
- producer slashing exposure = `S_p`
- probability fraud is detected/challenged = `p_d`
- cost savings from fraud vs honest work = `ΔC` (positive means fraud is cheaper)

Then a crude deterrence condition is:

`p_d * S_p > (1 - p_d) * P + ΔC`

Interpretation:
- if detection probability is low, you need very high slashing,
- if slashing is bounded, you need high detection probability,
- if both are low, the protocol becomes a lemons market.

### 4.2 Verifier rubber-stamping must not dominate

Let:
- verifier fee = `F`
- thorough verification cost = `C_t`
- lazy verification cost = `C_l` (C_l << C_t)
- audit probability (random or outcome-correlated) = `p_a`
- slashing for incorrect attestation = `S_v`

Then:

`E_thorough = F - C_t`
`E_lazy = F - C_l - p_a * S_v`

To make thorough dominate:

`p_a * S_v > (C_t - C_l)`

This is the key mechanism-design constraint:
- if verifying is expensive, you need either high audit probability or high slashing,
- and if you can’t slash objectively, you must pay for arbitration.

### 4.3 Challengers must exist (or optimistic settlement is theater)

For optimistic settlement to be safe, at least one class of actors must have positive EV from challenging invalid receipts.

Let:
- challenger cost (compute + time + any DA access costs) = `C_c`
- challenger bond at risk = `B_c`
- challenger reward if correct = `R_c` (portion of slashed stake + bond transfers)
- probability challenger wins given fraud = `p_w` (depends on determinism + evidence access)

Then:

`E_challenge = p_w * R_c - C_c - (1 - p_w) * B_c`

To create real challengers:
- `R_c` must be meaningful,
- `C_c` must be low (=> cheap verification + accessible bundles),
- and `p_w` must be high for objective disputes.

If bundles are private or costly to access, `C_c` rises and challengers disappear.

## 5) Objective vs subjective disputes (be explicit)

The only robust "objective slashing" set in v1 is the set of facts provable mechanically:
- equivocation (double-signing conflicting verdicts)
- missed deadline *after explicit claim*
- invalid signature / malformed attestation
- bundle unavailability (if you define availability objectively)
- deterministic gate mismatch under a declared determinism envelope

Everything else is either:
- probabilistic/statistical (sampling-based),
- or subjective (human judgment),
and therefore requires arbitration and slower finality.

Protocol honesty improves when this boundary is explicit and priced in.

## 6) Critical engineering constraint: keep safety-critical fields discrete

Receipts currently include optional floats (e.g., `verdict.threshold`, arbitrary `scores`).
Even with CCJ, floats create:
- drift risk (different pipelines produce slightly different values),
- and incentives to "game by decimals".

Suggested constraint:
- Safety-critical commitments should prefer integers and strings (quantized scores, fixed precision).
- Treat `scores` as advisory (already the stated invariant).

This is not cosmetic: it reduces accidental non-determinism and cross-language edge cases.

## 7) What this loop implies you should publish (for credibility)

To make the model believable, publish measurement distributions, not single numbers:
- replay success rate and replay cost ratio by job family (T1 eligibility boundary)
- observed `p_d` and `p_a` under the chosen challenge/audit mechanisms
- DA availability SLOs (bundle fetch success during window `W`)
- verifier error rates and how/when they are detected

Without these, the inequalities above are unknowable, and the protocol is a narrative rather than a checkable system.


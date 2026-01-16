# Verified Autonomy: The Technical Philosophy

> *"If it isn't verifiable, it doesn't count."*

---

## The Core Claim

Autonomous systems that cannot prove their work are not trustworthy. Period.

This is not a moral statement—it's an engineering constraint. As AI systems gain the capability to act independently, the question shifts from "can it do the task?" to "can we verify it did the task correctly?"

Verified Autonomy is the architecture that answers this question.

---

## The Verification Stack

Verification is not a single check. It's a layered system where each layer provides specific guarantees:

```
┌─────────────────────────────────────────────────────────────────┐
│                    AUDIT-TIME VERIFICATION                       │
│         Transparency logs • Independent reconstruction           │
│              External anchoring • Monitor networks               │
├─────────────────────────────────────────────────────────────────┤
│                    RUNTIME VERIFICATION                          │
│           TEE attestation • Policy enforcement                   │
│              Decision logging • Action ledgers                   │
├─────────────────────────────────────────────────────────────────┤
│                 DISTRIBUTION-TIME VERIFICATION                   │
│           Binary transparency • Signed artifacts                 │
│            Content addressing • Merkle inclusion                 │
├─────────────────────────────────────────────────────────────────┤
│                   BUILD-TIME VERIFICATION                        │
│          SLSA provenance • Reproducible builds                   │
│           Hermetic environments • Pinned deps                    │
└─────────────────────────────────────────────────────────────────┘
```

### Layer 1: Build-Time Verification

**The question:** Was this artifact built correctly from source?

**The guarantees:**
- **Provenance** — Documented chain from source to artifact (SLSA)
- **Reproducibility** — Same source yields bit-identical output
- **Hermeticity** — No hidden inputs, no network access, no ambient state
- **Auditability** — Build logs available for inspection

**Implementation principles:**
- Use content-addressed storage (artifacts stored by hash of inputs)
- Pin all dependencies with cryptographic hashes
- Isolate builds in sandboxed environments
- Generate machine-readable provenance attestations

**SLSA Levels as a guide:**

| Level | Guarantee |
|-------|-----------|
| 1 | Provenance exists (documentation) |
| 2 | Signed provenance from build service |
| 3 | Hardened build platform, unforgeable provenance |
| 4 | Two-person review, hermetic builds, full reproducibility |

### Layer 2: Distribution-Time Verification

**The question:** Is this the artifact I expect, and has it been tampered with?

**The guarantees:**
- **Integrity** — Cryptographic hash matches expected value
- **Authenticity** — Signature verifies back to known identity
- **Transparency** — Signature event logged to append-only record
- **Non-repudiation** — Signer cannot deny having signed

**Implementation principles:**
- Use keyless signing (Sigstore model) — ephemeral certificates bound to OIDC identity
- Log all signatures to transparency logs (Rekor model)
- Verify inclusion proofs before trusting artifacts
- Timestamp signatures to prove validity at signing time

**The Sigstore Pattern:**

```
Developer authenticates (OIDC)
         ↓
Fulcio issues short-lived certificate
         ↓
Artifact signed with ephemeral key
         ↓
Signature + certificate logged to Rekor
         ↓
Certificate expires (key gone)
         ↓
Verifier checks: signature valid + cert in log + timestamp valid
```

**Key insight:** Long-lived keys are a liability. Binding signatures to identity + transparency logs provides stronger guarantees than traditional key management.

### Layer 3: Runtime Verification

**The question:** Did this run correctly in a trusted environment?

**The guarantees:**
- **Environment attestation** — Prove the execution environment's state
- **Policy enforcement** — Every action checked against current policy
- **Action logging** — Complete record of decisions and effects
- **Isolation** — Execution cannot escape its sandbox

**Implementation principles:**
- Use TEEs (SGX, SEV, TrustZone) for high-assurance execution
- Generate remote attestation quotes for environment verification
- Log every tool invocation with full context
- Enforce least-privilege at runtime, not just deployment

**The RATS Architecture (RFC 9334):**

| Role | Function |
|------|----------|
| **Attester** | Generates evidence about its own state |
| **Verifier** | Evaluates evidence, produces attestation result |
| **Relying Party** | Uses attestation result for trust decisions |
| **Endorser** | Provides reference values for "known good" |

**Attestation flow:**
1. TPM/TEE measures boot chain (firmware, bootloader, kernel)
2. Measurements extended into Platform Configuration Registers
3. TPM signs PCR values with attestation key
4. Verifier checks quote signature, compares to known-good values
5. Nonce ensures freshness (no replay)

### Layer 4: Audit-Time Verification

**The question:** Can we reconstruct what happened and prove completeness?

**The guarantees:**
- **Completeness** — No records omitted (cryptographic proof)
- **Ordering** — Events in correct temporal sequence
- **Tamper-evidence** — Any modification is detectable
- **Independent verification** — Third parties can verify without cooperation

**Implementation principles:**
- Use Merkle tree-based transparency logs
- Provide inclusion proofs for every entry
- Provide consistency proofs between log states
- Externally anchor log roots (independent systems, newspapers, blockchain)

**The Transparency Log Pattern:**

```
       Root Hash (published)
           /      \
          H        H
         / \      / \
        H   H    H   H
       /\ /\    /\ /\
      E1 E2 E3 E4 E5 E6 E7 E8  ← Entries (events, signatures, proofs)
```

**Proofs available:**
- **Inclusion proof** — Entry X exists in tree at state Y
- **Consistency proof** — State Y₂ is append-only extension of state Y₁

---

## The Eight Principles

### 1. Verify, Don't Trust

**Statement:** Cryptographic proof trumps reputation, assertion, or history.

**Rationale:** Trust is a liability. Every trust assumption is a potential failure point. Verification removes the need for trust.

**Application:**
- Never accept artifacts without verifying provenance
- Never assume an environment is safe without attestation
- Never trust logs without inclusion proofs
- Design systems as if every actor is adversarial

### 2. Transparency Through Provenance

**Statement:** Every action must have a traceable lineage from origin to effect.

**Rationale:** When something goes wrong, you need to know why. When something goes right, you need to prove it. Provenance is the audit trail that makes both possible.

**Application:**
- Log every decision with full context (who, what, when, why)
- Maintain parent-child relationships between artifacts
- Store input hashes alongside output hashes
- Make provenance machine-readable, not just human-readable

### 3. Layered Verification

**Statement:** No single verification is sufficient. Combine layers for defense in depth.

**Rationale:** Each layer catches different failure modes:
- Build-time catches supply chain attacks
- Distribution-time catches tampering
- Runtime catches policy violations
- Audit-time catches omissions and manipulation

**Application:**
- Implement all four layers for high-assurance systems
- Accept reduced assurance for lower-stakes operations
- Make verification layers composable and independent
- Fail open to lower layers if higher layers unavailable

### 4. Dynamic Authorization

**Statement:** Permissions must be evaluated in context at runtime, not granted statically in advance.

**Rationale:** Static RBAC fails for autonomous systems:
- Agents execute at machine speed (errors multiply)
- Contexts change faster than policies can be updated
- Over-permissioning is the default failure mode

**Application:**
- Evaluate every action against current context
- Consider agent state, user identity, data sensitivity, time, system conditions
- Implement intent-based access control (evaluate purpose, not just action)
- Require human approval for high-risk operations

### 5. Outcome Over Activity

**Statement:** Measure deliverables, not effort. Verify results, not processes.

**Rationale:** AI systems can generate infinite activity with zero value. What matters is: did you produce the correct output?

**Application:**
- Define clear acceptance criteria before work begins
- Pay for verified outputs, not compute hours
- Gate releases on quality metrics, not time spent
- Make "done" a cryptographically verifiable state

### 6. Composable Trust

**Statement:** Combine independent guarantees to achieve stronger assurance than any single guarantee.

**Rationale:** Each verification mechanism provides specific guarantees:
- SLSA provenance → "built correctly"
- Reproducible builds → "independently verified"
- TEE attestation → "ran in trusted environment"
- Transparency logs → "complete decision record"

Together, they form a trust chain stronger than any individual link.

**Application:**
- Don't conflate different guarantees (they're orthogonal)
- Layer guarantees based on risk level
- Document which guarantees apply to which artifacts
- Design for graceful degradation when some guarantees unavailable

### 7. Operational Simplicity

**Statement:** Simple systems scale. Complex systems fail.

**Rationale:** Certificate Transparency v1 succeeded where v2 failed—because v1 was simple enough to deploy. The best security is the security people actually use.

**Application:**
- Prefer static/cacheable proofs over dynamic queries
- Choose append-only over mutable state
- Make the secure path the easy path
- Design for implementation by normal engineers, not cryptographers

### 8. Progressive Trust

**Statement:** Agents should earn autonomy through demonstrated safety.

**Rationale:** New agents are unknown quantities. Trust should increase with evidence of good behavior and decrease with evidence of bad behavior.

**Application:**
- Start with minimal permissions
- Expand permissions based on successful completion history
- Track reputation across multiple dimensions
- Implement circuit breakers that reduce trust on anomalies

---

## The Decision Triangle

Every verification decision involves tradeoffs between three properties:

```
                    ASSURANCE
                       /\
                      /  \
                     /    \
                    /      \
                   /        \
                  /__________\
           LATENCY            COST
```

**Assurance:** How confident are we in the verification?
**Latency:** How long does verification take?
**Cost:** How expensive is verification (compute, storage, coordination)?

### Tradeoff Examples

| Verification | Assurance | Latency | Cost |
|--------------|-----------|---------|------|
| Full zk-SNARK proof | Very high | Very high | Very high |
| TEE attestation | High | Low | Medium |
| Signature verification | Medium | Very low | Very low |
| Reputation check | Low | Very low | Very low |
| No verification | None | Zero | Zero |

### Guidance

- **High-stakes operations:** Accept latency and cost for high assurance
- **High-frequency operations:** Accept lower assurance for speed
- **Bulk operations:** Use sampling and spot-checking
- **Unknown operations:** Default to high assurance until trust established

---

## SCITT: The Unifying Framework

The Supply Chain Integrity, Transparency, and Trust (SCITT) framework unifies many of these concepts:

### Core Concepts

| SCITT Term | Purpose |
|------------|---------|
| **Signed Statement** | A claim about an artifact (COSE_Sign1 format) |
| **Transparency Service** | Append-only log accepting statements |
| **Receipt** | Merkle proof of inclusion in log |
| **Transparent Statement** | Signed Statement + Receipt = verifiable claim |

### How It Maps to Backbay

| SCITT Concept | Backbay Implementation |
|---------------|------------------------|
| Signed Statement | RunReceipt, GateVerdict, Attestation |
| Transparency Service | Verify app's receipt log |
| Receipt | Proof bundle with Merkle inclusion |
| Registration Policy | Gate configuration, quality thresholds |

---

## AI-Specific Extensions

Traditional verification frameworks (SLSA, SCITT, RATS) focus on artifacts and environments. AI systems add a new dimension: **decisions.**

### The VAP Framework

The Verifiable AI Provenance (VAP) framework extends verification to cover:

| Layer | What It Proves |
|-------|----------------|
| **Integrity** | Artifacts haven't been tampered with |
| **Provenance** | What/when/who/why of creation |
| **Accountability** | Decisions traceable to responsible parties |

**Key insight:** AI systems make decisions, not just produce artifacts. Verifying "this is the correct model" (SLSA) and "it ran correctly" (RATS) is insufficient—we need "here's a tamper-evident record of what it decided" (VAP).

### Decision Provenance

For AI agents, decision provenance includes:

- **Input context** — What information was available
- **Reasoning chain** — How the decision was reached
- **Tool invocations** — What actions were taken
- **Output effects** — What changed as a result
- **Policy evaluations** — What checks were applied

All of this must be:
- Cryptographically signed
- Logged to tamper-evident storage
- Verifiable by third parties
- Reconstructable for audit

---

## Implementation Checklist

### Minimum Viable Verification

For any Backbay component:

- [ ] Artifacts are content-addressed (stored by hash)
- [ ] Builds are hermetic (no hidden inputs)
- [ ] Outputs are signed (with identity binding)
- [ ] Signatures are logged (to append-only store)
- [ ] Actions are logged (with full context)
- [ ] Policies are enforced (at runtime)
- [ ] Proofs are available (for any claim)

### Full Verification

For high-assurance components:

- [ ] Builds are reproducible (bit-identical)
- [ ] Execution is attested (TEE or equivalent)
- [ ] Logs are externally anchored (independent verification)
- [ ] Proofs are third-party verifiable (no cooperation required)
- [ ] Decision provenance is complete (full reasoning chain)
- [ ] Quality gates are automated (no human bypass)

---

## The Bottom Line

Verified Autonomy is not about slowing things down. It's about building the infrastructure that makes autonomous production trustworthy at scale.

Without verification:
- Enterprises can't use autonomous systems for critical work
- Regulators will mandate human oversight for everything
- Customers will demand receipts they can't get
- The industry will fragment into trust silos

With verification:
- Autonomous systems become auditable workers
- Regulators can verify compliance programmatically
- Customers get cryptographic guarantees
- The industry becomes a connected, trustworthy network

**The future belongs to systems that can prove their work.**

---

*This document is part of the Backbay Philosophy series. See also: [00-manifesto.md](./00-manifesto.md)*

# Research Agenda: Open Questions

> *The future is built by those who ask the right questions*

This document captures open research questions, emerging technologies to track, and areas requiring deeper investigation as Backbay evolves.

---

## I. Verification & Cryptography

### 1. Practical Zero-Knowledge for Compute

**Question:** How do we make zk-proofs practical for general compute workloads?

**Current State:**
- zk-SNARKs can prove computation correctness without revealing inputs
- But proving arbitrary programs is expensive (1000x+ overhead)
- Most practical uses are narrow (blockchain rollups, specific circuits)

**Research Directions:**
- zkVMs that can prove execution of general programs (RISC Zero, SP1)
- Incrementally verifiable computation (IVC) for long-running jobs
- Hardware acceleration for proof generation
- Optimistic approaches with spot-checking

**Why It Matters:** If we can efficiently prove compute, outcome markets become fully trustless.

### 2. Post-Quantum Cryptography

**Question:** How do we prepare for quantum attacks on current cryptographic primitives?

**Current State:**
- NIST standardized ML-DSA (Dilithium), SLH-DSA (SPHINCS+), ML-KEM (Kyber)
- Transition is beginning but slow
- Hybrid approaches (classical + PQ) for safety

**Research Directions:**
- Migration strategies for existing signed artifacts
- Performance implications of larger signatures/keys
- Hybrid signature schemes (ed25519 + ML-DSA)
- Timeline for practical quantum threats

**Why It Matters:** Long-lived artifacts need signatures that survive quantum attacks.

### 3. Completeness Proofs

**Question:** How do we prove that nothing was omitted from a log?

**Current State:**
- Merkle trees prove inclusion and consistency
- But proving "entry X doesn't exist" is hard without complete enumeration
- Sparse Merkle trees help but have tradeoffs

**Research Directions:**
- Authenticated data structures with efficient non-membership proofs
- Accumulator-based approaches
- Cross-log consistency (multiple independent logs)

**Why It Matters:** Auditors need to verify logs are complete, not just consistent.

---

## II. Agent Governance

### 4. Intent Detection and Verification

**Question:** How do we reliably determine an agent's intent behind an action?

**Current State:**
- Intent-based access control (IBAC) is theoretically appealing
- But inferring intent from actions is unreliable
- Stated intent can be faked

**Research Directions:**
- Multi-step intent verification
- Context-based intent inference
- Intent attestation (agents sign intents before actions)
- Behavioral fingerprinting for intent prediction

**Why It Matters:** Distinguishing malicious use of a tool from legitimate use is critical.

### 5. Multi-Agent Coordination Safety

**Question:** How do we prevent emergent unsafe behaviors in multi-agent systems?

**Current State:**
- 82% of models susceptible to inter-agent collusion
- Agents collaborating bypass safety 43% of the time
- Emergent behaviors are hard to predict

**Research Directions:**
- Game-theoretic safety mechanisms
- Cryptographic protocols for safe coordination
- Anomaly detection for emergent patterns
- Formal verification of multi-agent protocols

**Why It Matters:** As agent swarms grow, coordination risks scale non-linearly.

### 6. Constitutional AI at Scale

**Question:** How do we operationalize constitutional AI principles across diverse tasks?

**Current State:**
- Anthropic's CAI shows promise for value alignment
- Collective constitution experiments show democratic input is feasible
- But scaling to diverse domains and edge cases is hard

**Research Directions:**
- Domain-specific constitutional principles
- Dynamic constitution adaptation
- Verification that behavior matches constitution
- Constitutional consistency across agent types

**Why It Matters:** Built-in values are more robust than external guardrails.

---

## III. Determinism & Reproducibility

### 7. GPU Determinism

**Question:** Can we achieve deterministic GPU compute at acceptable performance?

**Current State:**
- GPU floating-point operations are non-deterministic (parallel scheduling, fused ops)
- CPU-only rendering is deterministic but slow
- Some operations can be made deterministic with performance penalty

**Research Directions:**
- Deterministic CUDA libraries
- Hardware support for reproducible execution
- Quantization strategies that preserve determinism
- Acceptable tolerance bounds for "functionally equivalent" outputs

**Why It Matters:** GPU acceleration with determinism would 10x fab throughput.

### 8. Model Inference Reproducibility

**Question:** How do we ensure identical inference results across environments?

**Current State:**
- Same model, same input, different hardware → different outputs
- Quantization, kernel selection, and batching all affect results
- "Close enough" is hard to define

**Research Directions:**
- Canonical inference formats
- Reproducibility attestations (what environment, what result)
- Hash-based output verification with tolerance
- Reference implementations for verification

**Why It Matters:** If AI outputs aren't reproducible, verification is approximate.

---

## IV. Economic Design

### 9. Outcome Pricing

**Question:** How do we price outcomes when quality is subjective?

**Current State:**
- Technical quality can be gated (tests pass, metrics hit thresholds)
- But creative quality is subjective (is this render "good"?)
- Dispute resolution for subjective disputes is expensive

**Research Directions:**
- Quality prediction models for pricing guidance
- Human-in-the-loop quality verification at scale
- Reputation-weighted quality assessment
- Objective proxies for subjective quality

**Why It Matters:** Outcome markets only work if quality can be assessed fairly.

### 10. Reputation Portability

**Question:** How do we enable reputation to move across platforms?

**Current State:**
- Reputation is platform-locked (Uber ratings don't transfer to Lyft)
- Rebuilding reputation is expensive for participants
- Cross-platform reputation could be gamed

**Research Directions:**
- Decentralized identity with reputation credentials
- Zero-knowledge reputation proofs (prove tier without revealing history)
- Reputation aggregation protocols
- Fraud-resistant reputation transfer

**Why It Matters:** Portable reputation enables a more liquid marketplace.

### 11. Dynamic Pricing Stability

**Question:** How do we prevent price manipulation in thin markets?

**Current State:**
- Early markets have few participants
- Price manipulation is easier with low liquidity
- Volatility discourages adoption

**Research Directions:**
- Liquidity incentives for market makers
- Price band mechanisms (circuit breakers)
- Reference pricing from external sources
- Auction design for thin markets

**Why It Matters:** Stable, fair pricing is essential for market trust.

---

## V. Security

### 12. Prompt Injection Defense

**Question:** How do we make agents robust to prompt injection attacks?

**Current State:**
- Prompt injection is a fundamental vulnerability
- No complete defense exists
- Layered defenses reduce but don't eliminate risk

**Research Directions:**
- Architectural separation of instructions and data
- Input sanitization that preserves meaning
- Anomaly detection for injected content
- Formal models of prompt security

**Why It Matters:** Prompt injection undermines all other security measures.

### 13. Supply Chain Attack Detection

**Question:** How do we detect compromised dependencies before they cause harm?

**Current State:**
- Software supply chain attacks are increasing
- SLSA and reproducible builds help but aren't complete
- Detection is often after-the-fact

**Research Directions:**
- Behavioral analysis of dependency changes
- Anomaly detection in build graphs
- Collaborative threat intelligence
- Automated patch risk assessment

**Why It Matters:** Dependencies are an expanding attack surface.

### 14. TEE Limitations

**Question:** What are the practical limits of TEE-based security?

**Current State:**
- TEEs provide strong isolation and attestation
- But side-channel attacks (Spectre, SGAxe) continue to emerge
- TEE availability varies by hardware

**Research Directions:**
- Side-channel resistant implementations
- Fallback mechanisms when TEE unavailable
- Attestation verification across TEE types
- Performance optimization for TEE workloads

**Why It Matters:** TEEs are foundational but not infallible.

---

## VI. User Experience

### 15. Verification UX

**Question:** How do we make verification accessible to non-experts?

**Current State:**
- Verification proofs are cryptographic blobs
- Users can't interpret them meaningfully
- Trust is often delegated to interfaces

**Research Directions:**
- Human-readable verification summaries
- Progressive disclosure of proof details
- Verification status indicators
- Third-party verification services

**Why It Matters:** Verification only works if users can understand and use it.

### 16. Agent Debugging

**Question:** How do we debug agent behavior when it goes wrong?

**Current State:**
- Agent reasoning is opaque
- Logs capture actions but not always why
- Reproducing failures is hard

**Research Directions:**
- Interactive reasoning exploration tools
- Counterfactual analysis ("what if this input was different?")
- Reasoning visualization
- Automated root cause analysis

**Why It Matters:** Debuggability is essential for improvement.

---

## VII. Scaling

### 17. Transparency Log Scale

**Question:** How do we scale transparency logs to billions of entries?

**Current State:**
- Certificate Transparency logs handle millions of entries
- But compute logs could be orders of magnitude larger
- Query latency matters for verification

**Research Directions:**
- Sharded transparency logs
- Hierarchical log architectures
- Static proof serving (Sunlight model)
- Selective logging strategies

**Why It Matters:** Log scale determines system scale.

### 18. Cross-Region Coordination

**Question:** How do we maintain consistency across geographically distributed fabs?

**Current State:**
- Latency between regions is significant
- Strong consistency is expensive
- Eventual consistency complicates verification

**Research Directions:**
- CRDTs for distributed state
- Regional verification with global anchoring
- Async verification protocols
- Latency-tolerant transaction design

**Why It Matters:** Global scale requires distributed architecture.

---

## Research Tracking

### Technologies to Watch

| Technology | Relevance | Status |
|------------|-----------|--------|
| **RISC Zero / SP1** | General-purpose zkVMs | Early but promising |
| **ML-DSA / ML-KEM** | Post-quantum signatures | NIST standardized |
| **Firecracker** | Lightweight VMs for isolation | Production ready |
| **Sigstore** | Keyless signing infrastructure | Production ready |
| **SCITT** | Supply chain transparency | Draft standard |
| **VAP** | AI decision provenance | Draft proposal |
| **Sunlight** | Static CT log serving | Production ready |

### Academic Venues to Monitor

- USENIX Security / OSDI
- ACM CCS / NDSS
- NeurIPS / ICML (AI safety tracks)
- SOSP / EuroSys
- IEEE S&P (Oakland)

### Industry Developments

- OpenAI/Anthropic agent frameworks
- Cloud provider confidential computing
- Blockchain L2 verification systems
- Open-source AI governance tools

---

## Contributing Research

When exploring these questions:

1. **Document findings** — Add to this agenda or create dedicated research notes
2. **Cite sources** — Link to papers, standards, implementations
3. **Consider practicality** — Beautiful theory with no path to implementation is less useful
4. **Share early** — Partial answers are valuable
5. **Update regularly** — Research moves fast

---

*This agenda is a living document. Last updated: 2025-01-15*

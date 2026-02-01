# Glossary of Terms

> *A shared vocabulary for verified autonomous production*

---

## A

### Aegis
The security and verification mesh that spans all Backbay components. Named after the mythological shield of Zeus, Aegis provides identity services, policy enforcement, logging, isolation, attestation, anomaly detection, and incident response.

### Agent
An autonomous worker that can reason, plan, and act independently. In Backbay, agents are bound by four constraints: role (what they can do), policy (what they're allowed to do), ledger (what they've done), and outcome (what they must deliver).

### Artifact
Any output produced by a fab or agent: code, binaries, renders, models, datasets, configurations. Artifacts are content-addressed, signed, and carry provenance metadata.

### Attestation
Cryptographic proof of environment state at the time of execution. Attestations prove that a specific binary ran in a specific environment with specific configurations. See also: Remote Attestation, TEE.

### Audit Trail
Immutable, ordered record of all actions taken by an agent or within a fab. Audit trails must be complete (no gaps), signed (attributed), and verifiable (third parties can check).

---

## B

### Beads
The work graph system used by Cyntra kernel. Beads represent tasks, their dependencies, and their states. Stored in `.beads/issues.jsonl`.

### Binary Transparency
A system where all software binaries are logged to an append-only, publicly-auditable transparency log. Anyone can verify that a binary matches expected provenance.

### Burn-Mint Equilibrium (BME)
Token economic model where payment tokens are burned after job completion, while new tokens are minted on a declining schedule. Creates price stability through supply responsiveness.

---

## C

### Capacity Market
Market for raw compute resources (GPU-hours, CPU cycles, storage). Buyers assume execution risk. Contrast with Outcome Market.

### Chain of Custody
Complete provenance record showing every party that handled an artifact from creation to current state.

### Circuit Breaker
Automatic mechanism that pauses agent interactions or reduces trust when risk metrics exceed thresholds.

### Collateral
Funds deposited as security for participation in the network. May be slashed for policy violations or failures.

### Constitutional AI (CAI)
Anthropic's approach where AI systems are trained to critique their own outputs against explicit constitutional principles, building values into the model rather than adding them as external filters.

### Content Addressing
Storage scheme where artifacts are referenced by their cryptographic hash rather than location. Ensures immutability and enables deduplication.

---

## D

### Decision Provenance
Record of how an AI system reached a decision, including input context, reasoning chain, tool invocations, and output effects.

### Delegation Context
Explicit record that an agent is acting on behalf of a user, including what's delegated, what constraints apply, and when it expires.

### Determinism
Property of a system where identical inputs always produce identical outputs. Essential for reproducibility and verification.

### Dispute Resolution
Process for handling disagreements between buyers and sellers, typically involving evidence review and arbitration.

---

## E

### Escrow
Smart contract holding payment until predefined conditions are met. Protects both buyers and sellers.

### Exchange
Marketplace for listings, leases, and venues. Where supply meets demand.

---

## F

### Fab
Short for "fabrication facility." A workcell where quality is systemic, not accidental. Fabs are portable, deterministic, inspectable, and rentable.

### Fulcio
Sigstore component that issues short-lived certificates bound to OIDC identity. Enables keyless signing.

---

## G

### Gate
Quality check that must pass before artifacts are accepted. Examples: tests passing, type checking clean, critic score above threshold.

### Governance
The system of rules, practices, and processes by which agents and fabs are directed and controlled.

---

## H

### Hermetic Build
Build that has no hidden inputs—all dependencies are explicit, no network access, no ambient state.

### Human-in-the-Loop (HITL)
Oversight model where humans approve high-risk operations before agents can execute them.

---

## I

### Inclusion Proof
Cryptographic proof that an entry exists in a transparency log at a specific state.

### Intent-Based Access Control (IBAC)
Authorization model where permissions depend on the purpose of an action, not just the action itself.

### Isolation
Separation of execution environments to prevent interference and contain failures.

---

## J

### Job
A unit of work assigned to a fab. Jobs have specifications, resource requirements, quality gates, and deadlines.

---

## K

### Kernel
The orchestration brain of Cyntra. Manages scheduling, dispatching, verification, and the work graph.

### Keyless Signing
Signing artifacts without long-lived keys by using ephemeral certificates bound to identity and logged to transparency services.

---

## L

### Lease
Rental agreement for compute capacity or agent services over a specified term.

### Ledger
Immutable record of transactions or actions. In Backbay, all agent actions are logged to a ledger.

### Listing
An offer to sell an asset or service on an exchange.

---

## M

### Merkle Tree
Data structure providing cryptographic proofs of inclusion and consistency for transparency logs.

### Multi-Agent System (MAS)
System where multiple agents coordinate to accomplish tasks. Introduces emergent risks not present in single-agent systems.

---

## N

### Node
A participant in the Backbay network. Types include Operators (run fabs), Fabs (execute jobs), Verifiers (attest results), and Relays (route traffic).

---

## O

### Operator
Entity that runs fabs and/or agents. Has identity, reputation, and stake in the network.

### Outcome Market
Market for verified deliverables. Sellers assume execution risk. Contrast with Capacity Market.

---

## P

### Policy
Rules governing what actions are permitted. Policies are evaluated at runtime against current context.

### Provenance
Origin and history of an artifact. Includes who created it, when, how, and from what inputs.

### Proof Bundle
Collection of cryptographic proofs attesting to the correctness and provenance of an artifact.

---

## Q

### Quality Gate
See Gate.

### Quarantine
Isolation of a job, agent, or fab that has exhibited problematic behavior pending investigation.

---

## R

### Realm
A world or economy where fabs and agents operate. Realms have treasuries, populations, and contracts.

### Receipt
Cryptographic proof of verified execution, including hashes, attestations, and gate outcomes.

### Rekor
Sigstore component providing a transparency log for signatures and attestations.

### Remote Attestation
Protocol where a system proves its state to a remote verifier using cryptographic evidence rooted in hardware.

### Reproducible Build
Build where compiling the same source twice produces bit-for-bit identical outputs.

### Reputation
Track record of an agent, fab, or operator across multiple dimensions (performance, reliability, trust).

### Role-Based Access Control (RBAC)
Traditional authorization model where permissions are granted based on roles. Insufficient for autonomous systems.

---

## S

### Sandbox
Isolated execution environment that constrains what code can do.

### SCITT
Supply Chain Integrity, Transparency, and Trust. IETF framework for software supply chain security.

### Sigstore
Open-source project providing keyless signing, transparency logs, and verification for software artifacts.

### Slashing
Penalty applied to staked collateral for policy violations or failures.

### SLSA
Supply-chain Levels for Software Artifacts. Framework defining levels of build security from L1 (provenance exists) to L4 (hermetic, reproducible, reviewed).

### Staking
Depositing collateral to participate in the network. Higher stakes can unlock higher trust tiers.

---

## T

### TEE
Trusted Execution Environment. Hardware-isolated execution region (Intel SGX, AMD SEV, ARM TrustZone) providing confidentiality and attestation.

### Transparency Log
Append-only, cryptographically-verifiable log where entries cannot be removed or modified.

### Trust Tier
Reputation level (Bronze, Silver, Gold) determining access to opportunities and required oversight.

---

## U

### Uptime
Percentage of time a node is available and functioning correctly.

---

## V

### VAP
Verifiable AI Provenance. Framework extending SCITT and RATS to cover AI decision trails.

### Vault
Component managing collateral, credits, and staking for an operator.

### Venue
Marketplace with configurable rules for listings, transactions, and dispute resolution.

### Verification
Process of proving that an artifact or execution meets claimed properties.

### Verifier
Node that attests to the correctness of artifacts and executions.

---

## W

### Workcell
Isolated execution environment, typically a git worktree with pinned dependencies and controlled tool access.

---

## Y

### Yield
Success rate of jobs in a fab. Yield = (successful runs / total runs).

---

## Z

### Zero Trust
Security architecture where no entity is trusted by default, and verification is required for every action.

### zk-SNARK
Zero-Knowledge Succinct Non-Interactive Argument of Knowledge. Cryptographic proof that computation was performed correctly without revealing inputs.

---

*This glossary will be updated as the platform evolves.*

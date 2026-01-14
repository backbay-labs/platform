# Aegis Net + Agentic Fabs: Verifiable Production as a Commodity Service

> **Draft v0.1 (project-based)**  
> **Repository:** `glia-fab` (Cyntra Kernel + Fab + Aegis)  
> **Date:** 2026-01-13  
> **Authors:** _TODO (names/affiliations)_  

## Abstract

As agentic tooling improves, the marginal cost of producing plausible digital artifacts (code, assets, tests, documentation) trends downward, while the cost of trusting those artifacts remains high. This creates a “lemons market” for AI-produced work: low verification density allows low-quality submissions to dominate. We present **Aegis Net + Agentic Fabs** as a unified architecture for **verifiable production** across digital (software, 3D assets, security artifacts) and extensible physical pipelines. The core design principle is to make verification cheap relative to production by standardizing **job manifests**, producing **proof bundles**, and attaching **verifier verdicts** that can be audited, replayed, and eventually attested in public transparency systems. We describe a reference implementation in the Cyntra project: a local-first development kernel that schedules work from a git-based task graph into isolated workcells, captures Patch+Proof artifacts (`manifest.json`, `proof.json`), and validates outputs via deterministic quality gates (e.g., pytest/mypy/ruff for code and deterministic Blender render+critic pipelines for 3D assets). We then outline Aegis Net’s trust substrate: workload identity, policy enforcement, tamper-evident ledgers, transparency logging, and optional on-chain commitments that support verifier markets, staking/slashing, and capacity financing. Finally, we propose evaluation benchmarks and metrics to test the hypothesis that value shifts from production labor/compute toward verification, integration, and trust.

## Keywords

Agentic systems; reproducible pipelines; supply chain security; attestations; transparency logs; decentralized marketplaces; quality gates; 3D asset verification.

---

## 1. Introduction

Token throughput is not a market; **trusted useful work** is. Bitcoin-style mining succeeds because verification is trivial (checking a hash). By contrast, “software mining” is only viable if the network can make **verification cheaper than producing lies**. This paper frames agentic production as a commodity service by introducing a structured **job → evidence → verifier verdict → receipt** pipeline.

We argue that agentic production becomes investable when:

1. Work products are **verifiable** with a known cost curve (cheap deterministic reruns; expensive audits reserved for disputes).
2. The system produces **portable evidence** (proof bundles, provenance, attestations) rather than opaque vendor claims.
3. Providers compete on **capacity + trust tier**, not identity or marketing.

The Cyntra repository demonstrates these ideas in practice for software and digital asset production and provides a concrete substrate to extend toward “agentic fabs” broadly.

### 1.1 Contributions

- **DTF Job model** (Digital/Transphysical Fabrication): a single abstraction for digital and physical production jobs with explicit evidence and acceptance criteria.
- **Proof bundle pattern**: standardized `manifest.json` + `proof.json` (and domain-specific artifacts) enabling replay and audit.
- **Verifier economics**: a market design that pays for passing outputs plus evidence quality; supports probabilistic verification and dispute escalation.
- **Trust substrate** (Aegis Net): workload identity + policy enforcement + tamper-evident ledgers + transparency logging, enabling portable run receipts.
- **Reference implementation**: Cyntra Kernel workcells + deterministic quality gates, including a 3D “fab” pipeline with canonical renders and multi-signal critics.

---

## 2. Background and Related Work

**Reproducible builds** show how to make verification comparable in cost to execution by pinning environments and ensuring identical rebuild outputs given the same inputs [1]. **Supply chain provenance** and **attestation frameworks** (e.g., SLSA provenance and in-toto attestations) define standard, machine-verifiable statements about build steps and artifacts [2,3]. **Transparency logs** such as Sigstore/Rekor provide append-only auditability for signing events [4]. **SBOM guidance** (e.g., NTIA minimum elements) establishes “ingredients lists” for software artifacts [5].

Decentralized compute markets (e.g., Golem, Akash, Render) demonstrate that capacity can be commoditized [6–8], but compute is not the same as **verified outcomes**. Aegis Net differentiates by selling **production receipts**: verifiable claims that a job was executed under specified constraints and met acceptance criteria.

We also draw on privacy-preserving rate-limit and anti-Sybil mechanisms (e.g., Privacy Pass) as a component for abuse resistance when claims are cheap to create [9].

---

## 3. System Overview: Cyntra as a Reference Implementation

Cyntra is a local-first orchestration kernel that schedules tasks from a git-based work graph (“Beads”) to isolated execution environments (“workcells”), routes tasks across multiple agent toolchains, verifies outputs with quality gates, and persists results as Patch+Proof artifacts.

### 3.1 Core loop

```
Beads (task graph) → Scheduler → Dispatcher → Workcell (isolated sandbox)
                 → Verifier (quality gates) → Archive (manifest+proof+artifacts)
```

**Artifacts (repo-grounded):**

- Work graph: `.beads/issues.jsonl` (tasks and routing hints).  
- Workcells: git worktrees in `.workcells/` (isolated execution sandboxes).  
- Manifests/proofs: `kernel/schemas/manifest.schema.json`, `kernel/schemas/proof.schema.json`.  
- Archives: `.cyntra/archives/*/{manifest.json,proof.json,...}`.

**Verification (repo-grounded):**

- Code gates: e.g., `pytest`, `mypy`, `ruff` (configured per manifest).  
- Asset gates: deterministic Blender rendering + critics + gate verdicts (`kernel/schemas/fab/*`).

### 3.2 Trust and security layer

The repository includes a security-first runtime and trust architecture:

- **Aegis EDR**: normalized ledger events + deterministic guard evaluation (e.g., forbidden paths, egress allowlists).  
- **Tamper-evident ledger**: SQLite-backed hash-chained event log (`crates/aegis-daemon/src/ledger.rs`).  
- **Kernel-level enforcement plan**: AppArmor/seccomp/nftables-proxy forcing for host-level containment (spec).  
- **MicroVM isolation**: NixOS modules for Firecracker-based ephemeral workcells (`aegis-nix/`).

---

## 4. DTF Jobs: One Abstraction for Digital + Physical Production

We define a **DTF Job** as a typed work order whose acceptance depends on verifiable evidence. DTF Jobs generalize Cyntra’s manifest/proof format to support both digital and physical production.

### 4.1 Job declaration

A job declaration includes:

- **Inputs:** source repository, prompts, CAD/BOM, datasets, templates, prior artifacts.
- **Policy:** allowed tools, network egress mode, forbidden paths, secret scopes.
- **Determinism envelope:** pinned tool versions, fixed seeds, reproducible build settings.
- **Required evidence:** artifacts, logs, attestations, test reports, render sets.
- **Acceptance criteria:** gate configs, thresholds, verifier quorum rules.
- **Dispute path:** audit escalation strategy if verification is expensive or contested.

In Cyntra, the job declaration corresponds to `TaskManifest` (`kernel/schemas/manifest.schema.json`).

### 4.2 Proof bundles

A **proof bundle** is the portable unit of work product + evidence:

1. `manifest.json` (inputs, constraints, acceptance criteria)  
2. `proof.json` (patch/outputs + verification results + metadata)  
3. Domain artifacts (e.g., SBOMs, render directories, critic reports, gate verdicts)

In Cyntra, `proof.json` conforms to `PatchProof` (`kernel/schemas/proof.schema.json`) and asset-specific outputs use `kernel/schemas/fab/*` (e.g., `critic-report.schema.json`, `gate-verdict.schema.json`, `asset-proof.schema.json`).

### 4.3 Verifier verdicts

Verification is performed by **verifiers**, which may be:

- deterministic reruns (rebuild/retest),
- specialized gates (3D critics, integration checks),
- probabilistic audits (sampling, replay of fuzz reproducers),
- human arbitration for edge cases.

The verifier’s output is a structured verdict referencing the proof bundle’s hashes, enabling third parties to validate the claim without trusting the producer.

---

## 5. Digital Fabs: Workcell Taxonomy

A **Digital Fab** is an agent-operated pipeline that produces a digital artifact plus a proof bundle. Work is decomposed into **workcells**: independently schedulable units with explicit verification.

### 5.1 Workcell types (conceptual)

1. **Build cell**: reproducible build outputs + environment definition.  
2. **Provenance cell**: SLSA provenance describing what built what from which inputs.  
3. **Attestation cell**: signed statements about steps performed (tests run, policies enforced).  
4. **Signing + transparency cell**: signature + transparency log inclusion proof.  
5. **SBOM cell**: SBOM generation and validation.  
6. **Test/CI cell**: test results, coverage, environment hash, rerun proofs.  
7. **Fuzzing/security regression cell**: crashers + minimal reproducers + replay proofs.  
8. **Model/dataset integrity cell**: signed hashes, provenance, evaluation reports.

### 5.2 Mapping to Cyntra today (repo-grounded)

Cyntra implements the workcell pattern across:

- **Code workcells:** git worktree isolation; `manifest.json` includes quality gates; `proof.json` captures results.
- **Fab workcells:** deterministic rendering harness + multi-signal critics; `fab` schemas capture run manifests, critic reports, and gate verdicts.
- **Security workcells (Aegis):** a ledger + policy enforcement layer that can treat security artifacts (detectors, mitigation packs) as verifiable goods.

---

## 6. Physical Fabs (Extension)

Physical fabrication jobs can be represented as DTF Jobs by treating the physical step as another verifiable stage with evidence:

- **Inputs:** CAD/BOM, firmware hashes, calibration data, vendor constraints.
- **Execution:** CNC/PCB assembly/3D printing, lab measurements, jig tests.
- **Evidence:** photos/video, measurement logs, device telemetry, signed test results.
- **Acceptance:** metrology thresholds, functional tests, safety checks.

The key property remains the same: **verification must be cheaper than dispute**, so the job must specify the evidence required to settle disputes probabilistically or deterministically.

---

## 7. Verification Economics and Market Design

### 7.1 Cheap checks, expensive audits

Not all verification can be deterministic or cheap. The system should explicitly support:

- deterministic gates for high-volume validation,
- sampling strategies (verify a subset) when reruns are expensive,
- dispute-triggered audits for contested outcomes,
- risk-based verification tiers.

Cyntra already encodes this idea through gate configurations and “speculate+vote” patterns for high-risk tasks (parallel attempts with a verifier selecting the best passing result).

### 7.2 Investable primitives (design space)

To make “agentic fabs” investable without requiring trust in identity:

1. **Capacity shares:** fund an operator’s compute/ops capacity; earn revenue per verified job.
2. **Staked quality tiers:** operators stake collateral to offer higher-trust service tiers; failures burn stake (slashing).
3. **Verifier-as-a-service:** verification nodes earn fees by rerunning jobs, auditing evidence, and arbitrating disputes.

This section discusses protocol and market-design primitives (not financial advice).

### 7.3 Payments for outcomes, not tokens

The monetization plan in this repository explicitly positions “verified run receipts” as the differentiator: the marketplace pays for outcomes that pass gates, with optional on-chain receipts for public provenance.

---

## 8. Aegis Net: Trust Substrate

We model trust as “evidence + corroboration,” not authority. Aegis Net is a layered architecture for attestation, verification, and audit of agentic executions, grounded in the repository’s Aegis specifications and implementations.

### 8.1 Integrity and transparency

At minimum:

- sign or hash all primary artifacts (`manifest`, `proof`, domain artifacts),
- store run history in an append-only, tamper-evident log,
- optionally include events in a public transparency system.

Repo grounding:

- `crates/aegis-daemon/src/ledger.rs` implements hash-chained event logging.
- `docs/specs/cyntra-aegis-trust-infrastructure.md` specifies a layered approach (offchain-first → public attestations → federation → privacy proofs).

### 8.2 Standardized provenance

Interoperability requires standard formats:

- in-toto attestations for arbitrary pipeline steps [3]
- SLSA provenance for build artifacts [2]
- transparency logs for signatures [4]

### 8.3 Abuse resistance

When claim creation is cheap, abuse resistance becomes a first-order design constraint. Aegis Net can incorporate rate-limited, privacy-preserving credentials (e.g., Privacy Pass) to throttle spam while preserving privacy [9].

---

## 9. Implementation Notes (What Exists in This Repo)

This paper is grounded in a working codebase and spec set:

- Cyntra Kernel architecture and Patch+Proof formats: `docs/architecture/cyntra_architecture_as_is.md`.
- Workcell execution across providers (local/sandbox/MCP): `docs/architecture/execution-everywhere.md`.
- Aegis trust infrastructure: `docs/specs/cyntra-aegis-trust-infrastructure.md`.
- Kernel-level enforcement plan and current enforcement layer: `docs/specs/cyntra-aegis-kernel-enforcement.md`, `docs/specs/cyntra-aegis-edr.md`.
- Deterministic 3D fab gates and artifact schemas: `docs/specs/fab_spec_summary.md`, `kernel/schemas/fab/*`.
- NixOS-based security workbench and microVM runtime: `aegis-nix/README.md`.

---

## 10. Evaluation Plan and Benchmarks

We state the “commoditization” claim as testable hypotheses:

- **H1:** The marginal cost of producing acceptable artifacts decreases with agentic tooling; value shifts toward verification, integration, and trust.
- **H2:** Scarce labor migrates to problem framing, policy setting, high-trust review/audit, liability-bearing roles, and physical constraints.

### 10.1 Metrics

- **Cost per passing artifact:** median/mean $ per accepted proof bundle.
- **Verification density:** verifier compute/time per unit of production.
- **Defect rate vs. QA tier:** post-acceptance failures by trust tier.
- **Dispute rate vs. evidence strength:** disputes per N jobs, stratified by required evidence.
- **Time-to-accept:** time from job registration to verified acceptance.
- **Sybil/spam resistance:** claim rejection rate under adversarial load.

### 10.2 Digital fab benchmarks (v1 suite)

_TODO: finalize 10–15 scenarios; see Appendix A for a starting list._

Examples:

- reproducible build verification (bit-for-bit rebuild),
- test rerun equivalence across environments,
- SBOM completeness and policy compliance,
- fuzz reproducer replay stability,
- deterministic render+critic gate stability for 3D assets,
- hybrid job: firmware build + asset export + integration gate.

---

## 11. Discussion and Limitations

- **Gate gaming:** adversarial producers may optimize to specific gates; mitigations include multi-signal critics, private holdout tests, and rotating gate configs.
- **Determinism vs. throughput:** CPU-only deterministic evaluation can be slower; the system should expose explicit “determinism tiers.”
- **Privacy vs. auditability:** public receipts must avoid leaking sensitive telemetry; commitments and selective disclosure are required.
- **Semantic drift in receipts:** execution success, gate pass/fail, and acceptance must have strict semantics to prevent misleading claims.

---

## 12. Conclusion

Aegis Net + Agentic Fabs reframes “mining” as **verifiable production**: pay for outcomes whose evidence supports cheap verification and reliable dispute resolution. By standardizing manifests, proof bundles, and verifier verdicts—and by providing a trust substrate that makes these claims portable—agentic digital production can become a commodity service analogous to compute marketplaces, but with trust as the scarce and investable resource.

---

## References

[1] Reproducible Builds — Definitions. https://reproducible-builds.org/docs/definition/  
[2] SLSA — Levels / provenance specifications. https://slsa.dev/  
[3] in-toto — Supply chain step attestations. https://in-toto.io/  
[4] Sigstore / Rekor — Signing and transparency logs. https://docs.sigstore.dev/  
[5] NTIA — Minimum Elements for an SBOM. https://www.ntia.gov/files/ntia/publications/sbom_minimum_elements_report.pdf  
[6] Golem Network — decentralized compute marketplace. https://golem.network/  
[7] Akash Network — decentralized cloud marketplace. https://akash.network/  
[8] Render Network — decentralized GPU rendering. https://rendernetwork.com/  
[9] RFC 9577 — Privacy Pass HTTP Authentication Scheme. https://datatracker.ietf.org/doc/rfc9577/

---

## Appendix A. Candidate Digital Fab Benchmark Suite (Draft)

Each benchmark defines: (i) job spec, (ii) required evidence, (iii) verifier checks, (iv) metrics.

1. **Reproducible build (small)**
   - Evidence: build recipe + pinned env digest + artifact hash
   - Verifier: rebuild bit-for-bit in the pinned environment
   - Metrics: reproducibility rate, verification/production cost ratio
2. **Reproducible build (with deps)**
   - Evidence: lockfile + dependency hashes + artifact hash
   - Verifier: rebuild; check dep integrity and provenance policy
   - Metrics: reproducibility rate under dependency updates, verification latency
3. **Test rerun equivalence**
   - Evidence: test report + environment hash + failure set
   - Verifier: rerun a subset (or all) tests; compare outcomes and logs
   - Metrics: flake rate, disagreement rate, rerun cost
4. **Type/lint conformance**
   - Evidence: patch + ruff/mypy outputs + config hashes
   - Verifier: rerun typecheck/lint in pinned env; check identical failure set
   - Metrics: time-to-fix, verifier compute, false accept/reject rate
5. **SBOM generation**
   - Evidence: SBOM + generator version + policy ruleset hash
   - Verifier: validate schema + minimum elements + policy constraints
   - Metrics: SBOM completeness, violation rate, verifier time
6. **Provenance attestation**
   - Evidence: in-toto DSSE statement(s) for build/test steps
   - Verifier: verify signatures, step ordering, and artifact hash bindings
   - Metrics: attestation coverage, signature/identity verification cost
7. **Fuzzing repro**
   - Evidence: crasher + minimal reproducer + run script + env digest
   - Verifier: replay reproducer deterministically; confirm crash signature
   - Metrics: repro determinism rate, triage latency, verifier cost
8. **Security regression**
   - Evidence: patch + exploit PoC (optional) + regression test + gate results
   - Verifier: confirm exploit no longer reproduces; confirm test fails on base commit
   - Metrics: fix validity rate, time-to-verify, dispute rate
9. **3D asset realism gate**
   - Evidence: canonical render set + critic report + gate verdict + run manifest
   - Verifier: rerun render+critics under pinned seeds; compare verdict stability
   - Metrics: stability across reruns, false accept rate via holdout scenes
10. **3D engine integration gate**
   - Evidence: exported GLB + contract-marker report + performance budget report
   - Verifier: import into engine template; validate markers, collisions, budgets
   - Metrics: import success rate, integration defects post-acceptance
11. **Hybrid job (software + simulation)**
   - Evidence: firmware/build artifacts + deterministic simulation trace + acceptance report
   - Verifier: rerun simulation; confirm trace hashes and acceptance criteria
   - Metrics: determinism rate, end-to-end latency, verifier amplification cost
12. **Dispute escalation drill**
   - Evidence: intentionally ambiguous submissions with partial evidence tiers
   - Verifier: trigger audit escalation; compare arbitration outcomes and costs
   - Metrics: audit cost, arbitration latency, fraud detection rate

---

## Appendix B. DTF Job + Proof Bundle Schema (Draft)

This appendix defines a compact, paper-friendly schema. For the canonical, machine-validated schemas used by the reference implementation, see:

- `kernel/schemas/manifest.schema.json` (TaskManifest)
- `kernel/schemas/proof.schema.json` (PatchProof)
- `kernel/schemas/fab/*` (Fab run manifests, critic reports, gate verdicts, asset proofs)

### B.1 DTF Job (manifest envelope)

**DTF Job** is an envelope over a domain-specific manifest. Minimal required fields:

- `job_id`: globally unique identifier
- `job_type`: e.g., `code.patch`, `code.build`, `fab.asset`, `fab.world`, `security.detector`, `physical.pcb_assembly`
- `inputs`: pointers + hashes (git commit, dataset hashes, CAD/BOM hashes)
- `policy`: allowed tools, egress mode, forbidden paths, secret scopes, max-diff limits
- `determinism`: tool versions, seeds, container/image hashes, reproducibility claims
- `evidence_requirements`: which artifacts must be produced (and by whom)
- `acceptance`: gate configs + thresholds + verifier quorum rules
- `dispute`: escalation path (audit scope, who can arbitrate, cost cap)

### B.2 Proof bundle (receipt payload)

**Proof bundle** is the unit exchanged in a marketplace and stored in archives. Minimal required fields:

- `job_id`, `run_id`, `workcell_id`: linkage
- `manifest_ref`: hash or pointer to the job manifest
- `outputs`: artifact pointers + hashes (patch, binaries, GLB, reports)
- `verification`: gate results, verdict, and the exact gate configs used
- `ledger_ref`: tamper-evident event log root (local or replicated)
- `provenance`: signatures/attestations over the above (tier-dependent)
- `cost`: duration, compute usage, tokens/cost (optional but useful for markets)

### B.3 Evidence tiers (suggested)

To make verification and pricing composable, define explicit trust tiers:

- **Tier 0 (Local Proof):** hashes + deterministic reruns possible; no public attestation.
- **Tier 1 (Signed Proof):** DSSE/in-toto statements + signer identity; optional transparency-log inclusion.
- **Tier 2 (Public Commitment):** batch commitment anchored to a public log/chain; selective disclosure for sensitive data.
- **Tier 3 (Quorum Verified):** multiple independent verifiers attest to reruns/audits; stake-backed slashing for fraud.

### B.4 Example (informal JSON)

```json
{
  "job_id": "job_2026-01-13T22:10:00Z_4f2c",
  "job_type": "fab.asset",
  "inputs": {
    "git": {"repo": "glia-fab", "commit": "abc..."},
    "prompt": {"sha256": "…"},
    "template_ref": {"sha256": "…"}
  },
  "policy": {
    "egress_mode": "deny_all",
    "forbidden_paths": [".cyntra/", ".beads/"],
    "allow_tools": ["blender", "python"]
  },
  "acceptance": {
    "gates": [{"id": "car_realism_v001", "threshold": 0.78}],
    "verifier_quorum": {"k": 1, "of": 1}
  }
}
```

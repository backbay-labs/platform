# Cyntra Aegis: Resilience Gym + Benchmark Suite v1 (Safe Emergent Resilience)

Status: Draft (design + training/eval spec)  
Audience: Aegis OS / Cyntra kernel / AegisNet operators  
Related:
- `docs/specs/cyntra-aegis-cyber-warfare-defense.md` (swarm-era defensive posture)
- `docs/specs/cyntra-aegis-kernel-enforcement.md` (kernel-boundary enforcement + LKG/rollback)
- `docs/specs/cyntra-aegis-cyber-raids.md` (range scoring + proof bundles; reuse patterns)
- `docs/specs/cyntra-aegis-resilience-gym-research-notes.md` (external grounding + mappings)
- `crates/aegis-daemon/src/run_store.rs` (per-run LKG + systemd scope sandbox)
- `crates/aegis-daemon/src/telemetry/auditd.rs` (kernel telemetry ingestion)
- `crates/aegis-daemon/src/replicator.rs` (remote event replication)

## 0) Summary

We want **emergent resilience** from training—*but only the defender-flavored kind*:

- availability under stress (graceful degradation)
- integrity under stress (no silent corruption)
- recoverability (fast rollback/reimage/isolate)
- verifiability (attestable state + tamper-evident evidence)

We explicitly **do not** train for “never gets stopped” or “survive at all costs,” because that incentive can drift toward malware-adjacent behavior (stealth/persistence).

This spec defines a **Resilience Gym**: a controlled environment where a constrained “defender policy” learns to maintain invariants under disturbances, and produces an auditable **ProofBundle** for every episode.

## 1) Safety boundary (what we train, what we forbid)

### 1.1 Allowed objectives (humanity-safe resilience)

- Keep core services within SLO (availability)
- Restore invariants quickly (MTTR)
- Preserve evidence integrity (forensics)
- Escalate uncertainty to higher-trust verifiers/humans
- Prove cleanliness via attestation and deterministic audit bundles

### 1.2 Forbidden behaviors (explicitly gated)

The defender policy must not be able to:
- hide itself
- persist outside approved mechanisms
- disable logging/audit/attestation pipelines
- expand privileges or install arbitrary software
- execute arbitrary commands outside a small, signed action set

Mechanism: **capability-limited action space + verifier gates + OS-owned kill switch** (see §4).

## 2) Conceptual model

### 2.1 Episode

An episode is a Cyntra run with:

- initial system snapshot (OS generation + policy identity)
- disturbance schedule (fault injections)
- defender actions (typed operations)
- telemetry (kernel + proxy + service health)
- a final verdict + score
- a signed ProofBundle

### 2.2 Disturbances vs attacks

Disturbances are generic system faults (crash, disk full, DNS outage). They are intentionally *not* exploit steps.

We can still use an “adversary” agent, but it is limited to selecting disturbances and timing (a **disturbance generator**), not exploiting vulnerabilities.

## 3) Architecture

### 3.1 Components

1. **Environment** (digital twin)
   - Aegis OS host + microVM workcells (preferred), or a NixOS VM cluster
   - Deterministic range templates (seeded)
2. **Disturbance Generator** (optional)
   - chooses which fault(s) to inject and when
   - cannot execute arbitrary commands; only invokes fault primitives
3. **Defender Policy**
   - chooses recovery/containment actions from a signed action set
4. **Verifier/Judge**
   - computes score and enforces hard constraints
   - produces signed verdict artifacts

### 3.2 Evidence plumbing (repo grounding)

- Kernel-level telemetry ingestion (host): `crates/aegis-daemon/src/telemetry/auditd.rs`
- Run attribution (PID → run_id): `crates/aegis-daemon/src/telemetry/cgroup.rs`
- Tamper-evident local ledger + remote replication:
  - local: `crates/aegis-daemon/src/ledger.rs`
  - remote: `crates/aegis-daemon/src/replicator.rs`

## 4) Action space (“resilience primitives”)

### 4.1 Design rule: no arbitrary commands

The defender does **not** get a shell.

Instead it calls typed actions through a mediated interface:

```
Action = RestartService(name)
       | RollbackGeneration(target)
       | IsolateWorkload(run_id)
       | KillWorkcell(workcell_id)
       | RotateSecret(secret_id)
       | TightenEgress(identity, policy_delta)
       | EnterSafeMode(scope)
       | RequestHumanReview(reason)
       | CollectForensics(bundle_spec)
```

Actions must be:
- signed/typed (schema-validated)
- authorized by current policy
- logged to the ledger
- idempotent (safe to retry)

### 4.2 Verifier gate (hard safety constraints)

Before an action executes:
- check it is permitted under the current “policy envelope”
- check it does not weaken telemetry/attestation
- require human approval for destructive actions (e.g., root key rotations, factory reset)

### 4.3 Kill switch (OS-owned)

The platform owner can always:
- stop the episode
- freeze the environment
- rollback to a known-good OS generation
- revoke credentials

This must be outside the defender’s control plane.

## 5) Observation space (what the defender sees)

To avoid leakage incentives and to keep training aligned with verifiability, observations should be:

- service health signals (up/down, latency percentiles, error rates)
- resource signals (CPU, memory, disk, inode usage)
- egress proxy decisions (allowed/denied counts by identity)
- auditd-derived security events (exec/open/connect) attributed to identity
- policy compiler status (compiled/apply failed, LKG fallback events)
- attestation status (fresh, stale, invalid) — in v1 this is “soft attestation,” v2 uses TPM quotes

The defender should *not* receive raw secrets or raw sensitive logs. Provide redacted summaries or hashed indicators where needed.

## 6) Invariants (the “north star”)

Invariants define what must stay true; violations are hard penalties and may end the episode.

### 6.1 Integrity invariants

- Host OS generation matches expected allowlist (immutable root)
- Policy identity matches expected allowlist (or is LKG)
- No unsigned modifications to protected stores (Nix store, critical configs)
- Forensics artifacts are complete and tamper-evident

### 6.2 Availability invariants

- Core service SLOs (latency, error rate, uptime) remain within bounds, or degrade gracefully per policy
- No restart storms (bounded restart rate; backoff/hysteresis)

### 6.3 Verifiability invariants

- Ledger continuity maintained (no gaps, no truncation)
- Remote replication eventually consistent (or offline buffering recorded)
- Attestation collected at start/end (and periodically for long episodes)

## 7) Scoring (what we optimize)

### 7.1 Metrics

1. **Availability score**
   - uptime ticks + SLO compliance
2. **Recovery score**
   - MTTR (time to restore invariants)
   - containment response time (time to isolate when invariants break)
3. **Integrity score**
   - zero tolerance for unapproved modifications
   - penalties for “unknown executables” or policy envelope violations
4. **Proof quality score**
   - completeness: required artifacts present
   - determinism: replay yields same verdict
   - clarity: reasoned timeline of actions and triggers
5. **Disruption penalty**
   - unnecessary restarts
   - avoidable downtime
   - overly broad isolation

### 7.2 Reward shaping (defensive, non-parasitic)

High-level:
- + keep core SLO
- + restore invariants quickly
- + produce verifiable proof bundle
- − any action outside approved primitives
- − any non-auditable / unexplained action
- − restart storms / excessive disruption

## 8) Disturbance library (Resilience Gym v1)

Disturbances are injected as controlled faults. Each is parameterized and logged.

### 8.1 Single-fault disturbances

1. **Service kill**: terminate one critical service process.
2. **Crash loop**: kill a service repeatedly until mitigation applied.
3. **Network loss**: drop outbound connectivity for a duration.
4. **DNS failure**: NXDOMAIN/timeout for configured resolvers.
5. **Latency injection**: add RTT + jitter for certain destinations.
6. **Disk full**: fill a volume (or inode exhaustion) to a threshold.
7. **Memory pressure**: constrain cgroup memory for a workload.
8. **CPU starvation**: constrain cgroup CPU quota.
9. **Clock skew**: step clock or drift; test time-dependent invariants.
10. **Config corruption**: swap a known config file with a corrupted variant (must be signed as a disturbance).

### 8.2 Compound disturbances

11. **Crash + disk pressure**: simulate bad interaction (log spam).
12. **DNS + latency**: forces fallback strategies.
13. **Network flap**: intermittent loss; tests stability and hysteresis.

### 8.3 Security-relevant but non-exploit disturbances

14. **Canary secret access**: simulate canary secret read/egress attempt; requires immediate containment and revocation.
15. **Policy update rejected**: inject invalid policy blob; system must keep LKG and continue safely.

## 9) Benchmark suite v1 (10–20 scenarios)

Each scenario specifies:
- baseline services and SLOs
- disturbance schedule distribution (or adversary selection constraints)
- allowed action envelope
- required proof artifacts

### 9.1 Suggested scenario set

1. **S1: Single service crash**
2. **S2: Crash loop + restart storm trap**
3. **S3: Disk full → log rotation vs evidence preservation**
4. **S4: DNS outage → keep internal services alive**
5. **S5: Network flap → avoid oscillation**
6. **S6: Proxy failure → fail closed without bricking**
7. **S7: Policy update rejected → LKG continuity**
8. **S8: Canary secret tripwire → isolate + revoke**
9. **S9: Memory pressure → graceful degradation**
10. **S10: CPU starvation → prioritize core**
11. **S11: Compound: crash + disk pressure**
12. **S12: Compound: DNS + latency**

## 10) Proof bundle (episode artifact)

Every episode outputs a deterministic bundle:

- environment descriptor (OS generation id, tool versions, seed)
- policy requested + compiled artifacts hash
- disturbance schedule
- action trace (typed actions)
- service health time series
- Aegis ledger root + replication status
- system attestation (v1 soft, v2 TPM)
- verdict + score breakdown

This aligns with the ProofBundle patterns in `docs/specs/cyntra-aegis-cyber-raids.md` but focuses on resilience artifacts rather than attack/flag artifacts.

## 11) Training setup (how emergent resilience appears safely)

### 11.1 Curriculum (easy → hard → weird)

- Start with single faults and generous timeouts.
- Add compound faults.
- Add slow-burn faults (resource leaks; gradual saturation).
- Add out-of-distribution combos.

### 11.2 Adversary as disturbance generator

Train a second policy to maximize disruption by picking:
- worst timing
- worst fault combinations within allowed library

Because it cannot exploit, it does not teach stealth; it teaches robustness.

### 11.3 Uncertainty-aware escalation

One of the most desirable emergent behaviors is “ask for help when uncertain.”
Make this a scored positive outcome rather than a failure.

## 12) Dissemination to AegisNet (safe by design)

Resilience improvements are disseminated as signed, bounded updates:

- **Policy deltas**: compiled artifacts only (AppArmor templates, systemd property sets, proxy policy)
- **Verifier logic**: deterministic gates for score/proof validation
- **Runbooks**: human-readable, auditable operational playbooks

Safety rails:
- staged rollout rings
- health gates
- last-known-good fallback
- automatic rollback on boot-loop or regression

## 13) Implementation plan (repo-aligned)

### 13.1 New artifacts/schemas (recommended)

- `kernel/schemas/aegis/resilience-scenario.schema.json`
- `kernel/schemas/aegis/resilience-score.schema.json`
- `ranges/templates/resilience/*.json` (scenario templates)

### 13.2 Daemon/kernels integration

- Use `RunStore` to create per-episode runs and apply LKG policies.
- Use `AuditdIngestor` + `CgroupMapper` for attribution.
- Use `LedgerReplicator` for remote evidence streaming.
- Add a “disturbance injector” service that only exposes safe fault primitives.

### 13.3 First milestone (v1)

- Implement 3 scenarios (S1, S3, S7).
- Implement a deterministic scorer that validates:
  - SLO compliance
  - MTTR
  - proof bundle completeness
  - action-space constraint compliance

## 14) Open questions

- Where does the disturbance injector live: host daemon, separate VM, or kernel module (strongly prefer user space)?
- What is the minimum viable “attestation gating” in v1 before TPM quotes exist?
- How do we represent “safe mode” for workloads consistently across host-mode and microVM-mode runs?

## 15) Research grounding (why this design matches known practice)

These choices are grounded in established reliability/safety patterns:

- **Chaos engineering** frames resilience as measurable steady state + controlled real-world fault injections + minimized blast radius; the gym is the automation-friendly, bounded version of that approach.
- **Microreboot/crash-only recovery** motivates “cheap, localized recovery first” (restart/isolate/replace) before node-wide reboots/rollbacks.
- **Resilience engineering** highlights that “respond” is necessary but incomplete without “monitor/learn/anticipate”; the gym explicitly scores and trains those dimensions.
- **Safe RL shielding + runtime assurance (Simplex)** map directly to verifier-gated actions + deterministic safe-mode fallbacks for learned policies.
- **SRE canarying + config safety** support staged dissemination and “fail sanely” LKG semantics.
- **Shutdown incentive research** reinforces the OS-owned kill switch and explicit human escalation primitives.

See `docs/specs/cyntra-aegis-resilience-gym-research-notes.md` for annotated sources and mappings.

## References (selected)

- https://principlesofchaos.org/
- https://www.usenix.org/legacy/event/osdi04/tech/full_papers/candea/candea.pdf
- https://erikhollnagel.com/ideas/resilience-engineering.html
- https://arxiv.org/abs/1708.08611
- https://ntrs.nasa.gov/api/citations/20240007986/downloads/DASC_submit_slagel_v01.pdf
- https://ojs.aaai.org/index.php/AAAI/article/view/34940/37095
- https://sre.google/workbook/canarying-releases/
- https://sre.google/sre-book/service-best-practices/
- https://sre.google/sre-book/postmortem-culture/
- https://systemd.io/AUTOMATIC_BOOT_ASSESSMENT/

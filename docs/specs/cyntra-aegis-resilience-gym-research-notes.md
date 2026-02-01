# Resilience Gym: Research Notes (Grounding + Mapping to Aegis OS)

Status: Notes (supporting doc for a spec)  
Audience: Aegis OS / Cyntra kernel / AegisNet operators  
Related:
- `docs/specs/cyntra-aegis-resilience-gym.md` (primary spec)
- `docs/specs/cyntra-aegis-kernel-enforcement.md` (LKG + rollback + enforcement boundary)
- `docs/specs/cyntra-aegis-cyber-warfare-defense.md` (swarm-era defensive posture)

## 0) Why these notes exist

The Resilience Gym design is intentionally “boring SRE + safety engineering,” not novel. These notes capture the external ideas we’re borrowing and how they map into Aegis OS, with an emphasis on:

- **Availability + integrity + recoverability + verifiability** (defender resilience)
- avoiding incentives for **stealth/persistence** (“never gets stopped” drift)
- preventing “one bad update bricks the fleet” failure modes

## 1) Chaos engineering → disturbance design + blast-radius control

Chaos engineering frames resilience as experiments on real failure modes with measurable “steady state,” continuous automation, and minimized blast radius.

Map to Aegis:
- **Steady state hypothesis** → §6 invariants + §7 scoring (SLOs, integrity, proof completeness)
- **Fault injection library** → §8 disturbances (service crash, DNS failure, disk full, etc.)
- **Minimize blast radius** → gym runs inside microVM clusters / range templates, never on production nodes
- **Automate experiments** → Cyntra run pipeline + deterministic scorer + signed ProofBundle

Primary source: Principles of Chaos Engineering (steady state, hypothesis testing, blast radius).

## 2) Microreboots / crash-only → “cheap, localized recovery” as a first reflex

Candea et al. argue reboot-style recovery works often, but full reboots are expensive; “microreboots” recover smaller components faster when state is cleanly separated from process recovery.

Map to Aegis:
- **Prefer cheap recovery first** → `RestartService`, `KillWorkcell` before node-wide reboot/rollback
- **State separation** → microVM workcells keep state out of the guest; host state is immutable/LKG
- **Retry masking** → service-level retries + proxy-level handling can hide transient recovery
- **Design feedback** → gym scoring rewards “fast MTTR with minimal blast radius”

Primary source: “Microreboot — A Technique for Cheap Recovery” (OSDI 2004).

## 3) Resilience engineering (Hollnagel) → score “respond/monitor/learn/anticipate”

Hollnagel’s framing makes “resilience” multi-dimensional: responding is necessary but insufficient without monitoring, learning, and anticipating.

Map to Aegis:
- **Respond** → containment ladder actions (restart/isolate/rollback)
- **Monitor** → observation space (health metrics + audit/proxy signals)
- **Learn** → ProofBundle + postmortem artifacts feed back into policy/verifier improvements
- **Anticipate** → “slow-burn” scenarios (resource leak, saturation) and proactive safe-mode entry

Primary source: Hollnagel’s “Resilience Engineering” essay (respond/monitor/learn/anticipate).

## 4) Safe RL “shielding” → verifier-gated action sets (capability-limited agents)

Shielding in safe RL synthesizes a runtime “shield” that either restricts available actions to safe ones or corrects unsafe actions, preserving learning while enforcing temporal logic properties.

Map to Aegis:
- **Verifier gate** (§4.2) is the shield:
  - mode A: return a **set of allowed actions** given state (the policy chooses among them)
  - mode B: **correct/override** unsafe actions into the nearest safe action (or noop)
- **Temporal logic properties** map to invariants (no egress unless allowed, ledger continuity, etc.)
- **Convergence vs safety** maps to training stability: keep the action interface small, typed, idempotent

Primary source: “Safe Reinforcement Learning via Shielding” (Alshiekh et al., arXiv:1708.08611).

## 5) Runtime assurance / Simplex → learned controller + trusted fallback controller

Runtime Assurance (RTA) architectures (e.g., Simplex) pair:
- an **advanced/untrusted** controller (potentially ML)
- a **reversionary/trusted** controller + monitor that takes over when safety properties are threatened

Map to Aegis:
- **Defender policy** can be learned/untrusted (within a constrained action space)
- **Safe-mode controller** is deterministic and always available:
  - enforce deny-by-default egress
  - revert to LKG policy
  - isolate the run/workcell
  - request human review
- **Monitor** is the verifier/judge and invariant checks; it decides when to force safe mode

Primary source: “A Verification Framework for Runtime Assurance of Autonomous UAS” (NASA, 2024) and Simplex literature.

## 6) Shutdown incentives / off-switch games → OS-owned kill switch and non-entrenchment

Off-switch game variants show shutdown incentives can fail under partial observability and asymmetric information. For Aegis, we want the opposite of “entrenchment”:

Map to Aegis:
- **OS-owned kill switch** is non-negotiable (out of band from the agent control plane)
- **Human review** exists as a first-class action (`RequestHumanReview`) and a scored-positive outcome
- **No stealth incentives**: policies are auditable; disabling controls is attributable admin action

Primary source: “The Partially Observable Off-Switch Game” (Garber et al., AAAI 2025).

## 7) SRE release safety + postmortems → safe dissemination and learning loop

Google SRE highlights two ideas that matter directly for “don’t brick the fleet” and “learn fast”:

- **Canarying releases**: partial, time-limited rollout with evaluation before proceeding.
- **Fail sanely**: validate configuration; if implausible, keep last-known-good state and alert.
- **Postmortem culture**: systematic learning from failures; templates and automation for trend analysis.

Map to Aegis:
- **Proof dissemination** (§12) uses canary rings + health gates + LKG fallback.
- **Policy compilation** keeps LKG active and records “policy rejected” events.
- **ProofBundle** is the structured postmortem substrate (timeline + evidence + verdict).

Primary sources:
- Google SRE Workbook “Canarying Releases”
- Google SRE Book “A Collection of Best Practices for Production Services” (“Fail Sanely”)
- Google SRE Book “Postmortem Culture: Learning from Failure”

## 8) Boot-loop-safe rollback → automatic boot assessment

To prevent fleet-killer updates (including “just config” updates), systemd documents a concrete mechanism:
- boot counting
- mark boot “good” only after reaching success targets and health checks
- automatic fallback to older boot entries on repeated boot failure

Map to Aegis:
- Aegis OS uses NixOS generations + “boot good” signals from `aegis-daemon` health + uptime thresholds.

Primary source: `systemd.io/AUTOMATIC_BOOT_ASSESSMENT/`.

## 9) Human incident training complement → incident RPGs

Not all resilience is automated. Incident role-play frameworks (e.g., “Wheel of Misfortune”) are useful to train:
- comms, escalation, and decision-making under stress
- shared mental models of incident protocol

Map to Aegis:
- keep `RequestHumanReview` as a primitive
- generate “episode review packets” from ProofBundles for tabletop drills

Primary source: `github.com/dastergon/wheel-of-misfortune`.

## References (primary)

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
- https://github.com/dastergon/wheel-of-misfortune


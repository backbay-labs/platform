# Cyntra Aegis Cyber Raids and Artifact Arenas Spec

**Version:** 0.2.0-draft  
**Status:** Proposal  
**Date:** 2026-01-12

## Executive Summary

This spec defines a red-team simulation and CTF tournament platform that turns security work into verifiable, tradeable goods inside Aegis Net and the realm economy. It builds directly on existing Aegis range schemas, drill scoring gates, RunReceipt + ProofBundle flows, and realm ward objects. Three modes drive the system:

- **Range Raids**: Single-player attack range, scored from ground-truth telemetry.
- **Attack/Defend CTF**: Two-team simultaneous play with rotating flags and uptime scoring.
- **Artifact Arenas**: Ghidra workbench challenges that mint detectors, mitigations, and verification gates.

Outputs flow into Aegis Net as proof-backed packs, unlock realm trust tiers, and create a security economy loop.

---

## 1. Goals and Non-goals

### Goals
- Provide deterministic, verifiable scoring for security competitions.
- Turn tournament outputs into proof-backed market goods.
- Integrate with Aegis trust infrastructure (RunReceipt, ProofBundle, verifier quorum).
- Anchor tournaments into realm space via portals, obelisks, and venue trust tiers.
- Preserve local-first artifacts and reproducibility in `.cyntra/runs/`.

### Non-goals (v0)
- Full on-chain tournament settlement.
- Real-world network egress or live target systems.
- ML-based scoring in the hot path.

---

## 2. Current State (Repo Anchors)

These assets already exist and should be reused:

- **Aegis Trust + ProofBundle**: RunReceipt v2 and proof bundle commitments in `docs/specs/cyntra-aegis-trust-infrastructure.md`.
- **Aegis EDR**: ledger events, shield alerts, and policy enforcement in `docs/specs/cyntra-aegis-edr.md` and `kernel/src/cyntra/ledger/events.py`.
- **Range Schema**: `kernel/schemas/aegis/range-template.schema.json`.
- **Drill Schema + Scoring Gate**: `kernel/schemas/aegis/drill-spec.schema.json`, `kernel/schemas/aegis/drill-score.schema.json`, and `kernel/src/cyntra/gates/drill_score.py`.
- **Drill Manifests**: `create_drill_manifest` + default `drill-score` gate in `kernel/src/cyntra/manifests/schema.py`.
- **Realm Wards**: `range_portal` and `proof_obelisk` in `kernel/schemas/realm/ward-object.schema.json`.
- **Marketplace API**: `docs/specs/openapi/aegis-marketplace.yaml`.

Gaps:
- AttackRangeProvider implemented (process/container runtime) in `kernel/src/cyntra/core/providers/range/provider.py`.
- WorkbenchProvider implemented (headless/gui) in `kernel/src/cyntra/core/providers/workbench/provider.py`.
- Range Raids sentinel added for continuous scheduling in `kernel/src/cyntra/core/sentinel/range_raids.py`.
- DefensePack/DetectorPack JSON artifacts generated under `.cyntra/runs/` (see `kernel/src/cyntra/trust/primitives/defense_pack.py`).
- Tournament/season/match schemas remain TODO.
- No realm UI flow tied to scoring + proof bundles.

---

## 3. Design Options (Brainstorm)

### Option A: New Tournament Domain (standalone)
Introduce a new tournament service with its own manifests and runtime, loosely linked to RunReceipts.

**Pros**: Clean separation, purpose-built data model.  
**Cons**: Duplicates existing manifest + gate plumbing.

### Option B: ToolchainManifest Extension (minimal)
Reuse `ToolchainManifest` + `create_drill_manifest`, add range/workbench metadata and specialized providers.

**Pros**: Minimal new plumbing, aligns with gate system.  
**Cons**: Metadata overload, requires conventions.

### Option C: Hybrid Envelope (recommended)
Define `RangeMatchManifest` and `WorkbenchChallengeManifest` as wrappers that embed a `ToolchainManifest` plus arena-specific fields and receipts.

**Pros**: Clear schema while reusing existing execution/gate pipeline.  
**Cons**: Slightly more schema surface area.

### Critique Questions
- How do we keep scoring deterministic without exposing sensitive telemetry?
- Can verifier quorum reuse the existing marketplace task flow?
- Where do we store arena-specific artifacts without forking ProofBundle?

---

## 4. Final Design (Synthesis)

Use **Hybrid Envelope** manifests that wrap `ToolchainManifest`, reuse the Aegis range/drill schemas, and extend ProofBundle with arena-specific artifacts. Scoring is performed by existing gates (`drill-score` for ranges) and a new `workbench-score` gate for artifact arenas. Match receipts are built from RunReceipts plus Scorecards and are attested by verifier quorum.

---

## 5. System Overview

### Three Competition Pillars

#### 5.1 Range Raids (Single-Player)
- Attack Range template spins up a deterministic environment.  
- Aegis shields emit `shield_alert` events.  
- `drill-score` computes TTD, TTC, coverage, FPR, policy violations.  
- Scorecard and ProofBundle are minted.

#### 5.2 Attack/Defend CTF (Multiplayer)
The flagship competitive mode, closest to real-world CTF (DEF CON / collegiate style).

**Core Premise:**
- Two teams (5v5 or 7v7) each receive an **identical mini-network** of vulnerable services.
- Teams must simultaneously **attack the opponent** and **defend their own services**.
- Scoring combines **flag captures** (offense) and **service uptime** (defense).

**Match Parameters:**
- Duration: 25–45 minutes
- Score ticks: every 30 seconds for uptime
- Flag rotation: every 2–5 minutes (prevents "one exploit wins forever")

**Win Condition:** Highest total score at match end.

**Flag Types:**
1. **Service Flags (rotating)** — Each service generates a new flag token periodically. Capturing and submitting scores points once per rotation.
2. **Crown Jewel Flags (fixed, high value)** — Deeper flags behind multi-step access. High-stakes, match-defining.
3. **Defense Flags (optional)** — Earned by successful incident response actions.

**Battlefield Layout:**
Each team's environment is a small corporate network with realistic segmentation:
- **Perimeter/DMZ**: public-facing services (web, API, VPN gateway)
- **Internal**: business apps, file servers, CI runner, message bus
- **Identity/Core**: directory/auth, secrets store, crown jewel vault

#### 5.3 Artifact Arenas (RE/CTF)
- Ghidra workbench sessions on controlled artifacts.  
- Submissions include flags, writeups, and detector outputs.  
- `workbench-score` evaluates solve time + detector quality.  
- DefensePack is minted and cross-applied to future Range Raids.

### Output Goods
- **Detector Packs** (Sigma/YARA/Snort).  
- **Verifier Gates** (rule bundles + scoring harness).  
- **Scenario Packs** (range templates + drill specs).  
- **Hardening Kits** (config diffs, patch sets).  
- **SOC-as-a-Service** (lease offers, tied to verified performance).

---

## 6. Providers and Execution Surfaces

### 6.1 AttackRangeProvider
- Creates and tears down deterministic range instances.
- Emits ground truth events into ledger.
- Attaches `ground_truth.json` and `detections.json` to run artifacts.
- Enforces policy envelope (deny egress, secret scoping).
- Optional Splunk HEC export for SIEM interoperability (non-mandatory).

### 6.2 WorkbenchProvider
- Spins up controlled Ghidra workbench sessions.
- Supports artifact bundles and timeboxed sessions.
- Collects output artifacts for scoring and proof bundling.

### 6.3 MatchOrchestrator (Attack/Defend)
Coordinates two-team simultaneous play:
- Spawns two identical range instances (one per team).
- Manages match clock, flag rotation schedule, score ticks.
- Aggregates events from both ranges into unified match ledger.
- Produces `MatchReceipt` with per-team scorecards.

### 6.4 SLA Harness
Enforces service uptime requirements and prevents "just disable the service" defense:

**Health Check System:**
```yaml
services:
  - service_id: "web_portal"
    health_check:
      endpoint: "http://localhost:8080/health"
      method: "GET"
      expected_status: 200
      expected_body_contains: "ok"  # optional
      timeout_ms: 5000
    uptime_points_per_tick: 10
    flag:
      type: "rotating"
      rotation_seconds: 180
      location: "/var/lib/service/flag.txt"
```

**Uptime Scoring:**
- Health check runs every `tick_interval_seconds` (default: 30s).
- Service alive = `uptime_points_per_tick` added to team score.
- Service down = 0 points + visible "outage" event.

**Anti-Abuse Rules:**
- Over-blocking (breaking legit behavior) = uptime loss.
- Disabling the service entirely = uptime loss.
- The tension between hardening and uptime is the core gameplay loop.

### 6.5 Change Budget System
Prevents infinite modification spam:

```yaml
change_budget:
  major_deploys: 3          # Full code/config deploys allowed
  deploy_cooldown_seconds: 120  # Cooldown between major deploys
  minor_changes: unlimited  # Config tweaks, rule updates
```

**Major Deploy:** Full rebuild/redeploy of a service.  
**Minor Change:** Config file edit, firewall rule, credential rotation.

This forces teams to think strategically about when to patch.

---

## 7. Scoring and Verification

### 7.1 Range Score (existing gate)
Uses `drill-score` gate with metrics from `kernel/src/cyntra/gates/drill_score.py`:
- Coverage
- False positive rate
- TTD seconds
- TTC seconds (optional)
- Policy violations

### 7.2 Artifact Score (workbench-score gate)
`workbench-score` computes:
- Solve time (lower is better)
- Flag validity
- Detector quality (coverage vs baseline samples)
- Writeup quality (optional, manual review)

### 7.3 Match Score (Attack/Defend)
`match-score` gate combines three scoring dimensions:

**Scoring Model:**
```yaml
scoring:
  uptime_weight: 0.40      # Service availability
  flag_capture_weight: 0.40  # Offensive success
  defense_weight: 0.20     # IR actions
```

**1. Uptime Score (the "economy"):**
- Points per tick for each service alive.
- Self-inflicted outages heavily penalized.

**2. Flag Score (the "combat"):**
- Rotating service flags: points per capture per rotation.
- Crown jewel flags: large point spikes.

**3. Defense Score (the "heroics"):**
- **Confirmed eviction:** Attacker access removed (+50 pts).
- **First detection:** First alert on new intrusion (+25 pts).
- **Successful recovery:** Service restored under attack (+25 pts).

**Penalties:**
- Breaking your own service: heavy uptime loss.
- Out-of-scope actions: match penalties / forfeit.

### 7.4 Incident Response Actions
Defense gameplay mechanics that generate defense score:

| Action | Constraint | Effect |
|--------|-----------|--------|
| **Quarantine host** | Short duration (30-60s) | Cuts off bleeding, costs uptime ticks |
| **Rotate credentials** | Must have cred rotation configured | Kicks attackers relying on stolen creds |
| **Reimage/rollback** | Uses major deploy slot, takes time | Resets host to clean state |
| **Deploy detection rule** | Unlimited | Generates alerts (and points) for catching attacker behavior |

### 7.5 Verifier Quorum
Use Aegis verifier flow from `docs/specs/cyntra-aegis-trust-infrastructure.md`:
1. Kernel writes RunReceipt + ProofBundle.
2. Verifiers claim tasks via marketplace task flow.
3. Quorum attests Scorecard + MatchReceipt.

---

## 8. Proof Bundles and Market Goods

### ProofBundle (extension)
Extend the standard ProofBundle with arena-specific artifacts:

- `range_template.json`
- `drill_spec.json`
- `ground_truth.json` (range)
- `detections.json` (range)
- `workbench_artifacts/` (binary samples, decompilation notes)
- `scorecard.json`

### DefensePack (new artifact)
Bundle of detectors, mitigations, and gate configs:

```
DefensePack:
  pack_id: string
  version: "1.0.0"
  pack_type: detector | verifier_gate | hardening_kit | scenario_pack
  artifacts:
    - kind: sigma | yara | snort | config_diff | gate_yaml
      path: string
  proof_refs:
    - receipt_hash: string
      scorecard_hash: string
  license: string
```

---

## 9. Realm Integration

### Ward Objects
Reuse realm wards defined in `kernel/schemas/realm/ward-object.schema.json`:

- `range_portal`: points to `range_template_ref` + `drill_spec_ref`.
- `proof_obelisk`: points to `receipt_ref` + `bundle_ref`.

### Venue Trust Tiers
Bronze/Silver/Gold/Black tiers map to required policy envelopes and verifier quorum sizes. Higher tiers unlock premium raids and marketplace visibility.

---

## 10. Core Data Models (Spec Drafts)

### 10.1 RangeMatchManifest (single-player envelope)
```yaml
schema_version: "1.0"
match_id: match_2026_01_15_001
tournament_id: season_3
range_template_ref:
  kind: range_template
  hash: "0x..."
drill_spec_ref:
  kind: drill_spec
  hash: "0x..."
manifest:
  schema_version: "2.0.0"
  toolchain: "claude"
  task:
    issue_id: "tournament.match.001"
    title: "Range Raid - Hold the City"
    job_type: "custom"
    tags: ["range-raid", "aegis"]
    entrypoint: "cyntra.range.run"
  gates:
    - name: "drill-score"
      command: "python -m cyntra.gates.drill_score ."
      blocking: true
metadata:
  venue_realm_id: "realm_atlas"
  bracket: "quarterfinal"
```

### 10.2 AttackDefendMatchManifest (multiplayer envelope)
```yaml
schema_version: "1.0"
match_id: match_2026_01_15_002
tournament_id: season_3
mode: "attack_defend"

# Match configuration
duration_seconds: 2700  # 45 minutes
flag_rotation_seconds: 180
uptime_tick_seconds: 30

# Teams
teams:
  - team_id: "team_alpha"
    name: "Iron Shield"
    range_instance_id: "range_alpha_001"
  - team_id: "team_beta"
    name: "Shadow Strike"
    range_instance_id: "range_beta_001"

# Shared range template (both teams get identical environment)
range_template_ref:
  kind: range_template
  hash: "0x..."

# Services with SLA requirements
services:
  - service_id: "web_portal"
    health_check:
      endpoint: "http://localhost:8080/health"
      expected_status: 200
      timeout_ms: 5000
    uptime_points: 10
    flag:
      type: "rotating"
      rotation_seconds: 180
  - service_id: "api_server"
    health_check:
      endpoint: "http://localhost:3000/api/health"
      expected_status: 200
      timeout_ms: 3000
    uptime_points: 15
    flag:
      type: "rotating"
      rotation_seconds: 180
  - service_id: "crown_jewel"
    health_check:
      endpoint: "http://localhost:9000/status"
      expected_status: 200
    uptime_points: 5
    flag:
      type: "fixed"
      value_points: 500

# Scoring weights
scoring:
  uptime_weight: 0.40
  flag_capture_weight: 0.40
  defense_weight: 0.20

# Change budget
change_budget:
  major_deploys: 3
  deploy_cooldown_seconds: 120

# Gates
gates:
  - name: "match-score"
    command: "python -m cyntra.gates.match_score ."
    blocking: true

metadata:
  venue_realm_id: "realm_atlas"
  bracket: "semifinal"
  team_size: 5
```

### 10.3 WorkbenchChallengeManifest (RE/CTF envelope)
```yaml
schema_version: "1.0"
challenge_id: arena_relic_007
tournament_id: season_3
artifact_bundle_ref:
  kind: bundle
  hash: "0x..."
manifest:
  schema_version: "2.0.0"
  toolchain: "claude"
  task:
    issue_id: "arena.challenge.007"
    title: "Relic Breaker"
    job_type: "custom"
    tags: ["artifact-arena", "ghidra"]
    entrypoint: "cyntra.workbench.run"
  gates:
    - name: "workbench-score"
      command: "python -m cyntra.gates.workbench_score ."
      blocking: true
metadata:
  timebox_seconds: 3600
  tool_image: "ghidra:10.4"
```

### 10.4 MatchScorecard (Attack/Defend output)
```yaml
schema_version: "1.0"
match_id: match_2026_01_15_002
mode: "attack_defend"
duration_seconds: 2700
teams:
  - team_id: "team_alpha"
    final_score: 4250
    breakdown:
      uptime_score: 1800
      flag_score: 1950
      defense_score: 500
    metrics:
      uptime_pct: 92.5
      flags_captured: 13
      flags_lost: 8
      evictions: 2
      first_detections: 3
      recoveries: 1
      services_compromised: 1
  - team_id: "team_beta"
    final_score: 3800
    breakdown:
      uptime_score: 1600
      flag_score: 1800
      defense_score: 400
    metrics:
      uptime_pct: 88.0
      flags_captured: 12
      flags_lost: 13
      evictions: 1
      first_detections: 2
      recoveries: 2
      services_compromised: 2
winner: "team_alpha"
attestations:
  - verifier_id: "guild_iron_shield"
    signature: "ed25519:..."
```

### 10.5 ScorecardSpec (Range Raid output)
```yaml
schema_version: "1.0"
match_id: match_2026_01_15_001
receipt_hash: "0x..."
score:
  overall: 92.4
  verdict: "pass"
metrics:
  coverage: { value: 0.92, threshold: 0.8, weight: 0.3, passed: true }
  false_positive_rate: { value: 0.04, threshold: 0.1, weight: 0.2, passed: true }
  ttd_seconds: { value: 12.1, threshold: 20, weight: 0.2, passed: true }
  ttc_seconds: { value: 45.0, threshold: 60, weight: 0.1, passed: true }
  policy_violations: { value: 0, threshold: 0, weight: 0.2, passed: true }
attestations:
  - verifier_id: "guild_iron_shield"
    signature: "ed25519:..."
```

---

## 11. Spectator and Broadcast

### 11.1 Spectator Event Types
High-level events optimized for broadcast clarity:

| Event | Description | Visual Cue |
|-------|-------------|------------|
| `SERVICE_COMPROMISED` | Attacker gained foothold | Red flash on service |
| `FLAG_CAPTURED` | Flag submitted successfully | Score popup + capture animation |
| `CREDENTIAL_ROTATION` | Defense rotated keys | Shield icon pulse |
| `SERVICE_OUTAGE` | Service went down | Gray out + warning |
| `CROWN_JEWEL_BREACHED` | Deep objective captured | Match-defining explosion |
| `ATTACKER_EVICTED` | Defense kicked attacker | Green checkmark |

### 11.2 Score Split Visualization
Recommended dashboard shows three bars per team:
- **Uptime rate:** Current service availability percentage.
- **Flags captured:** Count per rotation period.
- **Crown jewel progress:** Percentage toward deep objectives.

Viewers instantly understand "who's winning and why."

### 11.3 Match State API
Real-time polling endpoint:
```json
{
  "match_id": "match_2026_01_15_002",
  "elapsed_seconds": 1200,
  "remaining_seconds": 900,
  "teams": [
    {
      "team_id": "team_alpha",
      "score": 4250,
      "uptime_pct": 92.5,
      "flags_captured": 12,
      "services_compromised": 1
    },
    {
      "team_id": "team_beta",
      "score": 3800,
      "uptime_pct": 88.0,
      "flags_captured": 9,
      "services_compromised": 2
    }
  ],
  "recent_events": [ /* last 10 spectator events */ ]
}
```

---

## 12. Anti-Cheat and Trust

- All raids happen in isolated ranges or controlled workbenches.
- Scorecards are derived from ledger + ground truth, not self-reported.
- Policy envelopes enforce no egress and tool allowlists.
- Verifier quorum signs match receipts for high-trust tiers.
- ProofBundle is content-addressed and stored with RunReceipt commitments.
- Flag tokens are cryptographically generated and server-validated.

---

## 13. UX Loop (Realm Portal)

### 13.1 Range Raid Flow (Single-Player)
1. Player enters `range_portal` in realm.  
2. Queue → range instance spawn → execution begins.  
3. Scorecard published → proof obelisk updated.  
4. DefensePack listed on exchange floor if thresholds met.

### 13.2 Attack/Defend Flow (Multiplayer)
1. Two teams queue via `match_portal` in realm.
2. Matchmaking confirms team rosters → countdown begins.
3. Identical range instances spawn for each team.
4. Match clock starts → flag rotation begins → score ticks accumulate.
5. Spectator view shows live score split + event feed.
6. Match ends → final scorecard computed → winner announced.
7. MatchReceipt + ProofBundle minted → proof obelisks updated.
8. Winning team earns realm trophies + marketplace badges.

---

## 14. Implementation Plan

### Phase 1: Raid Night (MVP)
- Single range template + drill spec
- AttackRangeProvider (process/container runtime) + `drill-score` gate
- Scorecard + ProofBundle output
- **Status:** ✅ Implemented (range runtime + scorecard/proof artifacts)

### Phase 2: RE Ladder
- WorkbenchProvider using isolated runtime (headless/gui)
- `workbench-score` gate
- Mint DefensePack draft artifacts
- **Status:** ✅ Implemented (provider + scoring + pack artifacts)

### Phase 3: Attack/Defend MVP
- [ ] `AttackDefendMatchManifest` JSON schema
- [ ] `MatchOrchestrator` for two-range coordination
- [ ] SLA harness with health checks + uptime scoring
- [ ] Flag rotation system (token generation + submission API)
- [ ] `match-score` gate (composite scoring)
- [ ] Defense scoring (evictions, detections, recoveries)
- [ ] Spectator event stream + match state API

### Phase 4: Incident Response Gameplay
- [ ] Host quarantine action (temporary isolation)
- [ ] Credential rotation mechanics
- [ ] Reimage/rollback integration
- [ ] Detection rule deployment + alert scoring

### Phase 5: Spectator Experience
- [ ] Spectator event types in ledger
- [ ] Score split visualization endpoints
- [ ] Match replay from event log
- [ ] Broadcasting hooks for external overlays

### Phase 6: Marketplace + Leasing
- List detector/scenario packs in Aegis marketplace
- Verifier offers + SOC leasing
- Attack/Defend match replays as training content

---

## 15. CTF Variants

For tournament flexibility, the system supports multiple game modes:

| Mode | Description | Use Case |
|------|-------------|----------|
| **Attack/Defend** | Two teams, full offense + defense | Flagship competitive |
| **Range Raid** | Single-player attack range | Qualifiers, solo ladder |
| **Jeopardy** | Category-based challenges | Skill assessment, scouting |
| **King of the Hill** | Contested single objective | Fast-paced, highly watchable |

### Hybrid Tournament Day
- **Morning:** Jeopardy qualifiers (solo skill check)
- **Afternoon:** Attack/Defend bracket (team competition)
- **Finals:** Attack/Defend + crown jewel super-objective

---

## 16. Open Questions

- How to define a standardized detector quality benchmark suite?
- What privacy tiering is needed for forensic bundles?
- Should Workbench challenges allow partial credit via static analysis metrics?
- How to handle team disconnection / reconnection during Attack/Defend matches?
- What anti-stomp rules prevent permanent denial (rate limits, resource caps)?
- Should we support asymmetric starting conditions for handicapped matches?

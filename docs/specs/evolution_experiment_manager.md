# Evolution Experiment Manager (Decision-First UX)

**Status**: Draft  
**Owner**: Desktop (Evolution UI)  
**Created**: 2026-01-11  
**Related**: `docs/specs/art-direction-evolution.md`, `docs/specs/mission_control_workflows.md`

---

## Problem

The current Evolution screen is visually rich (Pareto surface, mutation tree, timelines) but not
actionable. Users land on the page and still don’t know:

- What experiment(s) exist?
- Which candidate is “best” vs “safe”?
- How to compare a candidate to today’s baseline?
- What the single decision is (adopt/promote), and what it does.

This leads to “pretty but meaningless” dashboards and low trust in the workflow.

---

## Goal

Make Evolution decision-first:

1. **List experiments** (objective, budget, status, best result) so the page has an immediate purpose.
2. **Decision screen** per run that supports the core loop:
   - Browse candidates (renders + gate status)
   - Compare selected candidate vs baseline
   - Single **Promote/Adopt** CTA

---

## Non-Goals (for this iteration)

- Full backend wiring to kernel evolution APIs (mock-backed seams are acceptable).
- Deep analysis tooling (Pareto surface/mutation tree as primary UX).
- Batch operations (promote multiple, auto-pick, bulk export).

---

## Information Architecture

### Routes

- `/evolution`
  - Experiment Manager (Run List)
- `/evolution/:runId`
  - Decision Screen (Run Detail)

### Navigation

- Run List → click a run card → Decision Screen
- Decision Screen → “Back to runs”

---

## UX Spec

### 1) Experiment Manager (Run List)

Primary content: run cards or a table.

Each run shows:

- **Name**
- **Objective** (one sentence)
- **Budget** (e.g. max generations / max minutes / max USD)
- **Status** (running/paused/completed/failed)
- **Best result** (fitness + gate verdict summary)
- Optional: “Adopted” indicator when baseline has been updated from this run

Empty states:

- No project selected → “Select a project”
- No runs yet → “No experiments yet” with a disabled “New Experiment” affordance

### 2) Decision Screen (Run Detail)

Two-column layout:

- **Left**: Candidate Gallery
  - Grid/list of candidate cards
  - Each card shows thumbnail (or placeholder), fitness, and gate summary
  - Baseline and selected candidate are visibly labeled
- **Right**: Compare + Decision
  - Baseline vs Selected (side-by-side)
  - Metric deltas (fitness + critic/gate deltas)
  - Single CTA: **Promote/Adopt**

Promote behavior (MVP):

- Promoting sets the **baseline candidate** for this run and persists it locally (localStorage).
- Shows a toast: “Adopted candidate … as baseline”.

---

## Data Model (UI)

Minimum UI model required for the UX:

- **EvolutionRunSummary**
  - `id`, `name`, `objective`
  - `budget` (generation/time/cost caps)
  - `status`
  - `bestCandidateId`
  - `baselineCandidateId` (current baseline for comparisons)
  - `createdAt`, `updatedAt`

- **EvolutionCandidateSummary**
  - `id`, `runId`, `label`
  - `generation`, `fitness`
  - `thumbnailUrl` (optional)
  - `gateChecks[]` and `gateVerdict`
  - `criticScores` (optional, for deltas)

- **EvolutionGateCheck**
  - `id`, `label`, `verdict`
  - optional `score`, `threshold`

---

## Backend Integration Seams (next)

The UI should be structured so mock data can be replaced by a real provider without rewriting the
views. Target API contracts:

- `listEvolutionRuns(projectId) -> EvolutionRunSummary[]`
- `getEvolutionRun(runId) -> { run: EvolutionRunSummary, candidates: EvolutionCandidateSummary[] }`
- `promoteEvolutionCandidate(runId, candidateId) -> { baselineCandidateId }`

The Decision screen should call `promoteEvolutionCandidate` and then update local UI state.

---

## Acceptance Criteria

- `/evolution` answers “what experiments exist and what’s best?” within 5 seconds of landing.
- `/evolution/:runId` supports an end-to-end decision:
  - pick a candidate → compare vs baseline → promote
- Promote is visibly reflected (baseline updates) and persisted.
- Works without real thumbnails (placeholder still communicates state and gates).


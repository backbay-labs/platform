# Backbay Activity Lens Spec (Now/1h/24h/X-day)

Status: Draft
Version: v0.2
Last updated: 2026-01-19
Owner: Backbay Web

## 1. Purpose

Define the Activity Lens experience for the Backbay web app: a time-windowed, agentic "lens" into what is happening now, what changed in the last hour and day, and what the user should do next. The Lens must be explainable, evidence-backed, and action-safe. This lives inside the existing Lens app, not a new route.

## 2. Goals and Non-goals

Goals
- Provide a single, fast answer to "what is happening now, and what should I do next?"
- Consistent time windows: Now, 1h, 24h, X-day (configurable).
- Each window uses the same three panes: Narrative Summary, Signals/Evidence, Open Loops/Next Actions.
- Agentic but trustworthy: every claim links to evidence, every action is "propose -> confirm".
- Lightweight Focus/Drift indicator for attention management without a separate Lens.

Non-goals
- Full automation without user confirmation.
- A comprehensive analytics dashboard or BI layer.
- New signal taxonomy (use existing Lens primitives).
- Real-time co-editing or collaborative presence.

## 3. Primary Questions the Lens Answers

- What is happening right now?
- What changed in the last hour? In the last day?
- What open loops exist and which is the highest leverage?
- Where am I drifting from plan or goals?
- What is the safest next action to take?

## 4. Experience Overview

### 4.1 Window Tabs

The Lens offers fixed time windows:
- Now: last 10-15 minutes (configurable, default 12m).
- 1h: last 60 minutes.
- 24h: last 24 hours.
- X-day: last N days (default 7, user configurable).

Each tab shows the same layout to reduce cognitive load.

### 4.2 Three-Pane Layout (per window)

1. Narrative Summary (2-4 sentences)
   - Agentic recap focused on change, impact, and next step.
   - Must be grounded in evidence and include confidence.

2. Signals & Evidence
   - Timeline chips and artifacts (runs, docs, messages, tasks, calendar).
   - Each chip links to its evidence source.
   - Shows confidence and a one-line "why this matters".

3. Open Loops & Next Actions
   - Ranked open loops with owner, due hints, and staleness.
   - Suggested next actions, each with "propose -> confirm".
   - Actions never execute without user confirmation.

### 4.3 Focus/Drift Indicator

A small badge near the window tabs:
- Focus: derived from recent attention signals (hover, select, dwell).
- Drift: derived from plan vs reality drift in Lens primitives.
- Badge states: steady, drifting, or refocus suggested.
- When drifting, offer one lightweight reset action (e.g., "Re-align with plan" or "Create checkpoint note").

### 4.4 Trust Visibility

- Every claim links to evidence.
- Every suggestion includes a one-sentence rationale.
- Confidence is explicit (low/medium/high or 0-1).
- "Explain" affordance for any summary line or action.

### 4.5 Existing Lens App Integration

The Activity Lens ships inside the existing Lens app (Graph Lens entry). It does not introduce a new route or process. Proposed placement:
- A dedicated Activity panel alongside the graph view.
- Uses the existing LensConsole for "propose -> confirm" actions.
- Does not replace the graph; it complements it with the time-windowed panes.

## 5. Inputs and Signals

Use existing Lens primitives from `docs/specs/backbay/lens-console-primitives.md` and `apps/backbay/client/web/src/types/primitives.ts`.

### 5.1 Activity Sources (initial targets)

- Runs/telemetry (agent runs, status, outputs)
- Docs/artifacts (edits, comments, revisions)
- Tasks/issues (open/closed, due, blocked)
- Calendar/meetings (if available)
- Messages (mentions, decisions, asks)

### 5.2 Evidence Requirements

Any summary claim must reference at least one evidence item:
- 1 claim -> 1+ evidence items
- Confidence decreases with sparse or stale evidence
- Low-confidence claims must be phrased as tentative

## 6. Data Model (Proposed)

### 6.1 ActivityEvent

Minimum normalized event shape:
- id: string
- ts: number (ms)
- source: string (run, doc, task, calendar, message)
- actor: string (user/system)
- verb: string (created, updated, commented, completed, failed)
- object: { type: string, id: string, label?: string }
- summary: string (1 line)
- evidenceId: string
- confidence: number (0-1)

### 6.2 EvidenceItem

- id: string
- title: string
- source: string
- url: string
- ts: number
- excerpt?: string
- confidence: number (0-1)

### 6.3 WindowSummary

- windowId: "now" | "1h" | "24h" | "xday"
- startTs: number
- endTs: number
- summary: string (2-4 sentences)
- confidence: number (0-1)
- evidenceIds: string[]

### 6.4 OpenLoop

- id: string
- title: string
- status: "open" | "blocked" | "waiting" | "stale"
- owner?: string
- lastTouchedTs?: number
- relatedEvidenceIds: string[]
- urgency: number (0-1)
- confidence: number (0-1)

### 6.5 NextAction

- id: string
- label: string
- actionType: string (maps to Lens action set)
- target: { type: string, id: string }
- reason: string (1 sentence)
- evidenceIds: string[]
- impactPreview?: string
- requiresConfirm: true

### 6.6 ActivityLensWindow

Contract for a single window payload:
- windowId: "now" | "1h" | "24h" | "xday"
- range: { startTs: number, endTs: number }
- updatedAt: number
- summary: WindowSummary
- events: ActivityEvent[]
- evidence: EvidenceItem[]
- openLoops: OpenLoop[]
- nextActions: NextAction[]
- focusState: "steady" | "drifting" | "refocus"

### 6.7 ActivityLensPayload

Contract for multi-window fetch or cache:
- windows: Record<windowId, ActivityLensWindow>
- defaults: { activeWindowId: string, xdayDays: number }

## 7. Summarization and Ranking

### 7.1 Window Aggregation

- Now: high-frequency event set, real-time updates (SSE or polling).
- 1h: batch every 3-5 minutes.
- 24h/X-day: batch hourly (cached).

### 7.2 Summary Rules

- 2-4 sentences, no bullet lists in the narrative.
- Sentence 1: state change or key event.
- Sentence 2: impact or risk.
- Sentence 3 (optional): recommendation or open loop.
- Use confidence phrasing (e.g., "Likely", "Seems") when confidence < 0.6.

### 7.3 Open Loop Ranking

Rank by:
1. Urgency
2. Drift impact
3. Staleness
4. User focus history

## 8. Actions (Propose -> Confirm)

### 8.1 Safe Action Set (MVP)

- Open artifact
- Create note
- Create task
- Defer/snooze
- Request clarification (draft message)
- Rerun / retry (if agent run exists)

### 8.2 Confirmation UX

All actions:
- Show impact preview
- Require explicit confirm
- Log to LensConsole history

## 9. UI Behavior and Edge Cases

- Default to "Now" window on entry.
- If no data in a window, show an empty state with an optional data-source prompt.
- Evidence chips open in a side panel without leaving the Lens.
- X-day window includes a simple trend strip (no heavy charting).
- Focus/Drift badge never blocks actions, only suggests a single reset.

## 10. Integration and Implementation Details

### 10.1 Placement in Existing Lens App

- Add the Activity panel to the existing Lens app surface (Graph Lens entry).
- Keep the graph view intact; the Activity panel is a companion, not a replacement.
- Use the existing LensConsole for action confirmation and history.

Suggested integration points:
- `apps/backbay/client/web/src/components/apps/GraphLensCathedral/GraphLensCathedral.tsx`
- `apps/backbay/client/web/src/components/three/graph-lens/SignalLens.tsx`
- `apps/backbay/client/web/src/components/shared/Console/LensConsole.tsx`
- `apps/backbay/client/web/src/state/lensStore.ts`

### 10.2 Front-end Components

- `ActivityLensPanel` (container for window tabs + panes)
- `WindowTabs` (Now/1h/24h/X-day)
- `NarrativeSummary` (2-4 sentence block with confidence + explain)
- `EvidenceChips` (timeline chips + artifacts, with evidence links)
- `OpenLoopsList` (ranked open loops)
- `NextActionsList` (propose -> confirm actions)
- `FocusDriftBadge` (lightweight indicator + reset suggestion)
- `ActivityEmptyState` (no data / source permissions)

### 10.3 State and Data Flow

- Data contract is `ActivityLensWindow` and `ActivityLensPayload` from section 6.
- UI renders entirely from the window payload, with no extra lookups.
- Now window refreshes via SSE or short polling; 1h/24h/X-day via caching.
- Use a dedicated store slice or hook for Activity Lens window state and selection.

### 10.4 Backend Aggregation and Summarization

- Normalize source events into `ActivityEvent` and `EvidenceItem`.
- Window aggregators compute `WindowSummary`, `OpenLoop`, `NextAction`.
- Confidence scores are computed with evidence freshness and coverage.
- Cache policy: now (5-15s), 1h (3-5m), 24h/xday (30-60m).

### 10.5 Action Execution and Safety

- `NextAction` always flows through LensConsole and requires confirmation.
- Action preview must state: target, impact, undo path (if any), and evidence links.
- All actions are logged to the console history and telemetry stream.

### 10.6 Observability

- Track summary views, evidence clicks, and confirm/cancel rates.
- Log "accuracy" feedback with the windowId and evidenceIds.

### 10.7 Transport and Contracts (Proposed)

- `GET /api/lens/activity?window=now|1h|24h|xday` -> ActivityLensWindow
- `GET /api/lens/activity` -> ActivityLensPayload (optional bulk fetch)
- `POST /api/lens/feedback` -> { windowId, evidenceIds, rating }
- Action execution uses the existing LensConsole action flow and Action type.

## 11. Implementation Plan and Phase Contracts

### Phase 0: Data Backbone (Contract)

Deliverables
- Event normalization pipeline for ActivityEvent and EvidenceItem.
- Window aggregation that emits ActivityLensWindow per windowId.
- Local fixtures that match the exact API payload shape.
- Type definitions or schema for ActivityLensWindow and ActivityLensPayload.

Contract
- UI can render from ActivityLensWindow with no additional calls.
- Any summary sentence must map to evidenceIds included in the payload.
- EvidenceItem.url is always valid or omitted (never broken links).

### Phase 1: UI Shell (Contract)

Deliverables
- ActivityLensPanel with tabs and three panes.
- Focus/Drift badge with placeholder logic.
- Skeleton/loading/empty states.

Contract
- No action execution; NextActions are displayed as "preview only".
- Summary and evidence always render even if open loops are empty.

### Phase 2: Read-Only to Actionable (Contract)

Deliverables
- Open loop ranking and next action suggestions wired to LensConsole.
- Propose -> confirm flow with action preview.
- Action history in LensConsole.

Contract
- NextAction.actionType must map to the Lens action set.
- All actions require explicit confirmation before execution.
- NextAction.evidenceIds must be non-empty.

### Phase 3: Quality and Personalization (Contract)

Deliverables
- Feedback controls for summary accuracy.
- Per-source confidence weights and tuning.
- User preferences for default window and X-day length.

Contract
- Feedback events are persisted and queryable.
- Personalization does not alter the underlying evidence list.

### Parallel Workstreams

Workstream A: Data connectors + normalization
- Build source adapters and map to ActivityEvent/EvidenceItem.
- Output is validated ActivityLensWindow payloads.

Workstream B: Summarization + ranking
- Draft summarizer prompts and ranking heuristics.
- Output adheres to summary rules and evidence links.

Workstream C: UI + interaction
- Build ActivityLensPanel and subcomponents.
- Implement tabs, panes, and empty/loading states.

Workstream D: Actions + safety
- Implement propose -> confirm and action previews.
- Integrate with LensConsole history and store.

Workstream E: Observability + feedback
- Instrument view, click, confirm, cancel, accuracy feedback.
- Provide dashboards for summary trust and action adoption.

## 12. Success Metrics

- First meaningful action within 30 seconds.
- >70 percent of summaries marked "accurate".
- Median evidence click-through < 2 per session (summary trust).
- Action confirmation rate > 25 percent of suggestions.

## 13. Risks and Mitigations

- Noise overload: strict ranking, capped visible items, progressive disclosure.
- Low trust: explicit evidence links and confidence indicators.
- Wrong actions: propose-only with explicit confirmation and preview.
- Privacy: source-level toggles and redaction for sensitive items.

## 14. Open Questions

- Which data sources are available at launch?
- What is the default X-day (7, 14, or 30)?
- Which actions are safe to expose in Phase 2?
- Do we need per-source confidence weights?

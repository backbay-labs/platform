# Backbay Lens + Console Spec (Primitives, Disclosure, MVP)

Status: Draft
Version: v0.1
Last updated: 2025-01-18
Owner: Backbay Web

## 1. Purpose

Define the primitive signal/action vocabulary, the progressive-disclosure interaction model, and a minimal Lens + Console MVP flow that feels magical but stays simple. This spec is about UI semantics and data contracts, not final visuals.

## 2. Goals and Non-goals

Goals
- Calm by default, powerful on intent. The Lens should be useful at a glance and only deepen when the user signals interest.
- Perfect the primitives. Signals and actions are consistent across lenses, consoles, and future glyph agents.
- Explainable magic. The system can anticipate, but it must always show "why" in a single sentence when asked.
- Zero role lock-in. The UI does not assume fixed agent personas; the platform supports user-built glyph agents.

Non-goals
- Full live co-editing or real-time collaboration mechanics. This spec assumes those exist elsewhere.
- Complex graph editing. This spec covers interaction semantics, not the full graph editor overhaul.

## 3. Core Principles

- Progressive disclosure beats dense dashboards.
- Signals are small in number, stable in meaning, and composable.
- Actions are few, reversible, and visible in the console history.
- The Lens is a view; the Console is the intent surface.
- Each interaction should answer: "What should I do next, and why?"

## 4. Primitive Vocabulary

### 4.1 Entities
- Node: a unit of work, concept, or artifact.
- Edge: a dependency or relationship between nodes.
- Cluster: a lens-generated grouping of nodes.
- Run: an agent execution with outputs and telemetry.
- Comment: a human annotation anchored to a node or document range.
- Revision: a snapshot of a node or document state.

### 4.2 Signals (Minimal Set)

Signals are numeric in range 0.0 to 1.0 unless noted. They are designed to be displayed, combined, and explained in plain language.

| Signal | Meaning | Example sources | UI intent |
| --- | --- | --- | --- |
| urgency | How time-sensitive a node is | due dates, SLAs, overdue tasks | warm hue, slight pulse |
| confidence | How reliable the node/edge is | confirmations, low churn, verified runs | crisp label, solid edge |
| drift | How far plan and reality diverge | run outputs vs doc state | dashed edge, warning chip |
| effort | How much work remains | open subtasks, time estimates | size or ring thickness |
| focus | User attention signal (0-1) | hover, select, dwell time | glow/spotlight |
| cost | Resource pressure (0-1) | run cost, latency, usage | console badge |
| risk | Derived (urgency * (1 - confidence)) | computed | alert color in console |

Notes
- focus is user-driven and should decay quickly.
- risk is derived; the UI should not compute it differently across lenses.

### 4.3 Drift Model (Plan vs Reality)

Drift is load-bearing, so it must be explicitly defined and consistent.

Plan baseline
- Each node or document may declare a `plan_revision_id`.
- If missing, the plan baseline defaults to the latest revision at the time the most recent run was started.
- If no run exists, the plan baseline is the latest revision at the time the node was created.

Core formula (normalized 0.0 to 1.0)
- plan_delta = 1 - similarity(plan_revision, current_revision)
- run_delta = 1 - similarity(last_run_output, current_revision) (optional; only if a run exists)
- staleness = clamp(age_of_last_run / stale_threshold)
- drift = clamp(0.6 * plan_delta + 0.3 * run_delta + 0.1 * staleness)
- If run_delta is not available, re-normalize weights across plan_delta and staleness.

Similarity function
- similarity returns 0.0 to 1.0 for content equivalence.
- Default deterministic mode: normalized token diff.
- Optional semantic mode: cosine similarity over embeddings (use only if deterministic constraints allow).

### 4.4 Status (Discrete State)

Status is not a signal; it is a discrete state that provides failure clarity.

| Status | Meaning | UI intent |
| --- | --- | --- |
| ok | last run succeeded and drift below threshold | calm, stable |
| running | active run in progress | halo or spinner |
| failed | last run ended in error | explicit error mark |
| stale | last run exceeds stale threshold | warning badge |

Status should override purely signal-driven visuals when it implies failure or active work.

### 4.5 Actions (Minimal Set)

Actions are the only direct ways the UI can change state. Each action must be available via the console and appear in history.

| Action | Scope | Default shortcut | Expected effect |
| --- | --- | --- | --- |
| focus | node/cluster | click | center and reveal details |
| pin | node/cluster | p | keeps in view, survives layout |
| link | node/edge | l | propose or confirm a relationship |
| split | node | s | break into child nodes |
| resolve | node | r | mark complete or stable |
| defer | node | d | snooze and reduce urgency |
| rerun | run/node | enter | trigger agent run |
| annotate | node/doc | c | add comment or note |

Rules
- All actions must be reversible or auditable.
- No action should require configuration to execute in the MVP.

### 4.6 Signal-to-UI Mapping (Stable Tokens)

Signals map to UI tokens so lenses can feel different but remain consistent.

| Token | Default mapping |
| --- | --- |
| color | urgency (warm) vs confidence (cool) |
| opacity | confidence |
| pulse | urgency |
| dash | drift |
| glow | focus |
| badge | cost, risk |

Default token values (CSS variables or constants)
- urgency hue range: 50 (low) -> 5 (high)
- confidence opacity: 0.45 (low) -> 1.0 (high)
- drift dash length: 0.22, gap length: 0.16
- focus glow radius: 0.45, glow opacity: 0.6
- pulse period: 3.0s (low urgency) -> 1.2s (high urgency)
- status colors: ok #7aa2f7, running #f2c96b, failed #dc143c, stale #9aa4b4

### 4.7 Lens Plugin Contract (for user-built glyph agents)

Lens plugins consume the same primitives and return overlays and suggestions. The host app owns rendering, input, and action execution.

Inputs
- graph snapshot (nodes, edges, positions)
- signal map per node and edge
- current focus state (selected node, hovered node, active cluster)

Outputs
- overlays (color, opacity, annotations, labels)
- suggestions (one-line "why" strings)
- optional soft actions (propose link, propose split)

Constraints
- Plugin output must be explainable and deterministic given inputs.
- Plugin output must not introduce new action types.
 - Plugin output must be validated against a schema and size-limited.

Sandboxing
- Run plugins in a Web Worker or sandboxed iframe with no DOM access.
- Disallow network access unless explicitly granted via a host-provided bridge.
- Enforce timeouts per update (target 16ms) and hard caps on payload size.
- Strip or reject unsafe content in labels or annotations.

## 5. Progressive-Disclosure Interaction Model

The user should never see everything at once. The Lens and Console reveal layers based on intent.

### 5.1 Disclosure Layers

L0 - Glance
- Trigger: default view.
- Lens: minimal labels, only top 3-5 high-urgency nodes highlighted.
- Console: empty or a one-line summary ("Stable. 2 nodes drifted since last run.")

L1 - Hover (Intent Probe)
- Trigger: hover or 700ms dwell (configurable 600-800ms).
- Lens: show label, top 1 signal chip, soft path hints.
- Console: one-sentence "why it matters" with 1 suggestion.

L2 - Focus (Selection)
- Trigger: click, keyboard focus, or touch select.
- Lens: show local subgraph (1-2 hops) and signal badges.
- Console: 3-line detail: (what changed, why, next action).
- Actions: focus, pin, link, split, resolve, defer, rerun, annotate.

L3 - Command (Action Execution)
- Trigger: user chooses an action.
- Lens: show action outcome preview.
- Console: "apply / cancel" with a short explanation.

### 5.2 Console States

- Passive: single-line system health.
- Assist: one suggestion plus a reason.
- Command: explicit action and confirmation.

Rules
- The console never shows more than 3 actionable items at a time.
- Explanations are always 1 sentence. Longer detail goes behind "more".

## 6. Minimal Lens + Console MVP Flow

Goal: A first-time user can understand "what matters next" and take one action within 30 seconds.

### 6.1 Entry State
- Lens shows a calm graph with minimal labels.
- 2-3 nodes glow based on urgency and drift.
- Console displays a single line: "Two nodes need attention."

### 6.2 Hover Insight
- User hovers a glowing node.
- Lens reveals its label and a subtle path to its dependencies.
- Console shows: "This node is drifting from the plan. Last run updated X."

### 6.3 Focus and Action
- User clicks the node.
- Lens zooms to a local subgraph (1-2 hops).
- Console offers one action: "Rerun with latest inputs" or "Split into steps".
- User presses enter to rerun.

### 6.4 Confirmation
- Lens highlights the node with a "running" halo.
- Console logs the action and shows cost/latency expectations.

### 6.5 Exit
- User hits escape to return to L0.
- Console returns to a one-line summary.

## 7. Implementation Notes

- Signal computation must be fast and cacheable; UI updates should be under 100ms for local changes.
- Prefer SSE streams for signal updates to keep the console live without polling.
- Signal changes should animate subtly (no jarring re-layouts).

## 8. Success Metrics

- First action within 30 seconds for new users (task completion rate).
- >80 percent of users can explain a suggestion in their own words (understanding test).
- Low cognitive load: median hover-to-action time under 10 seconds.

## 9. Open Questions

- Which actions must be available offline vs online only?
 - What are the default thresholds for stale and drift in production?

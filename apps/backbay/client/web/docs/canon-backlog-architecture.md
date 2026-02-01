# Canon Backlog and Architecture Spec

This document defines a concrete backlog (tickets, scope, estimates) and an architecture spec for the Canon app roadmap:
1) Stability + sync hardening
2) Graph UX overhaul
3) Writer flow upgrades
4) Agent workflow integration
5) Collaboration

## Summary
We will deliver Canon in phased releases that build on a robust sync layer, then stabilize graph interactions, expand the writer workflow, integrate real agent runs with telemetry, and finally add collaboration features.

## Understanding
- Goal: deliver a robust Canon app with reliable persistence, a usable graph editor, richer writing workflows, production-grade agent runs, and real-time collaboration.
- Core risks: data consistency across offline/online, graph interaction complexity, and real-time synchronization.
- Dependencies: BFF endpoints + DB schema changes, client data model changes, and UI/UX alignment for editor + graph.

## Design Options
- Sync strategy: (A) optimistic concurrency with revision IDs + conflict UI, (B) server-merge with last-write-wins, (C) CRDT/OT.
- Graph layout: (A) custom force layout, (B) d3-force, (C) dagre/ELK for directed graphs.
- Agent runs: (A) polling, (B) SSE, (C) websocket event stream.
- Collaboration: (A) async comments only, (B) real-time presence + comments, (C) full live co-editing.

## Critique
- A/B for sync is fastest; CRDT/OT adds heavy complexity and infrastructure.
- Graph UX likely needs persistent node positions to avoid jitter; pure force layouts can frustrate users.
- Polling is simpler; SSE gives better UX for runs/presence but needs infrastructure support.
- Full co-editing is high risk; phased rollout (comments -> presence -> co-edit) is safer.

## Final Design (Phased)
- Phase 0: Alignment + schema/API groundwork.
- Phase 1: Stability/sync hardening + graph interaction foundations.
- Phase 2: Writer flow upgrades + revision history (built on sync primitives).
- Phase 3: Agent workflow integration with telemetry.
- Phase 4: Collaboration in stages (comments -> presence -> live cursors).

## Implementation Plan (Phased Overview)
1. Phase 0 - Foundations
   - Define data model extensions: revision_id for projects/documents/graph; comment threads; agent run schema; activity log entries.
   - Define API contract changes in BFF: If-Match/base_revision, 409 conflicts, run lifecycle endpoints, comment endpoints, presence channel.
   - UX decisions: conflict resolution UI, graph editing gestures, export formats to support.
   - Add tracking doc + milestones and test criteria.
2. Phase 1 - Stability + Sync Hardening
   - Offline resilience: introduce local persistence layer (IndexedDB or structured localStorage), queue pending saves, retry on reconnect, and clear on success.
   - Tighter save semantics: separate "content dirty" from "metadata dirty"; batch updates; only bump versions on content changes.
3. Phase 1b - Graph Interaction Base
   - Store node positions in project state; persist to backend.
   - Replace layout with stable initial layout + manual drag updates.
   - Implement robust hit-testing for nodes/links; remove reliance on window size; use container bounds.
   - Add link creation UI (source -> target) and link editing (type/label).
   - Tests: hit-test, drag updates, link add/edit.
4. Phase 2 - Writer Flow Upgrades
   - Templates: library of templates (screenplay, outline, research) + "New from template" flow.
   - Structured outlines: define outline model; add outline panel and "expand outline into draft" tools.
   - Export formats: start with Markdown + PDF; server-side rendering for consistency.
   - Revision history: store snapshots per save; timeline UI with diff/restore.
   - Tests: template creation, outline persistence, export correctness, revision restore.
5. Phase 3 - Agent Workflow Integration
   - Add BFF endpoints for runs: create, cancel, status, result.
   - UI for run list + results; insert/replace content with tracked diff.
   - Telemetry: store run latency, token usage, cost; surface in run history + aggregate stats.
   - Tests: run lifecycle, apply result to document, telemetry display.
6. Phase 4 - Collaboration
   - Comments: anchored ranges with threads + resolve state.
   - Change history: author attribution in revisions/activity log.
   - Presence: online list + typing indicators (SSE/WebSocket/Supabase realtime).
   - Live cursors (optional): light presence first, then cursor positions.
   - Tests: comment persistence, permissions, presence join/leave.

## Goals
- Prevent data loss with explicit conflict detection and offline support.
- Make the graph editor reliable for selection, layout, and editing.
- Improve writer flow with templates, outlines, exports, and revision history.
- Integrate agent runs end to end with insertable results and telemetry.
- Add collaboration with comments, activity history, and presence.

## Non-goals (for this phase)
- Full CRDT or OT co-editing.
- Real-time multi-cursor editing without a staged presence rollout.
- Full-blown graph analytics or knowledge base search.

## Assumptions
- BFF and DB schema changes are allowed.
- We can add IndexedDB or a similar client-side persistence layer.
- Agent execution is available behind a stable API or job queue.

## Architecture Overview

```
Browser (Next app)
  - Canon UI (Writer, Graph, Agents, Comments)
  - Sync Layer (local queue, conflict handling)
  - Local Store (IndexedDB)
          |
          v
BFF API
  - Projects, Documents, Graph, Runs, Comments
  - Conflict checks (revision_id)
  - Telemetry aggregation
          |
          v
DB + Worker
  - Canon data
  - Agent runs and results
  - Presence channels (SSE or WS)
```

## Data Model (Proposed)

### Project
- id
- workspace_id
- name
- app = "canon"
- revision_id (string, monotonic)
- metadata: canon_graph, output_format, voice_profile, documents
- created_at, updated_at

### Document
- id
- project_id
- name, type, content
- revision_id (string)
- version (int)
- created_at, updated_at

### CanonGraph
- project_id
- nodes: [{ id, type, name, description, attrs, position { x, y } }]
- links: [{ id, type, source_id, target_id, description }]
- revision_id (string)

### AgentRun
- id
- project_id
- document_id (optional)
- agent_id, toolchain, prompt
- status (queued, running, completed, failed, cancelled)
- result_payload (text, diff, metadata)
- cost_usd, token_count, latency_ms
- started_at, completed_at

### Comment
- id
- project_id
- document_id
- anchor { start, end }
- body
- author_id
- status (open, resolved)
- created_at, updated_at

### ActivityLog
- id
- project_id
- actor_id
- type (edit, run, comment, graph_change)
- payload
- created_at

### Presence
- project_id
- user_id
- status (online, idle)
- last_seen_at

## API Contracts (BFF)

### Projects
- GET /workspaces/:id/projects?app=canon
- GET /projects/:id
- PATCH /projects/:id
  - Body includes metadata and `base_revision`
  - If base_revision != current, return 409 with server state

### Graph
- PUT /projects/:id/canon-graph
  - Includes nodes, links, `base_revision`
  - Return 409 on conflict

### Agent Runs
- POST /projects/:id/runs (create)
- GET /projects/:id/runs (list)
- GET /runs/:id (status)
- POST /runs/:id/cancel

### Comments
- POST /documents/:id/comments
- GET /documents/:id/comments
- PATCH /comments/:id (resolve/update)

### Presence
- GET /projects/:id/presence (SSE or WS)
- POST /projects/:id/presence (heartbeat)

## Sync Semantics
- Each save includes `base_revision`.
- Server increments `revision_id` on accepted writes.
- Conflict path:
  - Client receives 409 with server snapshot.
  - UI offers "merge and retry" or "duplicate as copy".
- Offline:
  - Queue writes in IndexedDB.
  - Replay on reconnect, in order, with conflict handling.
- Save semantics:
  - Separate dirty flags for content vs metadata.
  - Throttle metadata saves; debounce content saves.

## Graph UX Spec
- Initial layout uses a stable deterministic layout (d3-force or dagre).
- Node positions persisted in project metadata.
- Drag nodes updates position in state and persists.
- Link creation flow:
  - Click source -> select target -> choose type -> save.
  - Inline edit for link type/description.
- Selection hit-testing uses container bounds, not window size.

## Writer Flow Spec
- Templates: JSON files with metadata and starter content.
- Outlines: structured outline tree stored on project.
- Export:
  - Markdown export in client.
  - PDF export via BFF or server utility.
- Revisions:
  - Snapshot on save with diff view and restore.

## Agent Workflow Spec
- Run creation sends prompt and document context.
- Results provide text + diff so user can apply or discard.
- Telemetry recorded per run and shown in UI.

## Collaboration Spec
- Comments anchored to document ranges.
- Activity log shows edits, runs, and graph changes.
- Presence shows online users and typing status.
- Live cursors staged after presence is stable.

## Backlog (Tickets, Scope, Estimates)

Estimates are in engineering days and assume 1 focused engineer day, excluding release overhead.

### Epic F0: Foundations
- F0-1 Architecture alignment and API contract review
  - Scope: finalize endpoints, conflict rules, presence transport
  - Estimate: 1d
- F0-2 DB schema migration
  - Scope: revision_id, runs, comments, activity, presence
  - Estimate: 2-3d
- F0-3 Feature flags and environment config
  - Scope: enable staged rollout for runs and presence
  - Estimate: 1d

### Epic S: Stability and Sync Hardening
- S1 Conflict detection in BFF (base_revision + 409)
  - Scope: add revision checks to project and graph updates
  - Estimate: 2d
- S2 Client conflict UI
  - Scope: conflict modal, compare and copy workflow
  - Estimate: 2d
- S3 Offline write queue
  - Scope: IndexedDB queue, retry on reconnect
  - Estimate: 3d
- S4 Save semantics separation
  - Scope: content vs metadata dirty flags, throttle
  - Estimate: 2d
- S5 Cancel-run cleanup
  - Scope: clear timers, ignore late completions, call cancel endpoint
  - Estimate: 1d
- S6 Sync tests
  - Scope: offline replay, conflict handling, cancel-run tests
  - Estimate: 2d

### Epic G: Graph UX Overhaul
- G1 Persist node positions
  - Scope: add position model and save on update
  - Estimate: 2d
- G2 Drag nodes
  - Scope: pointer events + optimistic UI update
  - Estimate: 2d
- G3 Link creation and editing
  - Scope: link modal and edit panel
  - Estimate: 3d
- G4 Layout initialization
  - Scope: stable initial layout (d3-force or dagre)
  - Estimate: 2d
- G5 Hit-testing reliability
  - Scope: container bounds, selection logic, tests
  - Estimate: 1d
- G6 Graph tests
  - Scope: drag, link creation, selection tests
  - Estimate: 2d

### Epic W: Writer Flow Upgrades
- W1 Template library
  - Scope: templates + "new from template" UI
  - Estimate: 2d
- W2 Outline model and UI
  - Scope: outline tree model + editor panel
  - Estimate: 3d
- W3 Outline to draft
  - Scope: basic expansion into document content
  - Estimate: 2d
- W4 Export formats
  - Scope: Markdown export and PDF pipeline
  - Estimate: 3-4d
- W5 Revision history
  - Scope: snapshot store + diff and restore UI
  - Estimate: 4d
- W6 Writer tests
  - Scope: templates, outline, export, revisions
  - Estimate: 3d

### Epic A: Agent Workflow Integration
- A1 Run endpoints and job queue
  - Scope: create, status, cancel, result storage
  - Estimate: 3d
- A2 Run UI
  - Scope: list runs, status, cancel button
  - Estimate: 2d
- A3 Result insertion workflow
  - Scope: preview diff, apply or discard
  - Estimate: 3d
- A4 Telemetry capture
  - Scope: latency, token count, cost collection + display
  - Estimate: 2d
- A5 Agent tests
  - Scope: run lifecycle and apply result
  - Estimate: 2d

### Epic C: Collaboration
- C1 Comments
  - Scope: anchors, threads, resolve workflow
  - Estimate: 4d
- C2 Activity log
  - Scope: show history of edits, runs, graph changes
  - Estimate: 2d
- C3 Presence
  - Scope: online list, typing indicator
  - Estimate: 3d
- C4 Live cursors (optional)
  - Scope: broadcast cursor positions, render in UI
  - Estimate: 3d
- C5 Permissions
  - Scope: enforce access rules for comments and presence
  - Estimate: 2d
- C6 Collaboration tests
  - Scope: comment flow, presence join/leave
  - Estimate: 3d

## Milestones (Rough)
- Milestone 1: Foundations + Sync Hardening (F0 + S) ~= 13-15d
- Milestone 2: Graph UX (G) ~= 12d
- Milestone 3: Writer Flow (W) ~= 14-16d
- Milestone 4: Agent Runs (A) ~= 12d
- Milestone 5: Collaboration (C) ~= 17d

## Open Questions
- Are we allowed to add a server-side PDF renderer now?
- Which presence transport is preferred (SSE vs WS)?
- Do we need CRDT/OT for future co-editing, or is revision history enough?

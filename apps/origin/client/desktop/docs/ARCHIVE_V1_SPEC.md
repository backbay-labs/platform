# Cyntra Archive V1 Specification

**Version:** 1.0  
**Status:** Draft  
**Owner:** Cyntra Desktop  
**Date:** 2026-01-12

---

## Executive Summary

Archive V1 rebuilds the Library mode as a single, cohesive knowledge vault driven by CocoIndex.
It replaces fragmented sub-apps with one unified layout, removes Immersa, and introduces a scope
switch for global vs per-project browsing. The UI is rebuilt from first principles to match the
Forge aesthetic: quiet glass, ember accents, and a focus on content over chrome.

---

## Goals

1. Single Archive experience with a consistent layout and interaction model.
2. CocoIndex is required in V1 for search, memory, and artifact discovery.
3. Scope toggle between Global and Project views.
4. Visual alignment with Forge (palette, surface depth, capsule behavior).
5. Minimize navigation layers and remove duplicate Archive-within-Archive UI.

## Non-goals

- Immersa integration inside Archive (deferred).
- Offline browsing without CocoIndex (V1 is index-driven).
- Full asset editing or authoring inside Archive.

---

## Primary Jobs

1. Find assets, memories, and runs fast.
2. Inspect details without leaving context.
3. Save and reuse curated views (collections).
4. Switch between global and per-project knowledge quickly.

---

## Information Architecture

Archive becomes a single app view with one layout and consistent controls:

```
Header: [Archive] [Scope: Global/Project] [Search] [Quick Actions]
Left:   Collections + Lenses
Center: Results (grid/list, mixed types)
Right:  Inspector (asset/run/memory detail)
```

Navigation changes:
- Archive mode points to a single ArchiveView (no sub-app tabs).
- Immersa is removed from Library mode.
- Viewer becomes an inspector panel/modal within Archive (not a standalone app in Library).

---

## Data Model (V1)

### Core Entities

```
ArchiveEntity {
  id: string
  kind: "asset" | "memory" | "run"
  title: string
  subtitle?: string
  repo_path?: string
  created_at?: string
  updated_at?: string
  score?: number
  tags?: string[]
  related_issue_id?: string
}
```

### Collections

Collections are saved search presets and pinned items.

```
ArchiveCollection {
  id: string
  title: string
  scope: "global" | "project"
  query: string
  filters: Record<string, string | number | boolean | string[]>
  pinned_entity_ids: string[]
  created_at: string
  updated_at: string
}
```

Storage:
- Global collections stored in localStorage.
- Project collections stored in `.cyntra/archive/collections.json` under the active project root.

---

## CocoIndex Requirements

Archive V1 depends on these query handlers:
- `search_artifacts`
- `search_runs`
- `search_memories`
- `get_memory`

### Query Args

Archive uses the `[CYNTRA_ARGS]` block to pass deterministic filters.

Required args by view:
- `k`, `per_chunk_k` for search depth
- `repo_path_prefix` for project scoping (artifacts and memories)
- `project_root` filter for runs (requires kernel support)
- `visibility`, `status` for memories
- `issue_id`, `toolchain` for focused views

### Kernel changes required

1. Add `project_root` filtering to `search_runs` using `run_meta.project_root`.
2. Return `project_root` in `search_runs` results for client filtering.
3. Add `repo_path_prefix` filtering to `search_memories` (matches `repo_path`).

---

## Scope Behavior

Archive supports two scopes:

1. Global
   - Search across the full indexed repo.
   - No filters added by default.

2. Project
   - Requires an active project.
   - Artifacts: query `.cyntra` and `fab/worlds` prefixes and merge results.
   - Memories: filter to `.cyntra/memories`.
   - Runs: add `project_root=<activeProject.root>`.

If no active project is selected:
- Scope defaults to Global.
- Project scope toggle is disabled with a tooltip.

---

## UI Behavior

### Header
- Title: "Archive"
- Scope toggle: Global / Project
- Search input: global search across selected scope
- Quick actions: New collection, refresh index, open settings

### Left Rail
- Collections list (saved views).
- Lenses (facets) based on query results:
  - Type (asset, memory, run)
  - Status (pass/fail, memory status)
  - Tags
  - Issue
  - Toolchain

### Results Center
- Default view: mixed results, grouped by type.
- Toggle: Grid (assets) or List (all types).
- Infinite scroll with virtualized rows.

### Inspector
Contextual panels:
- Asset: preview, stats, gate verdicts, related runs.
- Memory: markdown content, citations, metadata.
- Run: command, status, outputs, related artifacts and issues.

---

## States

1. CocoIndex offline (blocking)
   - Show status, server URL input, and start command.
2. Loading
   - Skeletons in results and inspector.
3. Empty results
   - Clear message and suggested queries.
4. Error
   - Inline error with retry.

---

## Visual Direction

- Forge palette and glass surfaces.
- Fewer nested panels, more open negative space.
- Consistent capsule sizes and hover behavior.
- Ember and molten highlights for selection.
- No duplicate Archive nav within Archive.

---

## Implementation Plan

1. Create `ArchiveView` shell layout with left/center/right columns.
2. Build `ArchiveService` wrapper around CocoIndex query handlers.
3. Add scope switch and query arg encoding (global vs project).
4. Replace Gallery, Memory, Search entry points with ArchiveView.
5. Remove Immersa from Library mode.
6. Wire collections storage (global localStorage, project file).
7. Add inspector detail panels for asset, run, memory.
8. Add empty/offline/error states and QA fixtures.

---

## Acceptance Criteria

1. Archive is a single view under Library mode.
2. CocoIndex is required and surfaced clearly when offline.
3. Global and Project scopes work as defined, with correct filters.
4. Immersa is not accessible from Library mode.
5. User can search, inspect, and save collections in one flow.
6. Visuals match Forge palette and dock aesthetic.

---

## Test Plan

- Unit: query arg encoding and scope filter selection.
- Component: ArchiveView renders all primary states.
- Integration: CocoIndex query handlers return data and filter by scope.
- Visual: snapshot tests for Archive header, results, and inspector.

---

## Open Questions

1. Should Viewer remain as a standalone tool outside Archive, or only as an inspector panel?
2. Should collections sync across machines, or remain local in V1?

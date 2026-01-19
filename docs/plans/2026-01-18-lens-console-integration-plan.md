# Lens + Console Integration Plan

**Status:** Draft
**Date:** 2026-01-18
**Owner:** Backbay Web
**Depends on:** `lens-console-primitives.md` (completed)

---

## Overview

This plan covers three parallel workstreams to take the Lens + Console primitives from prototype to production:

| Workstream | Goal | Deliverable |
|------------|------|-------------|
| **A. Make it real** | Wire signals to BFF data, execute actions | Live signal computation from runs/jobs |
| **B. Make it shippable** | Demo page + polish | Interactive demo at `/demo/lens` |
| **C. Make it extensible** | Lens plugin runtime | Sandboxed plugin execution with examples |

**Target:** A first-time user can understand "what matters next" and take one action within 30 seconds (per spec).

---

## Part A: Make It Real

### A1. Signal Source Service

Create a service that computes signals from BFF data.

**File:** `src/lib/signals/sources.ts`

```typescript
interface SignalSource {
  /** Compute signals for a node from BFF data */
  computeNodeSignals(nodeId: string, data: NodeData): Partial<Signals>;

  /** Subscribe to signal updates via SSE */
  subscribe(nodeIds: string[], onUpdate: (nodeId: string, signals: Partial<Signals>) => void): () => void;
}

interface NodeData {
  runs: CreatorRun[];
  jobs: OpsJob[];
  liveEvents: LiveEvent[];
  comments: CommentThread[];
}
```

**Signal computation rules:**

| Signal | Source | Formula |
|--------|--------|---------|
| `urgency` | Jobs with `priority: high`, overdue runs | `high_priority_jobs.length * 0.3 + overdue_count * 0.4` |
| `confidence` | Run verdicts, gate status | `passed_runs / total_runs` or `gate_status === 'pass' ? 1 : 0.3` |
| `drift` | Plan revision vs current state | Use `combinedSimilarity()` from primitives |
| `effort` | Open jobs, estimated cost | `open_jobs.length / 10 + cost_estimate / 100` |
| `cost` | Run cost, job cost estimates | `total_cost_usd / budget_threshold` |
| `status` | Run/job status | Map `running` → `running`, `failed` → `failed`, stale threshold → `stale` |

### A2. SSE Signal Stream Hook

**File:** `src/hooks/useSignalStream.ts`

```typescript
interface UseSignalStreamOptions {
  projectId: string;
  nodeIds: string[];
  /** Poll interval for non-SSE fallback (ms) */
  pollInterval?: number;
}

interface UseSignalStreamResult {
  signals: Record<string, SignalMap>;
  statuses: Record<string, NodeStatus>;
  isConnected: boolean;
  error: Error | null;
}

function useSignalStream(options: UseSignalStreamOptions): UseSignalStreamResult;
```

**Implementation:**
1. Connect to `/live/stream` SSE endpoint
2. Filter events by `ref.entity_id` matching `nodeIds`
3. On event, recompute affected node's signals
4. Update lensStore via `setNodeSignals()`
5. Fallback to polling if SSE fails

### A3. Action Executors

**File:** `src/lib/signals/actions.ts`

Wire each action type to BFF operations:

| Action | BFF Operation | Endpoint |
|--------|--------------|----------|
| `rerun` | Create new run with same params | `POST /projects/:id/runs` |
| `resolve` | Mark comment resolved / complete job | `PATCH /comments/:id` or `PATCH /ops/jobs/:id` |
| `defer` | Lower job priority | `PATCH /ops/jobs/:id { priority: 'low' }` |
| `annotate` | Create comment thread | `POST /projects/:id/comments` |
| `split` | Create child jobs | `POST /ops/jobs` (multiple) |
| `link` | Update node relationships | `POST /nodes` with edge data |
| `pin` | Client-side only | Store in lensStore |
| `focus` | Client-side only | Store in lensStore |

```typescript
interface ActionExecutor {
  execute(action: Action): Promise<ActionResult>;
  canUndo(action: Action): boolean;
  undo(action: Action): Promise<void>;
}

interface ActionResult {
  success: boolean;
  message: string;
  /** New entity IDs created */
  createdIds?: string[];
  /** Optimistic update to apply immediately */
  optimisticUpdate?: Partial<SignalMap>;
}
```

### A4. Optimistic Updates

For responsive UX, apply optimistic updates before server confirms:

1. `rerun` → Immediately set `status: 'running'`, show halo
2. `resolve` → Immediately set `confidence: 1`, `urgency: 0`
3. `defer` → Immediately reduce `urgency` by 0.5

Rollback on error with toast notification.

---

## Part B: Make It Shippable

### B1. Demo Page

**File:** `src/app/demo/lens/page.tsx`

Interactive demo with:
- Sample graph (5-7 nodes, mix of statuses)
- Pre-computed signals showing urgent/drifted/stable states
- Working hover → click → action flow
- Console showing all three states

**Layout:**
```
┌─────────────────────────────────────────────────────────┐
│  Demo: Lens + Console                    [Reset] [Docs] │
├─────────────────────────────────────────────────────────┤
│                                                         │
│                    ┌─────────┐                          │
│                    │ SignalLens                         │
│                    │ (full component)                   │
│                    │                                    │
│                    │                                    │
│                    │   ┌──────────────┐                 │
│                    │   │ LensConsole  │                 │
│                    │   └──────────────┘                 │
│                    └─────────┘                          │
│                                                         │
├─────────────────────────────────────────────────────────┤
│  Signal Inspector (dev mode)                            │
│  ┌─────────────────────────────────────────────────────┐│
│  │ Selected: node-3                                    ││
│  │ urgency: 0.72  confidence: 0.45  drift: 0.38       ││
│  │ status: stale  disclosure: L2                      ││
│  └─────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────┘
```

### B2. Demo Data Generator

**File:** `src/app/demo/lens/demoData.ts`

Generate realistic demo scenarios:

```typescript
type DemoScenario = 'calm' | 'urgent' | 'mixed' | 'failure';

function generateDemoGraph(scenario: DemoScenario): {
  graph: GraphSnapshot;
  signals: Record<string, Partial<SignalMap>>;
  statuses: Record<string, NodeStatus>;
};
```

**Scenarios:**
- `calm`: All nodes stable, low signals, console shows "Stable. All nodes within thresholds."
- `urgent`: 2 nodes with high urgency, 1 drifted, console highlights attention needed
- `mixed`: Realistic mix of states, shows progressive disclosure value
- `failure`: 1 failed node, shows error handling and rerun suggestion

### B3. Guided Walkthrough

Optional onboarding overlay:

1. "This is the Lens. Glowing nodes need attention." (highlight urgent nodes)
2. "Hover to see why." (prompt hover, show L1 transition)
3. "Click to focus and see options." (prompt click, show L2)
4. "Press Enter to act." (show L3 command state)
5. "Press Escape to zoom out." (return to L0)

Store completion in localStorage, show "Show walkthrough" button for repeat.

### B4. Polish Items

- [ ] Smooth camera transitions on focus (currently instant)
- [ ] Pulse animation performance (use GPU-accelerated transforms)
- [ ] Console auto-scroll on new messages
- [ ] Keyboard navigation (Tab between nodes, arrow keys for actions)
- [ ] Touch support (tap = click, long-press = hover)
- [ ] Reduce motion preference support
- [ ] Dark/light theme consistency (currently dark-only)

### B5. Documentation

**File:** `docs/specs/backbay/lens-console-usage.md`

- Quick start: How to add SignalLens to a page
- Props reference: All SignalLens props with examples
- Signal computation: How to provide custom signals
- Action handling: How to wire actions to your backend
- Theming: How to customize colors/tokens

---

## Part C: Make It Extensible

### C1. Plugin Runtime

**File:** `src/lib/signals/pluginRuntime.ts`

Execute lens plugins in sandboxed Web Workers.

```typescript
interface PluginRuntime {
  /** Register a plugin from URL or inline code */
  register(id: string, source: string | URL): Promise<void>;

  /** Execute plugin and get output */
  execute(id: string, input: LensPluginInput): Promise<LensPluginOutput>;

  /** Unregister plugin */
  unregister(id: string): void;
}

interface PluginRuntimeOptions {
  /** Max execution time per update (ms) */
  timeout: number;
  /** Max output payload size (bytes) */
  maxPayloadSize: number;
  /** Allow network access */
  allowNetwork: boolean;
}
```

**Sandboxing constraints (from spec):**
- Run in Web Worker with no DOM access
- Disallow network unless explicitly granted
- 16ms timeout per update (target 60fps)
- Max 10KB output payload
- Strip unsafe content from labels/annotations

### C2. Plugin Contract Validation

**File:** `src/lib/signals/pluginValidation.ts`

Validate plugin outputs against schema:

```typescript
function validatePluginOutput(output: unknown): {
  valid: boolean;
  errors: string[];
  sanitized: LensPluginOutput;
};
```

**Validation rules:**
- `overlays[].nodeId` must exist in input graph
- `overlays[].color` must be valid CSS color
- `overlays[].label` max 100 chars, no HTML
- `suggestions[].reason` max 200 chars
- `softActions[].type` must be `proposeLink` or `proposeSplit`

### C3. Plugin Host Component

**File:** `src/components/three/lens-signals/PluginHost.tsx`

React component that manages plugin lifecycle:

```typescript
interface PluginHostProps {
  plugins: Array<{ id: string; source: string | URL }>;
  input: LensPluginInput;
  onOutput: (pluginId: string, output: LensPluginOutput) => void;
  onError: (pluginId: string, error: Error) => void;
}
```

### C4. Example Plugins

Create 2-3 example plugins to demonstrate the contract:

**Plugin 1: Urgency Highlighter**
```typescript
// Highlights top N most urgent nodes
export function process(input: LensPluginInput): LensPluginOutput {
  const sorted = Object.entries(input.nodeSignals)
    .sort((a, b) => b[1].urgency - a[1].urgency)
    .slice(0, 3);

  return {
    overlays: sorted.map(([nodeId, signals]) => ({
      nodeId,
      color: `hsl(${50 - signals.urgency * 45}, 75%, 55%)`,
      annotation: signals.urgency > 0.7 ? '!' : undefined,
    })),
    suggestions: sorted.map(([nodeId]) => ({
      nodeId,
      reason: 'High urgency - consider prioritizing',
    })),
  };
}
```

**Plugin 2: Drift Detector**
```typescript
// Shows drift paths between related nodes
export function process(input: LensPluginInput): LensPluginOutput {
  const drifted = Object.entries(input.nodeSignals)
    .filter(([_, s]) => s.drift > 0.3);

  return {
    overlays: drifted.map(([nodeId]) => ({
      nodeId,
      annotation: '~',
    })),
    suggestions: drifted.map(([nodeId, signals]) => ({
      nodeId,
      reason: `Drifted ${Math.round(signals.drift * 100)}% from plan`,
    })),
    softActions: drifted.map(([nodeId]) => ({
      type: 'proposeSplit',
      targetId: nodeId,
      reason: 'Consider splitting to reduce scope',
    })),
  };
}
```

**Plugin 3: Cost Monitor**
```typescript
// Warns about high-cost nodes
export function process(input: LensPluginInput): LensPluginOutput {
  const expensive = Object.entries(input.nodeSignals)
    .filter(([_, s]) => s.cost > 0.5);

  return {
    overlays: expensive.map(([nodeId, signals]) => ({
      nodeId,
      label: `$${Math.round(signals.cost * 100)}`,
    })),
    suggestions: expensive.map(([nodeId]) => ({
      nodeId,
      reason: 'High cost - review before running',
    })),
  };
}
```

### C5. Plugin Registry

**File:** `src/lib/signals/pluginRegistry.ts`

Simple registry for discovering and loading plugins:

```typescript
interface PluginMetadata {
  id: string;
  name: string;
  description: string;
  author: string;
  version: string;
  source: string | URL;
}

interface PluginRegistry {
  list(): PluginMetadata[];
  get(id: string): PluginMetadata | undefined;
  register(metadata: PluginMetadata): void;
  unregister(id: string): void;
}
```

Built-in plugins registered by default, users can add custom.

---

## Implementation Order

### Phase 1: Foundation (A1-A2)
1. Signal source service with computation rules
2. SSE hook for live updates
3. Wire to lensStore

**Validates:** Signals update in real-time from BFF data

### Phase 2: Actions (A3-A4)
4. Action executors for each type
5. Optimistic updates
6. Wire to LensConsole callbacks

**Validates:** User can rerun a node and see status change

### Phase 3: Demo (B1-B3)
7. Demo page with sample graph
8. Demo data generator
9. Guided walkthrough

**Validates:** First-time user completes action in <30s

### Phase 4: Polish (B4-B5)
10. Camera transitions, animations
11. Keyboard/touch support
12. Documentation

**Validates:** Production-ready UX

### Phase 5: Plugins (C1-C5)
13. Plugin runtime with sandboxing
14. Contract validation
15. Example plugins
16. Plugin registry

**Validates:** Third-party plugin runs without breaking host

---

## File Summary

### New Files

| Path | Purpose |
|------|---------|
| `src/lib/signals/sources.ts` | Signal computation from BFF data |
| `src/lib/signals/actions.ts` | Action executors |
| `src/lib/signals/pluginRuntime.ts` | Sandboxed plugin execution |
| `src/lib/signals/pluginValidation.ts` | Output schema validation |
| `src/lib/signals/pluginRegistry.ts` | Plugin discovery |
| `src/hooks/useSignalStream.ts` | SSE subscription hook |
| `src/components/three/lens-signals/PluginHost.tsx` | Plugin lifecycle component |
| `src/app/demo/lens/page.tsx` | Interactive demo page |
| `src/app/demo/lens/demoData.ts` | Demo scenario generator |
| `src/app/demo/lens/Walkthrough.tsx` | Onboarding overlay |
| `docs/specs/backbay/lens-console-usage.md` | Usage documentation |

### Modified Files

| Path | Change |
|------|--------|
| `src/lib/signals/index.ts` | Export new modules |
| `src/components/three/graph-lens/SignalLens.tsx` | Add plugin support prop |
| `src/components/shared/Console/LensConsole.tsx` | Add action result feedback |

---

## Success Criteria

| Metric | Target | Measurement |
|--------|--------|-------------|
| First action time | <30s | Stopwatch on demo page |
| Signal update latency | <100ms | Performance.now() in SSE handler |
| Plugin execution time | <16ms | Worker postMessage round-trip |
| Demo completion rate | >80% | Analytics on walkthrough completion |

---

## Open Questions

1. **Plugin distribution:** Should plugins be loaded from URLs or bundled? Start with bundled, add URL loading later.

2. **Offline support:** Which actions work offline? `pin`, `focus` yes; `rerun`, `resolve` require network.

3. **Multi-user presence:** Should SignalLens show who else is viewing? Defer to collaboration module.

4. **Plugin permissions:** Granular permissions (network, storage) or all-or-nothing? Start simple.

---

## Dependencies

- BFF `/live/stream` SSE endpoint (exists)
- BFF `/projects/:id/runs` POST endpoint (exists)
- BFF `/ops/jobs/:id` PATCH endpoint (exists)
- Web Worker support (all modern browsers)

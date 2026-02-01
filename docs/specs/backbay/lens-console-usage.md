# Lens + Console Usage Guide

This guide explains how to integrate the SignalLens and LensConsole components into your Backbay pages. These components implement a progressive-disclosure interaction model where complexity is revealed only when the user signals interest.

**Spec reference**: `docs/specs/backbay/lens-console-primitives.md`

---

## Quick Start

Add a SignalLens to any page with minimal configuration:

```tsx
'use client';

import { SignalLens } from '@/components/three/graph-lens/SignalLens';
import type { GraphSnapshot } from '@/components/three/graph/types';

// Define your graph data
const graph: GraphSnapshot = {
  nodes: [
    { id: 'node-1', label: 'Task A', category: 'task', weight: 1 },
    { id: 'node-2', label: 'Task B', category: 'task', weight: 0.8 },
  ],
  edges: [
    { id: 'e1', source: 'node-1', target: 'node-2', type: 'depends_on' },
  ],
};

export default function MyPage() {
  return (
    <div style={{ height: '520px' }}>
      <SignalLens graph={graph} />
    </div>
  );
}
```

This renders a 3D graph visualization with:
- Automatic fibonacci spiral layout
- Built-in Console at the bottom
- Progressive disclosure (L0 glance by default)

---

## Props Reference

### SignalLens Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `graph` | `GraphSnapshot` | **(required)** | Graph data: nodes and edges |
| `nodeSignals` | `Record<string, Partial<SignalMap>>` | `{}` | Signal values (0-1) per node |
| `nodeStatuses` | `Record<string, NodeStatus>` | `{}` | Discrete status per node |
| `layout` | `'fibonacci' \| 'force' \| 'ring' \| 'custom'` | `'fibonacci'` | Layout algorithm |
| `disclosureConfig` | `Partial<DisclosureConfig>` | Default config | Override disclosure timings |
| `showConsole` | `boolean` | `true` | Show the LensConsole |
| `className` | `string` | - | Custom CSS class |
| `onAction` | `(type, targetId, targetId2?) => void` | - | Action execution callback |
| `onNodeSelect` | `(nodeId \| null) => void` | - | Selection change callback |
| `onNodeDoubleClick` | `(nodeId) => void` | - | Double-click callback |

#### GraphSnapshot Structure

```ts
interface GraphSnapshot {
  nodes: Array<{
    id: string;
    label: string;
    category?: string;  // For grouping/coloring
    weight?: number;    // 0-1, affects size
  }>;
  edges: Array<{
    id: string;
    source: string;     // Node ID
    target: string;     // Node ID
    type?: string;      // 'requires' | 'relates' | 'suggested' | 'default'
  }>;
}
```

### LensConsole Props

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `className` | `string` | - | Custom CSS class |
| `onAction` | `(type, targetId, targetId2?) => void` | - | Action callback |
| `actionLabels` | `Partial<Record<ActionType, string>>` | Default labels | Custom action button labels |

### DisclosureConfig

| Property | Type | Default | Description |
|----------|------|---------|-------------|
| `hoverDwellMs` | `number` | `700` | Time before hover triggers L1 |
| `maxGlanceNodes` | `number` | `5` | Max nodes highlighted at L0 |
| `focusHops` | `number` | `2` | Subgraph depth at L2 |
| `maxConsoleActions` | `number` | `3` | Max suggestions shown |

---

## Signal Computation

### Using Built-in Sources

The `createSignalSource()` factory computes signals from your BFF data:

```tsx
import { createSignalSource, type NodeData } from '@/lib/signals';

// Create a signal source (optionally with custom budget threshold)
const signalSource = createSignalSource(/* budgetThreshold: 100 */);

// Compute signals for a node
const nodeData: NodeData = {
  runs: myRuns,      // CreatorRun[]
  jobs: myJobs,      // Job[]
  liveEvents: [],    // LiveEvent[]
  comments: [],      // CommentThread[]
};

const signals = signalSource.computeNodeSignals('node-1', nodeData);
// Returns: { urgency, confidence, drift, effort, cost }
```

**Signal formulas**:

| Signal | Formula |
|--------|---------|
| `urgency` | `high_priority_jobs * 0.3 + overdue_count * 0.4 + recent_failures * 0.2` |
| `confidence` | `passed_runs / total_runs` or gate pass rate |
| `drift` | `1 - combined_similarity(current, previous)` |
| `effort` | `open_jobs / 10 + cost_estimate / 100` |
| `cost` | `total_cost_usd / budget_threshold` |
| `risk` | (derived) `urgency * (1 - confidence)` |

### Custom Signal Providers

Compute your own signals by providing them directly:

```tsx
const nodeSignals: Record<string, Partial<SignalMap>> = {
  'node-1': {
    urgency: 0.7,     // 0-1, how time-sensitive
    confidence: 0.8,  // 0-1, how reliable
    drift: 0.3,       // 0-1, plan vs reality divergence
    effort: 0.5,      // 0-1, remaining work
    cost: 0.2,        // 0-1, resource pressure
  },
  'node-2': {
    urgency: 0.2,
    confidence: 0.95,
    // Other signals default to calm values
  },
};

<SignalLens graph={graph} nodeSignals={nodeSignals} />
```

**Signal defaults (calm state)**:
```ts
const DEFAULT_SIGNALS = {
  urgency: 0,
  confidence: 1,
  drift: 0,
  effort: 0,
  focus: 0,
  cost: 0,
};
```

### SSE Integration

Use `useSignalStream()` for real-time signal updates via Server-Sent Events:

```tsx
import { useSignalStream } from '@/hooks/useSignalStream';

function LiveLens({ projectId, graph }) {
  const nodeIds = graph.nodes.map(n => n.id);

  const { signals, statuses, isConnected, error, reconnect } = useSignalStream({
    projectId,
    nodeIds,
    pollInterval: 5000,  // Fallback polling (default)
    enabled: true,
  });

  return (
    <>
      {error && <div>Connection error. <button onClick={reconnect}>Retry</button></div>}
      <SignalLens
        graph={graph}
        nodeSignals={signals}
        nodeStatuses={statuses}
      />
    </>
  );
}
```

**Features**:
- Automatic SSE connection with exponential backoff
- Fallback to polling when SSE fails
- Filters events by subscribed node IDs
- Auto-computes derived signals (risk)

---

## Action Handling

### Built-in Actions

The system supports 8 action types:

| Action | Shortcut | Description | BFF Required |
|--------|----------|-------------|--------------|
| `focus` | click | Center and reveal details | No |
| `pin` | `p` | Keep in view across layout changes | No |
| `link` | `l` | Create relationship between nodes | Yes |
| `split` | `s` | Break node into child tasks | Yes |
| `resolve` | `r` | Mark complete/stable | Yes |
| `defer` | `d` | Snooze, reduce urgency | Yes |
| `rerun` | Enter | Trigger agent run | Yes |
| `annotate` | `c` | Add comment/note | Yes |

### Wiring to Your Backend

Use the `onAction` callback to handle actions:

```tsx
import { executeAction, createAction, type ActionContext } from '@/lib/signals';

function MyLens({ graph, projectId }) {
  const handleAction = async (
    type: ActionType,
    targetId: string,
    targetId2?: string
  ) => {
    // Create an action object
    const action = createAction(type, targetId, { targetId2 });

    // Define context for BFF calls
    const context: ActionContext = {
      projectId,
      userId: currentUser.id,
      payload: {
        // For rerun
        agentId: targetId,
        toolchain: 'claude',
        // For annotate
        content: 'My note',
        // For split
        splitTargets: ['subtask-1', 'subtask-2'],
      },
    };

    // Execute (handles routing to correct BFF endpoint)
    const result = await executeAction(action, context);

    if (result.success) {
      console.log(result.message);
      // Created resources in result.createdIds
    } else {
      console.error(result.message);
    }
  };

  return <SignalLens graph={graph} onAction={handleAction} />;
}
```

**ActionResult shape**:
```ts
interface ActionResult {
  success: boolean;
  message: string;
  createdIds?: string[];           // IDs of created resources
  optimisticUpdate?: Partial<SignalMap>;  // Immediate signal changes
}
```

### Optimistic Updates

Use `useOptimisticSignals()` for instant UI feedback before server confirmation:

```tsx
import { useOptimisticSignals } from '@/hooks/useOptimisticSignals';
import { createAction, type ActionContext } from '@/lib/signals';

function OptimisticLens({ graph, projectId }) {
  const { executeWithOptimism, isPending } = useOptimisticSignals({
    onError: (action, error) => {
      toast.error(`${action.type} failed: ${error.message}`);
    },
    onSuccess: (action, result) => {
      toast.success(result.message);
    },
  });

  const handleAction = async (type: ActionType, targetId: string) => {
    const action = createAction(type, targetId);
    const context: ActionContext = { projectId };

    // This applies optimistic updates immediately, then confirms/rollbacks
    await executeWithOptimism(action, targetId, context);
  };

  return <SignalLens graph={graph} onAction={handleAction} />;
}
```

**Optimistic update rules**:

| Action | Immediate Effect |
|--------|------------------|
| `rerun` | status: 'running', urgency: 0.7, confidence: 0.5 |
| `resolve` | confidence: 1, urgency: 0 |
| `defer` | urgency reduced by 0.5 |
| `focus` | focus: 1.0 |
| `pin` | focus: 0.8 |
| `split` | effort: 0.8, confidence: 0.6 |

On error, the hook automatically rolls back to the previous state.

---

## Progressive Disclosure

### The 4 Layers

SignalLens implements a 4-layer progressive disclosure model:

| Layer | Trigger | Lens Shows | Console Shows |
|-------|---------|------------|---------------|
| **L0 Glance** | Default view | Minimal labels, top 3-5 urgent nodes highlighted | One-line summary |
| **L1 Hover** | 700ms hover dwell | Label, top signal chip, path hints | "Why it matters" + 1 suggestion |
| **L2 Focus** | Click/select | Local subgraph (1-2 hops), signal badges | 3-line detail + all actions |
| **L3 Command** | Choose action | Action preview | Apply/Cancel confirmation |

**Example flow**:
1. User sees calm graph (L0)
2. Hovers on glowing node, waits 700ms (L1)
3. Console shows: "This node is drifting. Last run 2h ago."
4. User clicks to select (L2)
5. Console offers: "Rerun with latest inputs" button
6. User presses Enter (L3)
7. Console shows: "Apply / Cancel"
8. User confirms, node shows running halo

### Controlling Disclosure

Use `useLensStore()` to programmatically control disclosure:

```tsx
import { useLensStore } from '@/state/lensStore';

function MyComponent() {
  // Read current state
  const layer = useLensStore((s) => s.disclosureLayer);
  const focus = useLensStore((s) => s.focus);

  // Get actions
  const setDisclosureLayer = useLensStore((s) => s.setDisclosureLayer);
  const selectNode = useLensStore((s) => s.selectNode);
  const clearFocus = useLensStore((s) => s.clearFocus);
  const showAssist = useLensStore((s) => s.showAssist);

  // Programmatically focus a node
  const focusOnNode = (nodeId: string) => {
    selectNode(nodeId);  // Sets layer to L2
    showAssist(
      'This task needs attention.',
      { action: 'rerun', targetId: nodeId, reason: 'Sync with latest changes' }
    );
  };

  // Return to glance view
  const reset = () => {
    clearFocus();  // Returns to L0
  };

  return (
    <div>
      <span>Current layer: {layer}</span>
      <button onClick={() => focusOnNode('task-1')}>Focus Task 1</button>
      <button onClick={reset}>Reset View</button>
    </div>
  );
}
```

**Store state shape**:
```ts
interface LensState {
  disclosureLayer: 'L0' | 'L1' | 'L2' | 'L3';
  disclosureConfig: DisclosureConfig;
  focus: {
    selectedNodeId: string | null;
    hoveredNodeId: string | null;
    activeClusterId: string | null;
    hoverStartTime: number | null;
  };
  consoleState: 'passive' | 'assist' | 'command';
  consoleMessage: ConsoleMessage | null;
  actionHistory: Action[];
  pendingAction: Action | null;
  nodeSignals: Record<string, SignalMap>;
  edgeSignals: Record<string, Partial<SignalMap>>;
}
```

---

## Theming

### Signal Tokens

Signals map to visual tokens consistently across the UI:

| Token | Signal Source | Mapping |
|-------|---------------|---------|
| `color` | urgency | Hue 50 (yellow) -> 5 (red) |
| `opacity` | confidence | 0.45 (low) -> 1.0 (high) |
| `pulse` | urgency | Period 3.0s (low) -> 1.2s (high) |
| `dash` | drift | Solid (low) -> dashed (high) |
| `glow` | focus | No glow -> radius 0.45, opacity 0.6 |
| `badge` | cost, risk | Console indicator |

**Status colors** (override signal-driven styles):
```ts
const STATUS_COLORS = {
  ok: '#7aa2f7',       // Blue
  running: '#f2c96b',  // Yellow
  failed: '#dc143c',   // Red
  stale: '#9aa4b4',    // Gray
};
```

### Customizing Colors

Use the token functions to get CSS values:

```tsx
import {
  urgencyToColor,
  confidenceToOpacity,
  driftToDashArray,
  focusToBoxShadow,
  urgencyToPulseAnimation,
  computeNodeTokens,
  signalsToCSSVars,
} from '@/lib/signals';

// Get individual tokens
const color = urgencyToColor(0.8);           // 'hsl(14, 75%, 55%)'
const opacity = confidenceToOpacity(0.5);    // 0.725
const dash = driftToDashArray(0.6);          // '0.154 0.208'
const shadow = focusToBoxShadow(1.0);        // '0 0 18px rgba(212, 168, 75, 0.6)'

// Get all tokens for a node
const tokens = computeNodeTokens(
  { urgency: 0.7, confidence: 0.8, drift: 0.2, effort: 0.5, focus: 0.3, cost: 0.1, risk: 0.14 },
  'running'  // Optional status override
);
// Returns: { color, opacity, boxShadow, animation, borderColor? }

// Generate CSS custom properties
const cssVars = signalsToCSSVars(signalMap);
// Returns: { '--signal-urgency': '0.700', '--urgency-hue': '18.5', ... }
```

**Using CSS variables**:
```tsx
<div style={signalsToCSSVars(nodeSignals)}>
  <span style={{ color: 'hsl(var(--urgency-hue), 75%, 55%)' }}>
    Urgent task
  </span>
</div>
```

---

## Demo Page

See the Lens + Console in action at `/demo/lens`.

**Features demonstrated**:
- Sample graph with 12 nodes and various signal states
- Interactive selection and hover
- Signal Inspector panel showing real-time values
- Action log tracking executed actions
- Disclosure layer indicator

**Running locally**:
```bash
cd apps/backbay/client/web
bun dev
# Open http://localhost:3000/demo/lens
```

The demo page (`src/app/demo/lens/page.tsx`) shows:
- How to structure graph data
- Providing signals and statuses
- Handling actions and logging them
- Reading disclosure state from the store

---

## Complete Example

Putting it all together:

```tsx
'use client';

import { useMemo } from 'react';
import { SignalLens } from '@/components/three/graph-lens/SignalLens';
import { useSignalStream } from '@/hooks/useSignalStream';
import { useOptimisticSignals } from '@/hooks/useOptimisticSignals';
import { createAction, type ActionContext, type ActionType } from '@/lib/signals';
import type { GraphSnapshot } from '@/components/three/graph/types';

interface Props {
  projectId: string;
  initialGraph: GraphSnapshot;
}

export function ProjectLens({ projectId, initialGraph }: Props) {
  // Get node IDs for signal subscription
  const nodeIds = useMemo(
    () => initialGraph.nodes.map(n => n.id),
    [initialGraph.nodes]
  );

  // Live signals via SSE
  const { signals, statuses, isConnected } = useSignalStream({
    projectId,
    nodeIds,
  });

  // Optimistic action handling
  const { executeWithOptimism } = useOptimisticSignals({
    onError: (action, err) => console.error(err),
  });

  // Handle actions from the console
  const handleAction = async (
    type: ActionType,
    targetId: string,
    targetId2?: string
  ) => {
    const action = createAction(type, targetId, { targetId2 });
    const context: ActionContext = { projectId };
    await executeWithOptimism(action, targetId, context);
  };

  return (
    <div style={{ height: '600px', position: 'relative' }}>
      {!isConnected && (
        <div style={{ position: 'absolute', top: 8, right: 8, color: 'orange' }}>
          Reconnecting...
        </div>
      )}
      <SignalLens
        graph={initialGraph}
        nodeSignals={signals}
        nodeStatuses={statuses}
        layout="fibonacci"
        showConsole={true}
        onAction={handleAction}
        disclosureConfig={{
          hoverDwellMs: 600,  // Faster hover response
          focusHops: 3,       // Show more context
        }}
      />
    </div>
  );
}
```

---

## See Also

- **Spec**: `docs/specs/backbay/lens-console-primitives.md` - Full specification
- **Types**: `src/types/primitives.ts` - TypeScript definitions
- **Signals**: `src/lib/signals/index.ts` - Signal computation exports
- **Store**: `src/state/lensStore.ts` - Zustand state management
- **Demo**: `src/app/demo/lens/page.tsx` - Interactive example

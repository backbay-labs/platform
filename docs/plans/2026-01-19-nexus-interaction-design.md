# Nexus Interaction Design

> Multi-level spatial workspace for visualizing and manipulating clusters, items, and their relationships.

## Overview

Nexus is a 3D spatial workspace manager that displays all active items (terminals, browser tabs, agents, industries, workcells, trades) organized into clusters. Users can drill into clusters to see spatial relationships, stack multiple sprawled clusters to see cross-cluster connections, and manipulate items directly on a hex grid floor.

### Design Principles

1. **Spatial over hierarchical** - Relationships are shown through position and connection lines, not nested folders
2. **Stacking over replacing** - Drilling down adds layers, doesn't destroy context
3. **Direct manipulation** - Drag items, click connections, dock to zones
4. **Absurdly flexible** - Multiple layout algorithms, all switchable on the fly

---

## Visual Foundation

### The Stage

```
┌─────────────────────────────────────────────────────────────────┐
│  NEXUS              [breadcrumb]           ⌘K Search    ● ● ●   │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│                    ┌─────────┐                                  │
│     ┌─────────┐    │ BACKBAY │    ┌───────────┐                │
│     │RESEARCH │    │   □  5▲ │    │ WORKCELLS │  ┌────────┐    │
│     │  ◇  3▲  │    └─────────┘    │   △  3▲   │  │ AGENTS │    │
│     └─────────┘                    └───────────┘  │  △  2▲ │    │
│                                                   └────────┘    │
│  ╔══════════════════════════════════════════════════════════╗   │
│  ║  · · · · · · · · · · · · · · · · · · · · · · · · · · · · ║   │
│  ║ · · · · · · · · · · · · · · · · · · · · · · · · · · · ·  ║   │
│  ║  · · · · · · · AMBER HEX GRID FLOOR · · · · · · · · · · ║   │
│  ║ · · · · · · · · · · · · · · · · · · · · · · · · · · · ·  ║   │
│  ╚══════════════════════════════════════════════════════════╝   │
├─────────────────────────────────────────────────────────────────┤
│ Clusters: 4  │  Items: 15  │  Active: 8       [◦ Field] [Galaxy]│
└─────────────────────────────────────────────────────────────────┘
```

### Quantum Field Floor

- **Geometry**: Hex lattice micro-grid, tilted ~70° to create floor perspective
- **Color**: Amber palette matching Backbay gold + steel theme
- **Behavior**: Always visible when Field toggle is on, no hover effects
- **Scale**: Extends to appear infinite (5x scale, positioned below/behind)

### Cluster Cards (Default State)

- Arranged horizontally like "books on a shelf"
- Z-offset for depth cascade (left cards slightly further back)
- Subtle Y-rotation based on X position (fanned book effect)
- Type icons: □ workspace, △ project, ◇ custom
- Badge shows item count
- Activity bar shows aggregate activity level

---

## Interaction States

### State 1: Galaxy View (Default)

All clusters visible as cards floating above the hex grid.

**Visual:**
- Clusters arranged in shelf layout
- Hex grid floor visible below
- No items sprawled
- Connections hidden

**Interactions:**
- Click cluster → transition to Sprawl View
- Pan/zoom camera (rotation locked)
- ⌘K opens search
- Field toggle shows/hides hex grid

---

### State 2: Sprawl View (Single Cluster Focus)

One cluster's items spread across the hex grid.

**Visual:**
```
┌─────────────────────────────────────────────────────────────────┐
│  NEXUS > WORKCELLS                                              │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  [RESEARCH]·                              ·[BACKBAY]            │
│      dim                                      dim               │
│                                                                 │
│              ┌──────┐    ┌──────┐    ┌──────┐                  │
│              │wc-01 │────│wc-02 │    │wc-03 │                  │
│              │  ●   │    │  ○   │    │  ○   │                  │
│              └──┬───┘    └──────┘    └──────┘                  │
│                 │                                               │
│                 │ connection to AGENTS cluster                  │
│                 ▼                                               │
│            ·[AGENTS]·                                           │
│                dim                                              │
│  ════════════════════════════════════════════════════════════  │
│              HEX GRID FLOOR                                     │
└─────────────────────────────────────────────────────────────────┘
```

**Transitions:**
- Focused cluster card moves to breadcrumb area (top-left)
- Other clusters dim (opacity 0.3), shrink (scale 0.6), move to edges
- Focused cluster's items animate onto hex grid
- Cross-cluster connections fade in with highlighted styling

**Item Layout Algorithms:**

| Layout | Description | Best For |
|--------|-------------|----------|
| **Grid Snap** (default) | Items snap to hex grid intersections, fill outward from center | Clean, architectural views |
| **Force-Directed** | Items float based on connection strength, organic clustering | Discovering relationship patterns |
| **Typed Lanes** | Horizontal rows by item type (agents, terminals, etc.) | Debugging workflows, scanning by type |
| **Radial Burst** | Items radiate from center, distance = activity/recency | Activity-centric views |

Layout is switchable via View menu or keyboard shortcut.

---

### State 3: Stacked Sprawl (Multi-Cluster Focus)

Multiple clusters sprawled simultaneously, layered in Z-space.

**Visual:**
```
                    Z-AXIS (depth into screen)
                           ↑
    ┌──────────────────────┼──────────────────────┐
    │   WORKCELLS layer    │   (higher, further)  │
    │   ┌────┐ ┌────┐      │                      │
    │   │wc01│ │wc02│      │                      │
    │   └──┬─┘ └────┘      │                      │
    │      │               │                      │
    │      │ connection    │                      │
    │      │               │                      │
    │   ┌──┴────────┐      │                      │
    │   │  AGENTS   │      │   (lower, closer)    │
    │   │ ┌────┐┌────┐     │                      │
    │   │ │agt1││agt2│     │                      │
    │   │ └────┘└────┘     │                      │
    │   └─────────────┘    │                      │
    └──────────────────────┴──────────────────────┘
                    HEX GRID FLOOR
```

**Behavior:**
- Clicking a dimmed cluster sprawls it WITHOUT collapsing the previous
- Previous sprawl rises up in Z-space (Y position increases)
- Creates a "layer cake" of sprawled clusters
- Cross-layer connections are now fully visible as 3D lines
- Each layer must be intentionally closed

**Breadcrumb:** `NEXUS > WORKCELLS > AGENTS`

**Navigation:**
- Click breadcrumb item → camera focuses that layer
- Click cluster header card → collapses that layer
- Click dimmed edge cluster → adds new layer
- Escape → collapses top layer

---

### State 4: Item Focus (Leaf Node)

Clicking a leaf item (no children) snaps the scene to that item.

**Visual:**
- Camera smoothly animates to frame the item
- Item highlights (glow, scale pulse)
- Detail panel slides in from right edge
- Connections from this item emphasized

**Detail Panel Contents:**
- Item type, status, title, subtitle
- Activity timeline (recent events)
- Actions: Open, Pin, Archive, Close
- Related items (click to navigate)

---

## Breadcrumb System

### Default State (Compact)

```
NEXUS > WORKCELLS > AGENTS
```

Styled futuristically:
- Monospace font, gold color
- Separator: `>` with subtle glow
- Each segment clickable

### Hover State (Mini Graph)

When hovering over a breadcrumb segment, it expands to show a mini node-graph:

```
         ┌─────────────────────────────┐
         │  WORKCELLS                  │
         │  ┌────┐   ┌────┐   ┌────┐  │
         │  │wc01├───┤wc02│   │wc03│  │
         │  └──┬─┘   └────┘   └────┘  │
         │     │                       │
         │     └──────► [AGENTS]       │
         └─────────────────────────────┘
                    ▼
NEXUS > [WORKCELLS] > AGENTS
```

**Behavior:**
- Shows that level plus all sub-levels
- Connections between items visible
- Click any node to navigate directly
- Dismiss on mouse leave

---

## Item Interactions

### Click

| Target | Action |
|--------|--------|
| Branch node (has children) | Drill down - item sprawls its children |
| Leaf node (no children) | Scene snaps to item, detail panel opens |
| Connection line | Camera follows connection, focuses both endpoints |
| Empty grid space | Deselect all |
| Cluster header card | Collapse that sprawl layer |
| Dimmed cluster | Sprawl it (adds layer) |

### Right-Click / Long-Press

Context menu appears with:

```
┌─────────────────┐
│ ◎ Open         │  → Jump to actual item (terminal, browser, etc.)
│ ◉ Focus        │  → Snap camera to this item
│ ─────────────── │
│ 📌 Pin         │  → Pin to persistent dock
│ 📁 Archive     │  → Move to archive cluster
│ ✕ Close        │  → Remove from workspace
│ ─────────────── │
│ 🔗 Show connections │
│ 🔗 Hide connections │
│ ─────────────── │
│ ➕ Add to cluster... │
│ ➖ Remove from cluster │
└─────────────────┘
```

### Drag

| Action | Result |
|--------|--------|
| Drag item on grid | Free movement, snaps to grid intersections |
| Drag item → another item | Create connection (shows confirmation) |
| Drag item → cluster card | Move item to that cluster |
| Drag item → dock zone | Special action (pin, archive, etc.) |
| Drag agent → task item | Assign agent to task |
| Multi-select + drag | Move group together |

### Multi-Select

- Shift+click to add to selection
- Cmd+click to toggle selection
- Drag rectangle to box-select
- Selected items show unified glow
- Actions apply to all selected

---

## Activity Feed Integration

IntelFeed component provides temporal activity view.

### Placement Options

1. **Side Panel** - Slides in from right edge, shows feed for focused cluster
2. **Overlay** - Floats above grid, semi-transparent
3. **Integrated** - Feed items appear as transient nodes on the grid

### Feed Item Types

Adapted from IntelFeed for Nexus context:

| Type | Description | Severity Colors |
|------|-------------|-----------------|
| `state-change` | Item status changed | info/low/medium/high |
| `connection` | New connection formed | info |
| `agent-action` | Agent performed action | low/medium |
| `error` | Error occurred | high/critical |
| `completion` | Task completed | info (green) |

### Feed Layouts

- **Waterfall** - Scrolling cards by source
- **Timeline** - Horizontal time axis
- **Grid** - Card grid, severity grouped

---

## Data Model Extensions

### NexusCluster (Extended)

```typescript
interface NexusCluster {
  id: string;
  name: string;
  type: 'workspace' | 'project' | 'custom';
  items: string[];
  position: { x: number; y: number; z: number };
  expanded: boolean;

  // New fields
  sprawled: boolean;           // Is this cluster currently sprawled?
  sprawlLayer: number;         // Z-layer index when sprawled (0 = bottom)
  layoutMode: LayoutMode;      // Current layout algorithm
  color?: string;
}

type LayoutMode = 'grid-snap' | 'force-directed' | 'typed-lanes' | 'radial';
```

### NexusItem (Extended)

```typescript
interface NexusItem {
  id: string;
  type: NexusItemType;
  title: string;
  subtitle?: string;
  clusterId?: string;
  connections?: NexusConnection[];
  status: NexusItemStatus;
  activityLevel: number;
  position?: { x: number; y: number; z: number };

  // New fields
  isLeaf: boolean;             // Has no children (clicking snaps vs drills)
  children?: string[];         // Child item IDs (for drill-down)
  pinned: boolean;             // Pinned to dock
  archived: boolean;           // In archive
  gridPosition?: {             // Position when sprawled on grid
    col: number;
    row: number;
  };
}
```

### NexusState (Extended)

```typescript
interface NexusState {
  items: Record<string, NexusItem>;
  clusters: Record<string, NexusCluster>;
  selectedIds: string[];
  hoveredId: string | null;
  focusedClusterId: string | null;

  // New fields
  sprawlStack: string[];       // Stack of sprawled cluster IDs (bottom to top)
  focusedItemId: string | null; // Currently focused leaf item
  layoutMode: LayoutMode;      // Global default layout mode
  feedVisible: boolean;        // Activity feed panel visible
  feedFilter?: FeedFilter;     // Activity feed filter settings
}
```

---

## Animation Specifications

### Cluster Sprawl

```
Duration: 400ms
Easing: cubic-bezier(0.4, 0, 0.2, 1)

1. Cluster card (0-150ms):
   - Scale: 1.0 → 0.8
   - Position: current → top-left breadcrumb area
   - Opacity: 1.0 → 0.9

2. Other clusters (0-200ms):
   - Scale: 1.0 → 0.6
   - Opacity: 1.0 → 0.3
   - Position: current → screen edges

3. Items appear (150-400ms):
   - Scale: 0 → 1.0 (staggered by 30ms each)
   - Position: cluster center → grid positions
   - Opacity: 0 → 1.0

4. Connections (300-400ms):
   - Opacity: 0 → 1.0
   - Stroke dash animation
```

### Layer Stack

```
Duration: 300ms

Previous layer:
- Position.y: current → current + 4
- Opacity: 1.0 → 0.7
- Scale: 1.0 → 0.9

New layer:
- Standard sprawl animation
```

### Item Focus (Leaf Click)

```
Duration: 500ms

Camera:
- Position: current → framing item (distance 5)
- Target: current → item position
- Easing: smooth damp

Item:
- Scale pulse: 1.0 → 1.15 → 1.0
- Glow intensity: 0.3 → 0.8

Detail panel:
- Position.x: offscreen → 0
- Opacity: 0 → 1
```

---

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Escape` | Close top sprawl layer / deselect |
| `⌘K` | Open search |
| `1-4` | Focus cluster by index |
| `Tab` | Cycle through clusters |
| `Enter` | Drill into selected / open focused |
| `Space` | Toggle activity feed |
| `G` | Switch to grid-snap layout |
| `F` | Switch to force-directed layout |
| `L` | Switch to typed-lanes layout |
| `R` | Switch to radial layout |
| `⌘A` | Select all items in focused cluster |
| `Delete` | Archive selected items |

---

## Implementation Phases

### Phase 1: Core Sprawl Mechanics
- [ ] Add `sprawled`, `sprawlLayer`, `layoutMode` to cluster state
- [ ] Implement grid-snap layout algorithm
- [ ] Animate cluster sprawl transition
- [ ] Dim/shrink unfocused clusters
- [ ] Update breadcrumb to show stack

### Phase 2: Multi-Layer Stacking
- [ ] Implement sprawl stack management
- [ ] Layer Z-positioning and opacity
- [ ] Cross-layer connection rendering
- [ ] Layer collapse/navigation

### Phase 3: Item Interactions
- [ ] Leaf vs branch click behavior
- [ ] Camera snap to focused item
- [ ] Detail panel component
- [ ] Drag-and-drop on grid
- [ ] Context menu actions

### Phase 4: Layout Algorithms
- [ ] Force-directed layout
- [ ] Typed-lanes layout
- [ ] Radial burst layout
- [ ] Layout transition animations
- [ ] Layout switcher UI

### Phase 5: Advanced Features
- [ ] Breadcrumb mini-graph on hover
- [ ] Activity feed integration
- [ ] Drag to create connections
- [ ] Drag agent → task assignment
- [ ] Dock zones (pin, archive)

### Phase 6: Polish
- [ ] Keyboard shortcuts
- [ ] Multi-select
- [ ] Animation refinement
- [ ] Performance optimization (virtualization)
- [ ] Accessibility

---

## Open Questions

1. **Sub-item depth**: How many levels of drill-down? Unlimited or capped?
2. **Connection types**: What connection types beyond the current 4 (data-flow, dependency, agent-task, related)?
3. **Dock zones**: Where do pin/archive dock zones live visually?
4. **Feed placement**: Side panel vs overlay vs integrated?
5. **Mobile/touch**: How do these interactions translate to touch?

---

## References

- `apps/backbay/client/web/src/components/apps/Console/` - Current Nexus implementation
- `apps/backbay/client/web/src/state/nexusStore.ts` - Current state management
- `packages/bb-ui/src/primitives/three/SpatialWorkspace/` - Multi-entity spatial workspace
- `packages/bb-ui/src/primitives/three/IntelFeed/` - Activity feed component
- `apps/backbay/client/web/src/lib/theme.ts` - Backbay gold + steel theme

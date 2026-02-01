# Crystalline Organism Primitive

**Status:** Draft
**Author:** Design Session
**Date:** 2026-01-19
**Location:** `packages/bb-ui/src/primitives/three/CrystallineOrganism/`

## Overview

A unified 3D visualization primitive for representing any "unit of work" in the Backbay Nexus console. The primitive synthesizes two metaphors:

1. **Cellular/Biological** — A living unit with membrane, nucleus, and internal activity (organelles as sub-tasks, metabolism as throughput)
2. **Crystal/Lattice** — A node in a crystalline structure where shape/color/facets encode type, and connections form the lattice

The result is a **crystalline organism**: structured platonic geometry with living, breathing internals.

## Design Goals

| Goal | Description |
|------|-------------|
| **Universality** | Single primitive represents Kernel, Workcell, Agent, Task, Swarm |
| **Legibility** | Type, status, and health readable at a glance from geometry alone |
| **Liveness** | Internal activity shows work happening, not just static state |
| **Composability** | Units contain other units; drilling down reveals structure |
| **Performance** | Instanced rendering for 100+ simultaneous organisms |

## Visual Language

### Geometry → Type Mapping

The outer crystalline shell communicates unit type through platonic solid geometry:

| Geometry | Unit Type | Rationale |
|----------|-----------|-----------|
| **Octahedron** | Kernel / Orchestrator | Dual-pyramid = bidirectional control flow (dispatch down, results up) |
| **Icosahedron** | Agent / Worker | Many facets = adaptability, multi-capability |
| **Dodecahedron** | Workcell / Sandbox | 12 pentagonal faces = bounded, self-contained environment |
| **Tetrahedron** | Unit of Work / Task | Simplest solid = atomic, indivisible work unit |
| **Cube** | Storage / State | Stability, persistence, stacking |
| **Torus** | Relay / Router | Flow-through, message passing |

### Facet Treatment → Status Mapping

The shell's material treatment encodes operational status:

| Facet Style | Status | Visual Description |
|-------------|--------|---------------------|
| **Glass/Transparent** | Healthy | Clear view to internal activity, subtle refraction |
| **Frosted** | Degraded | Partially obscured internals, matte finish |
| **Cracked** | Error | Fracture lines across facets, light leaking through cracks |
| **Solid/Opaque** | Offline/Dormant | No visibility into internals, dim emission only |
| **Iridescent** | Speculative/Candidate | Shimmering rainbow effect, uncertainty visualization |

### Color Encoding

Base hue indicates domain/role, consistent with existing Backbay palette:

```typescript
const ORGANISM_COLORS = {
  // Primary roles
  kernel:    '#00f0ff', // cyan - orchestration
  agent:     '#ff6b9d', // pink - AI workers
  workcell:  '#8b5cf6', // purple - sandboxes
  task:      '#ffaa00', // amber - work units

  // Secondary roles
  storage:   '#4a6fa5', // steel - persistence
  relay:     '#00ff88', // green - communication

  // Status overlays (multiply with base)
  healthy:   1.0,       // full saturation
  degraded:  0.6,       // desaturated
  error:     '#ff0055', // red override
  dormant:   0.3,       // very dim
} as const;
```

## Internal Activity System

The "living" quality comes from visible activity inside the crystalline shell. Three core activity patterns form the MVP:

### 1. Heartbeat (Liveness)

Central pulse emanating from the nucleus outward to membrane.

```typescript
interface HeartbeatConfig {
  bpm: number;           // 60 = healthy, 120 = stressed, 0 = dead
  intensity: number;     // 0-1 pulse brightness
  color: string;         // matches organism base color
}
```

**Visual:** Concentric rings of light expanding from center, fading at membrane boundary.

### 2. Metabolism (Throughput)

Particle streams flowing through internal channels, representing data/token flow.

```typescript
interface MetabolismConfig {
  particleCount: number;    // density of flow
  flowRate: number;         // particles per second
  channels: 'radial' | 'orbital' | 'chaotic';
  color: string;            // typically amber for tokens
}
```

**Visual:** Small luminous particles traveling along curved paths inside the shell. Higher throughput = more particles, faster movement.

### 3. Stress (Problems)

Membrane tension and color shift indicating error rate or queue pressure.

```typescript
interface StressConfig {
  level: number;            // 0-1, maps to visual intensity
  type: 'pressure' | 'error' | 'timeout';
}
```

**Visual:**
- `pressure`: Membrane bulges slightly, color shifts toward orange
- `error`: Red fracture lines appear on facets, particles stutter
- `timeout`: Pulsing slows, particles freeze momentarily

### Activity Composition

All three systems run simultaneously and blend:

```typescript
interface OrganismActivity {
  heartbeat: HeartbeatConfig;
  metabolism: MetabolismConfig;
  stress: StressConfig;
}

// Example: Healthy, busy workcell
const healthyWorkcell: OrganismActivity = {
  heartbeat: { bpm: 72, intensity: 0.8, color: '#8b5cf6' },
  metabolism: { particleCount: 50, flowRate: 30, channels: 'orbital', color: '#ffaa00' },
  stress: { level: 0.1, type: 'pressure' },
};

// Example: Failing agent
const failingAgent: OrganismActivity = {
  heartbeat: { bpm: 140, intensity: 1.0, color: '#ff6b9d' },
  metabolism: { particleCount: 10, flowRate: 5, channels: 'chaotic', color: '#ff0055' },
  stress: { level: 0.8, type: 'error' },
};
```

## Containment Model

Organisms contain other organisms. A Kernel contains Workcells; a Workcell contains Tasks.

### Hierarchy

```
Swarm (collection boundary)
└── Kernel (octahedron)
    ├── Workcell-01 (dodecahedron)
    │   ├── Task-A (tetrahedron)
    │   ├── Task-B (tetrahedron)
    │   └── Task-C (tetrahedron)
    ├── Workcell-02 (dodecahedron)
    │   └── Task-D (tetrahedron)
    └── Agent-Pool (icosahedra cluster)
```

### Sprawl Interaction

Clicking/activating an organism triggers "sprawl" — expanding to reveal contents:

**Transition sequence (300-500ms total):**

1. **Shell expands** (0-150ms)
   - Parent's crystalline shell scales up 3-5×
   - Shell becomes faint ambient boundary (15% opacity)

2. **Children emerge** (100-350ms, staggered 30ms each)
   - Internal organisms animate outward from nucleus
   - Each snaps to hex grid position
   - Entrance uses spring physics (slight overshoot)

3. **Lattice forms** (250-400ms)
   - Connection edges fade in between children
   - Edge type determines line style (solid, dashed, pulsing)

4. **Breadcrumb updates** (immediate)
   - Navigation path shows: `NEXUS > KERNEL-01 > WORKCELL-02`

**Collapse transition:** Reverse of above. Click breadcrumb ancestor or press Escape.

### Visual During Sprawl

```
┌─────────────────────────────────────────────────────────────────────┐
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │ NEXUS > KERNEL-01                              [collapse ×] │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│    ╭─────────────────────────────────────────────────────────╮     │
│    │  (faint octahedron boundary - kernel membrane)          │     │
│    │                                                         │     │
│    │        ⬡ wc-01          ⬡ wc-02          ⬡ wc-03       │     │
│    │       (dodeca)         (dodeca)         (dodeca)        │     │
│    │           ╲               │               ╱             │     │
│    │            ╲──────────────┼──────────────╱              │     │
│    │                           │                             │     │
│    │                     ◇ agent-pool                        │     │
│    │                      (icosahedra)                       │     │
│    │                                                         │     │
│    ╰─────────────────────────────────────────────────────────╯     │
│                                                                     │
│    [ other kernels dimmed at edges ]                               │
└─────────────────────────────────────────────────────────────────────┘
```

## Lattice Connections

Organisms connect via crystalline lattice edges. Edge appearance encodes relationship type:

| Edge Type | Visual | Use Case |
|-----------|--------|----------|
| **Hierarchy** | Solid line, parent color | Kernel → Workcell |
| **Data Flow** | Animated particles along edge | Task output → next Task input |
| **Dependency** | Dashed line | Task blocked by another Task |
| **Communication** | Pulsing glow | Agent ↔ Agent message passing |
| **Speculative** | Dotted, iridescent | Candidate relationships |

```typescript
interface LatticeEdge {
  id: string;
  source: string;      // organism id
  target: string;      // organism id
  type: 'hierarchy' | 'data-flow' | 'dependency' | 'communication' | 'speculative';
  strength: number;    // 0-1, affects visual thickness
  bidirectional: boolean;
}
```

## Component API

### Primary Component

```typescript
interface CrystallineOrganismProps {
  // Identity
  id: string;
  type: OrganismType;
  label?: string;

  // Visual state
  status: OrganismStatus;
  activity: OrganismActivity;

  // Containment
  children?: CrystallineOrganismProps[];
  sprawled?: boolean;

  // Interaction
  selected?: boolean;
  hovered?: boolean;
  onSelect?: (id: string) => void;
  onSprawl?: (id: string) => void;
  onContextMenu?: (id: string, position: Vector3) => void;

  // Position (managed by layout algorithm)
  position?: [number, number, number];
  scale?: number;
}

type OrganismType = 'kernel' | 'workcell' | 'agent' | 'task' | 'storage' | 'relay' | 'swarm';

type OrganismStatus = 'healthy' | 'degraded' | 'error' | 'offline' | 'speculative';
```

### Layout Container

```typescript
interface OrganismLatticeProps {
  // Data
  organisms: CrystallineOrganismProps[];
  edges: LatticeEdge[];

  // Layout
  layout: 'hex-grid' | 'force-directed' | 'radial' | 'manual';

  // Sprawl state
  sprawlStack: string[];  // breadcrumb path of sprawled organism ids

  // Callbacks
  onSprawlChange?: (stack: string[]) => void;
  onSelectionChange?: (ids: string[]) => void;
}
```

## Mapping to Existing Types

### From Cyntra Kernel Types

```typescript
function beadsIssueToOrganism(issue: BeadsIssue): CrystallineOrganismProps {
  return {
    id: issue.id,
    type: 'task',
    label: issue.title,
    status: issue.status === 'done' ? 'healthy' :
            issue.status === 'blocked' ? 'error' : 'healthy',
    activity: {
      heartbeat: { bpm: issue.ready ? 72 : 40, intensity: 0.7, color: '#ffaa00' },
      metabolism: { particleCount: 20, flowRate: 10, channels: 'radial', color: '#ffaa00' },
      stress: { level: (issue.dkAttempts ?? 0) / (issue.dkMaxAttempts ?? 3), type: 'pressure' },
    },
  };
}

function kernelWorkcellToOrganism(wc: KernelWorkcell): CrystallineOrganismProps {
  return {
    id: wc.id,
    type: 'workcell',
    label: wc.id.slice(0, 8),
    status: wc.proofStatus === 'pass' ? 'healthy' :
            wc.proofStatus === 'fail' ? 'error' : 'degraded',
    activity: {
      heartbeat: { bpm: wc.progress > 0 ? 80 : 50, intensity: 0.8, color: '#8b5cf6' },
      metabolism: {
        particleCount: Math.floor(wc.progress * 50),
        flowRate: wc.progress * 30,
        channels: 'orbital',
        color: '#ffaa00'
      },
      stress: { level: 0, type: 'pressure' },
    },
  };
}
```

### From NexusStore Types

```typescript
function nexusItemToOrganism(item: NexusItem): CrystallineOrganismProps {
  const typeMap: Record<NexusItemType, OrganismType> = {
    'kernel': 'kernel',
    'workcell': 'workcell',
    'agent-task': 'agent',
    'terminal': 'relay',
    'browser-tab': 'storage',
    'industry': 'kernel',
    'trade': 'task',
    'index': 'storage',
    'app-window': 'relay',
    'cluster': 'swarm',
  };

  return {
    id: item.id,
    type: typeMap[item.type] ?? 'task',
    label: item.title,
    status: item.status === 'error' ? 'error' :
            item.status === 'stale' ? 'offline' :
            item.status === 'running' ? 'healthy' : 'degraded',
    activity: activityFromNexusItem(item),
  };
}
```

## Implementation Phases

### Phase 1: Core Organism Renderer

**Files:**
- `CrystallineOrganism.tsx` — Main component
- `OrganismShell.tsx` — Platonic solid renderer with facet materials
- `types.ts` — Type definitions

**Deliverables:**
- Render all 6 platonic solids with correct geometry
- Facet material system (glass, frosted, cracked, solid, iridescent)
- Color encoding by type
- Hover/selection states

### Phase 2: Internal Activity System

**Files:**
- `Heartbeat.tsx` — Pulse animation shader
- `Metabolism.tsx` — Particle system for internal flow
- `Stress.tsx` — Membrane distortion and color shift
- `shaders/` — GLSL shaders for effects

**Deliverables:**
- Heartbeat pulse visible through shell
- Particle metabolism with configurable flow
- Stress visualization (pressure, error, timeout)
- All three systems composing correctly

### Phase 3: Containment & Sprawl

**Files:**
- `OrganismLattice.tsx` — Container with layout management
- `SprawlTransition.tsx` — Animation orchestration
- `Breadcrumb.tsx` — Navigation UI component
- `layouts/hexGrid.ts` — Hex grid snap algorithm

**Deliverables:**
- Click to sprawl organism, reveal children
- Animated transition with shell expansion
- Breadcrumb navigation
- Collapse via breadcrumb or escape

### Phase 4: Lattice Connections

**Files:**
- `LatticeEdge.tsx` — Edge renderer with type-based styling
- `EdgeAnimations.tsx` — Data flow particles, pulse effects

**Deliverables:**
- All 5 edge types rendering correctly
- Animated data flow along edges
- Edge creation/removal animations

### Phase 5: Integration & Polish

**Files:**
- `adapters/cyntraAdapter.ts` — Map Cyntra types to organisms
- `adapters/nexusAdapter.ts` — Map Nexus types to organisms
- Update `SpatialWorkspace.stories.tsx` with organism examples

**Deliverables:**
- Full integration with existing stores
- Storybook stories for all organism types
- Performance optimization (instancing)
- Accessibility (keyboard navigation, ARIA)

## File Structure

```
packages/bb-ui/src/primitives/three/CrystallineOrganism/
├── CrystallineOrganism.tsx      # Main organism component
├── OrganismShell.tsx            # Platonic solid with materials
├── OrganismLattice.tsx          # Container with layout + sprawl
├── Heartbeat.tsx                # Pulse animation
├── Metabolism.tsx               # Particle flow system
├── Stress.tsx                   # Membrane distortion
├── LatticeEdge.tsx              # Connection edge renderer
├── SprawlTransition.tsx         # Sprawl animation orchestration
├── Breadcrumb.tsx               # Navigation breadcrumb
├── types.ts                     # All type definitions
├── constants.ts                 # Colors, sizes, timing
├── index.ts                     # Public exports
├── shaders/
│   ├── heartbeat.glsl           # Pulse shader
│   ├── metabolism.glsl          # Particle shader
│   └── membrane.glsl            # Shell material shader
├── layouts/
│   ├── hexGrid.ts               # Hex grid positioning
│   ├── forceDirected.ts         # Force-directed layout
│   └── radial.ts                # Radial/orbital layout
├── adapters/
│   ├── cyntraAdapter.ts         # BeadsIssue, KernelWorkcell → Organism
│   └── nexusAdapter.ts          # NexusItem → Organism
└── CrystallineOrganism.stories.tsx
```

## Dependencies

```json
{
  "@react-three/fiber": "^8.x",
  "@react-three/drei": "^9.x",
  "three": "^0.160.x",
  "zustand": "^4.x"
}
```

No new dependencies required — uses existing bb-ui stack.

## Quality Gates

- [ ] TypeScript strict mode, no `any`
- [ ] All 6 platonic solids render correctly
- [ ] Facet materials respond to status changes
- [ ] Internal activity visible through glass shell
- [ ] Sprawl transition completes in <500ms
- [ ] 100 organisms render at 60fps
- [ ] Keyboard navigation (Tab, Enter to sprawl, Escape to collapse)
- [ ] Storybook stories for each organism type and status

## Open Questions

1. **Touch/mobile support** — How should sprawl work on touch devices? Long-press?
2. **Minimap** — When sprawled deep, should there be a minimap showing full hierarchy?
3. **Search** — How to highlight search results across sprawl levels?
4. **Persistence** — Should sprawl state persist across sessions?

## References

- Current SpatialWorkspace: `packages/bb-ui/src/primitives/three/SpatialWorkspace/`
- NexusStore: `apps/backbay/client/web/src/state/nexusStore.ts`
- Cyntra Kernel types: `apps/origin/client/desktop/src/types/kernel.ts`
- IndustryGraph types: `apps/backbay/client/web/src/components/apps/Terminal/IndustryGraph/types.ts`

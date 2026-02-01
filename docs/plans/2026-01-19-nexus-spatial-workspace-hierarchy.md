# Nexus ↔ SpatialWorkspace Hierarchy Integration

## Overview

This plan integrates the SpatialWorkspace/CrystallineOrganism visualization system with the Nexus console, enabling a hierarchical drill-down experience:

1. **Overview Level**: NexusNodes rendered as CrystallineOrganisms in the carousel/grid
2. **Detail Level**: Sprawling into a node reveals a full SpatialWorkspace with Jobs/Nodes/Receipts

## Current State

### NexusNode Types
```typescript
type NexusItemType =
  | 'terminal'      → RoundedBox
  | 'browser-tab'   → Sphere
  | 'agent-task'    → Octahedron
  | 'industry'      → Icosahedron
  | 'workcell'      → Dodecahedron
  | 'trade'         → Small sphere
  | 'cluster'       → Dodecahedron
  | 'index'         → Icosahedron
  | 'app-window'    → Sphere
```

### NexusItem Status
```typescript
type NexusItemStatus = 'idle' | 'active' | 'running' | 'error' | 'complete' | 'pending'
```

### CrystallineOrganism Types
```typescript
type OrganismType = 'kernel' | 'workcell' | 'agent' | 'task' | 'relay'
type OrganismState = 'idle' | 'busy' | 'success' | 'error' | 'thinking' | 'listening' | 'sleep'
```

## Design

### Phase 1: Nexus Adapter

Create `nexusAdapter.ts` that maps NexusItem → CrystallineOrganismProps.

```typescript
// packages/bb-ui/src/primitives/three/SpatialWorkspace/nexusAdapter.ts

import type { NexusItem, NexusItemType, NexusItemStatus } from './nexusTypes';
import type { CrystallineOrganismProps, OrganismType, OrganismState, OrganismPower } from '../CrystallineOrganism';

const NEXUS_TYPE_TO_ORGANISM: Record<NexusItemType, OrganismType> = {
  terminal: 'kernel',        // Central command → octahedron
  'browser-tab': 'relay',    // Connection point → torus
  'agent-task': 'agent',     // AI task → icosahedron
  industry: 'workcell',      // Industry sector → dodecahedron
  workcell: 'workcell',      // Cyntra workcell → dodecahedron
  trade: 'task',             // Trade action → tetrahedron
  cluster: 'kernel',         // Cluster group → octahedron
  index: 'relay',            // Index/reference → torus
  'app-window': 'agent',     // App instance → icosahedron
};

const NEXUS_STATUS_TO_STATE: Record<NexusItemStatus, OrganismState> = {
  idle: 'idle',
  active: 'busy',
  running: 'busy',
  error: 'error',
  complete: 'success',
  pending: 'listening',
};

export const nexusAdapter: EntityAdapter<NexusItem> = {
  toOrganism(item: NexusItem): CrystallineOrganismProps {
    return {
      id: item.id,
      type: this.getType(item),
      label: item.label,
      state: this.getState(item),
      power: this.getPower(item),
    };
  },

  getType(item: NexusItem): OrganismType {
    return NEXUS_TYPE_TO_ORGANISM[item.type] ?? 'agent';
  },

  getState(item: NexusItem): OrganismState {
    return NEXUS_STATUS_TO_STATE[item.status] ?? 'idle';
  },

  getPower(item: NexusItem): OrganismPower {
    // High activity → elevated power
    if (item.activityLevel > 0.7) return 'elevated';
    if (item.status === 'running' || item.status === 'error') return 'elevated';
    return 'standard';
  },
};
```

### Phase 2: NexusOrganismNode Component

Create a new component that wraps CrystallineOrganism with Nexus-specific interaction.

```typescript
// apps/backbay/client/web/src/components/apps/Console/NexusOrganismNode.tsx

import { CrystallineOrganism } from '@bb-ui/primitives/three/CrystallineOrganism';
import { nexusAdapter } from '@bb-ui/primitives/three/SpatialWorkspace/nexusAdapter';
import type { NexusItem } from './NexusNode';

interface NexusOrganismNodeProps {
  item: NexusItem;
  isSelected?: boolean;
  isHovered?: boolean;
  isFocused?: boolean;
  layerOpacity?: number;
  onClick?: () => void;
  onDoubleClick?: () => void;
  onPointerOver?: () => void;
  onPointerOut?: () => void;
}

export function NexusOrganismNode({ item, ...props }: NexusOrganismNodeProps) {
  const organismProps = nexusAdapter.toOrganism(item);

  // Scale based on activity level (matches existing behavior)
  const activityScale = 0.8 + item.activityLevel * 0.4;

  return (
    <group position={item.position.toArray()}>
      <CrystallineOrganism
        {...organismProps}
        scale={activityScale}
        selected={props.isSelected}
        hovered={props.isHovered}
        opacity={props.layerOpacity}
        onClick={props.onClick}
        onDoubleClick={props.onDoubleClick}
        onPointerOver={props.onPointerOver}
        onPointerOut={props.onPointerOut}
      />
      {/* Additional Nexus-specific effects */}
      {item.type === 'trade' && <TrailParticles item={item} />}
    </group>
  );
}
```

### Phase 3: Sprawl → SpatialWorkspace Transition

When a NexusNode is "sprawled" (double-clicked), the detail view shows a full SpatialWorkspace.

```typescript
// nexusStore.ts additions

interface NexusState {
  // Existing...
  sprawledWorkspace: {
    clusterId: string;
    jobs: Job[];
    nodes: Node[];
    receipts: Receipt[];
  } | null;
}

// When sprawling into a cluster
actions: {
  sprawlIntoCluster(clusterId: string) {
    // Load workspace data for this cluster
    const workspace = await fetchClusterWorkspace(clusterId);
    set({
      sprawlStack: [...get().sprawlStack, { type: 'workspace', id: clusterId }],
      sprawledWorkspace: workspace,
    });
  },

  collapseWorkspace() {
    const stack = [...get().sprawlStack];
    stack.pop();
    set({
      sprawlStack: stack,
      sprawledWorkspace: null,
    });
  },
}
```

### Phase 4: NexusSpatialWorkspace Component

A component that renders the sprawled workspace view.

```typescript
// apps/backbay/client/web/src/components/apps/Console/NexusSpatialWorkspace.tsx

import { SpatialWorkspace } from '@bb-ui/primitives/three/SpatialWorkspace';
import { useNexusStore } from '@/state/nexusStore';

export function NexusSpatialWorkspace() {
  const { sprawledWorkspace, collapseWorkspace } = useNexusStore();

  if (!sprawledWorkspace) return null;

  return (
    <div className="absolute inset-0 z-50">
      {/* Back button */}
      <button
        onClick={collapseWorkspace}
        className="absolute top-4 left-4 z-10 ..."
      >
        ← Back to Overview
      </button>

      {/* Full SpatialWorkspace */}
      <SpatialWorkspace
        jobs={sprawledWorkspace.jobs}
        nodes={sprawledWorkspace.nodes}
        receipts={sprawledWorkspace.receipts}
        layout="force-directed"
        autoRotate={false}
        enableZoom={true}
        enablePan={true}
      />
    </div>
  );
}
```

### Phase 5: Integration in NexusCanvas

Update NexusCanvas to use NexusOrganismNode and handle workspace transitions.

```typescript
// NexusCanvas.tsx updates

function NexusCanvas() {
  const { items, sprawledWorkspace } = useNexusStore();

  // If sprawled into workspace, show full SpatialWorkspace
  if (sprawledWorkspace) {
    return <NexusSpatialWorkspace />;
  }

  // Otherwise show organism grid
  return (
    <Canvas>
      {items.map(item => (
        <NexusOrganismNode
          key={item.id}
          item={item}
          onDoubleClick={() => {
            if (item.type === 'cluster' || item.type === 'workcell') {
              sprawlIntoCluster(item.id);
            }
          }}
        />
      ))}
    </Canvas>
  );
}
```

## Type Mapping Summary

| NexusItemType | OrganismType | Geometry | Semantic |
|---------------|--------------|----------|----------|
| terminal | kernel | Octahedron | Central command |
| browser-tab | relay | Torus | Connection point |
| agent-task | agent | Icosahedron | AI process |
| industry | workcell | Dodecahedron | Industry sector |
| workcell | workcell | Dodecahedron | Cyntra sandbox |
| trade | task | Tetrahedron | Trade action |
| cluster | kernel | Octahedron | Group container |
| index | relay | Torus | Reference point |
| app-window | agent | Icosahedron | App instance |

| NexusItemStatus | OrganismState | Visual |
|-----------------|---------------|--------|
| idle | idle | Subtle breathing |
| active | busy | Pulsing, brighter |
| running | busy | Pulsing, spinning |
| error | error | Red pulse |
| complete | success | Green glow |
| pending | listening | Cyan attentive |

## Implementation Order

1. **Phase 1**: Create `nexusAdapter.ts` with type mappings
2. **Phase 2**: Create `NexusOrganismNode.tsx` wrapper component
3. **Phase 3**: Add workspace state to `nexusStore.ts`
4. **Phase 4**: Create `NexusSpatialWorkspace.tsx` detail view
5. **Phase 5**: Integrate into `NexusCanvas.tsx`
6. **Phase 6**: Add transition animations between views

## Testing Strategy

- Unit tests for nexusAdapter mappings
- Integration tests for sprawl/collapse flow
- Visual regression tests for organism rendering
- Performance tests for large node counts

## Benefits

1. **Unified Visual Language**: All entities use CrystallineOrganism's emotion-driven AVO system
2. **Drill-down Hierarchy**: Natural progression from overview → detail
3. **Consistent Animations**: Shared spring physics and state transitions
4. **Better Performance**: Memoized geometries, shared materials
5. **Reduced Code Duplication**: Remove custom shape components from NexusNode

# SpatialWorkspace + CrystallineOrganism Integration Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Unify SpatialWorkspace and CrystallineOrganism into a single emotion-driven 3D visualization system for both Backbay contract entities and Cyntra kernel entities.

**Architecture:** Create an adapter layer that maps any entity (Job, Node, Workcell, Agent, etc.) to CrystallineOrganism props. The existing SpatialWorkspace becomes a thin wrapper that uses OrganismLattice internally.

**Tech Stack:** React Three Fiber, bb-ui emotion system (AVO), TypeScript

---

## Current State

### SpatialWorkspace (bb-ui)
- Visualizes Backbay contract entities: `Job`, `Node`, `Receipt`, `Dispute`
- Uses custom components: `JobCluster`, `NodeGraph`, `ReceiptOrbit`, `TrustRings`
- Basic sphere/shape rendering with status-based colors
- No emotion system integration

### CrystallineOrganism (bb-ui)
- Visualizes Cyntra kernel entities: `kernel`, `workcell`, `agent`, `task`, `storage`, `relay`
- Uses AVO emotion system for all visual behavior
- Faceted platonic solids with glowing edges, energy cores, particles
- Supports nesting/sprawl navigation via OrganismLattice

---

## Integration Strategy

### Option A: Entity Adapter Pattern (Recommended)
Create adapter functions that map any entity type to `CrystallineOrganismProps`:

```typescript
// Entity → Organism mapping
Job → task (tetrahedron)
Node → agent (icosahedron) or relay (torus) based on node.type
Receipt → (small task or particle effect)
Dispute → (error state overlay on parent)
Workcell → workcell (dodecahedron)
Kernel → kernel (octahedron)
```

### Option B: Parallel Systems
Keep both systems separate - SpatialWorkspace for Backbay, OrganismLattice for Cyntra.

### Option C: Full Replace
Deprecate SpatialWorkspace, use only OrganismLattice with adapters.

**Recommendation:** Option A - allows gradual migration and reuse of existing SpatialWorkspace consumers.

---

## Phase 1: Entity Adapters

### Task 1.1: Create entity adapter module

**Files:**
- Create: `packages/bb-ui/src/primitives/three/SpatialWorkspace/adapters.ts`

**Step 1: Create adapter type definitions**

```typescript
import type { Job, Node, Receipt, Dispute, JobStatus, NodeStatus } from "@backbay/contract";
import type { CrystallineOrganismProps, OrganismType, OrganismState } from "../CrystallineOrganism";

export interface EntityAdapter<T> {
  toOrganism(entity: T): CrystallineOrganismProps;
  getState(entity: T): OrganismState;
  getType(entity: T): OrganismType;
}
```

**Step 2: Implement Job adapter**

```typescript
const JOB_STATUS_TO_STATE: Record<JobStatus, OrganismState> = {
  queued: "idle",
  running: "busy",
  completed: "success",
  blocked: "thinking",
  quarantine: "error",
};

export const jobAdapter: EntityAdapter<Job> = {
  toOrganism(job) {
    return {
      id: job.id,
      type: "task",
      label: job.id.slice(0, 8),
      state: this.getState(job),
      power: job.status === "running" ? "elevated" : "standard",
    };
  },
  getState(job) {
    return JOB_STATUS_TO_STATE[job.status] ?? "idle";
  },
  getType() {
    return "task";
  },
};
```

**Step 3: Implement Node adapter**

```typescript
const NODE_TYPE_TO_ORGANISM: Record<NodeType, OrganismType> = {
  operator: "kernel",
  fab: "workcell",
  verifier: "agent",
  relay: "relay",
};

const NODE_STATUS_TO_STATE: Record<NodeStatus, OrganismState> = {
  online: "idle",
  degraded: "thinking",
  offline: "sleep",
};

export const nodeAdapter: EntityAdapter<Node> = {
  toOrganism(node) {
    return {
      id: node.id,
      type: this.getType(node),
      label: node.id.slice(0, 8),
      state: this.getState(node),
      power: node.trust_tier === "gold" ? "elevated" : "standard",
    };
  },
  getState(node) {
    return NODE_STATUS_TO_STATE[node.status] ?? "idle";
  },
  getType(node) {
    return NODE_TYPE_TO_ORGANISM[node.type] ?? "agent";
  },
};
```

**Step 4: Commit**

```bash
git add packages/bb-ui/src/primitives/three/SpatialWorkspace/adapters.ts
git commit -m "feat(bb-ui): add entity adapters for SpatialWorkspace → CrystallineOrganism mapping"
```

---

## Phase 2: Replace JobCluster with CrystallineOrganism

### Task 2.1: Update JobCluster to use OrganismLattice

**Files:**
- Modify: `packages/bb-ui/src/primitives/three/SpatialWorkspace/JobCluster.tsx`

**Step 1: Import adapters and organism components**

```typescript
import { OrganismLattice, CrystallineOrganism } from "../CrystallineOrganism";
import { jobAdapter } from "./adapters";
```

**Step 2: Convert jobs to organisms**

```typescript
const organisms = jobs.map(job => jobAdapter.toOrganism(job));
```

**Step 3: Replace sphere rendering with OrganismLattice or individual CrystallineOrganisms**

**Step 4: Verify stories still work**

```bash
bun run storybook
# Navigate to SpatialWorkspace stories
```

**Step 5: Commit**

```bash
git add packages/bb-ui/src/primitives/three/SpatialWorkspace/JobCluster.tsx
git commit -m "feat(bb-ui): replace JobCluster internals with CrystallineOrganism"
```

---

## Phase 3: Replace NodeGraph with CrystallineOrganism

### Task 3.1: Update NodeGraph to use CrystallineOrganism

**Files:**
- Modify: `packages/bb-ui/src/primitives/three/SpatialWorkspace/NodeGraph.tsx`

**Step 1: Import adapters**

**Step 2: Convert nodes to organisms using nodeAdapter**

**Step 3: Generate edges from node connections (trust_tier proximity, etc.)**

**Step 4: Render using OrganismLattice**

**Step 5: Commit**

---

## Phase 4: Update ReceiptOrbit

### Task 4.1: Receipts as particle effects or micro-organisms

**Options:**
- A) Convert receipts to very small "task" organisms orbiting parent job
- B) Keep as particle effect but styled consistently with CrystallineOrganism aesthetic
- C) Display as rings/halos around parent organism based on pass/fail ratio

**Recommendation:** Option C - cleaner visual, receipt count shown as ring segments

---

## Phase 5: Cleanup and Deprecation

### Task 5.1: Remove old rendering code

**Files to potentially remove or simplify:**
- `JobCluster.tsx` - internal sphere rendering
- `NodeGraph.tsx` - internal octahedron/torus rendering
- `ReceiptOrbit.tsx` - if replaced with rings

### Task 5.2: Update SpatialWorkspace stories

### Task 5.3: Update exports and documentation

---

## Phase 6: Cyntra Kernel Integration

### Task 6.1: Add Cyntra entity adapters

**Files:**
- Add to: `packages/bb-ui/src/primitives/three/SpatialWorkspace/adapters.ts`

```typescript
// Cyntra Kernel types (from kernel/src/cyntra)
export interface KernelStatus {
  workcells: WorkcellStatus[];
  pending_issues: number;
  active_runs: number;
}

export interface WorkcellStatus {
  id: string;
  branch: string;
  toolchain: string;
  state: "idle" | "running" | "blocked";
  current_run?: string;
}

export const workcellAdapter: EntityAdapter<WorkcellStatus> = {
  toOrganism(wc) {
    return {
      id: wc.id,
      type: "workcell",
      label: wc.branch.split("/").pop() ?? wc.id,
      state: wc.state === "running" ? "busy" : wc.state === "blocked" ? "error" : "idle",
      power: wc.current_run ? "elevated" : "standard",
    };
  },
  // ...
};
```

### Task 6.2: Create CyntraWorkspace component

A specialized wrapper around OrganismLattice for Cyntra kernel visualization:

```typescript
export function CyntraWorkspace({ status }: { status: KernelStatus }) {
  const organisms = [
    { id: "kernel", type: "kernel", state: "responding", power: "elevated",
      children: status.workcells.map(workcellAdapter.toOrganism) },
  ];

  return <OrganismLattice organisms={organisms} edges={[]} layout="hex-grid" />;
}
```

---

## Success Criteria

1. ✅ All SpatialWorkspace visuals use CrystallineOrganism aesthetic
2. ✅ AVO emotion system drives all animation/color behavior
3. ✅ Backbay entities (Job, Node, Receipt) render as organisms
4. ✅ Cyntra entities (Kernel, Workcell, Agent, Task) render as organisms
5. ✅ Sprawl/navigation works for hierarchical entity relationships
6. ✅ Stories demonstrate both Backbay and Cyntra visualizations
7. ✅ No visual regressions in existing SpatialWorkspace consumers

---

## Estimated Scope

| Phase | Tasks | Complexity |
|-------|-------|------------|
| Phase 1 | Entity Adapters | Low |
| Phase 2 | JobCluster → Organism | Medium |
| Phase 3 | NodeGraph → Organism | Medium |
| Phase 4 | ReceiptOrbit Rework | Medium |
| Phase 5 | Cleanup | Low |
| Phase 6 | Cyntra Integration | Medium |

---

## Open Questions

1. **Receipt visualization**: Rings vs micro-organisms vs particles?
2. **Dispute visualization**: Error overlay on job? Separate beacon?
3. **Trust rings**: Keep as background layer or integrate into organism power levels?
4. **Edge generation**: How to infer connections between Backbay entities?

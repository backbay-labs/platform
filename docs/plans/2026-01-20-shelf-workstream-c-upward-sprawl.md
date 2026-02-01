# Workstream C: Upward Sprawl Behavior

**Parent Plan:** `docs/plans/2026-01-20-cluster-shelf-redesign.md`
**Focus:** Item emergence direction and sprawl positioning

## Objective

Change items to sprawl upward from the shelf into the workspace above, rather than rightward from a left-side carousel.

## Tasks

### Task 1: Update sprawl origin calculation in NexusCanvas

**File:** `apps/backbay/client/web/src/components/apps/Console/NexusCanvas.tsx`

The current sprawl center is hardcoded for right-side sprawl:
```typescript
const SPRAWL_CENTER_X = 4;
const SPRAWL_CENTER_Z = 0;
```

Change to center the sprawl above the active cluster. Since the shelf is camera-relative, we need to project into world space:

```typescript
// Sprawl area - centered in world space, items rise upward
const SPRAWL_CENTER_X = 0;  // Center of workspace
const SPRAWL_CENTER_Y = 2;  // Above the shelf level
const SPRAWL_CENTER_Z = 0;
```

### Task 2: Update calculateSprawlPositions for vertical layout

**File:** `apps/backbay/client/web/src/components/apps/Console/layouts/gridSnap.ts`

The grid layout should spread items in XZ plane (horizontal spread) at elevated Y:

```typescript
export function calculateSprawlPositions(
  itemIds: string[],
  layerIndex: number,
  options: {
    spacing?: number;
    centerX?: number;
    centerY?: number;  // Add Y center
    centerZ?: number;
  } = {}
): Map<string, { x: number; y: number; z: number }> {
  const {
    spacing = 2.5,
    centerX = 0,
    centerY = 2,  // Default above shelf
    centerZ = 0
  } = options;

  // Calculate hex grid positions in XZ plane
  // Y is constant (with layer offset applied separately)
  // ... existing hex grid logic but using X and Z for spread
}
```

### Task 3: Update SprawledItems emergence animation

**File:** `apps/backbay/client/web/src/components/apps/Console/SprawledItems.tsx`

Change the emergence animation to rise upward:

Current animation likely moves items from cluster position rightward. Change to:
1. Items start at the active cluster's position (bottom of screen)
2. Items arc upward (positive Y direction)
3. Items settle into their grid positions above

```typescript
// Animation: items rise from shelf to workspace
const startPosition = {
  x: clusterWorldPosition.x,
  y: clusterWorldPosition.y,  // Start at shelf level
  z: clusterWorldPosition.z,
};

const endPosition = {
  x: targetGridPosition.x,
  y: targetGridPosition.y + layerYOffset,  // Rise to workspace
  z: targetGridPosition.z,
};

// Animate with upward arc (bezier curve that peaks above end position)
```

### Task 4: Update tether/connection beam direction

**File:** `apps/backbay/client/web/src/components/apps/Console/ClusterCarousel.tsx`

The connection beam currently goes rightward. Update to go upward:

```typescript
// Beam goes from active cluster upward to sprawl area
const startY = activeSlot.position.y;  // Shelf level
const endY = 4;  // Sprawl area level
const beamLength = endY - startY;

return (
  <group position={[
    activeSlot.position.x,
    startY + beamLength / 2,  // Center vertically
    activeSlot.position.z
  ]}>
    <mesh rotation={[0, 0, Math.PI / 2]}>  {/* Rotate to vertical */}
      <planeGeometry args={[beamLength, 0.15]} />
      <meshBasicMaterial
        color={activeCluster.color || '#d4af37'}
        transparent
        opacity={0.3}
      />
    </mesh>
  </group>
);
```

### Task 5: Update layer stacking for multi-layer sprawl

**File:** `apps/backbay/client/web/src/components/apps/Console/SprawledItems.tsx`

Layers should stack vertically (Y axis) rather than in depth:

```typescript
// Layer offset - each layer is higher than the previous
const LAYER_Y_OFFSET = 3;  // Units between layers

// In position calculation:
const layerOffset = layerIndex * LAYER_Y_OFFSET;
const itemY = baseY + layerOffset;
```

## Verification

After completing these tasks:
1. Clicking a cluster causes items to rise upward from the shelf
2. Items settle into a grid layout in the workspace above
3. The tether beam connects vertically from cluster to sprawled items
4. Multi-layer stacking places newer layers above older ones
5. Collapse animation reverses - items descend back into cluster

## Dependencies

- Workstream A should complete first (shelf positioning determines sprawl origin)

## Files Modified

- `NexusCanvas.tsx` (sprawl center constants)
- `layouts/gridSnap.ts` (grid calculation)
- `SprawledItems.tsx` (emergence animation, layer stacking)
- `ClusterCarousel.tsx` (tether beam direction)

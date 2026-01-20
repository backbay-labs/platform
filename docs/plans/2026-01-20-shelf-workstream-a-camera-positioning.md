# Workstream A: Camera-Relative Shelf Positioning

**Parent Plan:** `docs/plans/2026-01-20-cluster-shelf-redesign.md`
**Focus:** Core shelf positioning infrastructure

## Objective

Transform the ClusterCarousel from world-space positioning to camera-relative positioning, and change the arc from vertical to horizontal.

## Tasks

### Task 1: Create CameraRelativeShelf wrapper component

**File:** `apps/backbay/client/web/src/components/apps/Console/CameraRelativeShelf.tsx`

Create a new component that positions its children relative to the camera:

```typescript
'use client';

import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface CameraRelativeShelfProps {
  children: React.ReactNode;
  /** Vertical offset from camera center (negative = down) */
  yOffset?: number;
  /** Depth offset from camera (negative = into scene) */
  zOffset?: number;
}

export function CameraRelativeShelf({
  children,
  yOffset = -4,
  zOffset = -10
}: CameraRelativeShelfProps) {
  const groupRef = useRef<THREE.Group>(null);
  const { camera } = useThree();

  useFrame(() => {
    if (!groupRef.current) return;

    // Copy camera position and rotation
    groupRef.current.position.copy(camera.position);
    groupRef.current.quaternion.copy(camera.quaternion);

    // Apply offsets in camera's local space
    groupRef.current.translateY(yOffset);
    groupRef.current.translateZ(zOffset);
  });

  return <group ref={groupRef}>{children}</group>;
}
```

### Task 2: Update arc constants in ClusterCarousel

**File:** `apps/backbay/client/web/src/components/apps/Console/ClusterCarousel.tsx`

Replace the vertical arc constants with horizontal arc constants:

**Remove these constants:**
```typescript
const ARC_CENTER_X = -8;
const ARC_CENTER_Z = 0;
const ARC_CENTER_Y = 0;
const ARC_START_ANGLE = -Math.PI / 2; // Top of arc (12 o'clock)
const ARC_END_ANGLE = Math.PI / 2;    // Bottom of arc (6 o'clock)
```

**Add these constants:**
```typescript
// Horizontal arc configuration - shelf at bottom of view
const ARC_RADIUS = 6;
const ARC_SPAN = Math.PI * (2/3);  // 120 degrees total span

// Shelf is positioned by CameraRelativeShelf wrapper, these are local offsets
const SHELF_LOCAL_Y = 0;  // Vertical position within shelf group
```

### Task 3: Rewrite slot position calculation

**File:** `apps/backbay/client/web/src/components/apps/Console/ClusterCarousel.tsx`

Update the `slots` useMemo to calculate horizontal arc positions:

The new calculation should:
1. Spread clusters along a horizontal arc (X axis = left/right)
2. Curve the arc away from camera (Z axis = depth)
3. Keep all clusters at the same Y level

```typescript
// Inside the slots useMemo
const getSlotPosition = (index: number, totalClusters: number, activeIdx: number) => {
  const offset = index - activeIdx;
  const maxOffset = Math.max(totalClusters - 1, 1);
  const normalizedOffset = offset / maxOffset;
  const angle = normalizedOffset * ARC_SPAN;

  return {
    x: Math.sin(angle) * ARC_RADIUS,                    // Left-right spread
    y: SHELF_LOCAL_Y,                                    // Same height
    z: -Math.cos(angle) * ARC_RADIUS + ARC_RADIUS,      // Curve away into depth
  };
};
```

### Task 4: Wrap ClusterCarousel with CameraRelativeShelf

**File:** `apps/backbay/client/web/src/components/apps/Console/NexusCanvas.tsx`

Update the SceneContent to wrap ClusterCarousel:

```typescript
import { CameraRelativeShelf } from './CameraRelativeShelf';

// In SceneContent render:
<CameraRelativeShelf yOffset={-4} zOffset={-10}>
  <ClusterCarousel onClusterClick={handleCarouselClusterClick} />
</CameraRelativeShelf>
```

### Task 5: Remove old world-space positioning from ClusterCarousel

**File:** `apps/backbay/client/web/src/components/apps/Console/ClusterCarousel.tsx`

- Remove the invisible drag area mesh that was positioned at `ARC_CENTER_X/Y/Z`
- Remove the focus indicator ring that was in world space
- Update these to use local shelf coordinates (0,0,0 relative to shelf)

## Verification

After completing these tasks:
1. The shelf should render at the bottom of the viewport
2. Clusters should be arranged in a horizontal arc
3. The shelf should stay fixed when panning/zooming (orbit still locked at this point)
4. Active cluster should be at center, others curve left/right

## Dependencies

- None (this is foundational work)

## Files Modified

- `ClusterCarousel.tsx` (major changes)
- `NexusCanvas.tsx` (wrap with CameraRelativeShelf)
- New: `CameraRelativeShelf.tsx`

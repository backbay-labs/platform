# Workstream B: Orbit Controls and Billboard Cards

**Parent Plan:** `docs/plans/2026-01-20-cluster-shelf-redesign.md`
**Focus:** Camera freedom and card rendering

## Objective

Enable orbit controls for free camera rotation and add billboard rendering to cluster cards so they always face the camera.

## Tasks

### Task 1: Enable orbit rotation in NexusCanvas

**File:** `apps/backbay/client/web/src/components/apps/Console/NexusCanvas.tsx`

Find the OrbitControls component and enable rotation:

```typescript
<OrbitControls
  ref={controlsRef as unknown as React.RefObject<any>}
  enablePan={true}
  enableZoom={true}
  enableRotate={true}  // Changed from false
  minDistance={10}
  maxDistance={50}
  // Add pitch constraints to prevent disorienting angles
  minPolarAngle={Math.PI * 0.2}  // Don't go too far above
  maxPolarAngle={Math.PI * 0.7}  // Don't go too far below
  zoomSpeed={0.5}
  panSpeed={0.8}
  rotateSpeed={0.5}  // Add moderate rotation speed
  target={[0, 0, 0]}
/>
```

### Task 2: Add Billboard wrapper to NexusCluster

**File:** `apps/backbay/client/web/src/components/apps/Console/NexusCluster.tsx`

Import Billboard from drei and wrap the cluster card content:

```typescript
import { Billboard } from '@react-three/drei';

// In the render, wrap the Html content with Billboard
<Billboard
  follow={true}
  lockX={false}
  lockY={false}
  lockZ={false}
>
  <Html
    distanceFactor={15}
    // ... existing props
  >
    {/* existing card content */}
  </Html>
</Billboard>
```

Note: The Billboard component ensures the cluster card always faces the camera regardless of orbit angle.

### Task 3: Update ClusterCarousel cluster rendering

**File:** `apps/backbay/client/web/src/components/apps/Console/ClusterCarousel.tsx`

The current implementation has manual rotation applied to clusters:
```typescript
const yRotation = Math.PI / 2; // Face right toward workspace
const xRotation = -0.5; // Tilt up toward camera
```

Remove this manual rotation since Billboard will handle facing:

```typescript
// Remove the rotation wrapper group, let Billboard handle orientation
<group
  key={slot.clusterId}
  position={[...]}
  scale={slot.scale}
>
  {/* Remove the <group rotation={[xRotation, yRotation, 0]}> wrapper */}
  <NexusCluster ... />
</group>
```

### Task 4: Add "Reset View" keyboard shortcut

**File:** `apps/backbay/client/web/src/components/apps/Console/index.tsx`

Add Home key to reset camera to default position:

In the keyboard handler:
```typescript
// Home: Reset camera view
if (e.key === 'Home') {
  e.preventDefault();
  // Reset orbit controls to default
  if (controlsRef.current) {
    controlsRef.current.reset();
  }
  return;
}
```

This requires passing controlsRef up or using a store action. Alternative: add a `resetCamera` action to nexusStore that sets a flag, and have NexusCanvas respond to it.

### Task 5: Handle shelf visibility during extreme orbits

**File:** `apps/backbay/client/web/src/components/apps/Console/CameraRelativeShelf.tsx`

Add subtle fade when camera is at extreme angles where shelf might feel intrusive:

```typescript
// Optional enhancement: fade shelf at extreme pitch angles
const polarAngle = // calculate from camera
const fadeStart = Math.PI * 0.6;
const fadeEnd = Math.PI * 0.7;
const opacity = polarAngle > fadeStart
  ? 1 - (polarAngle - fadeStart) / (fadeEnd - fadeStart)
  : 1;
```

This is optional polish - skip if time-constrained.

## Verification

After completing these tasks:
1. User can orbit/rotate the camera freely with mouse drag
2. Cluster cards always face the camera regardless of view angle
3. Pitch is constrained to prevent flipping upside down
4. Home key resets to default view
5. Shelf remains visible and readable from all allowed angles

## Dependencies

- Workstream A must complete first (camera-relative positioning)

## Files Modified

- `NexusCanvas.tsx` (orbit controls)
- `NexusCluster.tsx` (Billboard wrapper)
- `ClusterCarousel.tsx` (remove manual rotation)
- `Console/index.tsx` (reset view shortcut)
- `CameraRelativeShelf.tsx` (optional fade)

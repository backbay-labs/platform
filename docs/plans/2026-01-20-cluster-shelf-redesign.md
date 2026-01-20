# Cluster Shelf Redesign

**Date:** 2026-01-20
**Status:** Design Complete
**Supersedes:** `apps/backbay/client/web/docs/plans/2026-01-19-cluster-carousel-design.md`
**Location:** `apps/backbay/client/web/src/components/apps/Console/`

## Overview

Redesign the cluster carousel from a world-space vertical arc to a **camera-relative horizontal shelf** along the bottom of the viewport. The shelf stays fixed in the user's field of view as they orbit, pan, and zoom the 3D workspace. Items sprawl upward into world space when a cluster is selected.

### Key Changes from Original Design

| Original (v1) | New (v2) |
|---------------|----------|
| Left edge, vertical semicircle | Bottom edge, horizontal arc |
| Fixed in world space | Camera-relative (HUD-style) |
| Items sprawl rightward | Items sprawl upward |
| Camera rotation locked | Full orbit freedom |
| Carousel affected by camera movement | Shelf stays fixed in view |

---

## Section 1: Spatial Architecture

### Camera-Relative Shelf System

The carousel becomes a "HUD shelf" - a horizontal arc of cluster cards attached to the camera's coordinate system. As users orbit, pan, and zoom the workspace, the shelf stays fixed in their field of view along the bottom edge.

### Coordinate Spaces

- **Camera space**: Shelf lives here. Position is constant relative to camera (e.g., `y: -4, z: -10` from camera).
- **World space**: Sprawled items, connections, and the QuantumField floor live here. Users explore this freely.

### The Shelf Arc

- Horizontal semicircle curving "away" from viewer (convex toward the scene)
- Spans roughly 60% of horizontal FOV, centered
- Arc center at bottom-center of view, ~15% from bottom edge
- Active cluster at the apex (center-bottom), adjacent clusters curve left/right
- 5-7 clusters visible comfortably; scrolls or compresses if more

### Visual Layout

```
                    ┌─────────────────────────────────────────┐
                    │                                         │
                    │                                         │
                    │         [ sprawled items fill           │
                    │           workspace above ]             │
                    │                 ▲                       │
                    │                 │                       │
                    │                 │ tether                │
                    │                 │                       │
                    │   ○───○───◉───○───○                     │
                    │      shelf arc (curves into depth)      │
                    └─────────────────────────────────────────┘
```

### Depth Layering

- Shelf at z: -10 from camera (camera space)
- Sprawled items in world space (z: 0 to -20 world)
- QuantumField floor below everything

---

## Section 2: Interactions

### Selecting Clusters

- **Click**: Snap that cluster to center (active position). Smooth 300ms rotation animation.
- **Drag horizontally**: Manually rotate the shelf. Momentum on release, snaps to nearest cluster.
- **Scroll wheel** (when shelf focused): Rotate through clusters.
- **Keyboard**: `←` / `→` to cycle clusters when shelf has focus.

### Sprawl Behavior

When a cluster becomes active:

1. Its items emerge with a staggered "rise" animation (30ms between each)
2. Items arc upward from the cluster card into world space
3. They settle into a grid/layout in the workspace above
4. A faint "tether" line connects the cluster card to its sprawled items
5. The cluster card itself gets a subtle glow and "expanded" indicator

### Collapse Behavior

- Click the active cluster again → items arc back down into the card
- Press `Escape` → collapse top layer
- Select different cluster → crossfade (old items descend while new items rise)

### Focus Management

- Clicking on the shelf or pressing `Tab` focuses the carousel for keyboard nav
- Clicking in the workspace or pressing `Escape` unfocuses it
- Visual: thin gold outline around the shelf arc when focused

### Multi-Layer Stacking

Preserved from original design:

- Cmd+click a second cluster → stack its items above the first
- Layers offset in Y, dimmer layers behind
- Escape collapses top layer only

### Pinning & Reordering

Preserved from original design:

- Right-click cluster → "Pin to left" / "Pin to right" (was top/bottom)
- Pinned clusters stick to ends of the arc
- Long-press (300ms) or Cmd+drag to reorder clusters

---

## Section 3: Visual Hierarchy & Animation

### Cluster Card States

| State | Scale | Opacity | Z-Offset | Border |
|-------|-------|---------|----------|--------|
| Active (center) | 1.0 | 1.0 | 0 | 2px gold, pulsing glow |
| Adjacent (±1) | 0.85 | 0.9 | -0.3 | 1px subtle |
| Peripheral (±2+) | 0.7 | 0.5 | -0.6 | 1px dim |
| Hovered | +5% | 1.0 | +0.2 | brightens |

### Arc Positioning

```
       [dim]  [adj]  [ACTIVE]  [adj]  [dim]
          ╲      ╲      │      ╱      ╱
            ╲     ╲     │     ╱     ╱
              ════════════════════        ← arc curves away into depth
```

Clusters curve away from the camera in Z, creating a subtle "bowl" effect. This prevents them from feeling like a flat row and adds depth.

### Cluster Card Rendering

- Flat 2D cards that billboard (always face camera)
- Consistent readability from any orbit angle
- Text, icons, activity indicators on the face
- Uses existing `NexusCluster` component with `<Billboard>` wrapper

### Animation Timing

| Animation | Duration | Easing |
|-----------|----------|--------|
| Shelf rotation | 300ms | ease-out (`cubic-bezier(0.4, 0, 0.2, 1)`) |
| Scale/opacity transitions | 200ms | ease-out |
| Item emergence | 400ms per item | ease-out with 30ms stagger |
| Item collapse | 250ms | ease-in (faster than emerge) |
| Tether beam fade-in | 400ms | slight overshoot |

### Sprawl Layout

Items rise into world space and arrange using existing layout modes:

- **Grid Snap (G)**: Hex grid, items snap to intersections
- **Force-Directed (F)**: Organic clustering by connections
- **Typed Lanes (L)**: Horizontal rows by item type
- **Radial (R)**: Activity-based radial from center

The layout origin is in world space, centered above the active cluster's screen position projected into the scene.

---

## Section 4: Technical Implementation

### Camera-Relative Group

The shelf attaches to the camera using a persistent group that updates each frame:

```typescript
function CameraRelativeShelf({ children }: { children: React.ReactNode }) {
  const groupRef = useRef<THREE.Group>(null);
  const { camera } = useThree();

  useFrame(() => {
    if (!groupRef.current) return;
    // Position shelf relative to camera
    groupRef.current.position.copy(camera.position);
    groupRef.current.quaternion.copy(camera.quaternion);
    // Offset downward and forward in camera's local space
    groupRef.current.translateY(-4);  // Down from view center
    groupRef.current.translateZ(-10); // Into the scene
  });

  return <group ref={groupRef}>{children}</group>;
}
```

### Arc Calculation

Clusters positioned along a horizontal arc in the shelf's local space:

```typescript
// Arc spans 120° (-60° to +60°), curving away from camera
const ARC_SPAN = Math.PI * (2/3);  // 120 degrees
const ARC_RADIUS = 6;

function getSlotPosition(index: number, total: number, activeIndex: number) {
  const offset = index - activeIndex;
  const angle = (offset / Math.max(total - 1, 1)) * ARC_SPAN;
  return {
    x: Math.sin(angle) * ARC_RADIUS,           // Left-right spread
    y: 0,                                       // All at same height in shelf
    z: -Math.cos(angle) * ARC_RADIUS + ARC_RADIUS, // Curve away
  };
}
```

### Sprawl Origin Calculation

When items sprawl, they need to rise into world space from the shelf's screen position:

```typescript
function getSprawlOrigin(camera: THREE.Camera, activeSlotLocalPos: THREE.Vector3) {
  // Convert shelf-local position to world position
  const shelfWorldPos = new THREE.Vector3();
  shelfWorldPos.copy(activeSlotLocalPos);

  // Apply camera transform (since shelf is camera-relative)
  shelfWorldPos.applyMatrix4(camera.matrixWorld);

  // Items sprawl upward in world space from this point
  return {
    x: shelfWorldPos.x,
    y: 0,  // Items settle at y=0 plane (or above)
    z: shelfWorldPos.z,
  };
}
```

### State Changes (nexusStore.ts)

Existing carousel state remains mostly unchanged:

```typescript
// Carousel state (unchanged)
carouselRotation: number;
activeClusterId: string | null;
pinnedClusters: { left?: string; right?: string }; // was top/bottom
clusterOrder: string[];
carouselFocused: boolean;
keyboardHighlightedId: string | null;

// Actions (unchanged)
rotateCarousel(angle: number): void;
setActiveCluster(id: string): void;
pinCluster(id: string, position: 'left' | 'right'): void; // was top/bottom
unpinCluster(id: string): void;
reorderClusters(newOrder: string[]): void;
setCarouselFocused(focused: boolean): void;
navigateCarousel(direction: 'left' | 'right'): void; // was up/down
```

### Files to Modify

| File | Changes |
|------|---------|
| `ClusterCarousel.tsx` | Rewrite positioning to camera-relative, horizontal arc |
| `NexusCanvas.tsx` | Enable orbit controls rotation, adjust sprawl origin calculation |
| `NexusCluster.tsx` | Add `<Billboard>` wrapper for card faces |
| `SprawledItems.tsx` | Change emergence direction (rightward → upward) |
| `nexusStore.ts` | Rename pin positions (top/bottom → left/right), nav directions |
| `Console/index.tsx` | Update keyboard handlers (↑↓ → ←→) |

---

## Section 5: Phased Build Order

| Phase | Scope | Deliverable |
|-------|-------|-------------|
| 1 | Camera-relative shelf | Shelf group follows camera, clusters render at bottom |
| 2 | Horizontal arc positioning | Clusters arranged in curved horizontal line |
| 3 | Billboard cluster cards | Cards always face camera regardless of orbit |
| 4 | Enable orbit controls | User can rotate view freely |
| 5 | Upward sprawl | Items emerge upward into world space |
| 6 | Polish interactions | Keyboard nav (←→), drag rotation, momentum |

---

## Section 6: Success Criteria

1. Shelf stays fixed at bottom of view while orbiting/panning the scene
2. Clusters arranged in visible horizontal arc, active cluster at center
3. Click any cluster → rotates to active, items sprawl upward
4. `←` / `→` keys cycle clusters when shelf focused
5. Drag to manually rotate shelf with momentum
6. Existing features preserved: pinning, reordering, multi-layer stacking
7. Smooth 300ms animations on all transitions
8. Layout modes (G/F/L/R) work in the sprawl area above the shelf
9. Orbit controls allow full rotation without losing the shelf

---

## Section 7: Migration Notes

### What to Keep

- Cluster card rendering (`NexusCluster` component)
- Click/drag/keyboard interaction handlers
- Context menu, pinning, reorder logic
- Visual hierarchy (scale/opacity by distance from active)
- Tooltips, screen reader support
- Multi-layer stacking behavior

### What to Modify

- Arc positioning math (vertical → horizontal, world → camera space)
- Sprawl direction (right → up)
- Focus indicator shape (ring → arc outline at bottom)
- Animation directions (vertical scroll → horizontal rotation)
- Keyboard shortcuts (↑↓ → ←→)
- Pin positions (top/bottom → left/right)

### What to Remove

- Fixed world-space constants (`ARC_CENTER_X`, `ARC_CENTER_Z`)
- Locked orbit controls (`enableRotate: false`)
- XZ plane arc geometry
- Vertical semicircle layout calculations

---

## Section 8: Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| **Occlusion**: Shelf may block content behind it | Keep shelf compact (~15% of view height), add slight transparency when items are behind it |
| **Orbit disorientation**: Free camera could confuse users | Add "reset view" button (or Home key), constrain pitch to ±60° |
| **Performance**: Updating shelf position every frame | Minimal impact - just copying camera matrix, no heavy computation |
| **Z-fighting**: Shelf and world content at similar depths | Ensure clear depth separation (shelf at z:-10, content at z:0+) |
| **Touch/mobile**: Drag conflicts with orbit | Detect touch vs click, use distinct gestures |

---

## Appendix: Comparison with Original Design

### Original (2026-01-19)

```
┌──────────────────────────────────────────────────┐
│                                                  │
│     ○                                            │
│      ╲                                           │
│       ╲                                          │
│  ◉─────────→  [ sprawled items fill workspace ]  │
│       ╱                                          │
│      ╱                                           │
│     ○                                            │
│                                                  │
└──────────────────────────────────────────────────┘
     ^-- vertical arc on left, items sprawl right
```

### New (2026-01-20)

```
┌─────────────────────────────────────────┐
│                                         │
│         [ sprawled items fill           │
│           workspace above ]             │
│                 ▲                       │
│                 │                       │
│   ○───○───◉───○───○                     │
│      ^-- horizontal arc at bottom       │
└─────────────────────────────────────────┘
```

The new design prioritizes:
- Camera freedom (orbit exploration)
- Workspace visibility (content fills main view, nav at edge)
- Familiar UX (bottom shelf like a dock or taskbar)

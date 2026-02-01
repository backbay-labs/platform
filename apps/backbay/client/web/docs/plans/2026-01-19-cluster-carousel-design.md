# Cluster Carousel Navigation System

**Date:** 2026-01-19
**Status:** Design Complete
**Location:** `apps/backbay/client/web/src/components/apps/Console/`

## Overview

Replace the free-floating cluster positioning with an intuitive semicircle carousel on the left edge of the viewport. Clusters arc outward to the left (convex left), with the active cluster at the 9 o'clock position. Items sprawl into the main workspace area on the right.

## Section 1: Layout & Structure

### Spatial Layout
- Clusters arranged in a 180° semicircle that **bulges outward to the left**
- Arc shaped like a backwards "C" or ")" - curving away from the workspace
- Active cluster sits at the **9 o'clock position** (horizontal center, leftmost point)
- Clusters face inward toward the main workspace

### Visual Layout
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

     ^-- arc bulges left, clusters face right into workspace
```

### Hierarchy
- **Active (9 o'clock):** Full size, full brightness, items sprawl right
- **Adjacent (±1):** 85% scale, slightly recessed on Z
- **Peripheral:** 70% scale, faded, tucked further into the arc

### Arc Sizing
- Arc radius sized so ~5-7 clusters are comfortably visible
- If more clusters exist, the arc compresses slightly or enables scroll
- Minimum spacing prevents overlap

---

## Section 2: Interactions

### Click to Snap
- Click any cluster on the arc → wheel rotates to bring it to 9 o'clock (active position)
- Smooth rotation animation (~300ms, ease-out)
- The clicked cluster's items immediately begin sprawling into the workspace

### Drag to Rotate
- Click and drag on any cluster to manually spin the wheel
- Momentum-based: flick gesture continues rotation with deceleration
- Release near a cluster → snaps to nearest cluster at active position
- Drag threshold: 5px before rotation starts (prevents accidental spins on click)

### Keyboard Navigation
- Clicking anywhere on the carousel "focuses" it for keyboard input
- `↑` / `↓` keys rotate to previous/next cluster
- `Enter` confirms selection (sprawls if not already)
- `Escape` unfocuses the carousel, returns keyboard to workspace
- Visual indicator shows when carousel has keyboard focus (subtle glow on arc)

### Pinning
- Right-click cluster → "Pin to top" / "Pin to bottom"
- Pinned clusters stick to 12 o'clock or 6 o'clock positions
- Unpinned clusters flow around the pinned ones
- Pin icon badge appears on pinned clusters
- Max 2 pins (one top, one bottom) to prevent lock-up

### Reordering
- Long-press (300ms) or Cmd+drag to enter reorder mode
- Drag cluster around the arc to new position
- Other clusters shuffle to make room
- Release to confirm new order
- Order persists in state/localStorage

---

## Section 3: Visual Feedback & States

### Hover State
- Cluster scales up slightly (105%)
- Border brightens to full color
- Subtle lift toward camera (Z + 0.2)
- Cursor changes to pointer
- Tooltip appears after 500ms showing cluster name + item count

### Active State (at 9 o'clock)
- Full scale, full brightness
- Thicker border (2px)
- Gentle pulse glow matching cluster color
- Connection line extends toward sprawled items
- PixelCanvas activates if high activity/alerts

### Sprawled State
- Active cluster slides slightly right (toward its sprawled items)
- Faint "beam" or connection line links cluster to item grid
- Cluster card shows "expanded" indicator (chevron rotates)
- Other clusters dim slightly (70% opacity) to reduce distraction

### Keyboard Focus
- Thin gold outline around entire carousel arc
- Currently highlighted cluster (for ↑↓ nav) has dotted border
- Screen reader announces: "Cluster carousel, [name] selected, [n] of [total]"

### Transitions
- Rotation: 300ms ease-out (`cubic-bezier(0.4, 0, 0.2, 1)`)
- Scale changes: 200ms
- Opacity changes: 150ms
- Sprawl connection beam: 400ms fade-in with slight overshoot

### Activity Indicators
- PixelCanvas shows on error/warning/high activity (already implemented)
- Activity bar at bottom pulses when items are running
- Small dot badges for status: green=active, amber=warning, red=error

---

## Section 4: Sprawl Integration

### Emergence Animation
- When cluster becomes active, items "fly out" from the cluster card
- Staggered emergence: 30ms delay between each item
- Items start at cluster position, scale 0 → arc toward their grid position → land at full scale
- Path follows a slight curve (bezier), not a straight line
- Total animation: ~500ms for all items to settle

### Workspace Layout
- Sprawled items occupy the right 70% of the viewport
- Left 30% reserved for carousel (never overlaps)
- Existing layout modes apply to the sprawl area:
  - **Grid Snap (G):** Hex grid, items snap to intersections
  - **Force-Directed (F):** Organic clustering by connections
  - **Typed Lanes (L):** Horizontal rows by item type
  - **Radial (R):** Activity-based radial from center of sprawl area

### Connection to Carousel
- Faint "umbilical" line connects active cluster to sprawl area
- Line pulses gently when data flows between items
- Line color matches cluster theme color
- Optional: small particles flow along line during activity

### Collapse Behavior
- Click active cluster again OR press Escape → items return
- Reverse of emergence: items arc back into cluster card
- Faster collapse than expand (~300ms)
- Selecting different cluster: current items collapse while new items emerge (crossfade)

### Multi-Layer (existing feature)
- Clicking a second cluster while one is sprawled → stacks layers
- Carousel shows which clusters are in the stack (badge or highlight)
- Escape collapses top layer only

---

## Section 5: Implementation Approach

### New Components
1. `ClusterCarousel.tsx` - The semicircle container, manages arc positioning and rotation
2. `CarouselSlot.tsx` - Individual slot on the arc, handles position/scale based on distance from active
3. Update `NexusCluster.tsx` - Remove 3D positioning, receive position from carousel

### State Changes (nexusStore.ts)
```typescript
// New carousel state
carouselRotation: number;        // Current rotation angle (0-360)
activeClusterId: string | null;  // Cluster at 9 o'clock
pinnedClusters: { top?: string; bottom?: string };
clusterOrder: string[];          // User-defined order
carouselFocused: boolean;        // Has keyboard focus

// New actions
rotateCarousel(angle: number): void;
setActiveCluster(id: string): void;
pinCluster(id: string, position: 'top' | 'bottom'): void;
unpinCluster(id: string): void;
reorderClusters(newOrder: string[]): void;
setCarouselFocused(focused: boolean): void;
```

### Phased Build Order

| Phase | Scope | Deliverable |
|-------|-------|-------------|
| 1 | Static arc | Clusters positioned in semicircle, no interaction |
| 2 | Click to snap | Rotation animation, active state at 9 o'clock |
| 3 | Sprawl integration | Active cluster items flow into workspace |
| 4 | Keyboard nav | ↑↓ cycling, focus management |
| 5 | Drag rotation | Manual spin with momentum |
| 6 | Pin & reorder | Long-press reorder, pin to top/bottom |

### Key Technical Notes
- Arc positions calculated with `Math.cos/sin` from center point
- Rotation is a single angle value; cluster positions derived from `(baseAngle + rotation) % 360`
- Use existing `useFrame` hook for smooth rotation animations
- Carousel lives in screen-space (fixed left edge), sprawl area in 3D world space
- Cluster cards render via `Html` from `@react-three/drei` for CSS styling

### Files to Modify
- `src/components/apps/Console/NexusCanvas.tsx` - Add carousel container, adjust camera/layout
- `src/components/apps/Console/NexusCluster.tsx` - Accept position from carousel, remove self-positioning
- `src/state/nexusStore.ts` - Add carousel state and actions
- `src/components/apps/Console/index.tsx` - Wire up keyboard handlers for carousel

---

## Success Criteria

1. Clusters arranged in visible semicircle on left edge
2. Click any cluster → rotates to active position, items sprawl
3. ↑↓ keys cycle through clusters when carousel focused
4. Drag to manually rotate with momentum
5. Pin clusters to top/bottom of arc
6. Reorder clusters via long-press drag
7. Smooth 300ms animations on all transitions
8. Existing layout modes (G/F/L/R) work in sprawl area

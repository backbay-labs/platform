# Workstream D: Store and Keyboard Updates

**Parent Plan:** `docs/plans/2026-01-20-cluster-shelf-redesign.md`
**Focus:** State management and interaction updates

## Objective

Update the nexus store and keyboard handlers to reflect the horizontal shelf orientation (left/right instead of up/down).

## Tasks

### Task 1: Update pin position types in nexusStore

**File:** `apps/backbay/client/web/src/state/nexusStore.ts`

Change pin positions from top/bottom to left/right:

```typescript
// Before
pinnedClusters: { top?: string; bottom?: string };

// After
pinnedClusters: { left?: string; right?: string };
```

Update the `pinCluster` action:
```typescript
pinCluster: (id: string, position: 'left' | 'right') => {
  set((state) => ({
    pinnedClusters: {
      ...state.pinnedClusters,
      [position]: id,
    },
  }));
},
```

### Task 2: Update navigation direction in nexusStore

**File:** `apps/backbay/client/web/src/state/nexusStore.ts`

Change navigation from up/down to left/right:

```typescript
// Before
navigateCarousel: (direction: 'up' | 'down') => {

// After
navigateCarousel: (direction: 'left' | 'right') => {
  set((state) => {
    const clusters = selectCarouselClusters(state);
    if (clusters.length === 0) return state;

    const currentIndex = state.keyboardHighlightedId
      ? clusters.findIndex((c) => c.id === state.keyboardHighlightedId)
      : clusters.findIndex((c) => c.id === state.activeClusterId);

    // Left = previous (lower index), Right = next (higher index)
    const delta = direction === 'left' ? -1 : 1;
    const newIndex = Math.max(0, Math.min(clusters.length - 1, currentIndex + delta));

    return {
      keyboardHighlightedId: clusters[newIndex]?.id ?? state.keyboardHighlightedId,
    };
  });
},
```

### Task 3: Update keyboard handlers in Console

**File:** `apps/backbay/client/web/src/components/apps/Console/index.tsx`

Change arrow key handling from up/down to left/right:

```typescript
// Before
if (carouselFocused && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
  e.preventDefault();
  navigateCarousel(e.key === 'ArrowUp' ? 'up' : 'down');
  return;
}

// After
if (carouselFocused && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
  e.preventDefault();
  navigateCarousel(e.key === 'ArrowLeft' ? 'left' : 'right');
  return;
}
```

### Task 4: Update context menu labels in ClusterCarousel

**File:** `apps/backbay/client/web/src/components/apps/Console/ClusterCarousel.tsx`

Update pin menu options:

```typescript
// Before
<MenuItem onClick={handlePinTop}>
  Pin to Top
</MenuItem>
<MenuItem onClick={handlePinBottom}>
  Pin to Bottom
</MenuItem>

// After
<MenuItem onClick={handlePinLeft}>
  Pin to Left
</MenuItem>
<MenuItem onClick={handlePinRight}>
  Pin to Right
</MenuItem>
```

Update the handler names and logic:
```typescript
const handlePinLeft = useCallback(() => {
  if (contextMenu.clusterId) {
    if (pinnedClusters.right === contextMenu.clusterId) {
      unpinCluster(contextMenu.clusterId);
    }
    pinCluster(contextMenu.clusterId, 'left');
  }
  closeContextMenu();
}, [contextMenu.clusterId, pinnedClusters.right, pinCluster, unpinCluster, closeContextMenu]);

const handlePinRight = useCallback(() => {
  // Similar logic for right pin
}, [...]);
```

### Task 5: Update pinned cluster positioning in ClusterCarousel

**File:** `apps/backbay/client/web/src/components/apps/Console/ClusterCarousel.tsx`

In the slots calculation, pinned clusters should stick to left/right edges:

```typescript
// Before (pinned to top/bottom of vertical arc)
if (isPinnedTop) {
  baseAngle = ARC_START_ANGLE; // 12 o'clock
} else if (isPinnedBottom) {
  baseAngle = ARC_END_ANGLE; // 6 o'clock
}

// After (pinned to left/right of horizontal arc)
if (isPinnedLeft) {
  angle = -ARC_SPAN / 2;  // Left edge of arc
} else if (isPinnedRight) {
  angle = ARC_SPAN / 2;   // Right edge of arc
}
```

### Task 6: Update usePinnedClusters selector

**File:** `apps/backbay/client/web/src/state/nexusStore.ts`

Ensure the selector returns the updated shape:

```typescript
export const usePinnedClusters = () => useNexusStore((s) => s.pinnedClusters);
// Type should now be { left?: string; right?: string }
```

## Verification

After completing these tasks:
1. Left/Right arrow keys navigate the shelf when focused
2. Context menu shows "Pin to Left" / "Pin to Right"
3. Pinned clusters stick to the ends of the horizontal arc
4. All TypeScript types compile without errors
5. No runtime errors when pinning/navigating

## Dependencies

- None (can run in parallel with other workstreams)
- Should be integrated last since other workstreams may touch these files

## Files Modified

- `nexusStore.ts` (types, actions, selectors)
- `Console/index.tsx` (keyboard handlers)
- `ClusterCarousel.tsx` (context menu, pin positioning)

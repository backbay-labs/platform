# PixelCanvas NexusCluster Integration

## Overview

Integrate the PixelCanvas hover overlay from bb-ui into cluster cards on the Nexus Console. PixelCanvas activates on selection state and responds to status/events.

## Trigger Conditions

| Trigger | Behavior |
|---------|----------|
| Selected | Always show PixelCanvas with cluster theme color |
| Error status | Show with red tones, fast speed |
| Warning status | Show with amber tones, slower pulse |

**Priority order:** `error` > `warning` > `selected`

> **Design note:** High activity level (>70%) was removed as a trigger because it represents a constant state, not a transient event. PixelCanvas should only activate for user actions (selection) or alerts (warning/error).

## Visual Mapping

| Status | Colors | Speed |
|--------|--------|-------|
| `selected` | Cluster theme color (gold/cyan/steel) | 35 (normal) |
| `active` | `['#00ff88', '#00cc6a', '#00994d']` | 50 (faster) |
| `warning` | `['#f2c96b', '#e5b84d', '#d4a42e']` | 25 (slower) |
| `error` | `['#dc143c', '#b01030', '#8a0c26']` | 60 (urgent) |

## API Changes

### PixelCanvas Enhanced Props

```typescript
interface PixelCanvasProps {
  // Existing
  gap?: number;
  speed?: number;
  colors?: string[];
  variant?: "default" | "icon";
  noFocus?: boolean;

  // New: Manual activation control
  active?: boolean;

  // New: Status-driven presets
  status?: 'selected' | 'active' | 'warning' | 'error';

  // New: Theme color (used when status='selected')
  themeColor?: string;
}
```

## Implementation

### 1. PixelCanvas Modifications

**File:** `packages/bb-ui/src/primitives/atoms/PixelCanvas/PixelCanvas.tsx`

- Add status color/speed presets
- Add `deriveColorTints()` helper for theme colors
- Add `active` prop to control animation imperatively
- Skip hover listeners when `active` prop is provided
- Resolve colors/speed from status or props
- Support smooth transitions when status changes

### 2. NexusCluster Integration

**File:** `apps/backbay/client/web/src/components/apps/Console/NexusCluster.tsx`

```tsx
// Activation logic - only selection and alert statuses
// Note: avgActivity removed - constant high activity shouldn't trigger effect
const shouldShowPixels = useMemo(() => {
  if (isSelected) return true;
  const hasAlertStatus = items.some(
    item => item.status === 'warning' || item.status === 'error'
  );
  if (hasAlertStatus) return true;
  return false;
}, [isSelected, items]);

// Status priority
const pixelStatus = useMemo(() => {
  if (items.some(item => item.status === 'error')) return 'error';
  if (items.some(item => item.status === 'warning')) return 'warning';
  if (isSelected) return 'selected';
  return undefined;
}, [isSelected, items]);
```

Render inside ClusterCard:

```tsx
<ClusterCard ...>
  <PixelCanvas
    active={shouldShowPixels}
    status={pixelStatus}
    themeColor={clusterColor}
  />
  {/* existing content */}
</ClusterCard>
```

## Files Changed

| File | Action |
|------|--------|
| `packages/bb-ui/src/primitives/atoms/PixelCanvas/PixelCanvas.tsx` | Modify |
| `apps/backbay/client/web/src/components/apps/Console/NexusCluster.tsx` | Modify |

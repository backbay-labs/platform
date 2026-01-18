# Hyprland-Style Window System

**Date:** 2026-01-17
**Status:** Phase 1 Complete, Phase 2 Planned
**Owner:** Frontend Team

## Overview

Implement a Hyprland-inspired window management system for Backbay that differentiates between **Clusters** (flagship marketplace experiences) and **Nodes** (infrastructure/utility apps). The goal is smooth, intuitive, and visually distinctive window behavior.

## Window Type Model

```
CLUSTERS (near full-screen, immersive)     NODES (standard windows)
├─ Alexandria (knowledge marketplace)       ├─ KDoT (network infrastructure)
├─ Alpha (trading/finance)                  ├─ Aegis (security/trust)
├─ Opus (medical/health)                    ├─ Terminal, Musicae, Canon...
└─ Baia (generative art)                    └─ All other utility apps
```

---

## Phase 1: Core Window Differentiation ✅ COMPLETE

### 1.1 Window Type System
- [x] Add `WindowType = 'cluster' | 'node'` to ProcessDefinition
- [x] Tag all apps in processRegistry with correct windowType
- [x] Pass windowType through processStore → windowStore → Window component

**Files Modified:**
- `src/state/processRegistry.ts` - Added WindowType, tagged all apps
- `src/state/windowStore.ts` - Added windowType to WindowState
- `src/state/processStore.ts` - Pass windowType when opening windows

### 1.2 Dynamic Window Sizing
- [x] Clusters open near full-screen (48px padding from edges)
- [x] Nodes open centered with cascade offset for multiple windows
- [x] Cluster sizing ignores defaultSize, always calculates from viewport

**Key Logic (windowStore.ts:84-108):**
```typescript
if (isCluster) {
  const cluster = getClusterDimensions(); // viewport - 96px padding
  x = cluster.x; y = cluster.y;
  width = cluster.width; height = cluster.height;
} else {
  // Center with cascade offset
}
```

### 1.3 Hyprland-Style Animations
- [x] Cluster windows: Smooth slide-up + scale (spring: 300 stiffness, 30 damping)
- [x] Node windows: Snappy pop-in (spring: 400 stiffness, 35 damping)
- [x] Smooth maximize/restore transitions (350ms cubic-bezier)

**Animation Configs (Window.tsx:16-47):**
```typescript
// Cluster: dramatic workspace reveal
initial: { opacity: 0, scale: 0.92, y: 40 }
animate: { opacity: 1, scale: 1, y: 0 }

// Node: snappy utility pop
initial: { opacity: 0, scale: 0.9 }
animate: { opacity: 1, scale: 1 }
```

### 1.4 Visual Differentiation
- [x] Backdrop dim (40% overlay) when cluster is focused
- [x] Ambient gold glow on focused clusters
- [x] Gold-tinted border on focused clusters
- [x] Unfocused clusters dim to 92% brightness
- [x] Enhanced shadow depth for clusters

**Files Modified:**
- `src/components/window/Window.tsx` - Animations, shadows, glow
- `src/components/window/WindowContainer.tsx` - Backdrop overlay

### 1.5 Standard UX Patterns
- [x] Double-click titlebar to maximize/restore

---

## Phase 2: Advanced Window Management 🔲 PLANNED

### 2.1 Edge Snapping (Hyprland Signature Feature)

**Behavior:**
- Drag window to left/right edge → snap to 50% width tile
- Drag to corner → snap to 25% quadrant
- Drag to top → maximize
- Visual preview zone appears during drag

**Implementation Approach:**
1. Add `onDrag` handler to track cursor position relative to screen edges
2. Create `SnapZone` overlay component that shows preview
3. On `onDragStop`, detect if in snap zone and apply tiled position
4. Store `preTile` position for restore (similar to `preMaximize`)

**New State:**
```typescript
interface WindowState {
  // ... existing
  isTiled?: 'left' | 'right' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  preTile?: { x, y, width, height };
}
```

**Snap Zone Thresholds:**
- Edge trigger: 20px from screen edge
- Corner trigger: 60px × 60px corner zones

### 2.2 Minimize Animation

**Behavior:**
- Window shrinks and slides down toward its taskbar button
- Reverse animation on restore (slide up from taskbar)

**Implementation Approach:**
1. Get taskbar button position for the window's app
2. On minimize, animate to taskbar position with scale(0.1)
3. Store animation origin for restore
4. Use `AnimatePresence` with custom exit animation

**Animation:**
```typescript
// Minimize
exit: {
  scale: 0.1,
  y: taskbarY - windowY,
  x: taskbarX - windowX,
  opacity: 0,
  transition: { duration: 0.3, ease: [0.32, 0, 0.67, 0] }
}

// Restore
initial: { scale: 0.1, y: deltaY, x: deltaX, opacity: 0 }
animate: { scale: 1, y: 0, x: 0, opacity: 1 }
```

### 2.3 Keyboard Shortcuts

**Shortcuts:**
| Key | Action |
|-----|--------|
| `Super + ←` | Tile window left 50% |
| `Super + →` | Tile window right 50% |
| `Super + ↑` | Maximize window |
| `Super + ↓` | Restore / Minimize |
| `Super + F` | Toggle fullscreen (no chrome) |
| `Super + Q` | Close focused window |
| `Super + Tab` | Cycle windows |
| `Alt + Tab` | Window switcher overlay |

**Implementation Approach:**
1. Extend existing `useKeyboard` hook
2. Add keyboard event listeners for Super/Meta key combinations
3. Dispatch to windowStore actions
4. Consider `useHotkeys` library for cleaner binding

**Files to Modify:**
- `src/hooks/useKeyboard.ts` - Add window management shortcuts
- `src/state/windowStore.ts` - Add tile/fullscreen actions

### 2.4 Window Previews (Taskbar Hover)

**Behavior:**
- Hover over taskbar button shows live window thumbnail
- Multiple windows of same app show stacked previews
- Click preview to focus that window

**Implementation Approach:**
1. Use `html2canvas` or CSS-based scaling for thumbnails
2. Create `WindowPreview` popover component
3. Show on taskbar button hover with delay (200ms)
4. Position above taskbar, centered on button

**Components:**
```
TaskbarButton
  └─ WindowPreviewPopover (on hover)
       └─ WindowThumbnail (scaled window content)
```

**Considerations:**
- Performance: Use CSS transform scale for live preview vs. canvas snapshot
- Multiple windows: Stack thumbnails vertically with slight offset

---

## Phase 3: Polish & Performance 🔲 FUTURE

### 3.1 Gesture Support (Trackpad)
- Three-finger swipe up: Show all windows (exposé)
- Three-finger swipe down: Show desktop
- Pinch: Minimize focused window

### 3.2 Window Grouping
- Drag window onto another to create tab group
- Tab bar appears on grouped windows
- Drag tab out to ungroup

### 3.3 Workspace Switching
- Multiple virtual desktops
- Swipe to switch workspaces
- Windows can be assigned to workspaces

### 3.4 Performance Optimizations
- Virtualize off-screen windows
- Reduce re-renders with better memoization
- GPU-accelerated animations via `will-change`

---

## File Reference

| File | Purpose |
|------|---------|
| `src/state/processRegistry.ts` | App definitions with windowType |
| `src/state/windowStore.ts` | Window state management |
| `src/state/processStore.ts` | Process lifecycle, opens windows |
| `src/components/window/Window.tsx` | Window component with animations |
| `src/components/window/WindowContainer.tsx` | Renders all windows + backdrop |
| `src/components/window/WindowTitlebar.tsx` | Titlebar with controls |
| `src/hooks/useKeyboard.ts` | Keyboard shortcut handling |

---

## Design Principles

1. **Clusters are immersive** - Near full-screen, dimmed backdrop, ambient glow
2. **Nodes are utilitarian** - Standard windows, quick access, unobtrusive
3. **Animations have purpose** - Spring physics, not arbitrary durations
4. **Shortcuts feel native** - Match OS conventions (Super key on Linux/Windows)
5. **Performance matters** - 60fps animations, minimal re-renders

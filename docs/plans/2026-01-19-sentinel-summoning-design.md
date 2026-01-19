# Sentinel Summoning System - Architecture & Implementation Plan

> Design spec for the Sentinel orb summoning interaction, cardinal command palette, throw-to-dock physics, and Avatar Forcing integration.

**Date**: 2026-01-19
**Status**: Approved for implementation

---

## Overview

The Sentinel is an AI assistant orb that lives in the taskbar center. When clicked, it ascends to screen center with a golden light beam tether, revealing a cardinal command palette. Users can dismiss it (returns to taskbar), or throw it to dock anywhere along the screen rim.

The first major feature is **Avatar mode** - using camera input and the Avatar Forcing model to render a real-time interactive 3D avatar of the user.

---

## User Experience Flow

```
[Taskbar Orb]
     │ click
     ▼
[Summon Animation] ── golden tether stretches
     │
     ▼
[Cardinal Palette] ── N:Console  E:Lens  S:Avatar  W:Vault
     │
     ├── click option ──► action (open app / expand submenu / avatar mode)
     ├── escape/click-outside ──► return to taskbar
     └── drag + throw ──► dock at rim (physics: momentum, bounce, settle)
```

---

## 1. Summoning Animation

### Trigger
User clicks the orb in taskbar center.

### Sequence (800-1000ms total)

| Phase | Time | Action |
|-------|------|--------|
| Lift-off | 0-200ms | Orb scales to 1.2x, golden pulse emanates |
| Ascent | 200-700ms | Orb rises on bezier curve to screen center, tether stretches |
| Arrival | 700-900ms | Orb settles with subtle bounce, tether fades (200ms) |
| Reveal | 900-1000ms | Cardinal options fade in at N/E/S/W |

### Visual Elements

- **Tether**: Golden gradient (`#d4a84b` → transparent), 2-3px wide, soft glow, connects orb to taskbar origin
- **Orb size**: 38px (taskbar) → 80px (summoned)
- **Backdrop**: Overlay dims to 0.3 opacity to focus attention

### Animation Tech
- CSS transforms + `framer-motion` springs for orb movement
- SVG or canvas for tether beam (gradient line with glow filter)

---

## 2. Cardinal Command Palette

### Layout
4 options positioned 120px from orb center at cardinal points.

```
            [N: Console]
                 │
   [W: Vault] ── ◉ ── [E: Lens]
                 │
            [S: Avatar]
```

### Default Docket

| Position | Icon | Label | Process/Action |
|----------|------|-------|----------------|
| N | terminal | Console | `cathedral` |
| E | eye | Lens | `graphlens` |
| S | user | Avatar | Camera + Avatar Forcing |
| W | vault | Vault | `vault` |

### Interaction States

- **Idle**: Subtle float animation, muted gold outline (`rgba(212, 168, 75, 0.4)`)
- **Hover**: Brightens, scale 1.1x, label fades in
- **Active**: Triggers action or expands submenu

### 3-Tier Menu System

Apps can register nested menus:

1. **Tier 1 - Cardinal**: 4 fixed anchor points
2. **Tier 2 - Radial**: Options orbit out from selected cardinal (max 8-12)
3. **Tier 3 - Vertical**: List drops down from selected radial item (unlimited)

Only one branch expanded at a time. Selecting another cardinal collapses previous.

### Docket API

```typescript
interface DocketItem {
  id: string;
  position?: 'N' | 'E' | 'S' | 'W';  // only for tier-1
  icon: AppIconName;
  label: string;
  action?: () => void;              // leaf action
  children?: DocketItem[];          // tier-2/3 items
}

interface DocketConfig {
  items: DocketItem[];
  allowUserCustomization?: boolean;
}
```

Apps register via `<SentinelProvider docket={config}>` or `useSentinel().setDocket()`.

---

## 3. Dismiss & Throw-to-Dock

### Dismiss Triggers

| Trigger | Behavior |
|---------|----------|
| Escape key | Orb descends to taskbar (reverse summon) |
| Click outside | Same return-home animation |
| Drag + release | Physics throw to rim |

### Throw Mechanics

1. **Drag start**: Orb follows cursor, tether reappears and stretches elastically
2. **Release**: Calculate velocity from last ~100ms of movement
3. **Flight**: Orb travels with momentum, slight gravity curve
4. **Bounce**: Hits screen edge, dampened bounce (0.6x velocity), 1-2 bounces max
5. **Settle**: Orb shrinks to 32px, docks at final rim position

### Physics Constants

```typescript
const THROW_PHYSICS = {
  friction: 0.98,           // velocity decay per frame
  bounceDamping: 0.6,       // velocity multiplier on edge hit
  gravity: 0.2,             // subtle downward pull
  minVelocity: 0.5,         // below this, snap to rest
  edgePadding: 16,          // px from screen edge when docked
};
```

### Docked State

- Mini orb (32px) hugs screen edge (top, left, right - not bottom/taskbar)
- Subtle idle pulse animation
- Click → re-summon from that position
- Drag → reposition or throw back to taskbar

### Persistence

```typescript
// localStorage key: 'sentinel_dock_position'
type DockedPosition =
  | 'taskbar'
  | { edge: 'top' | 'left' | 'right'; percent: number };  // 0-1 along edge
```

On page load: if docked elsewhere, render mini orb there. Taskbar shows ghost outline.

---

## 4. Avatar Mode (South Cardinal)

### Permission Flow

```
[First time: S selected]
     │
     ▼
[Browser permission prompt]
     │
     ├── granted ──► save to localStorage, proceed
     └── denied ──► friendly message + settings link

[Subsequent: S selected]
     │
     ▼
[Instant activation]
```

### Activation Sequence

1. Cardinal options fade out (200ms)
2. Orb expands to 300-400px diameter (400ms)
3. Camera feed starts, appears in pip (bottom-left, 80px)
4. Avatar Forcing model generates real-time avatar in main orb area

### Avatar Forcing Integration

**Model**: [Avatar Forcing](https://github.com/TaekyungKi/AvatarForcing) - ~500ms latency interactive head avatar

**Input**:
- Webcam video stream
- Optional: microphone audio for reactive expressions

**Output**:
- Real-time head/face motion data
- Rendered as Three.js mesh with morph targets

### Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│  Browser                                                         │
│  ┌─────────────┐    ┌──────────────┐    ┌─────────────────────┐ │
│  │ getUserMedia │───►│ AvatarMode   │◄───│ Three.js Renderer   │ │
│  │ (camera)     │    │ Component    │    │ (avatar mesh)       │ │
│  └─────────────┘    └──────┬───────┘    └─────────────────────┘ │
│                            │ WebSocket                           │
└────────────────────────────┼────────────────────────────────────┘
                             │
                             ▼
┌────────────────────────────────────────────────────────────────┐
│  BFF (Elysia)                                                   │
│  ┌─────────────────┐    ┌────────────────────────────────────┐ │
│  │ /ws/avatar      │───►│ Avatar Service Proxy               │ │
│  │ endpoint        │    │ (queues, auth, rate limiting)      │ │
│  └─────────────────┘    └──────────────┬─────────────────────┘ │
└─────────────────────────────────────────┼──────────────────────┘
                                          │
                                          ▼
┌────────────────────────────────────────────────────────────────┐
│  Avatar Service (GPU Server)                                    │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ Avatar Forcing Model                                     │   │
│  │ - Receives video frames                                  │   │
│  │ - Generates motion data (500ms latency)                  │   │
│  │ - Streams back mesh/morph updates                        │   │
│  └─────────────────────────────────────────────────────────┘   │
└────────────────────────────────────────────────────────────────┘
```

### Avatar UI Elements

- **Close (X)**: Top-right, returns to cardinal menu
- **Camera pip toggle**: Show/hide self-view
- **Future**: Expression controls, avatar style picker, record/share

---

## 5. Component Architecture

### File Structure

```
apps/backbay/client/web/src/
├── components/
│   └── sentinel/
│       ├── index.ts                 # exports
│       ├── SentinelOverlay.tsx      # full-screen overlay container
│       ├── SentinelOrb.tsx          # 3D orb (wraps GlyphObject)
│       ├── SentinelTether.tsx       # golden light beam
│       ├── CardinalMenu.tsx         # N/E/S/W container
│       ├── CardinalItem.tsx         # single cardinal option
│       ├── RadialSubmenu.tsx        # tier-2 expansion
│       ├── VerticalSubmenu.tsx      # tier-3 list
│       ├── AvatarMode.tsx           # camera + avatar view
│       └── useThrowPhysics.ts       # drag/throw physics hook
├── state/
│   └── sentinelStore.ts             # zustand store
```

### State Store

```typescript
// sentinelStore.ts
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type Phase = 'docked' | 'summoning' | 'open' | 'dismissing' | 'throwing' | 'avatar';
type Edge = 'top' | 'left' | 'right';
type DockedPosition = 'taskbar' | { edge: Edge; percent: number };

interface SentinelState {
  // State
  phase: Phase;
  dockedPosition: DockedPosition;
  orbPosition: { x: number; y: number };  // current animated position
  expandedCardinal: 'N' | 'E' | 'S' | 'W' | null;
  expandedRadial: string | null;          // item id
  docket: DocketItem[];
  cameraPermission: 'prompt' | 'granted' | 'denied';

  // Actions
  summon: () => void;
  dismiss: () => void;
  throwTo: (velocity: { x: number; y: number }) => void;
  dockAt: (position: DockedPosition) => void;
  expandCardinal: (direction: 'N' | 'E' | 'S' | 'W' | null) => void;
  expandRadial: (itemId: string | null) => void;
  setDocket: (items: DocketItem[]) => void;
  enterAvatarMode: () => void;
  exitAvatarMode: () => void;
  setCameraPermission: (status: 'prompt' | 'granted' | 'denied') => void;
}

export const useSentinelStore = create<SentinelState>()(
  persist(
    (set, get) => ({
      // ... implementation
    }),
    {
      name: 'sentinel-storage',
      partialize: (state) => ({
        dockedPosition: state.dockedPosition,
        cameraPermission: state.cameraPermission,
      }),
    }
  )
);
```

### bb-ui Exports

```typescript
// packages/bb-ui/src/sentinel/index.ts
export { SentinelProvider } from './SentinelProvider';
export { Sentinel } from './Sentinel';
export { useSentinel } from './useSentinel';
export type { DocketItem, DocketConfig } from './types';
```

---

## 6. Implementation Phases

### Phase 1: Core Summoning (Foundation)
**Files**: `SentinelOverlay.tsx`, `SentinelOrb.tsx`, `SentinelTether.tsx`, `sentinelStore.ts`

- [ ] Create SentinelOverlay with backdrop dimming
- [ ] Implement summon animation (orb rises from taskbar to center)
- [ ] Implement tether beam (SVG gradient line with glow)
- [ ] Add dismiss via escape key and click-outside
- [ ] Basic state store (phase, orbPosition)
- [ ] Wire up orb click in taskbar to trigger summon

### Phase 2: Cardinal Menu
**Files**: `CardinalMenu.tsx`, `CardinalItem.tsx`

- [ ] Position 4 items at N/E/S/W
- [ ] Hover states (brighten, scale, label)
- [ ] Click handlers for default docket
- [ ] Wire Console → cathedral, Lens → graphlens, Vault → vault
- [ ] Avatar as placeholder (just logs for now)

### Phase 3: Throw Physics
**Files**: `useThrowPhysics.ts`, updates to `SentinelOrb.tsx`

- [ ] Drag detection (pointer events)
- [ ] Velocity calculation from movement history
- [ ] Physics simulation loop (requestAnimationFrame)
- [ ] Edge collision and bounce
- [ ] Settle detection and dock at rim
- [ ] Mini-orb docked state
- [ ] localStorage persistence of dock position
- [ ] Re-summon from docked position

### Phase 4: Nested Menus
**Files**: `RadialSubmenu.tsx`, `VerticalSubmenu.tsx`

- [ ] Radial expansion animation from cardinal
- [ ] Vertical list dropdown from radial
- [ ] Collapse logic (one branch at a time)
- [ ] Configurable docket API
- [ ] Move to bb-ui package with provider pattern

### Phase 5: Avatar Integration
**Files**: `AvatarMode.tsx`, BFF routes, Avatar service scaffold

- [ ] Camera permission flow (first-time prompt, persist status)
- [ ] Orb expansion animation for avatar mode
- [ ] getUserMedia integration for webcam
- [ ] Camera pip (small self-view)
- [ ] BFF WebSocket endpoint `/ws/avatar`
- [ ] Avatar service scaffold (can start with mock responses)
- [ ] Three.js avatar mesh renderer (placeholder head)
- [ ] Wire up real Avatar Forcing model (separate deployment)

---

## 7. Technical Notes

### Animation Library
Use `framer-motion` for orchestrated animations:
- Spring physics for orb movement
- `AnimatePresence` for enter/exit transitions
- `useAnimation` for sequence control

### Tether Rendering
SVG approach:
```tsx
<svg className="sentinel-tether">
  <defs>
    <linearGradient id="tether-gradient">
      <stop offset="0%" stopColor="#d4a84b" stopOpacity="0.8" />
      <stop offset="100%" stopColor="#d4a84b" stopOpacity="0" />
    </linearGradient>
    <filter id="tether-glow">
      <feGaussianBlur stdDeviation="2" result="blur" />
      <feMerge>
        <feMergeNode in="blur" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
  <line
    x1={taskbarOrigin.x} y1={taskbarOrigin.y}
    x2={orbPosition.x} y2={orbPosition.y}
    stroke="url(#tether-gradient)"
    strokeWidth="3"
    filter="url(#tether-glow)"
  />
</svg>
```

### Avatar Streaming Protocol
WebSocket messages:
```typescript
// Client → Server
{ type: 'frame', data: base64EncodedFrame, timestamp: number }

// Server → Client
{ type: 'motion', blendshapes: Record<string, number>, headPose: [rx, ry, rz], timestamp: number }
{ type: 'error', message: string }
{ type: 'ready' }
```

---

## 8. Open Questions

1. **Avatar model hosting**: Self-hosted GPU server vs. third-party API?
2. **Avatar customization**: Should users be able to choose avatar style (realistic, stylized, anime)?
3. **Audio input**: Enable mic for more reactive expressions, or video-only?
4. **Multi-user**: Future support for seeing others' avatars in shared spaces?

---

## Appendix: References

- [Avatar Forcing Paper](https://arxiv.org/abs/2601.00664)
- [Avatar Forcing GitHub](https://github.com/TaekyungKi/AvatarForcing)
- [Project Page](https://taekyungki.github.io/AvatarForcing/)

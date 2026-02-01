# Resizable Context Drawer Design

## Overview

Make the inner submenu sidebar (ContextDrawer) resizable and collapsible, with responsive behavior for user interactions.

## Requirements

- **Collapsed state**: Icon rail with truncated text preview, tooltips on hover
- **Resize interaction**: Double-click to toggle between collapsed/expanded, drag to resize freely
- **Width constraints**: 80px min, 360px max, 280px default expanded
- **Persistence**: Per-mode localStorage (Dashboard, Workshop, Library, Syndicate each remember their own width)

## Component Structure

```
ResizableDrawer (new)
├── ContextDrawer (existing, adapted)
│   ├── Collapsed view (width ≤ 120px)
│   │   └── Icons + truncated text, tooltips on hover
│   └── Expanded view (width > 120px)
│       └── Current full layout
└── ResizeHandle (new)
    └── Vertical edge on right side, drag to resize
```

### Key Behaviors

- `ResizableDrawer` manages width state, persistence, and resize logic
- `ContextDrawer` receives a `collapsed` boolean prop and adapts its rendering
- Collapse threshold at `120px` - below this, switch to compact view
- Double-click on resize handle toggles between 80px and 280px (or last expanded width)

## Collapsed View Layout (80-120px)

```
┌─────────────────┐
│ ⬡  Nexus       │  ← Mode icon + truncated name (tooltip: full name + description)
├─────────────────┤
│ ◇  Default ▾   │  ← Cockpit icon + truncated name (tooltip: full cockpit name)
├─────────────────┤
│ 🔍             │  ← Search icon only (click expands drawer + focuses search)
│ ＋ New...      │  ← Icon + "New..." truncated (tooltip: "New Kernel")
├─────────────────┤
│ RECENT         │  ← Section label (or just "•••" if very narrow)
│ ◆ Runni...  🟢 │  ← Icon + truncated title + status dot
│ ○ Kerne...     │  ← Each session row compressed
└─────────────────┘
```

### Interaction Details

- Hovering any row shows a tooltip with full text
- Clicking a session row selects it (no expansion needed)
- Clicking search or "New" expands the drawer first, then activates the control
- Truncation uses CSS `text-overflow: ellipsis`

## Resize Handle & Interactions

### Handle Styling

- Invisible by default (clean look)
- 8px wide hit area on the right edge of the drawer
- On hover: shows a subtle 2px vertical line with slight glow
- While dragging: line becomes more prominent, cursor changes to `col-resize`

### Interaction Logic

**Drag:**
- Clamp width between 80px and 360px
- Update width in real-time as user drags
- On drag end: save to localStorage with mode key

**Double-click:**
- If width > 120px (expanded): collapse to 80px
- If width ≤ 120px (collapsed): expand to last expanded width (or 280px default)
- Save both states to localStorage

### localStorage Keys

```
drawer-width-dashboard: number
drawer-width-workshop: number
drawer-width-library: number
drawer-width-syndicate: number
drawer-expanded-width: number (shared "last expanded" fallback)
```

### Animation

- Double-click toggle animates with `150ms ease-out` transition
- Dragging has no transition (immediate response)

## Implementation

### New Files

- `src/shell/components/ResizableDrawer.tsx` - Wrapper component with resize logic
- `src/hooks/useResizableDrawer.ts` - Hook for width state, persistence, drag handling

### Modified Files

- `src/shell/modes/ContextDrawer.tsx` - Add `collapsed` prop, conditional compact rendering
- `src/styles/shell.css` - Add resize handle styles, collapsed drawer styles, transitions
- `src/shell/ShellLayout.tsx` - Wrap `ContextDrawer` with `ResizableDrawer`, pass current mode

### CSS Variable Changes

```css
--shell-drawer-width: 280px;                  /* becomes dynamic */
--shell-drawer-min-width: 80px;               /* new */
--shell-drawer-max-width: 360px;              /* new */
--shell-drawer-collapse-threshold: 120px;     /* new */
```

### No Changes Needed

- `ModeRail.tsx` (left nav stays fixed at 64px)
- `CockpitSwitcher.tsx` (just receives collapsed prop, adapts internally)
- Session items (just get truncated via CSS)

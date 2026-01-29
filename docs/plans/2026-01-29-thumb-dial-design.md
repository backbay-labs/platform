# Thumb Dial Design Spec

**Date:** 2026-01-29
**Status:** Ready for implementation
**Component:** Arc Dial → Thumb Dial refactor

## Overview

Replace the floating arc dial above the taskbar with a compact brass thumb dial that emerges from a notch in the taskbar itself. The dial sits directly above the AngelSentinel orb, creating a unified control cluster.

**Metaphor:** Radio tuner dial - small, tactile, rotary feel.

## Form Factor & Position

| Property | Value |
|----------|-------|
| Arc width | 48px |
| Arc height (visible) | 20px |
| Arc radius | 28px |
| Arc span | 90° (-45° to +45°) |

**Position:**
- Centered horizontally above the AngelSentinel orb
- Bottom edge flush with taskbar top edge
- Notch bites into taskbar by 4-6px (inset effect)
- ~2px gap between dial and orb below

**Behavior:**
- Fixed size, does not scale
- Hides with taskbar in fullscreen mode
- Always visible when taskbar is visible (no fade states)

## Visual Styling

### The Notch

Semi-circular cutout in taskbar's top edge:
- Inner shadow: `inset 0 2px 4px rgba(0,0,0,0.4)`
- Taskbar chrome visible around arc ("carved out" feel)

### Brass Bezel

Ring tracing outer edge of notch:
- Width: 1.5px
- Color: `rgba(212, 168, 75, 0.6)`
- Gradient: lighter top, darker bottom (lit from above)
- Hover: brightens to `rgba(212, 168, 75, 0.85)`

### Arc Track

- Stroke: 1.5px
- Color: `rgba(212, 168, 75, 0.25)`
- The "rail" the pendulum travels along

### Tick Marks

Radial lines at each section position:
- Length: 4px (extending inward from arc)
- Inactive: `rgba(212, 168, 75, 0.35)`
- Active: `rgba(212, 168, 75, 0.9)` with subtle glow
- No text labels on dial

### Section Label (Digital Readout)

Appears 4px above dial on hover/drag:
- Font: JetBrains Mono, 8px, uppercase
- Letter spacing: 0.08em
- Color: `rgba(212, 168, 75, 0.9)`
- Text shadow: `0 0 6px rgba(212, 168, 75, 0.4)`
- Fade in: 150ms, fade out: 200ms

## The Pendulum Bob Marker

### Shape

Teardrop/plumb bob silhouette:
- Size: 10px tall × 7px wide
- Pointed end faces outward (toward arc edge)
- Rounded body faces inward (toward center)
- SVG path for crisp rendering

### Materials

**Brass body:**
- Linear gradient: `#c9a227` (highlight) → `#8b7320` (shadow)
- Stroke: 0.5px `rgba(0,0,0,0.3)`
- Gradient angle rotates with position (consistent lighting)

**Ember inset:**
- Circle: 3px radius, centered in bob body
- Color: `rgba(220, 90, 70, 1)` (crimson)
- Radial gradient: bright center → darker edge
- Glow pulse: 2s interval (0.5s when dragging)

### Position & Animation

- Sits on arc track, centered on point
- Rotates to always point outward along radius
- Spring: `stiffness: 500, damping: 25`

## Interaction

### Hover
- Bezel brightens
- Section label fades in
- Cursor: `grab`
- Dial scales: 1.02

### Drag
- Pointer capture for smooth tracking
- Bob follows cursor angle, clamped to arc span
- Preview section updates in real-time
- Opens folio if not already open
- Cursor: `grabbing`
- Bob scales: 1.1x
- Ember glow intensifies

### Release & Snap
- Bob snaps to nearest tick
- **Pendulum settle:** overshoots ~3°, swings back, settles
- Spring: `stiffness: 400, damping: 18`
- **Ember flare:** scale 1.3x, glow 2x, decays 200ms
- Section committed, folio updates

### Click on Tick
- Jumps bob to clicked tick
- Same snap animation and ember flare
- Opens folio if not already open

### Keyboard (Accessibility)
- Left/Right arrows move between sections when focused
- Same snap animation

### Reduced Motion
- Skip overshoot, use simple ease
- Static ember glow (no pulse)
- Respects `prefers-reduced-motion: reduce`

## Implementation

### Files to Modify

**`apps/backbay/client/web/src/components/shell/AngelSentinel.tsx`**
- Refactor `IntegratedArcDial` → `ThumbDial`
- Update constants: radius 64→28, span 124°→90°
- Replace circle marker with pendulum bob SVG
- Adjust positioning for flush integration

**`apps/backbay/client/web/src/components/shell/Taskbar.tsx`**
- Add notch cutout via `::before` pseudo-element or `TaskbarNotch` component
- Use `clip-path` or layered elements for carved effect

### Files to Delete

**`apps/backbay/client/web/src/components/shell/Folio/ArcDial.tsx`**
- Legacy implementation, unused
- Remove to reduce dead code

### Component Structure

```tsx
<CenterSection>
  <TaskbarNotch />        {/* brass-bezeled cutout */}
  <ThumbDial />           {/* refactored from IntegratedArcDial */}
  <AngelSentinel />       {/* existing orb */}
</CenterSection>
```

### Dependencies

No new dependencies. Continues using:
- `motion/react` - springs and animation
- `styled-components` - styling
- `useFolio` - section state context

## Unchanged

- Section data model (`SECTION_ORDER`, `SECTION_LABELS`)
- Folio context and state management
- Folio panels (Briefing, Ledger, etc.)

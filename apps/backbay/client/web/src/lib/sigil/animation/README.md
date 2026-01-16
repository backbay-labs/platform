# Sigil Animation System

Reusable system for rendering animated sigil icons with temporal frame sequences.

**Aesthetic:** Occult-tech hybrid — alchemical circles meet machine diagrams. Slightly unhinged gen-z energy. *Sus.*

## Quick Start

```tsx
import { SigilAnimator } from '@/lib/sigil/animation';

// Basic usage
<SigilAnimator sigil="cod3x" />

// With mode and profile
<SigilAnimator
  sigil="cod3x"
  mode="speculate"
  profile="compute"
  size="lg"
/>

// Smooth mode (single animated SVG)
<SigilAnimator sigil="cod3x" smooth />
```

## Components

### `<SigilAnimator />`

Main component for rendering animated sigil icons.

| Prop | Type | Default | Description |
|------|------|---------|-------------|
| `sigil` | `'cod3x' \| 'baia' \| 'musicae'` | required | Which sigil to render |
| `mode` | `SigilMode` | `'idle'` | Animation mode |
| `profile` | `StyleProfileName` | `'clockwork'` | Style profile |
| `size` | `number \| 'sm' \| 'md' \| 'lg' \| 'xl'` | `'md'` | Size in px or preset |
| `smooth` | `boolean` | `false` | Use single animated SVG |
| `paused` | `boolean` | `false` | Pause animation |
| `speed` | `number` | `1.0` | Speed multiplier |
| `color` | `string` | `'currentColor'` | Stroke color |
| `glowColor` | `string` | derived | Glow effect color |
| `reducedMotion` | `'auto' \| 'force' \| 'ignore'` | `'auto'` | Motion preference handling |

## Modes

| Mode | Visual | Vibe |
|------|--------|------|
| `idle` | Slow pulse, stable sparks | *"everything is fine"* |
| `routing` | Outward dash flow, sequential pulses | Signal pathfinding |
| `dispatch` | Burst from center, radial scatter | Task deployment |
| `speculate` | Triple-phase pulse, 3 scan arcs | Parallel branching |
| `voting` | Converge inward, gates brighten | Consensus forming |
| `gating` | Gate bar sequence, cardinal pauses | Quality checkpoint |
| `error` | Jitter, broken dashes, erratic sparks | *"caught in 4k"* |

## Style Profiles

| Profile | Duration | Feel |
|---------|----------|------|
| `clockwork` | 1.6s | Unnervingly precise. Metronomic. Watching. |
| `ritual` | 2.8s | Slow like it knows something. Ancient. |
| `compute` | 0.8s | Fast. Too fast. Working on *something*. |
| `stealth` | 3.2s | Barely there. Plausible deniability. |

## State Machine

```tsx
import { useSigilStateMachine, mapCod3xStatusToMode } from '@/lib/sigil/animation';

const { mode, transition, canTransitionTo } = useSigilStateMachine('idle');

// Valid transitions follow cod3x lifecycle
transition('routing');  // ✓ valid
transition('error');    // ✓ any → error always valid

// Map kernel status to sigil mode
const sigilMode = mapCod3xStatusToMode(kernelStatus);
```

### Transition Types

- **crossfade**: Opacity lerp between frame packs
- **cut**: Instant swap at frame boundary
- **glitch**: 3-frame stutter with jitter displacement

## Imperative Control

```tsx
const ref = useRef<SigilAnimatorHandle>(null);
const { play, pause, setMode, setProfile, setSpeed } = useSigilController(ref);

<SigilAnimator ref={ref} sigil="cod3x" />
<button onClick={() => setMode('error')}>Break it</button>
```

## Rendering Modes

### Frame Player (default)

8 SVGs stacked with opacity-only transitions. Lightweight, uses existing assets.

### Smooth Player (`smooth` prop)

Single SVG with CSS animations:
- `dashFlow` - stroke-dashoffset animation
- `scanRotate` - 360° rotation for scan arcs
- `glowPulse` - opacity breathing
- `sparkTwinkle` - spark patterns
- `gatePulse` - gate bar sequence
- `jitter` - error mode displacement

## Accessibility

- Respects `prefers-reduced-motion` media query
- Provides `aria-label` for screen readers
- Uses `<title>` elements in SVGs
- Non-active frames marked `aria-hidden`

## Performance

- `contain: layout paint` prevents layout thrashing
- `will-change: opacity` hints GPU compositing
- Frame packs cached after first load
- No DOM recreation during animation

## File Structure

```
animation/
├── index.ts              # Public exports
├── types.ts              # TypeScript interfaces
├── profiles.ts           # Style profile definitions
├── SigilAnimator.tsx     # Main component
├── FramePlayer.tsx       # CSS-stacked frame renderer
├── SmoothPlayer.tsx      # Single animated SVG renderer
├── useFrameCycler.ts     # Frame cycling hook
├── useTransition.ts      # Transition animation hook
├── stateMachine.ts       # Mode validation & state
├── transitions.ts        # Transition configs
└── framePackRegistry.ts  # SVG loading & caching
```

## Regenerating Frames

```bash
bun apps/backbay/client/web/scripts/generateSigilFrames.ts
```

Generates 56 SVGs (7 modes × 8 frames) in `public/sigils/cod3x/`.

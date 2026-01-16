# Sigil Animation System Design

> **Status:** Draft
> **Date:** 2026-01-16
> **Author:** Claude + Connor

## Overview

A reusable system that renders sigil icons as temporally-connected frame sequences. Sigils feel alive while remaining brand-stable (recognizable in any frame) and deterministic (same inputs → same output).

**Aesthetic:** Occult-tech hybrid — alchemical circles meet machine diagrams. Slightly unhinged gen-z energy. *Sus.*

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│  SigilAnimator                                          │
│  React component, handles rendering + playback          │
├─────────────────────────────────────────────────────────┤
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────┐ │
│  │ FramePlayer │  │ SmoothPlayer│  │ StaticFallback  │ │
│  │ CSS-stacked │  │ Single SVG  │  │ reduced-motion  │ │
│  └─────────────┘  └─────────────┘  └─────────────────┘ │
├─────────────────────────────────────────────────────────┤
│  SigilStateMachine                                      │
│  Mode transitions, telemetry hooks                      │
├─────────────────────────────────────────────────────────┤
│  FramePackRegistry                                      │
│  Loads/caches frame packs per mode                      │
├─────────────────────────────────────────────────────────┤
│  StyleProfile                                           │
│  clockwork | ritual | compute | stealth                 │
└─────────────────────────────────────────────────────────┘
```

**Two rendering modes:**
- **FramePlayer** (default): 8 SVGs stacked, opacity-only animation. Uses existing assets.
- **SmoothPlayer** (optional): Single parametric SVG with CSS/SMIL animations for fluid dash/rotation/glow.

**File location:** `apps/backbay/client/web/src/lib/sigil/animation/`

---

## Frame Packs & Mode System

### 7 Mode Variations

Each mode gets 8 frames (56 total SVGs for cod3x):

| Mode | Frames | Visual Character |
|------|--------|------------------|
| `idle` | `idle-1.svg` … `idle-8.svg` | Dormant machine. Slow breath. Outer ring faint pulse. Sparks dim. |
| `routing` | `routing-1.svg` … `routing-8.svg` | Signal pathfinding. Dashes flow outward. Scan arc sweeps. Sequential node pulses. |
| `dispatch` | `dispatch-1.svg` … `dispatch-8.svg` | Task deployment. Center brightens, rings expand outward, sparks scatter radially. |
| `speculate` | `speculate-1.svg` … `speculate-8.svg` | Parallel branching. Triple-phase pulse. Overlapping scan arcs at 120°. Nodes flicker in groups. |
| `voting` | `voting-1.svg` … `voting-8.svg` | Convergence. Outer elements flow inward. Scan arcs converge. Gate bars pulse in sequence. |
| `gating` | `gating-1.svg` … `gating-8.svg` | Quality checkpoint. Gate bar emphasis (top→mid→bottom). Sharp staccato. Scan pauses at cardinals. |
| `error` | `error-1.svg` … `error-8.svg` | System fault. Asymmetric jitter. Red-shifted glow. Broken dash gaps. Erratic spark flicker. |

### Frame Pack Structure

```typescript
interface FramePack {
  mode: SigilMode;
  frames: string[];        // 8 SVG strings
  defaultDuration: number; // ms for full cycle
  defaultEasing: string;   // CSS easing
}

type SigilMode = 'idle' | 'routing' | 'dispatch' | 'speculate' | 'voting' | 'gating' | 'error';
```

### Asset Organization

```
public/sigils/
  cod3x/
    idle/      (idle-1.svg … idle-8.svg)
    routing/
    dispatch/
    speculate/
    voting/
    gating/
    error/
  baia/
    idle/
    ...
  musicae/
    idle/
    ...
```

---

## Style Profiles

4 profiles that modify *how* any mode animates. Mode = what state, Profile = what energy.

```typescript
interface StyleProfile {
  name: 'clockwork' | 'ritual' | 'compute' | 'stealth';
  duration: number;       // base cycle duration in ms
  easing: string;         // CSS easing function
  glowIntensity: number;  // 0.0 - 1.0
  sparkDensity: number;   // 0.0 - 1.0
  jitterAmount: number;   // px, max displacement
  scanSpeed: number;      // multiplier for scan arc rotation
}
```

| Profile | Duration | Easing | Glow | Sparks | Jitter | Scan | Vibe |
|---------|----------|--------|------|--------|--------|------|------|
| **clockwork** | 1600ms | `linear` | 0.6 | 0.4 | 0 | 1.0× | *"everything is fine"* — Unnervingly precise. Metronomic. Watching you. |
| **ritual** | 2800ms | `ease-in-out` | 0.9 | 0.3 | 1px | 0.5× | *"we've been here before"* — Slow like it knows something. Ancient. Breathing. |
| **compute** | 800ms | `ease-out` | 0.5 | 0.9 | 2px | 2.0× | *"processing your request"* — Fast. Too fast. Working on *something*. |
| **stealth** | 3200ms | `ease-in` | 0.2 | 0.1 | 0 | 0.3× | *"i was never here"* — Barely there. Plausible deniability. |

### Error Mode Override

Regardless of profile, error mode adds:
- `jitterAmount: 3px` (asymmetric)
- `glowColor: 'var(--sigil-error)'` (red-shift)
- `easing: 'steps(3, jump-none)'` (glitchy)
- Vibe: *"caught in 4k"*

---

## Component API

### SigilAnimator Props

```typescript
interface SigilAnimatorProps {
  // Required
  sigil: 'cod3x' | 'baia' | 'musicae';

  // Animation control
  mode?: SigilMode;              // default: 'idle'
  profile?: StyleProfile;        // default: 'clockwork'
  paused?: boolean;              // default: false
  speed?: number;                // multiplier, default: 1.0

  // Rendering
  size?: number | 'sm' | 'md' | 'lg' | 'xl';  // px or preset
  smooth?: boolean;              // use SmoothPlayer instead of FramePlayer

  // Theming
  color?: string;                // default: 'currentColor'
  glowColor?: string;            // default: derived from color

  // Accessibility
  reducedMotion?: 'auto' | 'force' | 'ignore';  // default: 'auto'
  ariaLabel?: string;

  // Telemetry
  telemetry?: SigilTelemetry;

  // Events
  onModeChange?: (mode: SigilMode) => void;
  onCycleComplete?: () => void;

  className?: string;
}
```

### Size Presets

| Preset | Size | Use case |
|--------|------|----------|
| `sm` | 24px | Taskbar, inline status |
| `md` | 48px | Panel headers, buttons |
| `lg` | 96px | Cards, section headers |
| `xl` | 192px | Hero, loading states, empty states |

### Controller Hook

```typescript
const ref = useRef<SigilAnimatorHandle>(null);
const { play, pause, setMode, setProfile, setSpeed } = useSigilController(ref);

<SigilAnimator ref={ref} sigil="cod3x" />
```

---

## State Machine & Transitions

### State Graph

```
                    ┌──────────────────────────────────┐
                    │                                  │
                    ▼                                  │
    ┌─────────► [idle] ◄────────────────────┐         │
    │              │                        │         │
    │              ▼                        │         │
    │         [routing]                     │         │
    │              │                        │         │
    │              ▼                        │         │
    │         [dispatch] ──────┐            │         │
    │              │           │            │         │
    │              ▼           ▼            │         │
    │        [speculate]   (single)         │         │
    │              │           │            │         │
    │              ▼           │            │         │
    │          [voting] ◄──────┘            │         │
    │              │                        │         │
    │              ▼                        │         │
    │          [gating]                     │         │
    │           │    │                      │         │
    │           ▼    ▼                      │         │
    │      [commit] [error] ────────────────┘         │
    │           │                                     │
    └───────────┴─────────────────────────────────────┘

    Any state can → [error]
    [error] can → [idle] (reset)
```

### Transition Behavior

```typescript
interface TransitionConfig {
  type: 'cut' | 'crossfade' | 'glitch';
  duration: number;  // ms
}

const TRANSITIONS: Record<string, TransitionConfig> = {
  'idle→routing':       { type: 'crossfade', duration: 200 },
  'routing→dispatch':   { type: 'crossfade', duration: 150 },
  'dispatch→speculate': { type: 'cut', duration: 0 },        // instant split
  'speculate→voting':   { type: 'crossfade', duration: 300 }, // convergence feels slower
  'voting→gating':      { type: 'cut', duration: 0 },
  'gating→commit':      { type: 'crossfade', duration: 400 }, // satisfying success
  'gating→error':       { type: 'glitch', duration: 100 },    // caught in 4k
  '*→error':            { type: 'glitch', duration: 100 },
  'error→idle':         { type: 'crossfade', duration: 500 }, // slow recovery
  'commit→idle':        { type: 'crossfade', duration: 600 }, // linger on success
};
```

**Transition types:**
- **Crossfade:** Both frame packs render, opacity lerp over duration
- **Cut:** Instant swap at frame boundary
- **Glitch:** 3-frame stutter with jitter spike, then swap

### Telemetry Interface

```typescript
interface SigilTelemetry {
  activeWorkcells?: number;   // → spark count
  voteProgress?: number;      // 0-1 → scan arc fill
  gateIndex?: number;         // 0-2 → gate bar emphasis
  errorCount?: number;        // → jitter intensity
}

// Usage
<SigilAnimator
  sigil="cod3x"
  mode="speculate"
  telemetry={{ activeWorkcells: 3, voteProgress: 0.6 }}
/>
```

Telemetry modulates animation within current mode without triggering transitions.

---

## Rendering Implementation

### FramePlayer (CSS-stacked, default)

```tsx
function FramePlayer({ frames, activeFrame, transitionMs, easing, size }: FramePlayerProps) {
  return (
    <div className="sigil-frame-player" style={{ width: size, height: size }}>
      {frames.map((svg, i) => (
        <div
          key={i}
          className="sigil-frame"
          style={{
            opacity: i === activeFrame ? 1 : 0,
            transition: `opacity ${transitionMs}ms ${easing}`,
          }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ))}
    </div>
  );
}
```

```css
.sigil-frame-player {
  position: relative;
}
.sigil-frame {
  position: absolute;
  inset: 0;
  will-change: opacity;  /* GPU compositing hint */
}
.sigil-frame svg {
  width: 100%;
  height: 100%;
}
```

### Frame Cycling Logic

```typescript
function useFrameCycler(frameCount: number, profile: StyleProfile, speed: number, paused: boolean) {
  const [activeFrame, setActiveFrame] = useState(0);

  useEffect(() => {
    if (paused) return;
    const frameDuration = (profile.duration / frameCount) / speed;
    const interval = setInterval(() => {
      setActiveFrame((f) => (f + 1) % frameCount);
    }, frameDuration);
    return () => clearInterval(interval);
  }, [paused, profile, speed, frameCount]);

  return activeFrame;
}
```

### SmoothPlayer (Single Animated SVG)

For smooth mode, generate one SVG with CSS animations embedded:

```svg
<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
  <style>
    .scan-arc {
      transform-origin: center;
      animation: scan-rotate var(--scan-duration) linear infinite;
    }
    .ring-dash {
      animation: dash-flow var(--dash-duration) linear infinite;
    }
    .spark {
      animation: spark-pulse var(--spark-duration) ease-in-out infinite;
    }
    @keyframes scan-rotate { to { transform: rotate(360deg); } }
    @keyframes dash-flow { to { stroke-dashoffset: -100; } }
    @keyframes spark-pulse { 50% { opacity: 1; } }
  </style>
  <!-- geometry with animation classes -->
</svg>
```

CSS variables injected via inline style for profile/telemetry reactivity.

### Reduced Motion Fallback

```tsx
function SigilAnimator({ reducedMotion = 'auto', ...props }: SigilAnimatorProps) {
  const prefersReduced = useMediaQuery('(prefers-reduced-motion: reduce)');

  if ((reducedMotion === 'auto' && prefersReduced) || reducedMotion === 'force') {
    return <StaticSigil sigil={props.sigil} frame={0} size={props.size} />;
  }

  // ... render animated version
}
```

---

## File Structure

```
apps/backbay/client/web/src/lib/sigil/animation/
├── index.ts                    # Public exports
├── types.ts                    # SigilMode, StyleProfile, etc.
├── SigilAnimator.tsx           # Main component
├── FramePlayer.tsx             # CSS-stacked frame renderer
├── SmoothPlayer.tsx            # Single animated SVG renderer
├── StaticSigil.tsx             # Reduced motion fallback
├── useFrameCycler.ts           # Frame cycling hook
├── useSigilController.ts       # Imperative control hook
├── stateMachine.ts             # Mode transitions
├── profiles.ts                 # Style profile definitions
├── framePackRegistry.ts        # Frame pack loading/caching
└── transitions.ts              # Transition configs

public/sigils/
├── cod3x/
│   ├── idle/
│   │   ├── idle-1.svg
│   │   ├── ...
│   │   └── idle-8.svg
│   ├── routing/
│   ├── dispatch/
│   ├── speculate/
│   ├── voting/
│   ├── gating/
│   └── error/
├── baia/
└── musicae/
```

---

## Determinism Requirements

### Seeded PRNG

For any randomized elements (spark positions, micro-jitter), use seeded PRNG:

```typescript
// Using mulberry32
function mulberry32(seed: number) {
  return function() {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15, t | 1);
    t ^= t + Math.imul(t ^ t >>> 7, t | 61);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Frame generation uses deterministic seed
function generateFramePack(mode: SigilMode, seed: number): FramePack {
  const rng = mulberry32(seed);
  // All random choices use rng()
}
```

### Reproducibility Guarantee

Same `(sigil, mode, seed)` → identical frame pack across:
- Different sessions
- SSR vs client render
- Different browsers

---

## Accessibility

- **`prefers-reduced-motion`:** Auto-detected, shows static frame 0
- **`aria-label`:** Descriptive label for screen readers
- **High contrast:** Ensure strokes remain legible (min 3:1 contrast ratio)
- **Focus indication:** When used as interactive element, show focus ring

```tsx
<SigilAnimator
  sigil="cod3x"
  mode="idle"
  ariaLabel="Cod3x system status: idle"
/>
```

---

## Testing Strategy

1. **SVG validity:** Parse all generated frames, ensure valid SVG
2. **Determinism:** Same seed produces identical output across runs
3. **Transitions:** All valid state transitions render without errors
4. **Performance:** No layout thrashing, steady 60fps
5. **Accessibility:** Reduced motion respected, aria-labels present
6. **Visual regression:** Snapshot tests for each mode/profile combination

---

## Implementation Phases

### Phase 1: Core Infrastructure
- [ ] Types and interfaces
- [ ] FramePlayer component
- [ ] useFrameCycler hook
- [ ] Style profile definitions
- [ ] Frame pack registry (load existing cod3x-*.svg)

### Phase 2: State Machine
- [ ] Mode transition logic
- [ ] Transition animations (crossfade, cut, glitch)
- [ ] useSigilController hook

### Phase 3: Frame Pack Generation
- [ ] Generate 7 mode variations × 8 frames for cod3x
- [ ] Asset organization in public/sigils/

### Phase 4: SmoothPlayer
- [ ] Parametric SVG generator
- [ ] CSS animation injection
- [ ] Telemetry reactivity

### Phase 5: Polish
- [ ] Reduced motion fallback
- [ ] Accessibility audit
- [ ] Performance optimization
- [ ] Documentation

---

## Open Questions

1. Should `commit` have its own frame pack or share with `idle` + success overlay?
2. Do we need mode-specific audio cues? (out of scope for now)
3. Should telemetry affect frame selection or only animation parameters?

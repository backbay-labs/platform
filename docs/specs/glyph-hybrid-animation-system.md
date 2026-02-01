# Glyph Hybrid Animation System

A comprehensive specification for the Glyph character's animation system, combining pre-authored Blender animations with real-time procedural emotion expression.

## Overview

The Glyph is an orb-like AI agent avatar used throughout the Backbay platform. Its animation system uses a **hybrid approach**:

1. **Baked Animations**: Pre-authored Blender animations for distinct behavioral states (idle, thinking, responding, etc.)
2. **AVO Emotion System**: Real-time procedural modulation of color, intensity, scale, and timing based on three psychological dimensions

This hybrid approach provides:
- **Consistency**: Baked animations ensure professional, art-directed motion
- **Expressiveness**: AVO system enables nuanced emotional gradations
- **Performance**: Pre-baked skeletal animation is GPU-efficient
- **Flexibility**: 17+ emotional states from 7 base animations

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           GlyphObject                                    │
│                                                                          │
│  ┌────────────────────────────────────────────────────────────────────┐ │
│  │                         Input Layer                                 │ │
│  │                                                                     │ │
│  │   LegacyGlyphState ──────┬──────── AnchorState ──────── AVO        │ │
│  │   (idle, thinking...)    │         (17 states)          (direct)   │ │
│  │                          │                                          │ │
│  │                          ▼                                          │ │
│  │              ┌─────────────────────────┐                           │ │
│  │              │    useGlyphEmotion()    │                           │ │
│  │              │    Normalizes all input │                           │ │
│  │              │    to AVO coordinates   │                           │ │
│  │              └───────────┬─────────────┘                           │ │
│  └──────────────────────────┼─────────────────────────────────────────┘ │
│                             │                                            │
│                             ▼                                            │
│  ┌──────────────────────────────────────────────────────────────────────┐
│  │                      Processing Layer                                 │
│  │                                                                       │
│  │  ┌─────────────────────────┐    ┌─────────────────────────────────┐ │
│  │  │   useGlyphController()  │    │      EmotionController          │ │
│  │  │                         │    │                                  │ │
│  │  │  Maps LegacyGlyphState  │    │  • Smooth AVO transitions       │ │
│  │  │  to baked animation     │    │  • Micro-expression noise       │ │
│  │  │  clips via prefix       │    │  • Event handling               │ │
│  │  │  matching:              │    │  • Auto tick (60fps)            │ │
│  │  │                         │    │                                  │ │
│  │  │  "idle" → Glyph_Idle_*  │    │  Outputs: AnimatedAVO           │ │
│  │  │  "thinking" → Glyph_    │    │                                  │ │
│  │  │       Thinking_*        │    └─────────────────────────────────┘ │
│  │  │                         │                   │                     │
│  │  └─────────────────────────┘                   │                     │
│  │              │                                 │                     │
│  │              ▼                                 ▼                     │
│  │     Skeletal Animation              computeVisualState(avo)         │
│  │     (THREE.AnimationMixer)                    │                     │
│  │                                               ▼                     │
│  │                                        VisualState                  │
│  │                                   (16 derived properties)           │
│  └───────────────────────────────────────────────────────────────────┘ │
│                             │                    │                      │
│                             ▼                    ▼                      │
│  ┌──────────────────────────────────────────────────────────────────────┐
│  │                       Render Layer                                    │
│  │                                                                       │
│  │  ┌─────────────────────────┐    ┌─────────────────────────────────┐ │
│  │  │   Mesh Transforms       │    │      Material Properties        │ │
│  │  │                         │    │                                  │ │
│  │  │  • Root rotation        │    │  • color (coreHue)              │ │
│  │  │  • Core scale           │    │  • emissive (coreEmissiveColor) │ │
│  │  │  • Ring positions       │    │  • emissiveIntensity            │ │
│  │  │  • Eye positions        │    │  • opacity (aura)               │ │
│  │  │                         │    │                                  │ │
│  │  │  (from baked animation) │    │  (from VisualState)             │ │
│  │  └─────────────────────────┘    └─────────────────────────────────┘ │
│  │                                                                       │
│  │  ┌─────────────────────────────────────────────────────────────────┐ │
│  │  │                    Procedural Overlay                            │ │
│  │  │                                                                  │ │
│  │  │  useFrame() applies per-frame:                                   │ │
│  │  │  • Breathing (sin wave scaled by breathingRate/Amplitude)       │ │
│  │  │  • Point light intensity (overallIntensity)                     │ │
│  │  │  • Aura sphere scale (auraExpansion)                            │ │
│  │  │  • Group scale (scaleFactor)                                    │ │
│  │  └─────────────────────────────────────────────────────────────────┘ │
│  └──────────────────────────────────────────────────────────────────────┘
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Baked Animations (GLB)

### Source File
- **Blender file**: `fab/library/assets/blender/glyph.blend`
- **Exported GLB**: `fab/library/assets/exports/glyph.glb`
- **Runtime location**: `/models/glyph.glb`

### Quality Gates

Every Glyph change should pass the following gates to keep animation loops seamless and runtime behavior stable:

- `mise run glyph-check` (or run `mise run glyph-validate` + `mise run bb-ui-check`)
- `node scripts/validate-glyph-assets.mjs` (GLB sync + required clips/nodes + loop seam checks)
- `python scripts/validate-glyph-snapshots.py` (deterministic Blender snapshots + perceptual hash compare)
- `bun run --cwd packages/bb-ui test` and `bun run --cwd packages/bb-ui build` (emotion/controller integration)

### Mesh Structure

| Mesh | Description |
|------|-------------|
| `ol_glyph_core` | Main spherical body (8,064 vertices) |
| `ol_glyph_brow` | Eyebrow indicator |
| `ol_glyph_eye_l` | Left eye |
| `ol_glyph_eye_r` | Right eye |
| `Torus.041-044` | Four orbital rings |

### Animation Clips

The GLB contains 28+ animation clips organized by state and target:

| State | Root | Core | Rings | Eyes/Brow | Duration | Loop |
|-------|------|------|-------|-----------|----------|------|
| **Idle** | `Glyph_Idle_Root` | `Glyph_Idle_Core` | `Glyph_Idle_Ring_01-04` | — | 5s | ✓ |
| **Listening** | `Glyph_Listening_Root` | `Glyph_Listening_Core` | `Glyph_Listening_Ring_01-04` | — | 5s | ✓ |
| **Thinking** | `Glyph_Thinking_Root` | `Glyph_Thinking_Core` | `Glyph_Thinking_Ring_01-04` | — | 5s | ✓ |
| **Responding** | `Glyph_Responding_Root` | `Glyph_Responding_Core` | `Glyph_Responding_Ring_01-04` | — | 1s | ✗ |
| **Success** | `Glyph_Success_Root` | `Glyph_Success_Core` | `Glyph_Success_Ring_01-04` | — | 2s | ✗ |
| **Error** | `Glyph_Error_Root` | `Glyph_Error_Core` | `Glyph_Error_Ring_01-04` | `Glyph_Error_Brow` | 1s | ✗ |
| **Sleep** | `Glyph_Sleep_Root` | `Glyph_Sleep_Core` | `Glyph_Sleep_Ring_01-04` | `Glyph_Sleep_eye_l/r` | 5s | ✓ |

### Animation Selection Logic

```typescript
// useGlyphController.ts
const LOOP_STATES = ['idle', 'listening', 'thinking', 'sleep'];

function getPrefixForState(state: GlyphState): string {
  const capitalized = state.charAt(0).toUpperCase() + state.slice(1);
  return `Glyph_${capitalized}_`;
}

// All clips matching prefix are played simultaneously
// e.g., "idle" plays Glyph_Idle_Root, Glyph_Idle_Core, Glyph_Idle_Ring_01, etc.
```

### Animation Characteristics

| State | Motion Quality | Ring Behavior | Intensity |
|-------|---------------|---------------|-----------|
| Idle | Slow, gentle breathing | Slow orbit | Low |
| Listening | Attentive, leaning in | Contracted, focused | Medium |
| Thinking | Active rotation | Fast spinning | High |
| Responding | Pulsing outward | Expanding waves | Medium-High |
| Success | Celebratory bounce | Joyful expansion | High |
| Error | Shake, vibration | Erratic, alarmed | High |
| Sleep | Minimal, dormant | Nearly still | Very Low |

---

## AVO Emotion System

### The Three Dimensions

Based on Russell's Circumplex Model of Affect:

#### Arousal (A) — Energy Level
**Range:** 0.0 (dormant) → 1.0 (intense)

| Value | State | Example Anchors |
|-------|-------|-----------------|
| 0.0-0.2 | Dormant/Calm | dormant, idle |
| 0.3-0.5 | Alert/Attentive | attentive, listening, recovering |
| 0.6-0.7 | Engaged/Focused | thinking, focused, responding |
| 0.8-1.0 | Energized/Intense | enthusiastic, alarmed, error |

**Visual Effects:**
- Animation speed multiplier
- Breathing rate (0.3 → 2.0 Hz)
- Particle count (20 → 100)
- Glow pulse frequency

#### Valence (V) — Sentiment/Confidence
**Range:** 0.0 (distressed) → 1.0 (elated)

| Value | State | Example Anchors |
|-------|-------|-----------------|
| 0.0-0.2 | Distressed/Error | error, alarmed |
| 0.3-0.4 | Concerned/Uncertain | concerned, struggling, uncertain |
| 0.5-0.6 | Neutral/Processing | thinking, contemplating, recovering |
| 0.7-0.8 | Confident/Positive | listening, responding, explaining |
| 0.9-1.0 | Elated/Proud | satisfied, proud, enthusiastic |

**Visual Effects:**
- Color temperature (blue 220° → gold 35°)
- Motion smoothness (jittery → fluid)
- Scale factor (0.92x → 1.08x)
- Emissive intensity (0.2 → 0.9)

#### Openness (O) — Input/Output Direction
**Range:** 0.0 (receptive) → 1.0 (expressive)

| Value | State | Example Anchors |
|-------|-------|-----------------|
| 0.0-0.2 | Absorbing/Listening | listening, curious |
| 0.3-0.4 | Processing/Internal | idle, thinking, error |
| 0.5-0.6 | Balanced | focused, satisfied, recovering |
| 0.7-0.8 | Expressing/Outputting | responding, enthusiastic |
| 0.9-1.0 | Projecting/Broadcasting | explaining |

**Visual Effects:**
- Particle flow direction (inward → outward)
- Breathing phase bias (inhale → exhale)
- Aura expansion (0.95x → 1.1x)
- Ring tilt angle (-15° → +15°)

### Anchor State Coordinates

```typescript
const ANCHOR_STATES: Record<AnchorState, AVO> = {
  // Rest states
  dormant:       { arousal: 0.05, valence: 0.55, openness: 0.30 },
  idle:          { arousal: 0.25, valence: 0.60, openness: 0.35 },

  // Receptive states
  attentive:     { arousal: 0.40, valence: 0.70, openness: 0.20 },
  curious:       { arousal: 0.50, valence: 0.75, openness: 0.10 },
  listening:     { arousal: 0.45, valence: 0.70, openness: 0.05 },

  // Processing states
  thinking:      { arousal: 0.60, valence: 0.60, openness: 0.40 },
  contemplating: { arousal: 0.55, valence: 0.65, openness: 0.45 },
  focused:       { arousal: 0.70, valence: 0.70, openness: 0.50 },

  // Expressive states
  responding:    { arousal: 0.60, valence: 0.75, openness: 0.80 },
  explaining:    { arousal: 0.55, valence: 0.80, openness: 0.85 },
  enthusiastic:  { arousal: 0.80, valence: 0.90, openness: 0.75 },

  // Completion states
  satisfied:     { arousal: 0.30, valence: 0.90, openness: 0.50 },
  proud:         { arousal: 0.45, valence: 0.95, openness: 0.60 },

  // Negative states
  uncertain:     { arousal: 0.45, valence: 0.40, openness: 0.35 },
  concerned:     { arousal: 0.55, valence: 0.30, openness: 0.30 },
  struggling:    { arousal: 0.70, valence: 0.35, openness: 0.45 },
  alarmed:       { arousal: 0.80, valence: 0.20, openness: 0.40 },
  error:         { arousal: 0.75, valence: 0.10, openness: 0.35 },

  // Recovery states
  recovering:    { arousal: 0.40, valence: 0.45, openness: 0.40 },
  relieved:      { arousal: 0.35, valence: 0.75, openness: 0.45 },
};
```

### Legacy State Mapping

```typescript
const LEGACY_STATE_MAP: Record<LegacyGlyphState, AnchorState> = {
  idle: 'idle',
  listening: 'listening',
  thinking: 'thinking',
  responding: 'responding',
  success: 'satisfied',
  error: 'error',
  sleep: 'dormant',
};
```

---

## Visual Mapping Functions

### Arousal → Temporal Properties

```typescript
function mapArousal(a: number) {
  return {
    breathingRate: 0.3 + Math.pow(a, 1.5) * 1.7,        // 0.3 - 2.0 Hz
    breathingAmplitude: 0.01 + a * 0.05,                // 1% - 6%
    ringRotationSpeed: 0.1 + Math.pow(a, 1.3) * 1.9,    // 0.1 - 2.0 rad/s
    particleVelocity: 0.02 + a * 0.18,                  // 0.02 - 0.20
    particleCount: Math.floor(20 + a * 80),             // 20 - 100
    glowPulseRate: 0.2 + Math.pow(a, 1.4) * 1.3,        // 0.2 - 1.5 Hz
  };
}
```

### Valence → Qualitative Properties

```typescript
function mapValence(v: number) {
  // Sigmoid for sharper color transition in middle range
  const colorT = 1 / (1 + Math.exp(-8 * (v - 0.4)));

  return {
    coreHue: lerp(220, 35, colorT),                     // Blue(220) → Gold(35)
    coreSaturation: 0.4 + v * 0.45,                     // 40% - 85%
    motionNoise: 0.15 * Math.pow(1 - v, 2),             // High noise when low
    scaleFactor: 0.92 + v * 0.16,                       // 0.92x - 1.08x
    emissiveIntensity: 0.2 + Math.pow(v, 1.5) * 0.7,    // 0.2 - 0.9
  };
}
```

### Openness → Spatial Properties

```typescript
function mapOpenness(o: number) {
  return {
    particleFlowDirection: lerp(-1, 1, o),              // -1 (in) to +1 (out)
    particleSpreadAngle: lerp(30, 120, o),              // 30° - 120°
    breathingPhaseBias: lerp(-0.3, 0.3, o),             // Inhale vs exhale bias
    ringTilt: lerp(-15, 15, o),                         // -15° to +15°
    auraExpansion: lerp(0.95, 1.1, o),                  // 0.95x - 1.1x
  };
}
```

### Combined Visual State

```typescript
interface VisualState {
  // Temporal (from Arousal)
  breathingRate: number;
  breathingAmplitude: number;
  ringRotationSpeed: number;
  particleVelocity: number;
  particleCount: number;
  glowPulseRate: number;

  // Qualitative (from Valence)
  coreHue: number;
  coreSaturation: number;
  motionNoise: number;
  scaleFactor: number;
  emissiveIntensity: number;

  // Spatial (from Openness)
  particleFlowDirection: number;
  particleSpreadAngle: number;
  breathingPhaseBias: number;
  ringTilt: number;
  auraExpansion: number;

  // Combined
  overallIntensity: number;  // 0.3 + (A * 0.4) + (V * 0.3)
}
```

---

## Transition System

### Auto-Duration Calculation

Transition duration is calculated based on Euclidean distance in AVO space:

```typescript
function getTransitionDuration(from: AVO, to: AVO): number {
  const distance = Math.sqrt(
    Math.pow(to.arousal - from.arousal, 2) +
    Math.pow(to.valence - from.valence, 2) +
    Math.pow(to.openness - from.openness, 2)
  );

  // Small changes: 150ms, Large changes: 1200ms
  const minDuration = 150;
  const maxDuration = 1200;
  const maxDistance = Math.sqrt(3); // Corner to corner of unit cube

  return minDuration + (distance / maxDistance) * (maxDuration - minDuration);
}
```

### Easing Selection

```typescript
function getTransitionEasing(from: AVO, to: AVO): EasingFunction {
  const arousalDelta = to.arousal - from.arousal;
  const valenceDelta = to.valence - from.valence;

  // Sudden drops in valence (error, alarm) use spring for urgency
  if (valenceDelta < -0.3) return 'spring';

  // Increasing arousal uses easeOut (quick start)
  if (arousalDelta > 0.2) return 'easeOut';

  // Decreasing arousal uses easeIn (gradual slowdown)
  if (arousalDelta < -0.2) return 'easeIn';

  // Default smooth transition
  return 'easeInOut';
}
```

### Micro-expressions

Perlin-like noise is layered on top of base AVO values for natural liveliness:

```typescript
interface MicroExpressionConfig {
  enabled: boolean;
  arousalNoise: number;   // Default: 0.02
  valenceNoise: number;   // Default: 0.015
  opennessNoise: number;  // Default: 0.01
  frequency: number;      // Default: 0.3 Hz
}
```

---

## Event System

### Event Types

```typescript
interface EmotionEvent {
  type:
    | 'input_received'      // → listening
    | 'processing_start'    // → thinking
    | 'processing_complete' // → responding
    | 'error_occurred'      // → error (high intensity) or concerned (low)
    | 'success'             // → satisfied
    | 'user_idle'           // → idle
    | 'interrupt';          // → arousal spike (no state change)
  intensity?: number;       // 0-1, affects target state selection
}
```

### Event Handling

```typescript
handleEvent(event: EmotionEvent) {
  switch (event.type) {
    case 'input_received':
      this.transitionToAnchor('listening');
      break;
    case 'processing_start':
      this.transitionToAnchor('thinking');
      break;
    case 'processing_complete':
      this.transitionToAnchor('responding');
      break;
    case 'error_occurred':
      const intensity = event.intensity ?? 0.5;
      this.transitionToAnchor(intensity > 0.6 ? 'error' : 'concerned');
      break;
    case 'success':
      this.transitionToAnchor('satisfied');
      break;
    case 'user_idle':
      this.transitionToAnchor('idle');
      break;
    case 'interrupt':
      // Spike arousal without changing target state
      this.setDimensions({
        arousal: Math.min(1, this.current.arousal + 0.3),
      });
      break;
  }
}
```

---

## Integration: Hybrid Blending

### Current Implementation

The current implementation uses **additive layering**:

1. **Baked animations** drive skeletal transforms (position, rotation of Root, Core, Rings)
2. **AVO system** drives material properties (color, emissive, opacity) and procedural overlays (breathing, scale)

```typescript
// GlyphObject.tsx - useFrame callback
useFrame(({ clock }) => {
  const t = clock.getElapsedTime();

  // 1. Baked animation continues playing via AnimationMixer (automatic)

  // 2. Procedural breathing overlay (from AVO)
  const breathingSpeed = visualState.breathingRate * 0.5;
  const breathingAmplitude = visualState.breathingAmplitude * 1.5;
  rootRef.current.rotation.x = (0.04 + breathingAmplitude) * Math.sin(t * breathingSpeed);

  // 3. Material updates (from AVO)
  coreMaterials.forEach((m) => {
    m.color.copy(coreColor);
    m.emissive.copy(coreEmissiveColor);
    m.emissiveIntensity = visualState.emissiveIntensity * 0.7 + 0.15;
  });
});
```

### Future Enhancement: Animation Blending

For smoother transitions between baked animations, we can implement **weighted blending** based on AVO proximity:

```typescript
// Proposed: Animation weight based on distance to anchor
function getAnimationWeights(currentAVO: AVO): Record<LegacyGlyphState, number> {
  const weights: Record<LegacyGlyphState, number> = {
    idle: 0, listening: 0, thinking: 0, responding: 0,
    success: 0, error: 0, sleep: 0,
  };

  // Calculate distance to each legacy state's AVO coordinates
  for (const [state, anchor] of Object.entries(LEGACY_STATE_MAP)) {
    const targetAVO = ANCHOR_STATES[anchor];
    const distance = avoDistance(currentAVO, targetAVO);
    // Inverse distance weighting with falloff
    weights[state as LegacyGlyphState] = Math.max(0, 1 - distance * 2);
  }

  // Normalize weights
  const total = Object.values(weights).reduce((a, b) => a + b, 0);
  if (total > 0) {
    for (const key of Object.keys(weights)) {
      weights[key as LegacyGlyphState] /= total;
    }
  }

  return weights;
}
```

### Future Enhancement: Animation Speed Modulation

Arousal could modulate baked animation playback speed:

```typescript
// Proposed: timeScale based on arousal
const baseTimeScale = 1.0;
const arousalInfluence = 0.5; // How much arousal affects speed
const timeScale = baseTimeScale + (visualState.arousal - 0.5) * arousalInfluence;

Object.values(actions).forEach((action) => {
  if (action?.isRunning()) {
    action.setEffectiveTimeScale(timeScale);
  }
});
```

---

## API Reference

### useEmotion Hook

```typescript
interface UseEmotionOptions {
  initialDimensions?: Partial<AVO>;
  initialAnchor?: AnchorState;
  microExpressions?: boolean;
  microConfig?: Partial<MicroExpressionConfig>;
  autoTick?: boolean;
  tickRate?: number;
  onChange?: (dimensions: AVO) => void;
}

interface UseEmotionResult {
  dimensions: AVO;           // Current animated AVO (with micro-expressions)
  baseDimensions: AVO;       // Target AVO (without micro-expressions)
  visualState: VisualState;  // Derived visual properties
  set: (dims: Partial<AVO>) => void;
  transition: (dims: Partial<AVO>, options?: TransitionOptions) => void;
  goTo: (anchor: AnchorState, options?: TransitionOptions) => void;
  emit: (event: EmotionEvent) => void;
  isTransitioning: boolean;
  tick: (deltaMs: number) => void;
}
```

### useGlyphEmotion Hook

Bridge hook that accepts legacy GlyphState, AVO dimensions, or pre-computed VisualState:

```typescript
interface UseGlyphEmotionOptions {
  state?: LegacyGlyphState;   // Priority 3: Convert via LEGACY_STATE_MAP
  dimensions?: AVO;           // Priority 2: Compute visualState
  visualState?: VisualState;  // Priority 1: Use directly
}

interface UseGlyphEmotionResult {
  dimensions: AVO;
  visualState: VisualState;
}
```

### GlyphObject Component

```typescript
interface GlyphObjectProps {
  state?: LegacyGlyphState;      // Triggers baked animation + AVO transition
  dimensions?: AVO;               // Direct AVO control
  visualState?: VisualState;      // Pre-computed visual state
  scale?: number;                 // Base scale multiplier
  position?: [number, number, number];
  variant?: 'sentinel' | 'graph' | 'minimal';
  modelUrl?: string;              // Custom GLB URL
}
```

---

## File Structure

```
packages/bb-ui/src/emotion/
├── types.ts              # AVO, AnchorState, VisualState, EmotionEvent
├── constants.ts          # ANCHOR_STATES, LEGACY_STATE_MAP, defaults
├── mapping.ts            # mapArousal, mapValence, mapOpenness, computeVisualState
├── transitions.ts        # Easing functions, duration calculation
├── micro-expressions.ts  # Noise generators, micro-expression animation
├── controller.ts         # EmotionController class
├── hooks/
│   └── useEmotion.ts     # React hook wrapping EmotionController
├── index.ts              # Barrel exports
└── __tests__/            # 62 unit tests
    ├── constants.test.ts
    ├── mapping.test.ts
    ├── transitions.test.ts
    ├── micro-expressions.test.ts
    ├── controller.test.ts
    └── useEmotion.test.ts

apps/backbay/client/web/src/components/three/glyph/
├── GlyphObject.tsx       # Main R3F component
├── useGlyphController.ts # Baked animation controller
├── useGlyphEmotion.ts    # Bridge hook (state/dims/visualState)
└── types.ts              # GlyphState, GlyphObjectProps

fab/library/assets/
├── blender/glyph.blend   # Blender source
└── exports/glyph.glb     # Exported GLB with animations
```

---

## Testing

### Unit Tests (62 passing)

- **constants.test.ts**: Anchor state validation, clamping
- **mapping.test.ts**: Visual property ranges, lerp functions
- **transitions.test.ts**: Duration calculation, easing curves
- **micro-expressions.test.ts**: Noise bounds, determinism
- **controller.test.ts**: State management, transitions, events
- **useEmotion.test.ts**: Hook behavior, React integration

### Visual Testing (Storybook)

```bash
cd packages/bb-ui && bun run storybook
```

Stories available:
- `Emotion/Overview` - Introduction and quick demo
- `Emotion/Anchor States` - Gallery of 17 states
- `Emotion/Dimensions` - Interactive AVO sliders
- `Emotion/Transitions` - Sequence playback
- `Emotion/Events` - Event system demo
- `Emotion/Visual Mapping` - Mapping function charts
- `Emotion/Playground` - Full sandbox
- `Emotion/Glyph 3D` - Actual GLB model with AVO system

---

## Future Considerations

1. **Animation Blending**: Weight multiple baked animations by AVO proximity
2. **Playback Speed**: Modulate animation timeScale by arousal
3. **Particle System**: Implement particleCount, particleVelocity, particleFlow
4. **Ring Control**: Apply ringRotationSpeed, ringTilt to individual rings
5. **Face Expressions**: Drive eye/brow meshes from valence/openness
6. **Sound Design**: Map AVO to ambient audio (hum pitch, volume)
7. **Haptics**: Map arousal to controller vibration intensity

---

## References

- Russell, J. A. (1980). A circumplex model of affect. *Journal of Personality and Social Psychology*.
- Mehrabian, A. (1996). Pleasure-arousal-dominance: A general framework for describing and measuring individual differences in temperament.
- Three.js AnimationMixer documentation
- React Three Fiber useFrame/useAnimations hooks

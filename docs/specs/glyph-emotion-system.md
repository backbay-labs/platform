# Glyph Emotion System Specification

> A psychologically-grounded dimensional model for AI agent emotional expression

**Version:** 1.0.0
**Status:** Draft
**Last Updated:** 2025-01-19

---

## Table of Contents

1. [Overview](#1-overview)
2. [Psychological Foundation](#2-psychological-foundation)
3. [The AVO Dimensional Model](#3-the-avo-dimensional-model)
4. [Visual Expression Mapping](#4-visual-expression-mapping)
5. [Anchor States](#5-anchor-states)
6. [Transitions and Dynamics](#6-transitions-and-dynamics)
7. [API Specification](#7-api-specification)
8. [Integration with GLB Animations](#8-integration-with-glb-animations)
9. [Platform Extensibility](#9-platform-extensibility)
10. [Implementation Guide](#10-implementation-guide)

---

## 1. Overview

### 1.1 Purpose

The Glyph Emotion System provides a standardized framework for expressing AI agent emotional states through visual animation. Rather than using arbitrary or purely functional states (idle, loading, error), this system grounds agent expression in established psychological models of affect.

### 1.2 Goals

- **Psychologically Valid**: Based on peer-reviewed models of human emotion
- **Visually Expressive**: Maps cleanly to animation parameters of an orb character
- **Continuously Blendable**: Smooth interpolation between any emotional states
- **Platform Standard**: Provides consistent agent expression across the Backbay ecosystem
- **Extensible**: Users can map their own agents to these dimensions

### 1.3 The Glyph Character

The Glyph is an orb-based character (`glyph.glb`) with:

- **Core body**: Golden/amber spherical mass
- **Face elements**: Eyes and brow regions for expression
- **Orbital rings**: Rotating rings that indicate activity
- **Particle field**: Ambient particles that flow around the form
- **Aura/glow**: Emissive halo effect

All emotional expression is achieved through animation of these elements—no shape-shifting or dramatic morphological changes.

---

## 2. Psychological Foundation

### 2.1 Russell's Circumplex Model of Affect

The primary foundation is James Russell's Circumplex Model (1980), which maps human emotional experience onto two orthogonal dimensions:

```
                    High Arousal
                         │
            Tense        │        Alert
            Nervous      │        Excited
                         │        Elated
    ─────────────────────┼─────────────────────
    Unpleasant           │           Pleasant
                         │
            Sad          │        Calm
            Depressed    │        Relaxed
            Bored        │        Serene
                         │
                    Low Arousal
```

**Key insight**: Any emotional state can be located as a point in this 2D space. Emotions are not discrete categories but regions in a continuous space.

### 2.2 Extension to Three Dimensions

For AI agents, we extend the model with a third dimension that captures **communicative direction**—whether the agent is primarily receiving or transmitting information. This is inspired by:

- **Flow states** (Csikszentmihalyi): Absorption vs. expression
- **Communication theory**: Listening vs. speaking
- **Interoception research**: Inward vs. outward attention

### 2.3 Why Not Discrete Emotions?

Discrete emotion models (Ekman's basic emotions, Plutchik's wheel) are useful for recognition but problematic for expression:

1. **Hard boundaries**: Where does "happy" end and "excited" begin?
2. **Missing blends**: "Bittersweet" exists between categories
3. **Animation discontinuity**: Jumping between discrete states looks robotic

Dimensional models enable smooth, natural transitions.

---

## 3. The AVO Dimensional Model

### 3.1 The Three Dimensions

#### Arousal (A)
**Range**: 0.0 → 1.0
**Psychological meaning**: Level of activation, energy, alertness

| Value | Label | Psychological State | Agent Behavior |
|-------|-------|---------------------|----------------|
| 0.0 | Dormant | Sleep, unconscious | Powered down, minimal response |
| 0.1 | Drowsy | Barely awake | Slow wake, delayed response |
| 0.2 | Calm | Relaxed, peaceful | Passive monitoring |
| 0.3 | Settled | At ease, present | Light awareness |
| 0.4 | Alert | Attentive, ready | Normal operation |
| 0.5 | Engaged | Interested, focused | Active processing |
| 0.6 | Active | Energetic, working | Task execution |
| 0.7 | Energized | Vigorous, driven | Complex computation |
| 0.8 | Excited | High energy, rapid | Urgent processing |
| 0.9 | Intense | Very high activation | Critical operations |
| 1.0 | Peak | Maximum activation | Emergency/overload |

#### Valence (V)
**Range**: 0.0 → 1.0
**Psychological meaning**: Positivity/negativity of experience, pleasure/displeasure

| Value | Label | Psychological State | Agent Behavior |
|-------|-------|---------------------|----------------|
| 0.0 | Distressed | Extreme negativity | Critical failure |
| 0.1 | Anguished | Severe displeasure | Major error state |
| 0.2 | Troubled | Significant concern | Error with context |
| 0.3 | Worried | Moderate concern | Warning, uncertainty |
| 0.4 | Uneasy | Mild negativity | Caution, checking |
| 0.5 | Neutral | Neither good nor bad | Baseline operation |
| 0.6 | Okay | Mildly positive | Normal, proceeding |
| 0.7 | Good | Moderate positivity | Confident operation |
| 0.8 | Pleased | Notable positivity | Success indicators |
| 0.9 | Delighted | High positivity | Strong success |
| 1.0 | Elated | Peak positivity | Exceptional outcome |

#### Openness (O)
**Range**: 0.0 → 1.0
**Psychological meaning**: Direction of attention and communication flow

| Value | Label | Psychological State | Agent Behavior |
|-------|-------|---------------------|----------------|
| 0.0 | Absorbing | Deep reception | Maximum listening |
| 0.1 | Receiving | Taking in | Active listening |
| 0.2 | Attending | Focused reception | Waiting for input |
| 0.3 | Monitoring | Light reception | Ambient awareness |
| 0.4 | Balanced-In | Slight inward bias | Processing received |
| 0.5 | Centered | Bidirectional | Internal work |
| 0.6 | Balanced-Out | Slight outward bias | Preparing response |
| 0.7 | Formulating | Building output | Composing |
| 0.8 | Expressing | Active output | Speaking/streaming |
| 0.9 | Projecting | Strong output | Confident delivery |
| 1.0 | Broadcasting | Maximum output | Full transmission |

### 3.2 The Emotion Cube

The three dimensions form a unit cube where any point represents a valid emotional state:

```
                        V=1 (Elated)
                            │
                            │
               ┌────────────┼────────────┐
              ╱│           ╱│           ╱│
             ╱ │          ╱ │          ╱ │
            ╱  │    ●    ╱  │         ╱  │    ● = (0.6, 0.8, 0.7)
           ┌────────────┬────────────┐   │        "Explaining"
           │   │        │   │        │   │
           │   │        │   │        │   │
    A=0 ───│───│────────│───│────────│───│─── A=1
  (Dormant)│   │        │   │        │   │   (Intense)
           │   └────────│───┼────────│───┘
           │  ╱         │  ╱         │  ╱
           │ ╱          │ ╱          │ ╱
           │╱           │╱           │╱
           └────────────┴────────────┘
                        │
                        │
                    V=0 (Distressed)

           O=0 ─────────────────────── O=1
        (Receptive)              (Expressive)
```

### 3.3 Dimensional Independence

The dimensions are designed to be orthogonal—varying one should not necessitate changing others:

- An agent can be **calm (low A) while distressed (low V)**: Quietly sad
- An agent can be **energized (high A) while receptive (low O)**: Eagerly listening
- An agent can be **neutral (mid V) while broadcasting (high O)**: Routine announcement

This independence is key to expressive range.

---

## 4. Visual Expression Mapping

### 4.1 Mapping Principles

Each dimension maps to multiple visual properties. The mappings follow these principles:

1. **Redundancy**: Multiple visual cues reinforce each dimension
2. **Subtlety at extremes**: Avoid jarring changes at 0 or 1
3. **Perceptual linearity**: Visual change should feel proportional to value change
4. **Cross-dimension harmony**: Combined mappings should never conflict

### 4.2 Arousal (A) → Animation Dynamics

Arousal primarily affects **temporal** properties—how fast and intensely things move.

| Property | A=0 | A=0.5 | A=1 | Curve |
|----------|-----|-------|-----|-------|
| Breathing rate | 0.3 Hz | 0.8 Hz | 2.0 Hz | Exponential |
| Breathing amplitude | 1% | 3% | 6% | Linear |
| Ring rotation speed | 0.1 rad/s | 0.5 rad/s | 2.0 rad/s | Exponential |
| Particle velocity | 0.02 | 0.08 | 0.20 | Linear |
| Particle count | 20 | 50 | 100 | Linear |
| Glow pulse rate | 0.2 Hz | 0.6 Hz | 1.5 Hz | Exponential |
| Eye blink rate | 0.1/s | 0.2/s | 0.4/s | Linear |

```typescript
function mapArousal(a: number) {
  return {
    breathingRate: 0.3 + Math.pow(a, 1.5) * 1.7,        // Hz
    breathingAmplitude: 0.01 + a * 0.05,                // scale factor
    ringRotationSpeed: 0.1 + Math.pow(a, 1.3) * 1.9,   // rad/s
    particleVelocity: 0.02 + a * 0.18,                  // units/s
    particleCount: Math.floor(20 + a * 80),             // count
    glowPulseRate: 0.2 + Math.pow(a, 1.4) * 1.3,       // Hz
    eyeBlinkRate: 0.1 + a * 0.3,                        // per second
  };
}
```

### 4.3 Valence (V) → Color and Stability

Valence primarily affects **qualitative** properties—color temperature, smoothness, and expansion.

| Property | V=0 | V=0.5 | V=1 | Curve |
|----------|-----|-------|-----|-------|
| Core hue | 220° (blue) | 45° (gold) | 35° (warm gold) | Sigmoid |
| Core saturation | 40% | 65% | 85% | Linear |
| Motion noise | 15% | 5% | 1% | Inverse exponential |
| Scale factor | 0.92 | 1.0 | 1.08 | Linear |
| Ring opacity | 30% | 50% | 70% | Linear |
| Emissive intensity | 0.2 | 0.5 | 0.9 | Exponential |
| Eye "smile" | -0.2 | 0 | 0.3 | Linear |

```typescript
function mapValence(v: number) {
  // Sigmoid for color transition (sharper in middle)
  const colorT = 1 / (1 + Math.exp(-8 * (v - 0.4)));

  return {
    coreHue: lerp(220, 35, colorT),                     // degrees
    coreSaturation: 0.4 + v * 0.45,                     // 0-1
    motionNoise: 0.15 * Math.pow(1 - v, 2),            // amplitude
    scaleFactor: 0.92 + v * 0.16,                       // multiplier
    ringOpacity: 0.3 + v * 0.4,                         // 0-1
    emissiveIntensity: 0.2 + Math.pow(v, 1.5) * 0.7,   // 0-1
    eyeSmile: lerp(-0.2, 0.3, v),                       // blend shape
  };
}
```

### 4.4 Openness (O) → Flow Direction

Openness primarily affects **spatial** properties—where energy flows and attention points.

| Property | O=0 | O=0.5 | O=1 | Curve |
|----------|-----|-------|-----|-------|
| Particle flow direction | -1 (inward) | 0 | +1 (outward) | Linear |
| Particle spread angle | 30° | 60° | 120° | Linear |
| Breathing phase bias | Inhale | Balanced | Exhale | Linear |
| Ring tilt (toward viewer) | -15° | 0° | +15° | Linear |
| Aura expansion | 0.95x | 1.0x | 1.1x | Linear |
| Eye focus depth | Near | Mid | Far | Linear |
| Face "projection" | Recessed | Neutral | Forward | Linear |

```typescript
function mapOpenness(o: number) {
  return {
    particleFlowDirection: lerp(-1, 1, o),              // -1 to +1
    particleSpreadAngle: lerp(30, 120, o),              // degrees
    breathingPhaseBias: lerp(-0.3, 0.3, o),            // phase offset
    ringTilt: lerp(-15, 15, o),                         // degrees
    auraExpansion: lerp(0.95, 1.1, o),                 // scale
    eyeFocusDepth: lerp(0.5, 2.0, o),                  // units
    faceProjection: lerp(-0.05, 0.08, o),              // offset
  };
}
```

### 4.5 Combined Mapping Function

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
  ringTilt: number;
  auraExpansion: number;

  // Cross-dimensional
  overallIntensity: number;
}

function computeVisualState(a: number, v: number, o: number): VisualState {
  const arousalMap = mapArousal(a);
  const valenceMap = mapValence(v);
  const opennessMap = mapOpenness(o);

  // Cross-dimensional: overall intensity combines A and V
  const overallIntensity = 0.3 + (a * 0.4) + (v * 0.3);

  return {
    ...arousalMap,
    ...valenceMap,
    ...opennessMap,
    overallIntensity,
  };
}
```

### 4.6 Color Palette by Region

Different regions of the emotion cube have characteristic color signatures:

| Region | A | V | O | Primary Color | Accent |
|--------|---|---|---|---------------|--------|
| Dormant | Low | Mid | Mid | Deep purple | Soft gold |
| Calm-Positive | Low | High | Mid | Warm amber | Soft white |
| Alert-Listening | Mid | High | Low | Bright gold | Cyan |
| Active-Thinking | Mid | Mid | Mid | Golden yellow | Blue |
| Energized-Speaking | High | High | High | Bright gold | White |
| Concerned | Mid | Low | Low | Cool amber | Muted blue |
| Alarmed | High | Low | Mid | Orange-red | Sharp white |
| Error | High | V.Low | Mid | Deep red | Black |

---

## 5. Anchor States

### 5.1 Definition

Anchor states are named points in the AVO cube that represent common, recognizable emotional configurations. They serve as:

1. **Convenience shortcuts** for common states
2. **Blend targets** for animation
3. **Semantic labels** for logging/debugging
4. **Reference points** for the baked GLB animations

### 5.2 Primary Anchor States

These are the core states most frequently used:

```typescript
const PRIMARY_ANCHORS = {
  // Rest states
  dormant:      { a: 0.05, v: 0.55, o: 0.30 },
  idle:         { a: 0.25, v: 0.60, o: 0.35 },

  // Receptive states
  attentive:    { a: 0.40, v: 0.70, o: 0.20 },
  curious:      { a: 0.50, v: 0.75, o: 0.10 },
  listening:    { a: 0.45, v: 0.70, o: 0.05 },

  // Processing states
  thinking:     { a: 0.60, v: 0.60, o: 0.40 },
  contemplating:{ a: 0.55, v: 0.65, o: 0.45 },
  focused:      { a: 0.70, v: 0.70, o: 0.50 },

  // Expressive states
  responding:   { a: 0.60, v: 0.75, o: 0.80 },
  explaining:   { a: 0.55, v: 0.80, o: 0.85 },
  enthusiastic: { a: 0.80, v: 0.90, o: 0.75 },

  // Completion states
  satisfied:    { a: 0.30, v: 0.90, o: 0.50 },
  proud:        { a: 0.45, v: 0.95, o: 0.60 },

  // Negative states
  uncertain:    { a: 0.45, v: 0.40, o: 0.35 },
  concerned:    { a: 0.55, v: 0.30, o: 0.30 },
  struggling:   { a: 0.70, v: 0.35, o: 0.45 },
  alarmed:      { a: 0.80, v: 0.20, o: 0.40 },
  error:        { a: 0.75, v: 0.10, o: 0.35 },

  // Recovery
  recovering:   { a: 0.40, v: 0.45, o: 0.40 },
  relieved:     { a: 0.35, v: 0.75, o: 0.45 },
} as const;
```

### 5.3 State Transition Graph

Common transitions between anchor states:

```
                                    ┌─────────────┐
                                    │ enthusiastic│
                                    └──────┬──────┘
                                           │
              ┌──────────┐          ┌──────▼──────┐
              │ listening │◄────────│  explaining │
              └─────┬────┘          └──────┬──────┘
                    │                      │
                    ▼                      ▼
              ┌──────────┐          ┌──────────┐
              │ thinking │─────────►│responding│
              └─────┬────┘          └─────┬────┘
                    │                     │
         ┌──────────┼──────────┐          │
         ▼          ▼          ▼          ▼
    ┌─────────┐┌─────────┐┌─────────┐┌─────────┐
    │concerned││ focused ││struggling││satisfied│
    └────┬────┘└────┬────┘└────┬────┘└────┬────┘
         │          │          │          │
         ▼          │          ▼          ▼
    ┌─────────┐     │     ┌─────────┐┌─────────┐
    │ alarmed │     │     │  error  ││  idle   │◄──┐
    └────┬────┘     │     └────┬────┘└────┬────┘   │
         │          │          │          │        │
         └──────────┴──────────┴──────────┴────────┘
                         recovering
```

### 5.4 Mapping Legacy GlyphState

For backward compatibility, legacy `GlyphState` values map to anchors:

```typescript
const LEGACY_STATE_MAP: Record<GlyphState, keyof typeof PRIMARY_ANCHORS> = {
  'idle':       'idle',
  'listening':  'listening',
  'thinking':   'thinking',
  'responding': 'responding',
  'success':    'satisfied',
  'error':      'error',
  'sleep':      'dormant',
};
```

---

## 6. Transitions and Dynamics

### 6.1 Interpolation

Movement between emotional states uses smooth interpolation:

```typescript
interface TransitionConfig {
  duration: number;        // milliseconds
  easing: EasingFunction;  // easing curve
  interruptible: boolean;  // can be interrupted by new transition
}

type EasingFunction =
  | 'linear'
  | 'easeInOut'      // default for most transitions
  | 'easeOut'        // for urgent changes
  | 'easeIn'         // for gradual onset
  | 'spring'         // for bouncy, organic feel
  | 'anticipate';    // slight pullback before motion
```

### 6.2 Default Transition Durations

| Transition Type | Duration | Easing | Example |
|-----------------|----------|--------|---------|
| Micro-adjustment | 100-200ms | easeOut | Small valence fluctuation |
| State change | 300-500ms | easeInOut | idle → listening |
| Mood shift | 600-1000ms | easeInOut | neutral → concerned |
| Major transition | 800-1500ms | spring | error → recovering |
| Gradual drift | 2000-5000ms | linear | Background mood change |

### 6.3 Transition Rules

```typescript
function getTransitionConfig(from: AVO, to: AVO): TransitionConfig {
  const distance = avoDistance(from, to);
  const valenceDrop = from.v - to.v;
  const arousalSpike = to.a - from.a;

  // Urgent: sudden negative change
  if (valenceDrop > 0.3 && arousalSpike > 0.2) {
    return { duration: 200, easing: 'easeOut', interruptible: false };
  }

  // Recovery: returning to positive
  if (to.v > from.v && to.v > 0.6) {
    return { duration: 800, easing: 'spring', interruptible: true };
  }

  // Default: proportional to distance
  const duration = 200 + distance * 800;
  return { duration, easing: 'easeInOut', interruptible: true };
}

function avoDistance(a: AVO, b: AVO): number {
  return Math.sqrt(
    Math.pow(a.a - b.a, 2) +
    Math.pow(a.v - b.v, 2) +
    Math.pow(a.o - b.o, 2)
  );
}
```

### 6.4 Micro-Expressions

To avoid robotic stillness, add subtle continuous variation:

```typescript
interface MicroExpressionConfig {
  enabled: boolean;
  arousalNoise: number;    // ±variance on arousal
  valenceNoise: number;    // ±variance on valence
  opennessNoise: number;   // ±variance on openness
  frequency: number;       // Hz of variation
}

const DEFAULT_MICRO: MicroExpressionConfig = {
  enabled: true,
  arousalNoise: 0.02,
  valenceNoise: 0.015,
  opennessNoise: 0.01,
  frequency: 0.3,  // slow, organic drift
};

function applyMicroExpression(base: AVO, config: MicroExpressionConfig, t: number): AVO {
  if (!config.enabled) return base;

  // Perlin-like smooth noise
  const noiseA = smoothNoise(t * config.frequency) * config.arousalNoise;
  const noiseV = smoothNoise(t * config.frequency + 100) * config.valenceNoise;
  const noiseO = smoothNoise(t * config.frequency + 200) * config.opennessNoise;

  return {
    a: clamp(base.a + noiseA, 0, 1),
    v: clamp(base.v + noiseV, 0, 1),
    o: clamp(base.o + noiseO, 0, 1),
  };
}
```

### 6.5 Reactive Dynamics

The emotion system can respond to external events:

```typescript
interface EmotionEvent {
  type: 'input_received' | 'processing_start' | 'processing_complete' |
        'error_occurred' | 'success' | 'user_idle' | 'interrupt';
  intensity?: number;  // 0-1, how significant
  data?: unknown;
}

function handleEmotionEvent(current: AVO, event: EmotionEvent): AVO {
  const intensity = event.intensity ?? 0.5;

  switch (event.type) {
    case 'input_received':
      return blend(current, ANCHORS.listening, 0.3 + intensity * 0.4);

    case 'processing_start':
      return blend(current, ANCHORS.thinking, 0.5);

    case 'processing_complete':
      return blend(current, ANCHORS.responding, 0.6);

    case 'error_occurred':
      const errorTarget = intensity > 0.7 ? ANCHORS.error : ANCHORS.concerned;
      return blend(current, errorTarget, 0.5 + intensity * 0.3);

    case 'success':
      const successTarget = intensity > 0.7 ? ANCHORS.proud : ANCHORS.satisfied;
      return blend(current, successTarget, 0.4 + intensity * 0.4);

    case 'user_idle':
      return blend(current, ANCHORS.idle, 0.1);  // gradual drift

    case 'interrupt':
      return { ...current, a: Math.min(current.a + 0.2, 1) };  // spike arousal

    default:
      return current;
  }
}
```

---

## 7. API Specification

### 7.1 Core Types

```typescript
/**
 * The three emotional dimensions
 */
interface AVODimensions {
  /** Arousal: 0 (dormant) to 1 (intense) */
  arousal: number;
  /** Valence: 0 (distressed) to 1 (elated) */
  valence: number;
  /** Openness: 0 (receptive) to 1 (expressive) */
  openness: number;
}

/** Shorthand alias */
type AVO = AVODimensions;

/**
 * Named anchor state identifiers
 */
type AnchorState =
  | 'dormant' | 'idle'
  | 'attentive' | 'curious' | 'listening'
  | 'thinking' | 'contemplating' | 'focused'
  | 'responding' | 'explaining' | 'enthusiastic'
  | 'satisfied' | 'proud'
  | 'uncertain' | 'concerned' | 'struggling' | 'alarmed' | 'error'
  | 'recovering' | 'relieved';

/**
 * Transition configuration
 */
interface TransitionOptions {
  duration?: number;
  easing?: EasingFunction;
  onComplete?: () => void;
}

/**
 * Controller events
 */
interface EmotionControllerEvents {
  change: (dimensions: AVO) => void;
  transitionStart: (from: AVO, to: AVO) => void;
  transitionEnd: (dimensions: AVO) => void;
  anchorReached: (anchor: AnchorState) => void;
}
```

### 7.2 Controller Interface

```typescript
interface EmotionController {
  /**
   * Get current emotional state
   */
  getDimensions(): AVO;

  /**
   * Get current state with micro-expressions applied
   */
  getAnimatedDimensions(): AVO;

  /**
   * Set dimensions directly (instant change)
   */
  setDimensions(dimensions: Partial<AVO>): void;

  /**
   * Transition to target dimensions
   */
  transitionTo(dimensions: Partial<AVO>, options?: TransitionOptions): void;

  /**
   * Transition to named anchor state
   */
  transitionToAnchor(anchor: AnchorState, options?: TransitionOptions): void;

  /**
   * Apply an emotion event
   */
  handleEvent(event: EmotionEvent): void;

  /**
   * Blend toward target by factor (0-1)
   */
  blendToward(target: Partial<AVO>, factor: number): void;

  /**
   * Check if currently transitioning
   */
  isTransitioning(): boolean;

  /**
   * Cancel current transition
   */
  cancelTransition(): void;

  /**
   * Subscribe to events
   */
  on<K extends keyof EmotionControllerEvents>(
    event: K,
    handler: EmotionControllerEvents[K]
  ): () => void;

  /**
   * Update tick (call each frame)
   */
  tick(deltaMs: number): void;

  /**
   * Dispose controller
   */
  dispose(): void;
}
```

### 7.3 React Hook

```typescript
interface UseEmotionOptions {
  initial?: Partial<AVO> | AnchorState;
  microExpressions?: boolean | MicroExpressionConfig;
  onChange?: (dimensions: AVO) => void;
}

interface UseEmotionResult {
  /** Current dimensions (with micro-expressions if enabled) */
  dimensions: AVO;

  /** Raw dimensions (without micro-expressions) */
  baseDimensions: AVO;

  /** Computed visual properties */
  visualState: VisualState;

  /** Set dimensions instantly */
  set: (dimensions: Partial<AVO>) => void;

  /** Transition to dimensions */
  transition: (dimensions: Partial<AVO>, options?: TransitionOptions) => void;

  /** Transition to anchor */
  goTo: (anchor: AnchorState, options?: TransitionOptions) => void;

  /** Handle emotion event */
  emit: (event: EmotionEvent) => void;

  /** Currently transitioning */
  isTransitioning: boolean;
}

function useEmotion(options?: UseEmotionOptions): UseEmotionResult;
```

### 7.4 Usage Examples

```typescript
// Basic usage
function AgentAvatar() {
  const { dimensions, visualState, goTo, emit } = useEmotion({
    initial: 'idle',
    microExpressions: true,
  });

  // Respond to user typing
  useEffect(() => {
    if (userIsTyping) {
      goTo('listening', { duration: 300 });
    }
  }, [userIsTyping]);

  // Handle completion
  const onTaskComplete = (success: boolean) => {
    emit({
      type: success ? 'success' : 'error_occurred',
      intensity: 0.8
    });
  };

  return (
    <GlyphObject
      dimensions={dimensions}
      visualState={visualState}
    />
  );
}

// Direct dimension control
function CustomAgent() {
  const { dimensions, set, transition } = useEmotion();

  // Manually control for custom behavior
  const showUncertainty = (level: number) => {
    transition({
      arousal: 0.4 + level * 0.3,
      valence: 0.5 - level * 0.3,
      openness: 0.3,
    }, { duration: 500 });
  };

  return <GlyphObject dimensions={dimensions} />;
}
```

---

## 8. Integration with GLB Animations

### 8.1 Baked Animation Mapping

The `glyph.glb` contains baked animations for discrete states. These serve as **animation anchors** that we blend between:

| GLB Animation | Maps to Anchor | Blend Region |
|---------------|----------------|--------------|
| `Glyph_Idle_*` | idle | Low A, Mid V, Mid O |
| `Glyph_Listening_*` | listening | Mid A, High V, Low O |
| `Glyph_Thinking_*` | thinking | Mid-High A, Mid V, Mid O |
| `Glyph_Sleep_*` | dormant | Very Low A, Mid V, Mid O |

### 8.2 Animation Blending Strategy

```typescript
interface AnimationBlend {
  animations: Array<{
    name: string;
    weight: number;
    timeScale: number;
  }>;
}

function computeAnimationBlend(dimensions: AVO): AnimationBlend {
  const anchors = [
    { name: 'Glyph_Idle_', anchor: ANCHORS.idle },
    { name: 'Glyph_Listening_', anchor: ANCHORS.listening },
    { name: 'Glyph_Thinking_', anchor: ANCHORS.thinking },
    { name: 'Glyph_Sleep_', anchor: ANCHORS.dormant },
  ];

  // Calculate inverse-distance weights
  const weights = anchors.map(({ anchor }) => {
    const dist = avoDistance(dimensions, anchor);
    return 1 / (dist + 0.1);  // avoid division by zero
  });

  // Normalize weights
  const totalWeight = weights.reduce((a, b) => a + b, 0);
  const normalizedWeights = weights.map(w => w / totalWeight);

  // Time scale based on arousal
  const timeScale = 0.5 + dimensions.arousal * 1.5;

  return {
    animations: anchors.map((anim, i) => ({
      name: anim.name,
      weight: normalizedWeights[i],
      timeScale,
    })),
  };
}
```

### 8.3 Procedural Layer

On top of baked animations, apply procedural modifications:

```typescript
function applyProceduralLayer(
  glyphScene: THREE.Scene,
  dimensions: AVO,
  visualState: VisualState,
  deltaTime: number
) {
  // 1. Core breathing (scale oscillation)
  const breathPhase = time * visualState.breathingRate * Math.PI * 2;
  const breathScale = 1 + Math.sin(breathPhase + visualState.breathingPhaseBias)
                        * visualState.breathingAmplitude;
  core.scale.setScalar(breathScale * visualState.scaleFactor);

  // 2. Motion noise (from valence)
  if (visualState.motionNoise > 0) {
    core.position.x += (Math.random() - 0.5) * visualState.motionNoise;
    core.position.y += (Math.random() - 0.5) * visualState.motionNoise;
  }

  // 3. Ring tilt (from openness)
  rings.forEach((ring, i) => {
    ring.rotation.x = baseRotation.x + degToRad(visualState.ringTilt) * (i % 2 ? 1 : -1);
  });

  // 4. Color updates (from valence)
  coreMaterial.color.setHSL(
    visualState.coreHue / 360,
    visualState.coreSaturation,
    0.5
  );
  coreMaterial.emissiveIntensity = visualState.emissiveIntensity;

  // 5. Aura expansion (from openness)
  aura.scale.setScalar(visualState.auraExpansion);
}
```

---

## 9. Platform Extensibility

### 9.1 Custom Agent Integration

Third-party agents can integrate with the emotion system:

```typescript
interface AgentEmotionAdapter {
  /** Unique identifier for this agent type */
  agentType: string;

  /** Map agent-specific state to AVO dimensions */
  mapToAVO(agentState: unknown): AVO;

  /** Map emotion events to agent-specific actions */
  handleEmotionEvent?(event: EmotionEvent): void;

  /** Custom visual overrides (optional) */
  visualOverrides?: Partial<VisualState>;
}

// Example: Custom "assistant" agent adapter
const assistantAdapter: AgentEmotionAdapter = {
  agentType: 'custom-assistant',

  mapToAVO(state: AssistantState): AVO {
    return {
      arousal: state.processingLoad,
      valence: state.confidence,
      openness: state.isSpeaking ? 0.8 : 0.2,
    };
  },

  visualOverrides: {
    coreHue: 280,  // Purple theme
  },
};
```

### 9.2 Emotion Event Bus

For multi-agent scenarios, a shared event bus:

```typescript
interface EmotionEventBus {
  /** Emit event to specific agent */
  emit(agentId: string, event: EmotionEvent): void;

  /** Broadcast event to all agents */
  broadcast(event: EmotionEvent): void;

  /** Subscribe to agent emotion changes */
  subscribe(agentId: string, handler: (dimensions: AVO) => void): () => void;

  /** Get current state of all agents */
  getSnapshot(): Record<string, AVO>;
}
```

### 9.3 Serialization

For persistence and replay:

```typescript
interface EmotionSnapshot {
  timestamp: number;
  dimensions: AVO;
  anchor?: AnchorState;
  transitioning: boolean;
  transitionTarget?: AVO;
}

interface EmotionTimeline {
  snapshots: EmotionSnapshot[];
  duration: number;
}

// Record emotion over time
function recordEmotionTimeline(
  controller: EmotionController,
  durationMs: number,
  intervalMs: number = 100
): Promise<EmotionTimeline>;

// Replay recorded timeline
function replayEmotionTimeline(
  controller: EmotionController,
  timeline: EmotionTimeline
): void;
```

---

## 10. Implementation Guide

### 10.1 File Structure

```
packages/bb-ui/src/
├── emotion/
│   ├── index.ts                 # Public exports
│   ├── types.ts                 # Type definitions
│   ├── constants.ts             # Anchors, defaults
│   ├── controller.ts            # EmotionController class
│   ├── mapping.ts               # AVO → Visual mapping
│   ├── transitions.ts           # Easing, interpolation
│   ├── micro-expressions.ts     # Noise, drift
│   └── hooks/
│       ├── useEmotion.ts        # Main React hook
│       └── useEmotionEvent.ts   # Event handling hook
│
├── primitives/three/
│   ├── GlyphObject/
│   │   ├── GlyphObject.tsx      # Main component
│   │   ├── useGlyphAnimation.ts # Animation blending
│   │   └── proceduralLayer.ts   # Procedural effects
│   └── AgentConsole/
│       └── ... (uses emotion system)
```

### 10.2 Implementation Order

1. **Phase 1: Core Types and Constants**
   - Define `AVO`, `AnchorState`, `VisualState` types
   - Implement anchor state definitions
   - Create mapping functions (AVO → Visual)

2. **Phase 2: Controller**
   - Implement `EmotionController` class
   - Add interpolation and transitions
   - Add micro-expression support

3. **Phase 3: React Integration**
   - Create `useEmotion` hook
   - Create `useEmotionEvent` hook
   - Add context provider for multi-agent

4. **Phase 4: Visual Integration**
   - Update `GlyphObject` to use emotion system
   - Implement animation blending
   - Add procedural layer

5. **Phase 5: Platform Features**
   - Add event bus for multi-agent
   - Implement adapters for custom agents
   - Add serialization/replay

### 10.3 Testing Strategy

```typescript
describe('EmotionController', () => {
  it('should initialize with default dimensions', () => {
    const ctrl = new EmotionController();
    expect(ctrl.getDimensions()).toEqual({ a: 0.25, v: 0.6, o: 0.35 });
  });

  it('should transition smoothly to anchor', async () => {
    const ctrl = new EmotionController();
    const changes: AVO[] = [];
    ctrl.on('change', d => changes.push(d));

    ctrl.transitionToAnchor('listening', { duration: 100 });
    await sleep(150);

    expect(changes.length).toBeGreaterThan(5);
    expect(ctrl.getDimensions()).toEqual(ANCHORS.listening);
  });

  it('should clamp dimensions to valid range', () => {
    const ctrl = new EmotionController();
    ctrl.setDimensions({ arousal: 1.5, valence: -0.2 });

    const dims = ctrl.getDimensions();
    expect(dims.arousal).toBe(1);
    expect(dims.valence).toBe(0);
  });
});
```

---

## Appendix A: Quick Reference Card

```
┌─────────────────────────────────────────────────────────────┐
│                 GLYPH EMOTION QUICK REFERENCE               │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  DIMENSIONS                                                 │
│  ───────────                                                │
│  A (Arousal)   0=dormant ──────────────────── 1=intense    │
│  V (Valence)   0=distressed ───────────────── 1=elated     │
│  O (Openness)  0=receptive ────────────────── 1=expressive │
│                                                             │
│  COMMON ANCHORS                                             │
│  ──────────────                                             │
│  idle         (0.25, 0.60, 0.35)  Resting, ready           │
│  listening    (0.45, 0.70, 0.05)  Receiving input          │
│  thinking     (0.60, 0.60, 0.40)  Processing               │
│  responding   (0.60, 0.75, 0.80)  Outputting               │
│  satisfied    (0.30, 0.90, 0.50)  Task complete            │
│  error        (0.75, 0.10, 0.35)  Failure state            │
│                                                             │
│  VISUAL MAPPINGS                                            │
│  ───────────────                                            │
│  Arousal  → speed, particles, pulse rate                   │
│  Valence  → color warmth, stability, scale                 │
│  Openness → particle flow, breathing direction             │
│                                                             │
│  API QUICK START                                            │
│  ───────────────                                            │
│  const { dimensions, goTo, emit } = useEmotion();          │
│  goTo('listening');                                         │
│  emit({ type: 'success', intensity: 0.8 });                │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

## Appendix B: References

1. Russell, J. A. (1980). A circumplex model of affect. *Journal of Personality and Social Psychology*, 39(6), 1161-1178.

2. Plutchik, R. (1980). *Emotion: A Psychoevolutionary Synthesis*. Harper & Row.

3. Mehrabian, A., & Russell, J. A. (1974). *An Approach to Environmental Psychology*. MIT Press.

4. Csikszentmihalyi, M. (1990). *Flow: The Psychology of Optimal Experience*. Harper & Row.

5. Picard, R. W. (1997). *Affective Computing*. MIT Press.

---

*End of Specification*

# Glyph Emotion Dimensions

A psychologically-grounded dimensional model for agent emotional expression.

## The Three Dimensions

### 1. Arousal (A) — Energy Level
**Range:** 0.0 (dormant) → 1.0 (highly activated)

**Psychological basis:** Arousal axis from Russell's Circumplex Model of Affect. Represents the intensity of emotional activation regardless of whether positive or negative.

| Value | State | Description |
|-------|-------|-------------|
| 0.0 | Dormant | Asleep, minimal processing |
| 0.2 | Calm | Relaxed, passive awareness |
| 0.4 | Alert | Attentive, ready |
| 0.6 | Engaged | Actively processing |
| 0.8 | Energized | High activity, rapid processing |
| 1.0 | Intense | Maximum activation, urgent |

**Visual mapping:**
- Animation speed (breathing, rotation, particle velocity)
- Particle count/density
- Glow pulse frequency
- Ring rotation speed

---

### 2. Valence (V) — Sentiment/Confidence
**Range:** 0.0 (distressed) → 1.0 (confident/positive)

**Psychological basis:** Valence axis from Russell's Circumplex. In agent context, maps to confidence and how well the current task/interaction is going.

| Value | State | Description |
|-------|-------|-------------|
| 0.0 | Distressed | Error state, failure, confusion |
| 0.2 | Concerned | Uncertain, detecting problems |
| 0.4 | Cautious | Proceeding carefully |
| 0.6 | Neutral | Normal operation |
| 0.8 | Confident | Things going well |
| 1.0 | Elated | Success, task completed perfectly |

**Visual mapping:**
- Color temperature (cool/unstable → warm/stable)
- Motion smoothness (jittery → fluid)
- Scale/expansion (contracted → expanded)
- Emissive intensity balance

---

### 3. Openness (O) — Input/Output Direction
**Range:** 0.0 (fully receptive) → 1.0 (fully expressive)

**Psychological basis:** Inspired by flow states and communication direction. Not directly from circumplex but essential for agent interaction modeling.

| Value | State | Description |
|-------|-------|-------------|
| 0.0 | Absorbing | Deep listening, fully receptive |
| 0.2 | Receiving | Taking in input |
| 0.4 | Processing | Internal, bidirectional |
| 0.6 | Formulating | Preparing output |
| 0.8 | Expressing | Actively outputting |
| 1.0 | Projecting | Full broadcast mode |

**Visual mapping:**
- Particle flow direction (inward → outward)
- "Breathing" direction (inhale → exhale)
- Ring behavior (contracting → expanding)
- Face/eye focus (attentive inward → projecting outward)

---

## Coordinate Space Visualization

```
                    Valence (V)
                    Confident
                        │
                        │
           ┌────────────┼────────────┐
          ╱│           ╱│           ╱│
         ╱ │          ╱ │          ╱ │
        ╱  │         ╱  │         ╱  │
       ┌────────────┼────────────┐   │
       │   │        │   │        │   │
       │   │        │   │        │   │
Dormant│───│────────│───│────────│───│─── Arousal (A)
       │   │        │   │        │   │    Intense
       │   └────────│───┼────────│───┘
       │  ╱         │  ╱         │  ╱
       │ ╱          │ ╱          │ ╱
       │╱           │╱           │╱
       └────────────┼────────────┘
                    │
                    │
                Distressed

        Receptive ←───── Openness (O) ─────→ Expressive
        (into page)                          (out of page)
```

---

## Named Anchor States

These are recognizable emotional states that occupy specific regions of the cube:

| Name | A | V | O | Description | Use Case |
|------|---|---|---|-------------|----------|
| **Dormant** | 0.1 | 0.6 | 0.3 | Asleep, at rest | Idle/sleep mode |
| **Attentive** | 0.4 | 0.7 | 0.2 | Calm, ready, listening | Waiting for input |
| **Curious** | 0.5 | 0.7 | 0.1 | Interested, absorbing | User typing, receiving |
| **Contemplative** | 0.6 | 0.6 | 0.4 | Deep in thought | Processing/thinking |
| **Focused** | 0.7 | 0.7 | 0.5 | Concentrated work | Complex task execution |
| **Explaining** | 0.6 | 0.8 | 0.8 | Confident output | Responding with answer |
| **Enthusiastic** | 0.8 | 0.9 | 0.7 | Excited, positive | Great idea, success |
| **Satisfied** | 0.3 | 0.9 | 0.5 | Calm contentment | Task completed |
| **Concerned** | 0.5 | 0.3 | 0.3 | Worried, uncertain | Detecting issues |
| **Alarmed** | 0.8 | 0.2 | 0.4 | Alert, problem | Error detected |
| **Struggling** | 0.7 | 0.3 | 0.5 | Working hard, difficulty | Hard problem |
| **Recovering** | 0.4 | 0.4 | 0.4 | Stabilizing | After error, resetting |

---

## Mapping Legacy States

How current `GlyphState` values map to dimension coordinates:

| GlyphState | Arousal | Valence | Openness | Notes |
|------------|---------|---------|----------|-------|
| `idle` | 0.3 | 0.6 | 0.3 | Calm, neutral, slightly receptive |
| `listening` | 0.4 | 0.7 | 0.1 | Alert, positive, fully receptive |
| `thinking` | 0.6 | 0.6 | 0.4 | Engaged, neutral, internal |
| `responding` | 0.6 | 0.8 | 0.8 | Engaged, confident, expressive |
| `success` | 0.4 | 0.95 | 0.6 | Calm, elated, sharing |
| `error` | 0.7 | 0.15 | 0.4 | Activated, distressed, internal |
| `sleep` | 0.05 | 0.6 | 0.3 | Dormant, neutral, closed |

---

## Visual Property Mapping Functions

### Color Temperature
```typescript
// Valence drives color temperature
function getColorTemperature(v: number): { hue: number; saturation: number } {
  // Low valence: cooler, desaturated
  // High valence: warmer, vibrant
  return {
    hue: lerp(200, 45, v),        // Blue(200) → Gold(45)
    saturation: lerp(0.4, 0.8, v) // Muted → Vibrant
  };
}
```

### Animation Speed
```typescript
// Arousal drives animation tempo
function getAnimationSpeed(a: number): number {
  // Exponential curve for more dramatic high-arousal
  return 0.2 + Math.pow(a, 1.5) * 1.8;  // 0.2x → 2.0x
}
```

### Particle Behavior
```typescript
// Openness drives particle flow direction
function getParticleFlow(o: number): { direction: number; spread: number } {
  return {
    direction: lerp(-1, 1, o),  // -1 inward, +1 outward
    spread: 0.3 + o * 0.5       // Tighter when receptive, wider when expressive
  };
}
```

### Motion Stability
```typescript
// Valence affects motion smoothness
function getMotionNoise(v: number): number {
  // Low valence = jittery, high = smooth
  return lerp(0.15, 0.02, v);  // Noise amplitude
}
```

### Scale/Breathing
```typescript
// Combined: Arousal affects breath rate, Openness affects breath direction
function getBreathing(a: number, o: number, t: number): number {
  const rate = 0.5 + a * 2;           // Faster when aroused
  const direction = o > 0.5 ? 1 : -1; // Exhale vs inhale dominant
  const amplitude = 0.02 + a * 0.05;  // Bigger breaths when aroused

  return 1 + Math.sin(t * rate) * amplitude * direction;
}
```

---

## Implementation Notes

### Interface
```typescript
interface GlyphDimensions {
  arousal: number;   // 0-1
  valence: number;   // 0-1
  openness: number;  // 0-1
}

interface GlyphController {
  // Set dimensions directly
  setDimensions(dims: Partial<GlyphDimensions>): void;

  // Animate to target over duration
  transitionTo(dims: Partial<GlyphDimensions>, durationMs: number): void;

  // Jump to named anchor state
  setState(anchor: AnchorState): void;

  // Get current interpolated values
  getCurrentDimensions(): GlyphDimensions;
}
```

### Blending with Baked Animations
The GLB has baked animations for discrete states. We can:

1. **Blend animation weights** based on proximity to anchor points
2. **Layer procedural motion** on top of baked animations
3. **Use dimensions to modulate** baked animation playback speed/intensity

---

## Open Questions

1. Should we add a 4th dimension for **Dominance** (in control vs uncertain)?
2. How do we handle **transitions** - linear interpolation or eased curves?
3. Should **Openness** affect the face/eye direction more prominently?
4. Do we need **micro-expressions** - small random perturbations for liveliness?

---

## References

- Russell, J. A. (1980). A circumplex model of affect. Journal of Personality and Social Psychology.
- Plutchik, R. (1980). Emotion: A Psychoevolutionary Synthesis.
- Mehrabian, A. (1996). Pleasure-arousal-dominance: A general framework for describing and measuring individual differences in temperament.

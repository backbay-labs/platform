# BAIA: Spiritual Algorithmic Art Experience

> *"The symbol is the spell. The creation is the ritual. The activation is the release."*

## Vision

Transform Baia from a sigil generator into a **personal oracle for manifesting intention** — where each created sigil becomes a living 3D artifact on your desktop, breathing and pulsing as a constant reminder of your encoded desire.

---

## Part 1: The Psychological Framework

### Why This Works

**From Chaos Magic (Austin Osman Spare):**
> "Sigil magic bypasses your conscious mind (which doubts and resists) and speaks directly to your subconscious, which doesn't distinguish between symbol and reality."

The sigil creation ritual has 4 phases that map perfectly to UX:

| Phase | Traditional | Baia Implementation |
|-------|-------------|---------------------|
| **1. Intention** | Write desire in present tense | Text input → hash → seed |
| **2. Transformation** | Convert letters to abstract symbol | Procedural generation algorithm |
| **3. Charging** | Infuse with emotional energy | Animated construction (anticipation) |
| **4. Release** | "Fire and forget" | Burn animation → Desktop Cube spawn |

**From Sacred Geometry Research:**
- Fractals create "infinite depth" that mirrors looking inward
- Golden ratio (φ = 1.618) proportions feel inherently harmonious
- Slow, breathing animations bypass mental chatter
- Self-similar patterns activate pattern recognition + mystical experience networks

**From Game Psychology:**
- Variable reward (different outputs per seed) creates discovery dopamine
- Emergent rarity (some combinations produce special traits) drives exploration
- Progress visualization satisfies competence needs
- Streaks reward participation over completion

---

## Part 2: The Ritual Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │  1. INTENTION                                                       │   │
│   │                                                                     │   │
│   │  User types their desire:                                           │   │
│   │  ┌─────────────────────────────────────────────────────────────┐    │   │
│   │  │  "I am abundant and successful"                             │    │   │
│   │  └─────────────────────────────────────────────────────────────┘    │   │
│   │                                                                     │   │
│   │  Text is hashed to create a deterministic seed.                    │   │
│   │  Same intention = same sigil (personal symbol)                     │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                              │                                              │
│                              ▼                                              │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │  2. GENERATION (The Reveal)                                         │   │
│   │                                                                     │   │
│   │  Canvas is dark. Then:                                              │   │
│   │  - Lines begin drawing from center outward                         │   │
│   │  - Geometric shapes rotate and settle                              │   │
│   │  - Sacred geometry emerges over 3-5 seconds                        │   │
│   │                                                                     │   │
│   │  The ANTICIPATION of revelation creates emotional investment.      │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                              │                                              │
│                              ▼                                              │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │  3. CONTEMPLATION                                                   │   │
│   │                                                                     │   │
│   │  Sigil is complete. It now:                                         │   │
│   │  - Breathes (subtle scale pulse synced to ~60bpm)                  │   │
│   │  - Rotates slowly (meditative)                                      │   │
│   │  - Reveals infinite detail on zoom                                  │   │
│   │                                                                     │   │
│   │  Optional: Ambient drone synthesized from seed harmonics.          │   │
│   │                                                                     │   │
│   │  User can adjust style/complexity before activation.               │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                              │                                              │
│                              ▼                                              │
│   ┌─────────────────────────────────────────────────────────────────────┐   │
│   │  4. ACTIVATION (Release)                                            │   │
│   │                                                                     │   │
│   │  User clicks "ACTIVATE" button.                                     │   │
│   │                                                                     │   │
│   │  The sigil BURNS:                                                   │   │
│   │  - Edges glow hot (gold → white)                                   │   │
│   │  - Lines dissolve into particles                                    │   │
│   │  - Particles spiral and compress                                    │   │
│   │  - They coalesce into a glowing ORB                                │   │
│   │  - Orb flies OUT of the app window                                 │   │
│   │                                                                     │   │
│   │  ───────────────────────────────────────────────────────────────   │   │
│   │                                                                     │   │
│   │  A new SIGIL CUBE appears on the desktop.                          │   │
│   │  The sigil now lives there, breathing.                             │   │
│   │  Fire-and-forget: close Baia, the cube persists.                   │   │
│   └─────────────────────────────────────────────────────────────────────┘   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Part 3: The Sigil Cube (Desktop Artifact)

### Concept

When a sigil is activated, it spawns as a **SigilCube** — a 3D glass cube containing the encoded sigil, rendered as a persistent desktop widget using the existing `ScopeBox` architecture.

### Visual Design

Adapted from `packages/ui/src/components/three/ScopeBox/`:

```
                    ┌───────────────────────┐
                   /                       /│
                  /   ┌───────────────┐   / │
                 /    │               │  /  │
                /     │    SIGIL      │ /   │
               /      │   GEOMETRY    │/    │
              ├───────┴───────────────┤     │
              │                       │     │
              │    Glowing edges      │     │
              │    Glass interior     │    /
              │    Floating sigil     │   /
              │                       │  /
              │    Rotating slowly    │ /
              └───────────────────────┴/

       SIGIL_CUBE_001
       "I am abundant..."
       Created: 2026-01-16
       Rarity: RARE (Radial6 + Eye)
```

### SigilCube States

| State | Behavior |
|-------|----------|
| **Idle** | Slow rotation, gentle breathing pulse, sigil floats at center |
| **Hovered** | Scale up 1.03x, glow intensifies, show intention preview |
| **Active** | Faster pulse, emit particles, label glitches |
| **Resonating** | When multiple cubes share traits, they pulse in sync |

### Technical Implementation

```typescript
// Sigil Cube Component (adapting ScopeBox)
interface SigilCubeProps {
  sigil: {
    id: string;
    seed: string;
    intention: string;          // Original text
    style: 'gothic' | 'circuit' | 'runic' | 'organic';
    complexity: number;
    traits: SigilTraits;
    createdAt: Date;
    geometry: SigilGeometry;    // Pre-computed SVG paths or vertices
  };
  position: [number, number];   // Desktop grid position
  onActivate?: () => void;      // Re-open in Baia
  onDismiss?: () => void;       // Send to grimoire
}

// The cube renders with:
// - Glass slab volume (meshPhysicalMaterial with transmission)
// - Wireframe edges (glow color based on sigil palette)
// - Floating sigil geometry at center (2D paths extruded or 3D)
// - Animated nodes representing sigil traits
// - Html overlay with intention text + creation date
```

### Desktop Integration

The SigilCube lives as a **desktop icon** in the BackBay OS:

```typescript
// In DesktopIcon.tsx / IconGrid.tsx
interface SigilDesktopIcon {
  type: 'sigil-cube';
  sigilId: string;
  position: GridPosition;
  // When rendered, instead of a static icon,
  // it shows a mini 3D preview (like a live widget)
}
```

**Behavior:**
- Cubes appear where the user created them (or in a "Sigil Zone")
- Clicking opens the cube full-screen with detailed view
- Right-click → "Send to Grimoire" (archive)
- Right-click → "Meditate" (fullscreen contemplation mode)
- Cubes can be dragged and arranged
- Cubes persist across sessions (localStorage → eventually sync)

---

## Part 4: Sigil Generation Algorithm

### Core Approach

The sigil is constructed from **layered sacred geometry** modulated by the seed:

```typescript
interface SigilGeometry {
  // Layer 1: Foundation Circle
  baseRadius: number;

  // Layer 2: Primary Structure
  primaryShape: 'triangle' | 'square' | 'pentagon' | 'hexagon' | 'octagon';
  primaryRotation: number;

  // Layer 3: Secondary Elements
  innerCircles: number;           // 0-3
  concentricRings: number;        // 0-2

  // Layer 4: Glyph Lines
  lineCount: number;              // 3-12
  lineComplexity: number;         // Bezier control point variance

  // Layer 5: Detail Elements
  nodePositions: Vector2[];       // Intersection/junction points
  runicMarks: RunicMark[];        // Style-specific symbols

  // Layer 6: Special Elements (rare)
  specialElement?: 'eye' | 'spiral' | 'star' | 'void' | 'flame' | 'crown';
}
```

### Generation Pipeline

```
intention text
      │
      ▼
   hash(text) → seed (64-bit)
      │
      ▼
   PRNG(seed) → deterministic random stream
      │
      ├──────────────────────────────────────┐
      │                                      │
      ▼                                      ▼
  style modifiers                     complexity multiplier
  (gothic: more curves)               (1-10 → affects line count,
  (circuit: 90° angles)                detail density)
  (runic: angular, sparse)
  (organic: flowing, dense)
      │                                      │
      └──────────────────────────────────────┘
                      │
                      ▼
              Build Geometry Layers
                      │
                      ▼
              Detect Emergent Traits
                      │
                      ▼
              Render to SVG/Canvas
```

### Style Personalities

| Style | Visual Characteristics | Generation Rules |
|-------|----------------------|------------------|
| **Gothic** | Cathedral rose windows, illuminated manuscript borders, fractal tracery | Curves preferred, nested circles, ornate nodes |
| **Circuit** | PCB traces, 90° angles, node clusters | Straight lines, grid-aligned, LED glow nodes |
| **Runic** | Elder Futhark geometry, bind-rune combinations, carved aesthetic | Angular only, sparse, intersection emphasis |
| **Organic** | Nautilus spirals, flower petals, Fibonacci | Flowing curves, golden ratio, growth animation |

### Emergent Rarity System

Some seed + style + complexity combinations produce rare traits:

```typescript
interface SigilTraits {
  // Symmetry (detected, not designed)
  symmetry: 'none' | 'bilateral' | 'radial4' | 'radial6' | 'radial8' | 'perfect';

  // Element counts
  glyphCount: number;             // Lines/shapes in sigil
  nodeCount: number;              // Intersection points

  // Structural features
  hasInnerCircle: boolean;        // ~30% probability
  hasOuterRing: boolean;          // ~40% probability
  hasRunicMarks: boolean;         // ~15% probability, higher in Runic style
  hasConcentric: boolean;         // ~25% probability

  // Rare elements (~5% each)
  specialElement?: 'eye' | 'spiral' | 'star' | 'void' | 'flame' | 'crown';
}

// Rarity Tiers
const RARITY_TIERS = {
  common:    { traits: 0-1,  color: 'steel',   label: 'COMMON' },
  uncommon:  { traits: 2,    color: 'cyan',    label: 'UNCOMMON' },
  rare:      { traits: 3,    color: 'gold',    label: 'RARE' },
  legendary: { traits: 4+,   color: 'magenta', label: 'LEGENDARY' },
  mythic:    { special: true, symmetry: 'perfect', color: 'white', label: 'MYTHIC' }
};
```

**The discovery of a rare sigil creates genuine excitement** — the variable reward mechanism that makes exploration addictive.

---

## Part 5: Engagement Layer

### Daily Seed

Each day has a universal seed derived from the date:

```typescript
const getDailySeed = () => {
  const today = new Date().toISOString().split('T')[0]; // "2026-01-16"
  return hash(`backbay:daily:${today}`);
};
```

**Daily Sigil:**
- Visible on the Baia home screen
- "Today's sigil is RARE — 3 traits!"
- Creates shared experience (users discover same rarity together)
- Encourages daily return

### Generation Streak

Track consecutive days of sigil creation:

```
🔥 STREAK: 7 days

Day 1: ◈
Day 2: ◈
Day 3: ◈ ★ (Rare!)
Day 4: ◈
Day 5: ◈
Day 6: ◈
Day 7: ◈ ◈ (Two created!)
```

**Participation over completion:** Just opening Baia and generating *any* sigil counts. No judgment on how long you meditated.

### Trait Catalog

Discovery log of found traits:

```
TRAIT CATALOG
─────────────────────────────────────
◉ SYMMETRY
  ☑ None (common)
  ☑ Bilateral (uncommon)
  ☑ Radial4 (rare)
  ☐ Radial6 (rare)
  ☐ Radial8 (legendary)
  ☐ Perfect (mythic)

◉ SPECIAL ELEMENTS
  ☑ Eye (discovered 2026-01-12)
  ☐ Spiral
  ☐ Star
  ☐ Void
  ☐ Flame
  ☐ Crown

Progress: 8/24 (33%)
```

### Grimoire (Archive)

Hidden by default to support "fire-and-forget":

```typescript
interface Grimoire {
  sigils: ArchivedSigil[];

  // Statistics
  totalCreated: number;
  rarestFound: RarityTier;
  streakRecord: number;

  // Access control
  isLocked: boolean;  // "Forget" mode — can't check on sigils
  lockUntil?: Date;   // Optional time-lock
}
```

**Design principle:** The grimoire is not the main view. Users should *forget* about their sigils after activation. The desktop cube is the reminder, not active checking.

---

## Part 6: Audio Integration (Optional)

### Seed-Derived Drones

Each sigil can have an ambient tone:

```typescript
const generateSigilTone = (seed: string) => {
  const rng = PRNG(seed);

  // Base frequency in harmonic series
  const baseFreq = 110 * (1 + rng() * 0.5); // 110-165 Hz (A2 range)

  // Overtones at harmonic ratios
  const harmonics = [
    baseFreq,
    baseFreq * 1.5,    // Perfect fifth
    baseFreq * 2,      // Octave
    baseFreq * 2.5,    // Major third + octave
  ];

  return {
    frequencies: harmonics,
    modulation: rng() * 0.1, // Subtle wavering
    attack: 2,               // Slow fade in
    release: 3,              // Slow fade out
  };
};
```

**When contemplating a sigil:**
- Drone fades in over 2 seconds
- Subtle modulation synced to breathing pulse
- Creates hypnotic, meditative state

---

## Part 7: ARG Integration

### Intercepts Deliver Seeds

The BackBay ARG intercept system can deliver special seeds:

```typescript
interface BaiaSeedPayload {
  seed: string;
  source: 'intercept' | 'daily' | 'user';
  narrativeHint?: string;  // "The Archive whispers a number..."
  expiresAt?: Date;        // Limited-time seeds
}
```

**Narrative example:**
> INTERCEPT RECEIVED
> Source: [REDACTED]
>
> "They buried a symbol in the firmware. Seed: 7734201.
> Generate it before they patch the leak."

### Seed Discovery Puzzles

Certain story beats could require finding specific seeds that produce specific traits:

> "Find a sigil with the Eye. The watchers will know their own."

This turns sigil generation into active gameplay — exploring seeds for treasure.

---

## Part 8: Implementation Phases

### Phase 1: Core Experience ✦ MVP
**Goal:** Working sigil generation with spiritual UX

- [ ] Procedural sigil generation algorithm (SVG/Canvas)
- [ ] Text-to-seed hashing (SHA-256 → BigInt → PRNG)
- [ ] Animated construction (lines drawing in over 3-5s)
- [ ] Breathing/pulse idle animation
- [ ] Style/complexity/color controls (existing UI)

### Phase 2: Ritual Depth
**Goal:** Complete the spiritual loop

- [ ] Burn/dissolve activation animation
- [ ] Trait detection system
- [ ] Rarity tier display
- [ ] Audio drone synthesis (Web Audio API)
- [ ] Contemplation mode (fullscreen, minimal UI)

### Phase 3: Desktop Cubes
**Goal:** Sigils become persistent artifacts

- [ ] SigilCube component (port/adapt ScopeBox)
- [ ] Desktop icon integration
- [ ] Cube persistence (localStorage)
- [ ] Cube interaction (click, right-click menu)
- [ ] Grimoire archive view

### Phase 4: Engagement Layer
**Goal:** Reasons to return

- [ ] Daily seed system
- [ ] Generation streak tracking
- [ ] Trait catalog / discovery log
- [ ] Share card generation (PNG export)

### Phase 5: ARG Integration
**Goal:** Narrative-driven seeds

- [ ] Intercept → seed delivery pipeline
- [ ] Special narrative seeds
- [ ] Seed puzzle system

---

## Part 9: Technical References

### Existing Code to Adapt

From `segrada-medica/packages/ui/src/components/three/`:

| Component | Adapt For |
|-----------|----------|
| `ScopeBox/ScopeBox.tsx` | SigilCube container, glass slab, wireframe |
| `ScopeBox/AnimatedNode.tsx` | Trait indicators orbiting the sigil |
| `ScopeBox/useIntroSequence.ts` | Burn → Cube spawn animation state machine |
| `OutOfScopeScene.tsx` | Fullscreen contemplation mode |
| `Glyph/GlyphObject.tsx` | Material customization patterns |

### Dependencies Needed

```json
{
  "@react-three/fiber": "^8.x",
  "@react-three/drei": "^9.x",
  "three": "^0.160.x",
  "seedrandom": "^3.x"   // Or custom PRNG
}
```

### Key Algorithms

1. **Text → Seed:** SHA-256 hash, take first 64 bits as BigInt
2. **PRNG:** Mulberry32 or similar from seed
3. **Sigil Construction:** Layered SVG path generation
4. **Trait Detection:** Post-generation analysis of geometry
5. **Rarity Calculation:** Count traits, check special conditions

---

## Part 10: Success Metrics

| Metric | Target | Rationale |
|--------|--------|-----------|
| Daily return rate | 40%+ | Streak + daily seed should drive this |
| Sigils per session | 3+ | Discovery/exploration is fun |
| Avg contemplation time | 30s+ | Spiritual depth working |
| Desktop cubes active | 2+ per user | Artifacts are valued |
| Trait catalog completion | 50%+ attempt | Collection drive engaged |

---

## Appendix A: Visual References

**Gothic Style:**
- Cathedral rose windows
- Illuminated manuscript borders (Book of Kells)
- Art Nouveau organic curves

**Circuit Style:**
- PCB trace artwork
- Cyberpunk circuit aesthetics
- Tron identity disc

**Runic Style:**
- Elder Futhark letterforms
- Nordic bind-runes
- Stone-carved aesthetic

**Organic Style:**
- Sacred geometry (Flower of Life, Metatron's Cube)
- Fibonacci spirals in nature
- Mandala traditions

---

## Appendix B: Psychological Safety

This system is designed for **positive use only**:

1. **Intentions must be self-directed** — "I am..." not "They will..."
2. **No harm framing** — Input sanitization prevents negative language
3. **Empowerment focus** — Tool for self-reflection, not manipulation
4. **Fire-and-forget** — Reduces obsessive checking behavior
5. **No gambling mechanics** — Rarity is discovery, not betting

The spiritual framing is opt-in and never required. Users who just want cool generative art get that experience without the ritual language.

---

*"Your will is now visible, active, and manifesting."*

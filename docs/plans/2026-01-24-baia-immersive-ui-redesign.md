# BAIA Immersive UI Redesign: Functional Immersion

> **Design Document — January 24, 2026**
> *Transform every element while keeping layout. The void breathes through every pixel.*

---

## Design Philosophy

> "Every pixel breathes with the epoch. Every interaction feels like magic. The void is alive, but you always know what to do."

The current BAIA UI has solid functionality but feels like a form app. This redesign transforms it into an immersive experience where:
- The epoch IS the environment, not just a sidebar indicator
- Every control feels magical while remaining intuitive
- Audio and visual are tightly coupled
- The void is alive with constant subtle motion

---

## Current State Analysis

**What exists:**
- EpochThemeProvider wraps everything (underutilized)
- BurnAnimation has 600+ particle Canvas 2D (proves particles work)
- SigilCube has R3F 3D with Stars (proves WebGL works)
- useSigilAudio for sigil tones (can extend for visual coupling)
- Epoch CSS variables wired up (just need visual manifestation)
- Animation profiles (Clockwork, Ritual, Compute, Stealth)

**What's missing:**
- Ambient background motion
- Transformed controls (still native radio/slider)
- Glass morphism panels
- Audio-reactive visual elements
- Micro-interactions throughout

---

## Design Specifications

### 1. Ambient Background Layer

**Component:** `EpochParticles`

**Behavior:**
- Full-viewport Canvas 2D behind all UI
- 200-400 particles (density from `--epoch-energy`)
- Colors: `--epoch-glow` with opacity variation
- Movement: Slow drift + tempo-synced pulse
- Particles respawn at edges, creating infinite flow

**Technical Approach:**
```typescript
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
  phase: number; // For tempo sync
}

// 52 BPM = 1 beat every 1.154s = 1154ms
// Particles pulse opacity on beat
// Drift speed scales with energy
```

**File:** `apps/backbay/client/web/src/components/apps/Baia/atmosphere/EpochParticles.tsx`

---

### 2. Container Breathing

**Apply to:** Main `Container` styled component

**Effect:**
- Subtle scale oscillation: `scale(0.998)` → `scale(1.002)`
- Duration synced to tempo: `calc(60000ms / var(--epoch-tempo))`
- Easing: `ease-in-out`

**CSS:**
```css
@keyframes breathe {
  0%, 100% { transform: scale(0.998); }
  50% { transform: scale(1.002); }
}

animation: breathe var(--epoch-breath-duration) ease-in-out infinite;
```

**Border glow:**
- `box-shadow: inset 0 0 100px rgba(epoch-primary, 0.03)`
- Pulses with breathing

---

### 3. Glass Panel Sidebar

**Replace:** Current `Sidebar` styled component

**Styling:**
```css
background: rgba(from var(--epoch-void) r g b / 0.85);
backdrop-filter: blur(12px);
border-left: 1px solid rgba(from var(--epoch-primary) r g b / 0.2);
box-shadow:
  -20px 0 60px rgba(0, 0, 0, 0.3),
  inset 1px 0 0 rgba(255, 255, 255, 0.05);
```

**Section dividers:**
- Replace hard borders with gradient lines
- `background: linear-gradient(90deg, transparent, var(--epoch-primary), transparent)`
- Height: 1px, opacity: 0.3

---

### 4. Transformed Controls

#### 4a. OrbSelector (replaces RadioGroup)

**Component:** `OrbSelector`

**Visual:**
- Horizontal row of circular orbs
- Each orb: 24px diameter, glowing border
- Active: 28px, brighter, particle ring orbiting
- Hover: scale(1.1), emit particles

**Props:**
```typescript
interface OrbSelectorProps<T> {
  options: { value: T; label: string; color?: string }[];
  value: T;
  onChange: (value: T) => void;
  showLabel?: boolean;
}
```

**Animation:**
- Active orb has rotating conic-gradient border
- Transition: spring physics (react-spring or motion)

**File:** `apps/backbay/client/web/src/components/apps/Baia/controls/OrbSelector.tsx`

---

#### 4b. EpochSlider (replaces native range)

**Component:** `EpochSlider`

**Visual:**
- Custom track with runic notch marks at each value
- Track fills with gradient as value increases
- Glowing thumb (12px circle)
- Thumb leaves fading trail on drag
- Value tooltip appears on hover/drag

**Structure:**
```tsx
<SliderContainer>
  <SliderTrack $value={value} $max={max}>
    {[...Array(max)].map((_, i) => (
      <Notch key={i} $active={i < value} />
    ))}
  </SliderTrack>
  <SliderThumb $value={value} />
  <SliderTrail /> {/* Fading afterimage */}
</SliderContainer>
```

**File:** `apps/backbay/client/web/src/components/apps/Baia/controls/EpochSlider.tsx`

---

#### 4c. RuneToggle (replaces ModeBar buttons)

**Component:** `RuneToggle`

**Visual:**
- Replace text tabs with symbolic icons
- GENERATE: Circle with radiating lines (sun/star)
- DRAW: Stylus/pen stroke
- HYBRID: Overlapping shapes
- UPLOAD: Arrow entering portal

**Animation:**
- Active: Icon rotates slowly, glow aura
- Inactive: Dimmed (opacity 0.4)
- Transition: Morph between states

**File:** `apps/backbay/client/web/src/components/apps/Baia/controls/RuneToggle.tsx`

---

### 5. Intention Input Transformation

**Component:** `WhisperInput`

**Visual:**
- Floating above canvas (not in IntentionBar)
- Semi-transparent background with blur
- No visible border until focus
- Cursor: small glowing rune (custom caret)

**Behavior:**
- Placeholder fades in/out slowly (2s cycle)
- Characters reveal with subtle fade (50ms each)
- On Enter: text "disperses" into particles before generation

**Focus state:**
- Border fades in as glow
- Placeholder fades out
- Subtle scale up (1.02)

**Structure:**
```tsx
<WhisperContainer>
  <Placeholder $visible={!value && !focused}>
    {placeholderText}
  </Placeholder>
  <HiddenInput
    value={value}
    onChange={onChange}
  />
  <DisplayText>
    {value.split('').map((char, i) => (
      <Char key={i} style={{ animationDelay: `${i * 50}ms` }}>
        {char}
      </Char>
    ))}
  </DisplayText>
  <RuneCursor $visible={focused} />
</WhisperContainer>
```

**File:** `apps/backbay/client/web/src/components/apps/Baia/controls/WhisperInput.tsx`

---

### 6. Enhanced Epoch Indicator

**Location:** Top-right corner (promote from sidebar)

**Visual:**
- Epoch name: Display font with text glow
- Day progress: Circular arc (SVG)
- Mood: Color temperature of glow shifts
- Compact by default, expands on hover

**Expanded view:**
- Palette preview (5 color swatches)
- Energy/tempo bars
- Lunar phase icon
- Next major shift countdown

**File:** Already exists at `EpochIndicator.tsx` - enhance it

---

### 7. Sigil Canvas Enhancement

**Empty state:**
- Pulsing concentric rings at center
- Epoch-colored, very subtle (opacity 0.1)
- Speed synced to tempo
- Prompt text: "Enter your intention above"

**Active state:**
- Sigil glow extends beyond bounds (feGaussianBlur)
- Subtle animated grid behind (dots at intersections)
- Completion: radial pulse outward

**Modify:** `SigilCanvas.tsx`

---

### 8. Audio-Visual Coupling

**AtmosphereControls enhancement:**
- Small waveform visualization behind button
- Reacts to actual audio output (AnalyserNode)
- Volume slider: custom EpochSlider
- When audio plays: particles globally react (speed/brightness bump)

**Implementation:**
- Use Web Audio API `AnalyserNode.getByteFrequencyData()`
- Map bass frequencies to particle behavior
- Subtle enough not to distract

---

### 9. Micro-Interactions

**Buttons:**
- Hover: translateY(-2px), shadow deepens
- Press: translateY(1px), scale(0.98)
- Release: spring back (motion library)

**Focus states:**
- Custom glow ring (no browser default)
- Color matches epoch-accent

**Tooltips:**
- Fade in from void (not pop)
- Semi-transparent, blurred background
- Positioned intelligently

**Scrollbar (sidebar):**
- Width: 4px
- Track: transparent
- Thumb: epoch-primary with glow
- Hover: thumb widens to 6px

---

## Implementation Plan

### Phase A: Ambient Foundation
**Duration:** 2-3 days
**Files to create/modify:**

| Task | File | Description |
|------|------|-------------|
| A1 | `atmosphere/EpochParticles.tsx` | Canvas 2D particle background |
| A2 | `atmosphere/useEpochParticles.ts` | Hook for particle system logic |
| A3 | `atmosphere/index.ts` | Barrel export |
| A4 | `Baia.tsx` | Add breathing animation to Container |
| A5 | `Baia.tsx` | Convert Sidebar to glass panel |
| A6 | `Baia.tsx` | Integrate EpochParticles as background |

**Tests:**
- `atmosphere/__tests__/EpochParticles.test.tsx`
- Visual regression test

---

### Phase B: Control Transformation
**Duration:** 3-4 days
**Files to create/modify:**

| Task | File | Description |
|------|------|-------------|
| B1 | `controls/OrbSelector.tsx` | Glowing orb selection component |
| B2 | `controls/OrbSelector.test.tsx` | Unit tests |
| B3 | `controls/EpochSlider.tsx` | Custom runic slider |
| B4 | `controls/EpochSlider.test.tsx` | Unit tests |
| B5 | `controls/RuneToggle.tsx` | Icon-based mode selector |
| B6 | `controls/RuneToggle.test.tsx` | Unit tests |
| B7 | `controls/index.ts` | Barrel export |
| B8 | `Baia.tsx` | Replace RadioGroup → OrbSelector |
| B9 | `Baia.tsx` | Replace Slider → EpochSlider |
| B10 | `Baia.tsx` | Replace ModeBar → RuneToggle |

---

### Phase C: Input & Canvas Polish
**Duration:** 2-3 days
**Files to create/modify:**

| Task | File | Description |
|------|------|-------------|
| C1 | `controls/WhisperInput.tsx` | Floating magical input |
| C2 | `controls/WhisperInput.test.tsx` | Unit tests |
| C3 | `Baia.tsx` | Replace IntentionInput → WhisperInput |
| C4 | `SigilCanvas.tsx` | Add empty state animation |
| C5 | `SigilCanvas.tsx` | Enhanced glow/completion effects |
| C6 | `EpochIndicator.tsx` | Promote to corner, add expanded view |

---

### Phase D: Audio-Visual & Polish
**Duration:** 2-3 days
**Files to create/modify:**

| Task | File | Description |
|------|------|-------------|
| D1 | `atmosphere/useAudioReactive.ts` | Hook for audio → visual sync |
| D2 | `AtmosphereControls.tsx` | Add waveform visualization |
| D3 | `atmosphere/EpochParticles.tsx` | Wire audio reactivity |
| D4 | All controls | Add micro-interactions |
| D5 | `styles/epoch-scrollbar.css` | Custom scrollbar styles |
| D6 | Integration testing | Full flow testing |
| D7 | Performance audit | Ensure 60fps, optimize if needed |

---

## File Structure (After Implementation)

```
apps/backbay/client/web/src/components/apps/Baia/
├── Baia.tsx                      # Main component (modified)
├── SigilCanvas.tsx               # Enhanced with empty state
├── BurnAnimation.tsx             # Existing (unchanged)
├── EpochIndicator.tsx            # Enhanced, promoted
├── AtmosphereControls.tsx        # Enhanced with waveform
├── atmosphere/
│   ├── index.ts
│   ├── EpochParticles.tsx        # NEW: Background particles
│   ├── useEpochParticles.ts      # NEW: Particle system hook
│   ├── useAudioReactive.ts       # NEW: Audio-visual sync
│   └── __tests__/
│       └── EpochParticles.test.tsx
├── controls/
│   ├── index.ts
│   ├── OrbSelector.tsx           # NEW: Glowing orb selector
│   ├── EpochSlider.tsx           # NEW: Runic slider
│   ├── RuneToggle.tsx            # NEW: Mode rune icons
│   ├── WhisperInput.tsx          # NEW: Floating magical input
│   └── __tests__/
│       ├── OrbSelector.test.tsx
│       ├── EpochSlider.test.tsx
│       ├── RuneToggle.test.tsx
│       └── WhisperInput.test.tsx
├── DrawCanvas/                   # Existing (unchanged)
├── FileUpload/                   # Existing (unchanged)
├── SigilCube/                    # Existing (unchanged)
└── hooks/                        # Existing (unchanged)
```

---

## CSS Variable Usage

All new components must use epoch CSS variables:

```css
/* Colors */
--epoch-primary
--epoch-secondary
--epoch-accent
--epoch-void
--epoch-glow

/* Animation */
--epoch-tempo       /* BPM, e.g., 52 */
--epoch-energy      /* 0-1 */
--epoch-duration    /* Derived: 60000 / tempo ms */

/* Derived (add to EpochThemeProvider) */
--epoch-breath-duration: calc(60000ms / var(--epoch-tempo));
--epoch-pulse-scale: calc(0.98 + (var(--epoch-energy) * 0.04));
```

---

## Performance Considerations

1. **Particle system:** Use requestAnimationFrame, not setInterval
2. **Canvas:** Single canvas for particles, not multiple layers
3. **CSS animations:** Prefer CSS over JS for simple animations
4. **will-change:** Apply to animated elements, remove when static
5. **Throttle:** Audio analysis to 30fps max (enough for visual sync)
6. **Lazy load:** R3F components only when needed

**Target:** 60fps on mid-range devices (2020 laptop)

---

## Testing Strategy

1. **Unit tests:** Each new component with React Testing Library
2. **Visual regression:** Storybook stories for each control state
3. **Integration:** Full Baia flow (input → generate → activate)
4. **Performance:** Lighthouse audit, Chrome DevTools profiling
5. **Cross-epoch:** Test with different epoch states (high/low energy, different palettes)

---

## Success Criteria

| Metric | Target |
|--------|--------|
| First impression | "Wow" factor - feels alive immediately |
| Usability | All existing functionality preserved |
| Performance | 60fps sustained during generation |
| Epoch expression | Visibly different across epochs |
| Audio-visual sync | Noticeable but not distracting |

---

## Appendix: Design Inspirations

- **Awwwards** immersive experiences
- **Game UI** (Destiny 2 cursor, Diablo 4 menus)
- **Meditation apps** (Headspace breathing animations)
- **Demo scene** (Shadertoy particle fields)
- **Tyler Hobbs generative art** (organic movement)

---

## Next Steps

1. Review this plan
2. Set up feature branch: `feature/baia-immersive-ui`
3. Begin Phase A: EpochParticles component
4. Iterate based on visual review

---

*This design transforms BAIA from a sigil generator into a living magical interface where the epoch breathes through every interaction.*

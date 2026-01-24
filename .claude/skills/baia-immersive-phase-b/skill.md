# BAIA Immersive UI - Phase B: Control Transformation

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement workstreams in parallel.

## Overview

Transform all generic form controls into magical, epoch-aware components. Radio buttons become glowing orbs. Sliders become runic tracks with trailing thumbs. Mode tabs become symbolic runes.

**Duration:** 3-4 days
**Working directory:** `.worktrees/baia-immersive-b` or `apps/backbay/client/web/`
**Branch:** `feature/baia-immersive-b`
**Depends on:** Phase A (glass panel foundation)

## Prerequisites

- Phase A complete (glass sidebar, particles)
- Epoch CSS variables available
- motion library installed (framer-motion alternative)

## Outcomes (CRITICAL - Must Be Observable)

1. **OrbSelector:** Style/palette selections are glowing orbs, not radio buttons
2. **EpochSlider:** Complexity slider has runic notches and trailing thumb
3. **RuneToggle:** Mode tabs are symbolic icons with glow effects
4. **Epoch-reactive:** All controls respond to epoch color changes
5. **Micro-interactions:** Hover/press states feel magical

**Screenshot verification points:**
- Sidebar controls are clearly transformed (no native HTML controls visible)
- Active states have glow/particle effects
- Interactions feel responsive and magical

---

## Workstreams (Execute in Parallel with Subagents)

### Workstream B1: OrbSelector Component

**Location:** `apps/backbay/client/web/src/components/apps/Baia/controls/`
**Type:** library

**Task 1: Create OrbSelector component**

Create `OrbSelector.tsx`:

```typescript
interface OrbOption<T> {
  value: T;
  label: string;
  color?: string;      // Override color for palette selector
  icon?: ReactNode;    // Optional icon inside orb
}

interface OrbSelectorProps<T extends string> {
  options: OrbOption<T>[];
  value: T;
  onChange: (value: T) => void;
  showLabels?: boolean;  // Show text labels below orbs
  size?: 'sm' | 'md' | 'lg';  // 20px | 28px | 36px
}
```

**Visual specification:**
- Orbs arranged horizontally with 8px gap
- Inactive: 20-28px circle, border `--epoch-primary` at 30% opacity
- Active: scale(1.15), full opacity border, rotating conic gradient
- Hover: scale(1.1), brightness increase
- Press: scale(0.95)

**CSS structure:**
```typescript
const Orb = styled.button<{ $active: boolean; $color?: string }>`
  width: ${props => props.$size === 'lg' ? '36px' : props.$size === 'sm' ? '20px' : '28px'};
  height: ${props => /* same */};
  border-radius: 50%;
  border: 2px solid ${props => props.$active
    ? (props.$color || 'var(--epoch-primary)')
    : 'rgba(from var(--epoch-primary) r g b / 0.3)'};
  background: ${props => props.$active
    ? `radial-gradient(circle, ${props.$color || 'var(--epoch-glow)'} 0%, transparent 70%)`
    : 'transparent'};
  cursor: pointer;
  transition: all 0.2s ease;
  position: relative;

  ${props => props.$active && css`
    transform: scale(1.15);
    box-shadow: 0 0 12px ${props.$color || 'var(--epoch-glow)'};

    &::before {
      content: '';
      position: absolute;
      inset: -4px;
      border-radius: 50%;
      border: 1px solid transparent;
      background: conic-gradient(from 0deg, transparent, var(--epoch-primary), transparent) border-box;
      mask: linear-gradient(#fff 0 0) padding-box, linear-gradient(#fff 0 0);
      mask-composite: exclude;
      animation: rotate 3s linear infinite;
    }
  `}

  &:hover:not(:disabled) {
    transform: scale(1.1);
    filter: brightness(1.2);
  }

  &:active:not(:disabled) {
    transform: scale(0.95);
  }
`;
```

**Task 2: Add particle ring for active state**

Active orb has tiny particles orbiting (CSS only, not canvas):

```typescript
const ParticleRing = styled.div`
  position: absolute;
  inset: -8px;
  border-radius: 50%;
  background: radial-gradient(circle at 50% 0%, var(--epoch-glow) 2px, transparent 3px);
  animation: orbit 4s linear infinite;

  @keyframes orbit {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
`;
```

**Task 3: Write tests**

Create `__tests__/OrbSelector.test.tsx`:
- Test renders all options
- Test click triggers onChange
- Test active state styling
- Test keyboard navigation (arrow keys)

**Outputs:**
- `OrbSelector` component
- Exported from `controls/index.ts`

---

### Workstream B2: EpochSlider Component

**Location:** `apps/backbay/client/web/src/components/apps/Baia/controls/`
**Type:** library

**Task 1: Create EpochSlider component**

Create `EpochSlider.tsx`:

```typescript
interface EpochSliderProps {
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
  showNotches?: boolean;    // Show tick marks at each value
  showValue?: boolean;      // Show value tooltip
  label?: string;
}
```

**Visual specification:**
- Custom track: 4px height, rounded, gradient fill up to value
- Notch marks: small vertical lines at each integer value
- Thumb: 14px circle with glow, leaves fading trail on drag
- Value tooltip: appears on hover/drag above thumb

**Structure:**
```tsx
<SliderContainer>
  <SliderLabel>{label}</SliderLabel>
  <SliderTrack>
    <SliderFill $percent={(value - min) / (max - min) * 100} />
    {showNotches && Array.from({ length: max - min + 1 }).map((_, i) => (
      <Notch key={i} $position={(i / (max - min)) * 100} $active={min + i <= value} />
    ))}
    <SliderThumb
      $position={(value - min) / (max - min) * 100}
      style={{ '--thumb-glow': 'var(--epoch-glow)' }}
    />
    <SliderTrail $visible={isDragging} />
  </SliderTrack>
  {showValue && <ValueTooltip $visible={isHovering || isDragging}>{value}</ValueTooltip>}
  <HiddenInput type="range" min={min} max={max} value={value} onChange={...} />
</SliderContainer>
```

**Task 2: Implement drag with trail effect**

```typescript
const [isDragging, setIsDragging] = useState(false);
const [trailPositions, setTrailPositions] = useState<number[]>([]);

// On drag, record positions
useEffect(() => {
  if (isDragging) {
    setTrailPositions(prev => [...prev.slice(-5), value]); // Keep last 5 positions
  } else {
    setTrailPositions([]);
  }
}, [value, isDragging]);

// Trail renders as fading circles at previous positions
```

**Task 3: Write tests**

Create `__tests__/EpochSlider.test.tsx`:
- Test value changes on drag
- Test notches render correctly
- Test keyboard control (arrow keys)

**Outputs:**
- `EpochSlider` component
- Exported from `controls/index.ts`

---

### Workstream B3: RuneToggle Component

**Location:** `apps/backbay/client/web/src/components/apps/Baia/controls/`
**Type:** library

**Task 1: Create mode icons**

Create `ModeIcons.tsx` with SVG icons for each mode:

```typescript
export const GenerateIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    {/* Sun/star with radiating lines */}
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
    <path d="M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
  </svg>
);

export const DrawIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    {/* Stylus/pen */}
    <path d="M4 20l1.5-4.5L17.5 3.5l3 3L8.5 18.5 4 20z" />
    <path d="M15 5.5l3 3" />
  </svg>
);

export const HybridIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    {/* Overlapping shapes */}
    <circle cx="9" cy="9" r="6" />
    <circle cx="15" cy="15" r="6" />
  </svg>
);

export const UploadIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    {/* Arrow entering portal */}
    <path d="M12 16V4M12 4l-4 4M12 4l4 4" />
    <path d="M4 14v4a2 2 0 002 2h12a2 2 0 002-2v-4" />
  </svg>
);
```

**Task 2: Create RuneToggle component**

Create `RuneToggle.tsx`:

```typescript
interface RuneOption<T> {
  value: T;
  icon: ReactNode;
  label: string;  // For accessibility
}

interface RuneToggleProps<T extends string> {
  options: RuneOption<T>[];
  value: T;
  onChange: (value: T) => void;
}
```

**Visual specification:**
- Icons 32x32px in circular containers
- Active: glow aura, slow rotation, full opacity
- Inactive: opacity 0.4, no rotation
- Hover: opacity 0.7, slight scale
- Transition: morph between states (opacity, rotation, glow)

**CSS:**
```typescript
const Rune = styled.button<{ $active: boolean }>`
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 1px solid ${props => props.$active
    ? 'var(--epoch-primary)'
    : 'rgba(from var(--epoch-primary) r g b / 0.2)'};
  background: ${props => props.$active
    ? 'rgba(from var(--epoch-primary) r g b / 0.1)'
    : 'transparent'};
  color: ${props => props.$active
    ? 'var(--epoch-primary)'
    : 'rgba(from var(--epoch-primary) r g b / 0.4)'};
  cursor: pointer;
  transition: all 0.3s ease;

  svg {
    width: 24px;
    height: 24px;
    transition: transform 0.3s ease;
  }

  ${props => props.$active && css`
    box-shadow: 0 0 20px var(--epoch-glow);

    svg {
      animation: slowRotate 8s linear infinite;
    }
  `}

  &:hover:not(:disabled) {
    color: var(--epoch-primary);
    opacity: ${props => props.$active ? 1 : 0.7};
    transform: scale(1.05);
  }
`;
```

**Task 3: Write tests**

Create `__tests__/RuneToggle.test.tsx`:
- Test renders all options with icons
- Test click triggers onChange
- Test accessibility (aria-label, keyboard nav)

**Outputs:**
- `ModeIcons` (GenerateIcon, DrawIcon, HybridIcon, UploadIcon)
- `RuneToggle` component
- Exported from `controls/index.ts`

---

### Workstream B4: Integration (MANDATORY)

**Location:** `apps/backbay/client/web/src/components/apps/Baia/Baia.tsx`
**Type:** integration
**Depends on:** B1, B2, B3

**Task 1: Replace style RadioGroup with OrbSelector**

```typescript
// Before
<RadioGroup>
  {STYLES.map(({ value, label }) => (
    <RadioLabel key={value} $isActive={state.style === value}>
      <input type="radio" ... />
      {label}
    </RadioLabel>
  ))}
</RadioGroup>

// After
import { OrbSelector } from './controls';

<OrbSelector
  options={STYLES.map(s => ({ value: s.value, label: s.label }))}
  value={state.style}
  onChange={actions.setStyle}
  showLabels
/>
```

**Task 2: Replace palette RadioGroup with OrbSelector**

```typescript
<OrbSelector
  options={PALETTES.map(p => ({
    value: p.value,
    label: p.label,
    color: PALETTE_COLORS[p.value].primary,
  }))}
  value={state.palette}
  onChange={actions.setPalette}
  showLabels
/>
```

**Task 3: Replace complexity Slider with EpochSlider**

```typescript
// Before
<Slider type="range" min="1" max="10" value={state.complexity} onChange={...} />

// After
<EpochSlider
  min={1}
  max={10}
  value={state.complexity}
  onChange={actions.setComplexity}
  showNotches
  label="Complexity"
/>
```

**Task 4: Replace ModeBar with RuneToggle**

```typescript
// Before
<ModeBar>
  {MODES.map(({ value, label }) => (
    <ModeButton key={value} $active={state.mode === value} onClick={() => handleModeChange(value)}>
      {label}
    </ModeButton>
  ))}
</ModeBar>

// After
import { RuneToggle, GenerateIcon, DrawIcon, HybridIcon, UploadIcon } from './controls';

const MODE_RUNES = [
  { value: 'generate', icon: <GenerateIcon />, label: 'Generate' },
  { value: 'draw', icon: <DrawIcon />, label: 'Draw' },
  { value: 'hybrid', icon: <HybridIcon />, label: 'Hybrid' },
  { value: 'upload', icon: <UploadIcon />, label: 'Upload' },
];

<RuneToggle
  options={MODE_RUNES}
  value={state.mode}
  onChange={handleModeChange}
/>
```

**Task 5: Remove old styled components**

Delete unused: `RadioGroup`, `RadioLabel`, `Slider`, `ModeBar`, `ModeButton`

**Task 6: Visual verification**

```bash
cd apps/backbay/client/web && bun run dev
```

Verify:
- [ ] Style orbs render and select correctly
- [ ] Palette orbs show color preview
- [ ] Complexity slider has notches and trail
- [ ] Mode runes animate on selection

**Outputs:**
- Baia.tsx using all new control components
- Old control styles removed

---

## File Structure After Phase B

```
apps/backbay/client/web/src/components/apps/Baia/
├── Baia.tsx                      # Modified (uses new controls)
├── controls/
│   ├── index.ts                  # NEW
│   ├── OrbSelector.tsx           # NEW
│   ├── EpochSlider.tsx           # NEW
│   ├── RuneToggle.tsx            # NEW
│   ├── ModeIcons.tsx             # NEW
│   └── __tests__/
│       ├── OrbSelector.test.tsx  # NEW
│       ├── EpochSlider.test.tsx  # NEW
│       └── RuneToggle.test.tsx   # NEW
└── [existing files]
```

---

## Acceptance Criteria

| Level | Criterion | Verification |
|-------|-----------|--------------|
| L1 | Compiles | `bun run typecheck` passes |
| L2 | Tested | `bun test controls/` passes |
| L3 | Integrated | All controls imported and used in Baia.tsx |
| L4 | Functional | Visual inspection shows transformed controls |
| L5 | Accepted | Interactions feel magical, not generic |

---

## Commands

```bash
# Development
cd apps/backbay/client/web && bun run dev

# Testing
bun test src/components/apps/Baia/controls/

# Type checking
bun run typecheck
```

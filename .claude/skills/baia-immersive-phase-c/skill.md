# BAIA Immersive UI - Phase C: Input & Canvas Polish

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement workstreams in parallel.

## Overview

Transform the intention input into a floating magical "whisper" and enhance the SigilCanvas with empty/active state animations. The input becomes a portal for intention, not a form field.

**Duration:** 2-3 days
**Working directory:** `.worktrees/baia-immersive-c` or `apps/backbay/client/web/`
**Branch:** `feature/baia-immersive-c`
**Depends on:** Phase A (glass panel foundation)

## Prerequisites

- Phase A complete (particles, glass effects)
- Epoch CSS variables available

## Outcomes (CRITICAL - Must Be Observable)

1. **WhisperInput:** Floating input with character-reveal animation, custom cursor
2. **Empty canvas:** Pulsing concentric rings when no sigil generated
3. **Active canvas:** Enhanced glow extending beyond sigil bounds
4. **Completion effect:** Radial pulse on generation complete
5. **Epoch-reactive:** Input styling responds to epoch colors

**Screenshot verification points:**
- Input floats above canvas (not in a bar)
- Empty state has visible pulsing animation
- Generated sigil has extended glow
- Text appears character by character when typing

---

## Workstreams (Execute in Parallel with Subagents)

### Workstream C1: WhisperInput Component

**Location:** `apps/backbay/client/web/src/components/apps/Baia/controls/`
**Type:** library

**Task 1: Create WhisperInput component**

Create `WhisperInput.tsx`:

```typescript
interface WhisperInputProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  placeholder?: string;
  disabled?: boolean;
}
```

**Visual specification:**
- Position: absolute, centered horizontally, top 20%
- Background: rgba(epoch-void, 0.7) with blur
- Border: none by default, glow on focus
- Width: max 500px, responsive
- Placeholder: fades in/out slowly (2s cycle)
- Characters: reveal with fade-in (50ms stagger)
- Cursor: custom glowing rune (not native caret)

**Structure:**
```tsx
const WhisperInput = ({ value, onChange, onSubmit, placeholder, disabled }: WhisperInputProps) => {
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <Container $focused={isFocused} onClick={() => inputRef.current?.focus()}>
      <HiddenInput
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        onKeyDown={(e) => e.key === 'Enter' && onSubmit?.()}
        disabled={disabled}
      />

      {!value && !isFocused && (
        <Placeholder>{placeholder}</Placeholder>
      )}

      <DisplayText>
        {value.split('').map((char, i) => (
          <Char key={i} $delay={i * 50}>{char}</Char>
        ))}
        {isFocused && <RuneCursor />}
      </DisplayText>
    </Container>
  );
};
```

**Task 2: Style the container**

```typescript
const Container = styled.div<{ $focused: boolean }>`
  position: relative;
  width: 100%;
  max-width: 500px;
  padding: 16px 24px;
  background: rgba(from var(--epoch-void, #0a0a0a) r g b / 0.7);
  backdrop-filter: blur(8px);
  border-radius: 8px;
  cursor: text;
  transition: all 0.3s ease;

  ${props => props.$focused && css`
    box-shadow: 0 0 20px var(--epoch-glow), inset 0 0 20px rgba(from var(--epoch-primary) r g b / 0.1);
    transform: scale(1.02);
  `}
`;

const HiddenInput = styled.input`
  position: absolute;
  opacity: 0;
  pointer-events: none;
`;

const Placeholder = styled.div`
  font-family: var(--font-body);
  font-size: 1rem;
  font-style: italic;
  color: var(--epoch-primary);
  opacity: 0.5;
  animation: fadeInOut 4s ease-in-out infinite;

  @keyframes fadeInOut {
    0%, 100% { opacity: 0.3; }
    50% { opacity: 0.6; }
  }
`;

const DisplayText = styled.div`
  font-family: var(--font-body);
  font-size: 1rem;
  color: var(--epoch-primary);
  min-height: 1.5em;
  display: flex;
  flex-wrap: wrap;
`;

const charReveal = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
`;

const Char = styled.span<{ $delay: number }>`
  animation: ${charReveal} 0.15s ease forwards;
  animation-delay: ${props => props.$delay}ms;
  opacity: 0;
`;

const cursorPulse = keyframes`
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
`;

const RuneCursor = styled.span`
  display: inline-block;
  width: 2px;
  height: 1.2em;
  background: var(--epoch-primary);
  box-shadow: 0 0 8px var(--epoch-glow);
  animation: ${cursorPulse} 1s ease-in-out infinite;
  margin-left: 2px;
`;
```

**Task 3: Write tests**

Create `__tests__/WhisperInput.test.tsx`:
- Test value changes on type
- Test onSubmit on Enter
- Test focus state styling
- Test placeholder visibility

**Outputs:**
- `WhisperInput` component
- Exported from `controls/index.ts`

---

### Workstream C2: SigilCanvas Empty State

**Location:** `apps/backbay/client/web/src/components/apps/Baia/SigilCanvas.tsx`
**Type:** integration

**Task 1: Add empty state with pulsing rings**

When `geometry === null`, render pulsing concentric rings:

```typescript
const EmptyState = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
`;

const ringPulse = keyframes`
  0% { transform: scale(0.8); opacity: 0.3; }
  50% { transform: scale(1); opacity: 0.1; }
  100% { transform: scale(1.2); opacity: 0; }
`;

const PulseRing = styled.div<{ $delay: number; $size: number }>`
  position: absolute;
  width: ${props => props.$size}px;
  height: ${props => props.$size}px;
  border: 1px solid var(--epoch-primary);
  border-radius: 50%;
  animation: ${ringPulse} 3s ease-out infinite;
  animation-delay: ${props => props.$delay}ms;
`;

const EmptyText = styled.div`
  font-family: var(--font-display);
  font-size: 0.875rem;
  letter-spacing: 0.1em;
  color: var(--epoch-primary);
  opacity: 0.5;
  text-align: center;
  margin-top: 80px;
`;

// In render:
{!geometry && (
  <EmptyState>
    <PulseRing $delay={0} $size={60} />
    <PulseRing $delay={500} $size={100} />
    <PulseRing $delay={1000} $size={140} />
    <PulseRing $delay={1500} $size={180} />
    <EmptyText>
      Enter your intention above<br />
      <span style={{ opacity: 0.5 }}>to generate your sigil</span>
    </EmptyText>
  </EmptyState>
)}
```

**Task 2: Add subtle grid background**

```typescript
const CanvasBackground = styled.div`
  position: absolute;
  inset: 0;
  background-image: radial-gradient(
    circle,
    rgba(from var(--epoch-primary) r g b / 0.05) 1px,
    transparent 1px
  );
  background-size: 20px 20px;
  pointer-events: none;
`;
```

**Outputs:**
- SigilCanvas empty state with pulsing rings
- Subtle dot grid background

---

### Workstream C3: SigilCanvas Enhanced Active State

**Location:** `apps/backbay/client/web/src/components/apps/Baia/SigilCanvas.tsx`
**Type:** integration

**Task 1: Extend glow beyond sigil bounds**

Update SVG filter for stronger glow:

```typescript
const GlowFilter = () => (
  <defs>
    <filter id="sigil-glow" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur1" />
      <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur2" />
      <feGaussianBlur in="SourceGraphic" stdDeviation="16" result="blur3" />
      <feMerge>
        <feMergeNode in="blur3" />
        <feMergeNode in="blur2" />
        <feMergeNode in="blur1" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  </defs>
);
```

**Task 2: Add completion pulse animation**

When `showAnimation` transitions from true to false (generation complete):

```typescript
const [showCompletionPulse, setShowCompletionPulse] = useState(false);

useEffect(() => {
  if (geometry && !showAnimation && prevShowAnimation.current) {
    setShowCompletionPulse(true);
    const timer = setTimeout(() => setShowCompletionPulse(false), 600);
    return () => clearTimeout(timer);
  }
  prevShowAnimation.current = showAnimation;
}, [showAnimation, geometry]);

const completionPulse = keyframes`
  0% { transform: scale(1); opacity: 0.5; }
  100% { transform: scale(2); opacity: 0; }
`;

const CompletionPulse = styled.div<{ $active: boolean }>`
  position: absolute;
  top: 50%;
  left: 50%;
  width: 200px;
  height: 200px;
  margin: -100px 0 0 -100px;
  border: 2px solid var(--epoch-primary);
  border-radius: 50%;
  pointer-events: none;
  ${props => props.$active && css`
    animation: ${completionPulse} 0.6s ease-out forwards;
  `}
`;
```

**Outputs:**
- Enhanced glow filter
- Completion pulse animation

---

### Workstream C4: Integration (MANDATORY)

**Location:** `apps/backbay/client/web/src/components/apps/Baia/Baia.tsx`
**Type:** integration
**Depends on:** C1, C2, C3

**Task 1: Replace IntentionInput with WhisperInput**

```typescript
// Remove IntentionBar and IntentionInput from render
// Add WhisperInput as floating element

import { WhisperInput } from './controls';

// In CanvasArea, above CanvasWrapper:
{state.mode === 'generate' && (
  <FloatingInputContainer>
    <WhisperInput
      value={state.intention}
      onChange={actions.setIntention}
      onSubmit={actions.generate}
      placeholder="Enter your intention... (e.g., 'I am abundant and successful')"
      disabled={isBurning || isActivated}
    />
  </FloatingInputContainer>
)}

const FloatingInputContainer = styled.div`
  position: absolute;
  top: 80px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  width: 100%;
  max-width: 540px;
  padding: 0 20px;
`;
```

**Task 2: Remove old IntentionBar**

Delete `IntentionBar` and `IntentionInput` styled components.

**Task 3: Visual verification**

```bash
cd apps/backbay/client/web && bun run dev
```

Verify:
- [ ] WhisperInput floats above canvas
- [ ] Character animation on type
- [ ] Empty state shows pulsing rings
- [ ] Generated sigil has enhanced glow
- [ ] Completion pulse visible

**Outputs:**
- Baia.tsx with floating WhisperInput
- Old input components removed

---

## File Structure After Phase C

```
apps/backbay/client/web/src/components/apps/Baia/
├── Baia.tsx                      # Modified (floating input)
├── SigilCanvas.tsx               # Modified (empty/active states)
├── controls/
│   ├── index.ts                  # Updated
│   ├── WhisperInput.tsx          # NEW
│   └── __tests__/
│       └── WhisperInput.test.tsx # NEW
└── [existing files]
```

---

## Acceptance Criteria

| Level | Criterion | Verification |
|-------|-----------|--------------|
| L1 | Compiles | `bun run typecheck` passes |
| L2 | Tested | `bun test WhisperInput` passes |
| L3 | Integrated | WhisperInput and SigilCanvas enhancements in Baia.tsx |
| L4 | Functional | Visual inspection shows floating input and canvas animations |
| L5 | Accepted | Input feels like whispering intention into the void |

---

## Commands

```bash
# Development
cd apps/backbay/client/web && bun run dev

# Testing
bun test src/components/apps/Baia/controls/WhisperInput

# Type checking
bun run typecheck
```

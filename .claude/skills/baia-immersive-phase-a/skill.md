# BAIA Immersive UI - Phase A: Ambient Foundation

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement workstreams in parallel.

## Overview

Create the foundational ambient layer that makes the BAIA void feel alive. This phase establishes the visual foundation that all other phases build upon.

**Duration:** 2-3 days
**Working directory:** `.worktrees/baia-immersive-a` or `apps/backbay/client/web/`
**Branch:** `feature/baia-immersive-a`

## Prerequisites

- Existing BAIA component: `apps/backbay/client/web/src/components/apps/Baia/Baia.tsx`
- Epoch CSS variables wired: `--epoch-primary`, `--epoch-void`, `--epoch-glow`, `--epoch-tempo`
- EpochThemeProvider working

## Outcomes (CRITICAL - Must Be Observable)

1. **Particles visible:** Background has 200-400 floating particles colored by epoch
2. **Container breathing:** Main UI subtly scales (0.998 → 1.002) synced to tempo
3. **Glass sidebar:** Sidebar has blur, transparency, gradient border
4. **Epoch-reactive:** Changing epoch visually changes particle color/speed

**Screenshot verification points:**
- Full BAIA interface with visible particles behind content
- Sidebar clearly has glass morphism effect
- Different epochs produce visibly different atmospheres

---

## Workstreams (Execute in Parallel with Subagents)

### Workstream A1: EpochParticles Component

**Location:** `apps/backbay/client/web/src/components/apps/Baia/atmosphere/`
**Type:** library

**Task 1: Create particle system hook**

Create `useEpochParticles.ts`:

```typescript
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  opacity: number;
  phase: number; // For tempo-synced pulsing
}

interface UseEpochParticlesOptions {
  count?: number;        // Default: 300
  color?: string;        // From --epoch-glow
  speed?: number;        // From --epoch-energy
  tempo?: number;        // From --epoch-tempo (BPM)
}

interface UseEpochParticlesReturn {
  canvasRef: RefObject<HTMLCanvasElement>;
  isRunning: boolean;
  start: () => void;
  stop: () => void;
}
```

Implementation requirements:
- Use requestAnimationFrame loop
- Particles drift slowly (vx, vy = random -0.5 to 0.5 * speed)
- Particles pulse opacity synced to tempo (60000ms / tempo)
- Respawn at edges when particles exit viewport
- Support resize observer for canvas dimensions

**Task 2: Create EpochParticles component**

Create `EpochParticles.tsx`:

```tsx
interface EpochParticlesProps {
  className?: string;
}

export function EpochParticles({ className }: EpochParticlesProps) {
  const { epoch } = useEpoch();
  const { canvasRef } = useEpochParticles({
    count: Math.floor(200 + (epoch?.mood.energy ?? 0.5) * 200),
    color: epoch?.palette.glow ?? '#d4a84b66',
    speed: 0.3 + (epoch?.mood.energy ?? 0.5) * 0.7,
    tempo: epoch?.mood.tempo_bpm ?? 60,
  });

  return (
    <ParticleCanvas
      ref={canvasRef}
      className={className}
    />
  );
}

const ParticleCanvas = styled.canvas`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
`;
```

**Task 3: Write tests**

Create `__tests__/EpochParticles.test.tsx`:
- Test canvas renders
- Test particle count matches options
- Test cleanup on unmount

**Outputs:**
- `useEpochParticles` hook
- `EpochParticles` component
- Barrel export from `atmosphere/index.ts`

---

### Workstream A2: Container Breathing Animation

**Location:** `apps/backbay/client/web/src/components/apps/Baia/Baia.tsx`
**Type:** integration

**Task 1: Add CSS custom properties for breathing**

In `EpochThemeProvider` or via useEpoch hook, ensure these are set:

```css
--epoch-breath-duration: calc(60000ms / var(--epoch-tempo, 60));
```

**Task 2: Add breathing keyframes to Container**

Modify `Baia.tsx` Container styled component:

```typescript
const breathe = keyframes`
  0%, 100% {
    transform: scale(0.998);
    box-shadow: inset 0 0 80px rgba(from var(--epoch-primary) r g b / 0.02);
  }
  50% {
    transform: scale(1.002);
    box-shadow: inset 0 0 120px rgba(from var(--epoch-primary) r g b / 0.04);
  }
`;

const Container = styled.div`
  /* existing styles */
  animation: ${breathe} var(--epoch-breath-duration, 1000ms) ease-in-out infinite;
  will-change: transform;
`;
```

**Task 3: Add subtle border glow**

```typescript
const Container = styled.div`
  /* existing styles */
  border: 1px solid rgba(from var(--epoch-primary) r g b / 0.1);
  box-shadow:
    inset 0 0 100px rgba(from var(--epoch-primary) r g b / 0.03),
    0 0 40px rgba(0, 0, 0, 0.5);
`;
```

**Outputs:**
- Modified `Container` with breathing animation
- CSS custom property `--epoch-breath-duration`

---

### Workstream A3: Glass Panel Sidebar

**Location:** `apps/backbay/client/web/src/components/apps/Baia/Baia.tsx`
**Type:** integration

**Task 1: Transform Sidebar styled component**

Replace current Sidebar styles:

```typescript
const Sidebar = styled.div`
  width: 200px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;

  /* Glass morphism */
  background: rgba(from var(--epoch-void, #0a0a0a) r g b / 0.85);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);

  /* Subtle border */
  border-left: 1px solid rgba(from var(--epoch-primary, #d4a84b) r g b / 0.15);

  /* Depth */
  box-shadow:
    -20px 0 60px rgba(0, 0, 0, 0.3),
    inset 1px 0 0 rgba(255, 255, 255, 0.03);
`;
```

**Task 2: Transform Section dividers**

Replace hard borders with gradient lines:

```typescript
const Section = styled.div`
  &:not(:first-child) {
    padding-top: 16px;
    position: relative;

    &::before {
      content: '';
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 1px;
      background: linear-gradient(
        90deg,
        transparent,
        rgba(from var(--epoch-primary) r g b / 0.3),
        transparent
      );
    }
  }
`;
```

**Task 3: Style scrollbar**

```typescript
const Sidebar = styled.div`
  /* ...existing... */

  /* Custom scrollbar */
  &::-webkit-scrollbar {
    width: 4px;
  }
  &::-webkit-scrollbar-track {
    background: transparent;
  }
  &::-webkit-scrollbar-thumb {
    background: var(--epoch-primary, #d4a84b);
    border-radius: 2px;
    box-shadow: 0 0 4px var(--epoch-glow, #d4a84b66);
  }
  &::-webkit-scrollbar-thumb:hover {
    width: 6px;
  }
`;
```

**Outputs:**
- Glass morphism sidebar
- Gradient section dividers
- Custom styled scrollbar

---

### Workstream A4: Integration (MANDATORY)

**Location:** `apps/backbay/client/web/src/components/apps/Baia/Baia.tsx`
**Type:** integration
**Depends on:** A1, A2, A3

**Task 1: Import and render EpochParticles**

```typescript
import { EpochParticles } from './atmosphere';

// In BaiaContent:
return (
  <Container>
    <EpochParticles /> {/* Behind everything */}
    <CanvasArea>
      {/* existing content */}
    </CanvasArea>
    <Sidebar>
      {/* existing content */}
    </Sidebar>
  </Container>
);
```

**Task 2: Ensure z-index layering**

```typescript
const Container = styled.div`
  position: relative; /* For absolute positioned particles */
  /* ...existing... */
`;

const CanvasArea = styled.div`
  /* ...existing... */
  position: relative;
  z-index: 1; /* Above particles */
`;

const Sidebar = styled.div`
  /* ...existing... */
  position: relative;
  z-index: 1; /* Above particles */
`;
```

**Task 3: Visual verification**

Run dev server and verify:
```bash
cd apps/backbay/client/web && bun run dev
```

Open BAIA app and confirm:
- [ ] Particles visible behind content
- [ ] Container breathing visible (subtle)
- [ ] Sidebar has glass effect
- [ ] Scrollbar styled

**Outputs:**
- Fully integrated ambient foundation
- Visual verification complete

---

## File Structure After Phase A

```
apps/backbay/client/web/src/components/apps/Baia/
├── Baia.tsx                      # Modified (breathing, z-index)
├── atmosphere/
│   ├── index.ts                  # NEW
│   ├── EpochParticles.tsx        # NEW
│   ├── useEpochParticles.ts      # NEW
│   └── __tests__/
│       └── EpochParticles.test.tsx # NEW
└── [existing files unchanged]
```

---

## Acceptance Criteria

| Level | Criterion | Verification |
|-------|-----------|--------------|
| L1 | Compiles | `bun run typecheck` passes |
| L2 | Tested | `bun test atmosphere/` passes |
| L3 | Integrated | EpochParticles imported and rendered in Baia.tsx |
| L4 | Functional | Visual inspection shows particles + breathing + glass |
| L5 | Accepted | Screenshot matches design intent |

---

## Commands

```bash
# Setup
cd apps/backbay/client/web

# Development
bun run dev

# Testing
bun test src/components/apps/Baia/atmosphere/

# Type checking
bun run typecheck

# Build verification
bun run build
```

---

## Commit Convention

```bash
git add apps/backbay/client/web/src/components/apps/Baia/atmosphere/
git commit -m "feat(baia-immersive): add EpochParticles ambient background"

git add apps/backbay/client/web/src/components/apps/Baia/Baia.tsx
git commit -m "feat(baia-immersive): add container breathing and glass sidebar"
```

# BAIA Immersive UI - Phase D: Audio-Visual & Polish

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement workstreams in parallel.

## Overview

Wire audio to visual, add micro-interactions throughout, and ensure 60fps performance. The atmosphere audio should be visible, and every interaction should feel responsive and magical.

**Duration:** 2-3 days
**Working directory:** `.worktrees/baia-immersive-d` or `apps/backbay/client/web/`
**Branch:** `feature/baia-immersive-d`
**Depends on:** Phase A (particles foundation)

## Prerequisites

- Phase A complete (EpochParticles working)
- useSigilAudio and useEpochAtmosphere hooks exist
- Web Audio API available

## Outcomes (CRITICAL - Must Be Observable)

1. **Audio visualization:** Waveform/spectrum visible near atmosphere controls
2. **Audio-reactive particles:** Particles speed/brightness react to audio level
3. **Micro-interactions:** All buttons/controls have hover/press/release animations
4. **Performance:** 60fps sustained during generation and particle animation
5. **Polish:** No jarring transitions, everything flows smoothly

**Screenshot verification points:**
- Atmosphere control has visible waveform
- Particles visibly react when audio plays
- Button interactions feel spring-like

---

## Workstreams (Execute in Parallel with Subagents)

### Workstream D1: Audio Reactive Hook

**Location:** `apps/backbay/client/web/src/components/apps/Baia/atmosphere/`
**Type:** library

**Task 1: Create useAudioReactive hook**

Create `useAudioReactive.ts`:

```typescript
interface AudioReactiveData {
  level: number;           // 0-1 overall audio level
  bass: number;            // 0-1 low frequency energy
  mid: number;             // 0-1 mid frequency energy
  high: number;            // 0-1 high frequency energy
  frequencyData: Uint8Array | null;
}

interface UseAudioReactiveOptions {
  audioContext?: AudioContext;
  sourceNode?: AudioNode;
  fftSize?: number;        // Default: 256
  smoothing?: number;      // Default: 0.8
}

function useAudioReactive(options: UseAudioReactiveOptions): AudioReactiveData {
  const [data, setData] = useState<AudioReactiveData>({
    level: 0, bass: 0, mid: 0, high: 0, frequencyData: null
  });

  useEffect(() => {
    if (!options.audioContext || !options.sourceNode) return;

    const analyser = options.audioContext.createAnalyser();
    analyser.fftSize = options.fftSize ?? 256;
    analyser.smoothingTimeConstant = options.smoothing ?? 0.8;

    options.sourceNode.connect(analyser);

    const frequencyData = new Uint8Array(analyser.frequencyBinCount);
    let animationId: number;

    const analyze = () => {
      analyser.getByteFrequencyData(frequencyData);

      // Calculate bands
      const bins = frequencyData.length;
      const bassEnd = Math.floor(bins * 0.1);    // 0-10%
      const midEnd = Math.floor(bins * 0.5);     // 10-50%

      let bassSum = 0, midSum = 0, highSum = 0;
      for (let i = 0; i < bins; i++) {
        const val = frequencyData[i] / 255;
        if (i < bassEnd) bassSum += val;
        else if (i < midEnd) midSum += val;
        else highSum += val;
      }

      setData({
        level: frequencyData.reduce((a, b) => a + b, 0) / (bins * 255),
        bass: bassSum / bassEnd,
        mid: midSum / (midEnd - bassEnd),
        high: highSum / (bins - midEnd),
        frequencyData: new Uint8Array(frequencyData),
      });

      animationId = requestAnimationFrame(analyze);
    };

    analyze();

    return () => {
      cancelAnimationFrame(animationId);
      analyser.disconnect();
    };
  }, [options.audioContext, options.sourceNode]);

  return data;
}
```

**Outputs:**
- `useAudioReactive` hook
- Export from `atmosphere/index.ts`

---

### Workstream D2: Audio Visualization Component

**Location:** `apps/backbay/client/web/src/components/apps/Baia/atmosphere/`
**Type:** library

**Task 1: Create AudioWaveform component**

Create `AudioWaveform.tsx`:

```typescript
interface AudioWaveformProps {
  frequencyData: Uint8Array | null;
  color?: string;
  width?: number;
  height?: number;
}

export function AudioWaveform({
  frequencyData,
  color = 'var(--epoch-primary)',
  width = 100,
  height = 32,
}: AudioWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !frequencyData) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, width, height);

    const barCount = 16;
    const barWidth = (width - (barCount - 1) * 2) / barCount;
    const step = Math.floor(frequencyData.length / barCount);

    ctx.fillStyle = color;

    for (let i = 0; i < barCount; i++) {
      const value = frequencyData[i * step] / 255;
      const barHeight = Math.max(2, value * height);
      const x = i * (barWidth + 2);
      const y = (height - barHeight) / 2;

      ctx.beginPath();
      ctx.roundRect(x, y, barWidth, barHeight, 2);
      ctx.fill();
    }
  }, [frequencyData, color, width, height]);

  return (
    <canvas
      ref={canvasRef}
      width={width}
      height={height}
      style={{ opacity: frequencyData ? 1 : 0.3 }}
    />
  );
}
```

**Task 2: Integrate with AtmosphereControls**

Update `AtmosphereControls.tsx` to include waveform:

```typescript
import { AudioWaveform } from './atmosphere';
import { useAudioReactive } from './atmosphere';

// In AtmosphereControls:
const audioData = useAudioReactive({
  audioContext: atmosphereState.audioContext,
  sourceNode: atmosphereState.sourceNode,
});

return (
  <Container>
    <Header>
      <Label>Atmosphere</Label>
      <AudioWaveform frequencyData={audioData.frequencyData} />
    </Header>
    {/* ... existing controls */}
  </Container>
);
```

**Outputs:**
- `AudioWaveform` component
- AtmosphereControls shows waveform

---

### Workstream D3: Audio-Reactive Particles

**Location:** `apps/backbay/client/web/src/components/apps/Baia/atmosphere/EpochParticles.tsx`
**Type:** integration
**Depends on:** D1 (useAudioReactive)

**Task 1: Add audio reactivity props**

Update `EpochParticles.tsx`:

```typescript
interface EpochParticlesProps {
  className?: string;
  audioLevel?: number;   // 0-1, affects particle speed/brightness
  audioBass?: number;    // 0-1, affects particle size pulse
}

export function EpochParticles({ className, audioLevel = 0, audioBass = 0 }: EpochParticlesProps) {
  // ...existing code...

  // Modify particle update loop:
  const updateParticles = () => {
    particles.forEach(p => {
      // Base movement
      p.x += p.vx * (1 + audioLevel * 0.5);  // Speed boost from audio
      p.y += p.vy * (1 + audioLevel * 0.5);

      // Size pulse from bass
      p.displayRadius = p.radius * (1 + audioBass * 0.3);

      // Brightness boost from audio
      p.displayOpacity = p.opacity * (1 + audioLevel * 0.5);
    });
  };
}
```

**Task 2: Wire audio data to particles in Baia.tsx**

```typescript
// In Baia.tsx
const audioData = useAudioReactive({
  audioContext: atmosphereAudioContext,
  sourceNode: atmosphereSourceNode,
});

return (
  <Container>
    <EpochParticles
      audioLevel={audioData.level}
      audioBass={audioData.bass}
    />
    {/* ... */}
  </Container>
);
```

**Outputs:**
- EpochParticles reacts to audio
- Particles speed up and brighten with music

---

### Workstream D4: Micro-Interactions

**Location:** `apps/backbay/client/web/src/components/apps/Baia/`
**Type:** integration

**Task 1: Create interaction utilities**

Create `utils/interactions.ts`:

```typescript
import { css, keyframes } from 'styled-components';

export const hoverLift = css`
  transition: transform 0.2s ease, box-shadow 0.2s ease;

  &:hover:not(:disabled) {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  }

  &:active:not(:disabled) {
    transform: translateY(1px) scale(0.98);
    box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
  }
`;

export const focusGlow = css`
  &:focus {
    outline: none;
    box-shadow: 0 0 0 2px var(--epoch-glow);
  }

  &:focus:not(:focus-visible) {
    box-shadow: none;
  }

  &:focus-visible {
    box-shadow: 0 0 0 2px var(--epoch-glow);
  }
`;

export const springPress = css`
  transition: transform 0.15s cubic-bezier(0.175, 0.885, 0.32, 1.275);

  &:active:not(:disabled) {
    transform: scale(0.95);
  }
`;
```

**Task 2: Apply to all buttons**

Update all button components to use interactions:

```typescript
import { hoverLift, focusGlow, springPress } from '../utils/interactions';

const Button = styled.button`
  /* existing styles */
  ${hoverLift}
  ${focusGlow}
`;

const ActivateButton = styled.button`
  /* existing styles */
  ${springPress}
  ${focusGlow}
`;
```

**Task 3: Add tooltip fade effect**

Create `Tooltip.tsx`:

```typescript
const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(4px); }
  to { opacity: 1; transform: translateY(0); }
`;

const TooltipContainer = styled.div<{ $visible: boolean }>`
  position: absolute;
  bottom: 100%;
  left: 50%;
  transform: translateX(-50%);
  padding: 6px 12px;
  background: rgba(from var(--epoch-void) r g b / 0.9);
  backdrop-filter: blur(8px);
  border-radius: 4px;
  font-size: 12px;
  color: var(--epoch-primary);
  white-space: nowrap;
  pointer-events: none;

  opacity: 0;
  ${props => props.$visible && css`
    animation: ${fadeIn} 0.2s ease forwards;
  `}
`;
```

**Outputs:**
- Interaction utility mixins
- All buttons have micro-interactions
- Tooltip component with fade effect

---

### Workstream D5: Performance Optimization

**Location:** Various files
**Type:** integration

**Task 1: Audit and optimize particle system**

```typescript
// In useEpochParticles.ts:

// Use offscreen canvas for double buffering
const offscreenCanvas = new OffscreenCanvas(width, height);
const offscreenCtx = offscreenCanvas.getContext('2d');

// Batch particle draws
offscreenCtx.beginPath();
particles.forEach(p => {
  offscreenCtx.moveTo(p.x + p.radius, p.y);
  offscreenCtx.arc(p.x, p.y, p.displayRadius, 0, Math.PI * 2);
});
offscreenCtx.fill();

// Copy to main canvas
ctx.drawImage(offscreenCanvas, 0, 0);
```

**Task 2: Add will-change for animated elements**

```typescript
// Only apply during animation
const Container = styled.div<{ $animating: boolean }>`
  ${props => props.$animating && css`
    will-change: transform;
  `}
`;

// Remove will-change when animation completes
useEffect(() => {
  if (!isAnimating) {
    // Force browser to drop the composited layer
    container.style.willChange = 'auto';
  }
}, [isAnimating]);
```

**Task 3: Throttle audio analysis**

```typescript
// In useAudioReactive:
let lastUpdate = 0;
const THROTTLE_MS = 33; // ~30fps

const analyze = (timestamp: number) => {
  if (timestamp - lastUpdate < THROTTLE_MS) {
    animationId = requestAnimationFrame(analyze);
    return;
  }
  lastUpdate = timestamp;

  // ... analysis code ...
};
```

**Task 4: Performance verification**

```bash
# Open Chrome DevTools Performance tab
# Record while:
# 1. Typing intention
# 2. Generating sigil
# 3. Activating sigil
# Verify: No frames below 60fps (16.67ms)
```

**Outputs:**
- Optimized particle rendering
- Proper will-change usage
- Throttled audio analysis
- Performance verified at 60fps

---

### Workstream D6: Integration (MANDATORY)

**Location:** `apps/backbay/client/web/src/components/apps/Baia/Baia.tsx`
**Type:** integration
**Depends on:** D1-D5

**Task 1: Wire all audio-visual connections**

Ensure:
- [ ] EpochParticles receives audio data
- [ ] AtmosphereControls shows waveform
- [ ] All buttons have micro-interactions
- [ ] Performance optimizations applied

**Task 2: Full visual verification**

```bash
cd apps/backbay/client/web && bun run dev
```

Test sequence:
1. Open BAIA
2. Enable atmosphere audio
3. Verify waveform visible
4. Verify particles react to audio
5. Generate sigil
6. Verify smooth 60fps throughout
7. Activate sigil
8. Verify burn animation smooth

**Outputs:**
- Fully integrated audio-visual system
- Performance verified

---

## File Structure After Phase D

```
apps/backbay/client/web/src/components/apps/Baia/
├── Baia.tsx                      # Modified (audio integration)
├── AtmosphereControls.tsx        # Modified (waveform)
├── atmosphere/
│   ├── index.ts                  # Updated
│   ├── EpochParticles.tsx        # Modified (audio reactive)
│   ├── useEpochParticles.ts      # Modified (optimized)
│   ├── useAudioReactive.ts       # NEW
│   └── AudioWaveform.tsx         # NEW
├── utils/
│   └── interactions.ts           # NEW
└── [existing files]
```

---

## Acceptance Criteria

| Level | Criterion | Verification |
|-------|-----------|--------------|
| L1 | Compiles | `bun run typecheck` passes |
| L2 | Tested | Audio hooks unit tests pass |
| L3 | Integrated | Audio-visual wired in Baia.tsx |
| L4 | Functional | Visual inspection shows audio reactivity |
| L5 | Accepted | 60fps performance, smooth interactions |

---

## Commands

```bash
# Development
cd apps/backbay/client/web && bun run dev

# Performance profiling
# Open Chrome DevTools > Performance > Record

# Testing
bun test src/components/apps/Baia/atmosphere/

# Build
bun run build
```

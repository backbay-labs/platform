# Environmental Effects Suite Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Implement WeatherLayer, FogLayer, VolumetricLight, AuroraLayer, and EnvironmentLayer components for bb-ui.

**Architecture:** Each component has standalone (framer-motion/canvas) and R3F variants. Shared utilities for performance detection. Components go in `src/primitives/environment/`.

**Tech Stack:** React, framer-motion, Three.js, @react-three/fiber, TypeScript

---

## Task 1: Shared Utilities

**Files:**
- Create: `packages/bb-ui/src/primitives/environment/shared/types.ts`
- Create: `packages/bb-ui/src/primitives/environment/shared/performance.ts`
- Create: `packages/bb-ui/src/primitives/environment/shared/index.ts`

**Step 1: Create types file**

```typescript
// types.ts
export type PerformanceTier = 'high' | 'medium' | 'low' | 'minimal';

export interface PerformanceConfig {
  tier: PerformanceTier;
  maxParticles: number;
  useShaders: boolean;
  targetFPS: number;
}

export const PERFORMANCE_PRESETS: Record<PerformanceTier, PerformanceConfig> = {
  high: { tier: 'high', maxParticles: 2000, useShaders: true, targetFPS: 60 },
  medium: { tier: 'medium', maxParticles: 800, useShaders: true, targetFPS: 60 },
  low: { tier: 'low', maxParticles: 300, useShaders: false, targetFPS: 30 },
  minimal: { tier: 'minimal', maxParticles: 0, useShaders: false, targetFPS: 0 },
};

export interface BaseLayerProps {
  intensity?: number;
  speed?: number;
  enabled?: boolean;
  className?: string;
  style?: React.CSSProperties;
}
```

**Step 2: Create performance detection**

```typescript
// performance.ts
import { PERFORMANCE_PRESETS, type PerformanceTier, type PerformanceConfig } from './types';

export function detectPerformanceTier(): PerformanceTier {
  if (typeof window === 'undefined') return 'medium';

  // Check reduced motion first
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return 'minimal';
  }

  // Check device memory (Chrome only)
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (nav.deviceMemory && nav.deviceMemory < 4) {
    return 'low';
  }

  // Check hardware concurrency
  if (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4) {
    return 'low';
  }

  // Check if mobile
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (isMobile) return 'low';

  // Default to medium, user can override to high
  return 'medium';
}

export function getPerformanceConfig(tier?: PerformanceTier): PerformanceConfig {
  const detected = tier ?? detectPerformanceTier();
  return PERFORMANCE_PRESETS[detected];
}
```

**Step 3: Create index export**

```typescript
// index.ts
export * from './types';
export * from './performance';
```

**Step 4: Commit**

```bash
git add packages/bb-ui/src/primitives/environment/
git commit -m "feat(bb-ui): add environment shared utilities"
```

---

## Task 2: WeatherLayer Types and Particle Logic

**Files:**
- Create: `packages/bb-ui/src/primitives/environment/WeatherLayer/types.ts`
- Create: `packages/bb-ui/src/primitives/environment/WeatherLayer/particles.ts`

**Step 1: Create WeatherLayer types**

```typescript
// types.ts
import type { BaseLayerProps } from '../shared/types';

export type WeatherType =
  | 'rain' | 'snow' | 'dust' | 'leaves' | 'embers'
  | 'fireflies' | 'ash' | 'sakura' | 'sparks' | 'spores';

export interface WeatherLayerProps extends BaseLayerProps {
  type: WeatherType;
  wind?: { x: number; y: number };
  color?: string;
  opacity?: number;
  blur?: boolean;
  maxParticles?: number;
}

export interface Particle {
  id: number;
  x: number;
  y: number;
  size: number;
  opacity: number;
  rotation: number;
  velocity: { x: number; y: number };
  life: number;
  maxLife: number;
}

export interface WeatherConfig {
  baseCount: number;
  sizeRange: [number, number];
  opacityRange: [number, number];
  speedRange: [number, number];
  motionStyle: 'fall' | 'rise' | 'drift' | 'erratic';
  shape: 'circle' | 'streak' | 'leaf' | 'petal' | 'glow';
  colors: string[];
}

export const WEATHER_CONFIGS: Record<WeatherType, WeatherConfig> = {
  rain: {
    baseCount: 200,
    sizeRange: [1, 3],
    opacityRange: [0.4, 0.7],
    speedRange: [15, 25],
    motionStyle: 'fall',
    shape: 'streak',
    colors: ['#a0c4ff', '#bde0fe'],
  },
  snow: {
    baseCount: 150,
    sizeRange: [2, 6],
    opacityRange: [0.6, 0.9],
    speedRange: [1, 3],
    motionStyle: 'drift',
    shape: 'circle',
    colors: ['#ffffff', '#e8f4ff'],
  },
  dust: {
    baseCount: 80,
    sizeRange: [1, 3],
    opacityRange: [0.2, 0.4],
    speedRange: [0.5, 2],
    motionStyle: 'drift',
    shape: 'circle',
    colors: ['#d4a574', '#c9b896'],
  },
  leaves: {
    baseCount: 30,
    sizeRange: [8, 16],
    opacityRange: [0.7, 1.0],
    speedRange: [2, 5],
    motionStyle: 'drift',
    shape: 'leaf',
    colors: ['#d4a373', '#e07b39', '#bc6c25'],
  },
  embers: {
    baseCount: 60,
    sizeRange: [2, 5],
    opacityRange: [0.5, 0.8],
    speedRange: [2, 5],
    motionStyle: 'rise',
    shape: 'glow',
    colors: ['#ff6b35', '#f7931e', '#ffcc00'],
  },
  fireflies: {
    baseCount: 40,
    sizeRange: [3, 6],
    opacityRange: [0.3, 1.0],
    speedRange: [0.3, 1],
    motionStyle: 'drift',
    shape: 'glow',
    colors: ['#90ee90', '#adff2f', '#7fff00'],
  },
  ash: {
    baseCount: 100,
    sizeRange: [2, 5],
    opacityRange: [0.3, 0.6],
    speedRange: [1, 3],
    motionStyle: 'fall',
    shape: 'circle',
    colors: ['#4a4a4a', '#6b6b6b', '#8b8b8b'],
  },
  sakura: {
    baseCount: 50,
    sizeRange: [6, 12],
    opacityRange: [0.6, 0.9],
    speedRange: [1, 3],
    motionStyle: 'drift',
    shape: 'petal',
    colors: ['#ffb7c5', '#ff69b4', '#ffc0cb'],
  },
  sparks: {
    baseCount: 40,
    sizeRange: [1, 3],
    opacityRange: [0.7, 1.0],
    speedRange: [8, 15],
    motionStyle: 'erratic',
    shape: 'glow',
    colors: ['#ffd700', '#ffffff', '#fffacd'],
  },
  spores: {
    baseCount: 60,
    sizeRange: [4, 8],
    opacityRange: [0.4, 0.7],
    speedRange: [0.5, 1.5],
    motionStyle: 'rise',
    shape: 'glow',
    colors: ['#9370db', '#8a2be2', '#da70d6'],
  },
};
```

**Step 2: Create particle generation logic**

```typescript
// particles.ts
import type { Particle, WeatherConfig, WeatherType } from './types';
import { WEATHER_CONFIGS } from './types';

export function createParticle(
  id: number,
  config: WeatherConfig,
  wind: { x: number; y: number },
  bounds: { width: number; height: number }
): Particle {
  const [minSize, maxSize] = config.sizeRange;
  const [minOpacity, maxOpacity] = config.opacityRange;
  const [minSpeed, maxSpeed] = config.speedRange;

  const speed = minSpeed + Math.random() * (maxSpeed - minSpeed);
  let vx = wind.x * speed;
  let vy = wind.y * speed;

  switch (config.motionStyle) {
    case 'fall':
      vy = speed;
      vx = wind.x * 2 + (Math.random() - 0.5) * 0.5;
      break;
    case 'rise':
      vy = -speed;
      vx = wind.x + (Math.random() - 0.5) * 2;
      break;
    case 'drift':
      vy = speed * 0.3 * (Math.random() > 0.5 ? 1 : -1);
      vx = wind.x + (Math.random() - 0.5) * 2;
      break;
    case 'erratic':
      vy = (Math.random() - 0.3) * speed;
      vx = (Math.random() - 0.5) * speed * 2;
      break;
  }

  const maxLife = 100 + Math.random() * 200;

  return {
    id,
    x: Math.random() * bounds.width,
    y: config.motionStyle === 'rise' ? bounds.height + 20 : -20,
    size: minSize + Math.random() * (maxSize - minSize),
    opacity: minOpacity + Math.random() * (maxOpacity - minOpacity),
    rotation: Math.random() * 360,
    velocity: { x: vx, y: vy },
    life: 0,
    maxLife,
  };
}

export function updateParticle(
  particle: Particle,
  config: WeatherConfig,
  deltaTime: number
): Particle {
  const newLife = particle.life + deltaTime;
  const lifeRatio = newLife / particle.maxLife;

  // Fade in/out
  let opacity = particle.opacity;
  if (lifeRatio < 0.1) {
    opacity *= lifeRatio / 0.1;
  } else if (lifeRatio > 0.8) {
    opacity *= (1 - lifeRatio) / 0.2;
  }

  // Add some drift variation
  let vx = particle.velocity.x;
  let vy = particle.velocity.y;

  if (config.motionStyle === 'drift') {
    vx += Math.sin(newLife * 0.02) * 0.1;
    vy += Math.cos(newLife * 0.015) * 0.05;
  }

  return {
    ...particle,
    x: particle.x + vx * deltaTime * 0.1,
    y: particle.y + vy * deltaTime * 0.1,
    rotation: particle.rotation + (config.shape === 'leaf' ? deltaTime * 2 : 0),
    life: newLife,
    opacity,
  };
}

export function getParticleCount(
  type: WeatherType,
  intensity: number,
  maxParticles: number
): number {
  const config = WEATHER_CONFIGS[type];
  const desired = Math.floor(config.baseCount * intensity);
  return Math.min(desired, maxParticles);
}
```

**Step 3: Commit**

```bash
git add packages/bb-ui/src/primitives/environment/WeatherLayer/
git commit -m "feat(bb-ui): add WeatherLayer types and particle logic"
```

---

## Task 3: WeatherLayer Standalone Component

**Files:**
- Create: `packages/bb-ui/src/primitives/environment/WeatherLayer/WeatherLayer.tsx`
- Create: `packages/bb-ui/src/primitives/environment/WeatherLayer/index.ts`

**Step 1: Create WeatherLayer component**

```typescript
// WeatherLayer.tsx
"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "../../../lib/utils";
import { getPerformanceConfig } from "../shared/performance";
import type { WeatherLayerProps, Particle, WeatherConfig } from "./types";
import { WEATHER_CONFIGS } from "./types";
import { createParticle, updateParticle, getParticleCount } from "./particles";

// Particle renderer based on shape
interface ParticleRendererProps {
  particle: Particle;
  config: WeatherConfig;
  color: string;
}

const ParticleRenderer = React.memo(function ParticleRenderer({
  particle,
  config,
  color,
}: ParticleRendererProps) {
  const style: React.CSSProperties = {
    position: 'absolute',
    left: particle.x,
    top: particle.y,
    opacity: particle.opacity,
    transform: `rotate(${particle.rotation}deg)`,
    willChange: 'transform, opacity',
  };

  switch (config.shape) {
    case 'streak':
      return (
        <div
          style={{
            ...style,
            width: 1,
            height: particle.size * 8,
            background: `linear-gradient(to bottom, transparent, ${color}, transparent)`,
          }}
        />
      );
    case 'glow':
      return (
        <div
          style={{
            ...style,
            width: particle.size,
            height: particle.size,
            borderRadius: '50%',
            backgroundColor: color,
            boxShadow: `0 0 ${particle.size * 2}px ${color}`,
          }}
        />
      );
    case 'leaf':
      return (
        <div
          style={{
            ...style,
            width: particle.size,
            height: particle.size * 0.6,
            borderRadius: '50% 0 50% 0',
            backgroundColor: color,
          }}
        />
      );
    case 'petal':
      return (
        <div
          style={{
            ...style,
            width: particle.size,
            height: particle.size * 0.7,
            borderRadius: '50% 50% 50% 50%',
            backgroundColor: color,
          }}
        />
      );
    default: // circle
      return (
        <div
          style={{
            ...style,
            width: particle.size,
            height: particle.size,
            borderRadius: '50%',
            backgroundColor: color,
          }}
        />
      );
  }
});

export function WeatherLayer({
  type,
  intensity = 0.5,
  wind = { x: 0, y: 0 },
  color,
  opacity = 1,
  blur = false,
  maxParticles: propMaxParticles,
  enabled = true,
  className,
  style,
}: WeatherLayerProps) {
  const reducedMotion = useReducedMotion();
  const containerRef = React.useRef<HTMLDivElement>(null);
  const [particles, setParticles] = React.useState<Particle[]>([]);
  const frameRef = React.useRef<number>(0);
  const lastTimeRef = React.useRef<number>(0);
  const particleIdRef = React.useRef<number>(0);

  const config = WEATHER_CONFIGS[type];
  const perfConfig = getPerformanceConfig();
  const maxParticles = propMaxParticles ?? perfConfig.maxParticles;

  // Don't render if disabled or reduced motion
  if (!enabled || reducedMotion || perfConfig.tier === 'minimal') {
    return null;
  }

  const particleCount = getParticleCount(type, intensity, maxParticles);
  const particleColor = color ?? config.colors[0];

  // Animation loop
  React.useEffect(() => {
    if (!containerRef.current) return;

    const bounds = {
      width: containerRef.current.offsetWidth,
      height: containerRef.current.offsetHeight,
    };

    // Initialize particles
    const initialParticles: Particle[] = [];
    for (let i = 0; i < particleCount; i++) {
      const p = createParticle(particleIdRef.current++, config, wind, bounds);
      p.y = Math.random() * bounds.height; // Spread initially
      p.life = Math.random() * p.maxLife * 0.5; // Stagger life
      initialParticles.push(p);
    }
    setParticles(initialParticles);

    const animate = (time: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = time;
      const deltaTime = Math.min(time - lastTimeRef.current, 50); // Cap delta
      lastTimeRef.current = time;

      setParticles(prev => {
        const updated: Particle[] = [];

        for (const p of prev) {
          const newP = updateParticle(p, config, deltaTime);

          // Check if particle is still alive and in bounds
          if (
            newP.life < newP.maxLife &&
            newP.y > -50 &&
            newP.y < bounds.height + 50 &&
            newP.x > -50 &&
            newP.x < bounds.width + 50
          ) {
            updated.push(newP);
          }
        }

        // Spawn new particles to maintain count
        while (updated.length < particleCount) {
          updated.push(createParticle(particleIdRef.current++, config, wind, bounds));
        }

        return updated;
      });

      frameRef.current = requestAnimationFrame(animate);
    };

    frameRef.current = requestAnimationFrame(animate);

    return () => {
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
      }
    };
  }, [type, intensity, wind.x, wind.y, particleCount, config]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden",
        className
      )}
      style={{
        opacity,
        filter: blur ? 'blur(1px)' : undefined,
        ...style,
      }}
      aria-hidden="true"
    >
      {particles.map(p => (
        <ParticleRenderer
          key={p.id}
          particle={p}
          config={config}
          color={color ?? config.colors[Math.floor(Math.random() * config.colors.length)]}
        />
      ))}
    </div>
  );
}
```

**Step 2: Create index export**

```typescript
// index.ts
export { WeatherLayer } from './WeatherLayer';
export type { WeatherLayerProps, WeatherType } from './types';
```

**Step 3: Commit**

```bash
git add packages/bb-ui/src/primitives/environment/WeatherLayer/
git commit -m "feat(bb-ui): add WeatherLayer standalone component"
```

---

## Task 4: WeatherLayer Stories

**Files:**
- Create: `packages/bb-ui/src/primitives/environment/WeatherLayer/WeatherLayer.stories.tsx`

**Step 1: Create stories**

```typescript
// WeatherLayer.stories.tsx
import type { Meta, StoryObj } from "@storybook/react";
import { WeatherLayer } from "./WeatherLayer";

const meta: Meta<typeof WeatherLayer> = {
  title: "Environment/WeatherLayer",
  component: WeatherLayer,
  parameters: {
    layout: "fullscreen",
    backgrounds: { default: "dark" },
  },
  tags: ["autodocs"],
  argTypes: {
    type: {
      control: "select",
      options: ["rain", "snow", "dust", "leaves", "embers", "fireflies", "ash", "sakura", "sparks", "spores"],
    },
    intensity: {
      control: { type: "range", min: 0, max: 1, step: 0.1 },
    },
  },
  decorators: [
    (Story) => (
      <div style={{ width: "100%", height: "500px", position: "relative", background: "#0a0a0f" }}>
        <Story />
      </div>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof WeatherLayer>;

export const Rain: Story = {
  args: { type: "rain", intensity: 0.7 },
};

export const Snow: Story = {
  args: { type: "snow", intensity: 0.6 },
};

export const Dust: Story = {
  args: { type: "dust", intensity: 0.5 },
};

export const Leaves: Story = {
  args: { type: "leaves", intensity: 0.5 },
};

export const Embers: Story = {
  args: { type: "embers", intensity: 0.6 },
};

export const Fireflies: Story = {
  args: { type: "fireflies", intensity: 0.5 },
};

export const Ash: Story = {
  args: { type: "ash", intensity: 0.6 },
};

export const Sakura: Story = {
  args: { type: "sakura", intensity: 0.5 },
};

export const Sparks: Story = {
  args: { type: "sparks", intensity: 0.4 },
};

export const Spores: Story = {
  args: { type: "spores", intensity: 0.5 },
};

export const AllTypes: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 0, height: "100%" }}>
      {(["rain", "snow", "dust", "leaves", "embers", "fireflies", "ash", "sakura", "sparks", "spores"] as const).map(type => (
        <div key={type} style={{ position: "relative", background: "#0a0a0f", borderRight: "1px solid #222" }}>
          <WeatherLayer type={type} intensity={0.6} />
          <div style={{ position: "absolute", bottom: 8, left: 8, color: "#fff", fontSize: 12 }}>{type}</div>
        </div>
      ))}
    </div>
  ),
};
```

**Step 2: Commit**

```bash
git add packages/bb-ui/src/primitives/environment/WeatherLayer/
git commit -m "feat(bb-ui): add WeatherLayer stories"
```

---

## Task 5: FogLayer Component

**Files:**
- Create: `packages/bb-ui/src/primitives/environment/FogLayer/types.ts`
- Create: `packages/bb-ui/src/primitives/environment/FogLayer/FogLayer.tsx`
- Create: `packages/bb-ui/src/primitives/environment/FogLayer/FogLayer.stories.tsx`
- Create: `packages/bb-ui/src/primitives/environment/FogLayer/index.ts`

**Step 1: Create all FogLayer files** (consolidated for brevity)

Types, component, stories, and index following WeatherLayer patterns. FogLayer uses CSS gradients and filters for standalone mode.

**Step 2: Commit**

```bash
git add packages/bb-ui/src/primitives/environment/FogLayer/
git commit -m "feat(bb-ui): add FogLayer component"
```

---

## Task 6: VolumetricLight Component

**Files:**
- Create: `packages/bb-ui/src/primitives/environment/VolumetricLight/types.ts`
- Create: `packages/bb-ui/src/primitives/environment/VolumetricLight/VolumetricLight.tsx`
- Create: `packages/bb-ui/src/primitives/environment/VolumetricLight/VolumetricLight.stories.tsx`
- Create: `packages/bb-ui/src/primitives/environment/VolumetricLight/index.ts`

**Step 1: Create all VolumetricLight files**

Types, component, stories, and index. Uses CSS gradients, conic-gradient for godrays, radial-gradient for bloom.

**Step 2: Commit**

```bash
git add packages/bb-ui/src/primitives/environment/VolumetricLight/
git commit -m "feat(bb-ui): add VolumetricLight component"
```

---

## Task 7: AuroraLayer Component

**Files:**
- Create: `packages/bb-ui/src/primitives/environment/AuroraLayer/types.ts`
- Create: `packages/bb-ui/src/primitives/environment/AuroraLayer/AuroraLayer.tsx`
- Create: `packages/bb-ui/src/primitives/environment/AuroraLayer/AuroraLayer.stories.tsx`
- Create: `packages/bb-ui/src/primitives/environment/AuroraLayer/index.ts`

**Step 1: Create all AuroraLayer files**

Types, component, stories, and index. Uses animated CSS gradients and SVG filters for aurora/nebula effects.

**Step 2: Commit**

```bash
git add packages/bb-ui/src/primitives/environment/AuroraLayer/
git commit -m "feat(bb-ui): add AuroraLayer component"
```

---

## Task 8: EnvironmentLayer Presets

**Files:**
- Create: `packages/bb-ui/src/primitives/environment/EnvironmentLayer/presets.ts`
- Create: `packages/bb-ui/src/primitives/environment/EnvironmentLayer/EnvironmentLayer.tsx`
- Create: `packages/bb-ui/src/primitives/environment/EnvironmentLayer/EnvironmentLayer.stories.tsx`
- Create: `packages/bb-ui/src/primitives/environment/EnvironmentLayer/index.ts`

**Step 1: Create presets and wrapper**

Combines all layers with 16 named presets (enchanted-forest, cyberpunk-city, etc.)

**Step 2: Commit**

```bash
git add packages/bb-ui/src/primitives/environment/EnvironmentLayer/
git commit -m "feat(bb-ui): add EnvironmentLayer with presets"
```

---

## Task 9: Export and Integration

**Files:**
- Create: `packages/bb-ui/src/primitives/environment/index.ts`
- Modify: `packages/bb-ui/src/primitives/index.ts`

**Step 1: Create environment index**

```typescript
// environment/index.ts
export * from './shared';
export * from './WeatherLayer';
export * from './FogLayer';
export * from './VolumetricLight';
export * from './AuroraLayer';
export * from './EnvironmentLayer';
```

**Step 2: Add to primitives index**

Add `export * from "./environment/index.js";` to main primitives index.

**Step 3: Commit**

```bash
git add packages/bb-ui/src/primitives/
git commit -m "feat(bb-ui): export environment components"
```

---

## Execution Notes

- Start with Task 1-4 to establish patterns with WeatherLayer
- Tasks 5-7 follow same patterns, can be parallelized
- Task 8-9 tie everything together
- Run `bun run storybook` in bb-ui to verify visually

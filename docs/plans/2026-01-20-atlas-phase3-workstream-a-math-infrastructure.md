# Atlas Phase 3 Workstream A: Math Infrastructure

**Date:** 2026-01-20
**Status:** Ready for Execution
**Dependencies:** Phase 2 complete

---

## Objective

Set up core math visualization infrastructure: dependencies, MathScene wrapper, and shared utilities.

---

## Tasks

### Task 1: Install Dependencies

Add required packages to package.json:

```bash
cd /Users/connor/Medica/glia-fab/apps/backbay/client/web
bun add mathbox katex @types/katex react-spring
```

Note: MathBox may need to be imported from a specific build. Check if `mathbox` or `mathbox-react` is available.

### Task 2: Create MathScene Wrapper

Create `/src/components/apps/Atlas/math/MathScene.tsx`:

```typescript
'use client';

/**
 * MathScene - R3F wrapper for mathematical visualizations
 *
 * Provides consistent camera, lighting, and controls for all math viz components.
 * Handles WebGL context and fallbacks.
 */

import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera } from '@react-three/drei';
import { Suspense, type ReactNode } from 'react';
import styled from 'styled-components';

interface MathSceneProps {
  children: ReactNode;
  /** Enable orbit controls for 3D manipulation */
  interactive?: boolean;
  /** Camera distance from origin */
  cameraDistance?: number;
  /** Show axis helper */
  showAxes?: boolean;
  /** Background color */
  background?: string;
  /** Reduce motion for accessibility */
  reducedMotion?: boolean;
  /** Height of the scene */
  height?: string | number;
}

const SceneContainer = styled.div<{ $height?: string | number }>`
  width: 100%;
  height: ${({ $height }) =>
    typeof $height === 'number' ? `${$height}px` : ($height || '400px')};
  position: relative;
  background: var(--bg-surface, #141414);
  border-radius: 4px;
  overflow: hidden;
`;

const LoadingOverlay = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-surface, #141414);
  color: var(--text-muted, #888);
  font-family: var(--font-mono);
  font-size: 12px;
`;

function MathSceneContent({
  children,
  interactive = true,
  cameraDistance = 5,
  showAxes = false,
}: Omit<MathSceneProps, 'height' | 'background' | 'reducedMotion'>) {
  return (
    <>
      <PerspectiveCamera
        makeDefault
        position={[cameraDistance * 0.7, cameraDistance * 0.5, cameraDistance]}
        fov={50}
      />
      {interactive && (
        <OrbitControls
          enablePan={true}
          enableZoom={true}
          enableRotate={true}
          minDistance={1}
          maxDistance={20}
        />
      )}
      <ambientLight intensity={0.4} />
      <directionalLight position={[10, 10, 5]} intensity={0.6} />
      <directionalLight position={[-10, -10, -5]} intensity={0.2} />
      {showAxes && <axesHelper args={[5]} />}
      {children}
    </>
  );
}

export function MathScene({
  children,
  interactive = true,
  cameraDistance = 5,
  showAxes = false,
  background = '#141414',
  reducedMotion = false,
  height = 400,
}: MathSceneProps) {
  return (
    <SceneContainer $height={height}>
      <Canvas
        gl={{ antialias: true, alpha: false }}
        dpr={[1, 2]}
        style={{ background }}
      >
        <Suspense fallback={null}>
          <MathSceneContent
            interactive={interactive}
            cameraDistance={cameraDistance}
            showAxes={showAxes}
          >
            {children}
          </MathSceneContent>
        </Suspense>
      </Canvas>
    </SceneContainer>
  );
}

export default MathScene;
```

### Task 3: Create Math Utilities

Create `/src/components/apps/Atlas/math/utils.ts`:

```typescript
'use client';

/**
 * Math utilities for Atlas visualizations
 */

/** Color gradient for volatility (blue low -> red high) */
export function volToColor(normalizedVol: number): string {
  // Clamp to 0-1
  const v = Math.max(0, Math.min(1, normalizedVol));

  // Blue (low vol) -> Cyan -> Yellow -> Red (high vol)
  if (v < 0.33) {
    const t = v / 0.33;
    return `rgb(${Math.round(30 + t * 30)}, ${Math.round(100 + t * 155)}, ${Math.round(200 - t * 50)})`;
  } else if (v < 0.66) {
    const t = (v - 0.33) / 0.33;
    return `rgb(${Math.round(60 + t * 195)}, ${Math.round(255 - t * 55)}, ${Math.round(150 - t * 100)})`;
  } else {
    const t = (v - 0.66) / 0.34;
    return `rgb(${Math.round(255)}, ${Math.round(200 - t * 150)}, ${Math.round(50 - t * 50)})`;
  }
}

/** Convert hex color to RGB array */
export function hexToRgb(hex: string): [number, number, number] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return [1, 1, 1];
  return [
    parseInt(result[1], 16) / 255,
    parseInt(result[2], 16) / 255,
    parseInt(result[3], 16) / 255,
  ];
}

/** Linear interpolation */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Clamp value between min and max */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Generate range of numbers */
export function range(start: number, end: number, step: number = 1): number[] {
  const result: number[] = [];
  for (let i = start; i <= end; i += step) {
    result.push(i);
  }
  return result;
}

/** Black-Scholes call option price */
export function blackScholesCall(
  S: number,  // Spot price
  K: number,  // Strike price
  T: number,  // Time to expiry (years)
  r: number,  // Risk-free rate
  sigma: number // Volatility
): number {
  if (T <= 0) return Math.max(0, S - K);

  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);

  return S * normalCDF(d1) - K * Math.exp(-r * T) * normalCDF(d2);
}

/** Black-Scholes put option price */
export function blackScholesPut(
  S: number,
  K: number,
  T: number,
  r: number,
  sigma: number
): number {
  if (T <= 0) return Math.max(0, K - S);

  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);

  return K * Math.exp(-r * T) * normalCDF(-d2) - S * normalCDF(-d1);
}

/** Standard normal CDF approximation */
export function normalCDF(x: number): number {
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.sqrt(2);

  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

  return 0.5 * (1.0 + sign * y);
}

/** Standard normal PDF */
export function normalPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Delta (call) */
export function delta(S: number, K: number, T: number, r: number, sigma: number): number {
  if (T <= 0) return S >= K ? 1 : 0;
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  return normalCDF(d1);
}

/** Gamma */
export function gamma(S: number, K: number, T: number, r: number, sigma: number): number {
  if (T <= 0) return 0;
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  return normalPDF(d1) / (S * sigma * Math.sqrt(T));
}

/** Theta (call, per day) */
export function theta(S: number, K: number, T: number, r: number, sigma: number): number {
  if (T <= 0) return 0;
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);

  const term1 = -(S * normalPDF(d1) * sigma) / (2 * Math.sqrt(T));
  const term2 = -r * K * Math.exp(-r * T) * normalCDF(d2);

  return (term1 + term2) / 365; // Per day
}

/** Vega (per 1% vol change) */
export function vega(S: number, K: number, T: number, r: number, sigma: number): number {
  if (T <= 0) return 0;
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  return S * normalPDF(d1) * Math.sqrt(T) / 100; // Per 1% change
}

/** Generate geometric Brownian motion path */
export function generateGBMPath(
  S0: number,      // Initial price
  mu: number,      // Drift
  sigma: number,   // Volatility
  T: number,       // Time horizon
  steps: number    // Number of steps
): number[] {
  const dt = T / steps;
  const path = [S0];
  let S = S0;

  for (let i = 1; i <= steps; i++) {
    const dW = Math.sqrt(dt) * (Math.random() * 2 - 1 + Math.random() * 2 - 1) / Math.sqrt(2);
    S = S * Math.exp((mu - 0.5 * sigma * sigma) * dt + sigma * dW);
    path.push(S);
  }

  return path;
}

/** Generate multiple Monte Carlo paths */
export function generateMonteCarloPaths(
  S0: number,
  mu: number,
  sigma: number,
  T: number,
  steps: number,
  numPaths: number
): number[][] {
  return Array.from({ length: numPaths }, () =>
    generateGBMPath(S0, mu, sigma, T, steps)
  );
}
```

### Task 4: Create Types

Create `/src/components/apps/Atlas/math/types.ts`:

```typescript
/**
 * Types for Atlas math visualizations
 */

/** Point in 3D space */
export interface Point3D {
  x: number;
  y: number;
  z: number;
}

/** Surface data point */
export interface SurfacePoint {
  strike: number;
  expiry: number;
  value: number;  // IV, price, or other metric
}

/** Volatility surface data */
export interface VolSurfaceData {
  strikes: number[];
  expiries: number[];
  ivs: number[][];  // [strike][expiry]
  spotPrice: number;
  timestamp: number;
}

/** Distribution data */
export interface DistributionData {
  values: number[];
  mean: number;
  stdDev: number;
  bins?: number;
}

/** Monte Carlo result */
export interface MonteCarloResult {
  paths: number[][];
  finalPrices: number[];
  mean: number;
  percentile5: number;
  percentile95: number;
  var95: number;
}

/** Greeks data for a single option */
export interface GreeksData {
  delta: number;
  gamma: number;
  theta: number;
  vega: number;
  rho?: number;
}

/** Parameter for interactive slider */
export interface SliderParam {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  format?: (v: number) => string;
}

/** Animation state for equations */
export interface EquationAnimationState {
  currentTerm: number;
  totalTerms: number;
  isPlaying: boolean;
  speed: number;
}
```

### Task 5: Create Index Export

Create `/src/components/apps/Atlas/math/index.ts`:

```typescript
export { MathScene, default as MathSceneDefault } from './MathScene';
export * from './utils';
export * from './types';
```

### Task 6: Verify Installation

Run TypeScript check to ensure no errors:

```bash
cd /Users/connor/Medica/glia-fab/apps/backbay/client/web
bunx tsc --noEmit --skipLibCheck 2>&1 | grep -E "(math/|Error)" | head -20
```

---

## Definition of Done

- [ ] Dependencies installed (mathbox, katex, react-spring)
- [ ] MathScene wrapper component created with R3F Canvas
- [ ] Math utility functions (Black-Scholes, Greeks, GBM paths)
- [ ] Type definitions for all visualization data structures
- [ ] TypeScript compiles without errors for new files

---

## Files to Create

1. `/src/components/apps/Atlas/math/MathScene.tsx`
2. `/src/components/apps/Atlas/math/utils.ts`
3. `/src/components/apps/Atlas/math/types.ts`
4. `/src/components/apps/Atlas/math/index.ts`

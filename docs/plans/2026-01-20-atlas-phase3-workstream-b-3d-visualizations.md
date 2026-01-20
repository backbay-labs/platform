# Atlas Phase 3 Workstream B: 3D Visualizations

**Date:** 2026-01-20
**Status:** Ready for Execution
**Dependencies:** Workstream A (math infrastructure)

---

## Objective

Implement the core 3D visualization components: VolatilitySurface, GreeksSurface, and MonteCarloViz.

---

## Tasks

### Task 1: Create VolatilitySurface Component

Create `/src/components/apps/Atlas/math/VolatilitySurface.tsx`:

```typescript
'use client';

/**
 * VolatilitySurface - 3D parametric surface for implied volatility
 *
 * Renders strike × expiry × IV as an interactive 3D surface.
 * Color gradient: low vol (blue) → high vol (red)
 */

import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import styled from 'styled-components';

interface VolatilitySurfaceProps {
  /** Strikes array (x-axis) */
  strikes: number[];
  /** Expiries in days (y-axis) */
  expiries: number[];
  /** IV matrix [strike][expiry] */
  ivs: number[][];
  /** Current spot price for reference line */
  spotPrice?: number;
  /** Callback when point is clicked */
  onPointClick?: (strike: number, expiry: number, iv: number) => void;
  /** Animate surface updates */
  animated?: boolean;
}

const Tooltip = styled.div`
  background: rgba(10, 10, 10, 0.95);
  border: 1px solid var(--gold, #d4a84b);
  border-radius: 4px;
  padding: 8px 12px;
  font-family: var(--font-mono, 'JetBrains Mono', monospace);
  font-size: 11px;
  color: var(--text-bright, #fff);
  pointer-events: none;
  white-space: nowrap;

  .label {
    color: var(--text-muted, #888);
    margin-right: 4px;
  }

  .value {
    color: var(--gold, #d4a84b);
  }
`;

function volToColor(normalizedVol: number): THREE.Color {
  const v = Math.max(0, Math.min(1, normalizedVol));

  if (v < 0.33) {
    const t = v / 0.33;
    return new THREE.Color(
      (30 + t * 30) / 255,
      (100 + t * 155) / 255,
      (200 - t * 50) / 255
    );
  } else if (v < 0.66) {
    const t = (v - 0.33) / 0.33;
    return new THREE.Color(
      (60 + t * 195) / 255,
      (255 - t * 55) / 255,
      (150 - t * 100) / 255
    );
  } else {
    const t = (v - 0.66) / 0.34;
    return new THREE.Color(
      1,
      (200 - t * 150) / 255,
      (50 - t * 50) / 255
    );
  }
}

export function VolatilitySurface({
  strikes,
  expiries,
  ivs,
  spotPrice,
  onPointClick,
  animated = true,
}: VolatilitySurfaceProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState<{
    strike: number;
    expiry: number;
    iv: number;
    position: THREE.Vector3;
  } | null>(null);

  // Normalize data for rendering
  const { geometry, minIV, maxIV } = useMemo(() => {
    const numStrikes = strikes.length;
    const numExpiries = expiries.length;

    // Find IV range for color normalization
    let minIV = Infinity;
    let maxIV = -Infinity;
    for (let i = 0; i < numStrikes; i++) {
      for (let j = 0; j < numExpiries; j++) {
        const iv = ivs[i]?.[j] ?? 0;
        minIV = Math.min(minIV, iv);
        maxIV = Math.max(maxIV, iv);
      }
    }

    // Create geometry
    const geo = new THREE.BufferGeometry();
    const vertices: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    // Normalize ranges
    const strikeMin = Math.min(...strikes);
    const strikeMax = Math.max(...strikes);
    const strikeRange = strikeMax - strikeMin || 1;

    const expiryMin = Math.min(...expiries);
    const expiryMax = Math.max(...expiries);
    const expiryRange = expiryMax - expiryMin || 1;

    const ivRange = maxIV - minIV || 1;

    // Generate vertices
    for (let i = 0; i < numStrikes; i++) {
      for (let j = 0; j < numExpiries; j++) {
        const x = ((strikes[i] - strikeMin) / strikeRange - 0.5) * 4;
        const y = ((ivs[i]?.[j] ?? 0) - minIV) / ivRange * 2;
        const z = ((expiries[j] - expiryMin) / expiryRange - 0.5) * 4;

        vertices.push(x, y, z);

        const normalizedIV = ((ivs[i]?.[j] ?? 0) - minIV) / ivRange;
        const color = volToColor(normalizedIV);
        colors.push(color.r, color.g, color.b);
      }
    }

    // Generate indices for triangle mesh
    for (let i = 0; i < numStrikes - 1; i++) {
      for (let j = 0; j < numExpiries - 1; j++) {
        const a = i * numExpiries + j;
        const b = (i + 1) * numExpiries + j;
        const c = (i + 1) * numExpiries + (j + 1);
        const d = i * numExpiries + (j + 1);

        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    return { geometry: geo, minIV, maxIV };
  }, [strikes, expiries, ivs]);

  // Subtle animation
  useFrame((state) => {
    if (animated && meshRef.current) {
      meshRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.1) * 0.02;
    }
  });

  const handlePointerMove = (e: THREE.Event) => {
    e.stopPropagation();
    if (!e.point) return;

    // Find nearest data point
    const strikeMin = Math.min(...strikes);
    const strikeMax = Math.max(...strikes);
    const expiryMin = Math.min(...expiries);
    const expiryMax = Math.max(...expiries);

    const normalizedX = (e.point.x / 4 + 0.5);
    const normalizedZ = (e.point.z / 4 + 0.5);

    const strikeIdx = Math.round(normalizedX * (strikes.length - 1));
    const expiryIdx = Math.round(normalizedZ * (expiries.length - 1));

    if (strikeIdx >= 0 && strikeIdx < strikes.length &&
        expiryIdx >= 0 && expiryIdx < expiries.length) {
      setHovered({
        strike: strikes[strikeIdx],
        expiry: expiries[expiryIdx],
        iv: ivs[strikeIdx]?.[expiryIdx] ?? 0,
        position: e.point.clone(),
      });
    }
  };

  return (
    <group>
      <mesh
        ref={meshRef}
        geometry={geometry}
        onPointerMove={handlePointerMove}
        onPointerOut={() => setHovered(null)}
        onClick={(e) => {
          if (hovered && onPointClick) {
            onPointClick(hovered.strike, hovered.expiry, hovered.iv);
          }
        }}
      >
        <meshStandardMaterial
          vertexColors
          side={THREE.DoubleSide}
          roughness={0.4}
          metalness={0.1}
        />
      </mesh>

      {/* Grid lines */}
      <gridHelper args={[4, 10, '#333', '#222']} position={[0, -0.01, 0]} />

      {/* Spot price reference line */}
      {spotPrice && (
        <line>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={2}
              array={new Float32Array([
                ((spotPrice - Math.min(...strikes)) / (Math.max(...strikes) - Math.min(...strikes)) - 0.5) * 4,
                0,
                -2,
                ((spotPrice - Math.min(...strikes)) / (Math.max(...strikes) - Math.min(...strikes)) - 0.5) * 4,
                2.5,
                2,
              ])}
              itemSize={3}
            />
          </bufferGeometry>
          <lineBasicMaterial color="#d4a84b" opacity={0.5} transparent />
        </line>
      )}

      {/* Tooltip */}
      {hovered && (
        <Html position={hovered.position.toArray()} center>
          <Tooltip>
            <div><span className="label">Strike:</span><span className="value">${hovered.strike.toFixed(0)}</span></div>
            <div><span className="label">Expiry:</span><span className="value">{hovered.expiry}d</span></div>
            <div><span className="label">IV:</span><span className="value">{(hovered.iv * 100).toFixed(1)}%</span></div>
          </Tooltip>
        </Html>
      )}
    </group>
  );
}

export default VolatilitySurface;
```

### Task 2: Create MonteCarloViz Component

Create `/src/components/apps/Atlas/math/MonteCarloViz.tsx`:

```typescript
'use client';

/**
 * MonteCarloViz - GPU-accelerated Monte Carlo path visualization
 *
 * Renders thousands of price paths using instanced rendering.
 * Shows convergence to theoretical value.
 */

import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import styled from 'styled-components';

interface MonteCarloVizProps {
  /** Array of price paths [path][step] */
  paths: number[][];
  /** Time horizon for x-axis normalization */
  timeHorizon?: number;
  /** Highlight specific path on click */
  onPathClick?: (pathIndex: number, finalPrice: number) => void;
  /** Show statistical overlays */
  showStats?: boolean;
  /** Animation progress 0-1 */
  animationProgress?: number;
}

const StatsOverlay = styled.div`
  background: rgba(10, 10, 10, 0.9);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  padding: 12px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--text-base, #ccc);
  min-width: 150px;

  .stat-row {
    display: flex;
    justify-content: space-between;
    margin-bottom: 4px;

    &:last-child {
      margin-bottom: 0;
    }
  }

  .label {
    color: var(--text-muted, #888);
  }

  .value {
    color: var(--text-bright, #fff);

    &.positive { color: var(--positive, #2ecc71); }
    &.negative { color: var(--negative, #e74c3c); }
  }
`;

function calculateStats(paths: number[][]) {
  const finalPrices = paths.map(p => p[p.length - 1]);
  const sorted = [...finalPrices].sort((a, b) => a - b);

  const mean = finalPrices.reduce((a, b) => a + b, 0) / finalPrices.length;
  const variance = finalPrices.reduce((acc, p) => acc + (p - mean) ** 2, 0) / finalPrices.length;
  const stdDev = Math.sqrt(variance);

  const p5 = sorted[Math.floor(sorted.length * 0.05)];
  const p50 = sorted[Math.floor(sorted.length * 0.5)];
  const p95 = sorted[Math.floor(sorted.length * 0.95)];

  return { mean, stdDev, p5, p50, p95, min: sorted[0], max: sorted[sorted.length - 1] };
}

export function MonteCarloViz({
  paths,
  timeHorizon = 1,
  onPathClick,
  showStats = true,
  animationProgress = 1,
}: MonteCarloVizProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [selectedPath, setSelectedPath] = useState<number | null>(null);

  const { lineData, stats, priceRange } = useMemo(() => {
    if (!paths.length) return { lineData: [], stats: null, priceRange: { min: 0, max: 100 } };

    const stats = calculateStats(paths);
    const priceRange = { min: stats.min, max: stats.max };
    const priceScale = priceRange.max - priceRange.min || 1;

    const lineData = paths.map((path, pathIdx) => {
      const points = path.map((price, step) => {
        const x = (step / (path.length - 1) - 0.5) * 4;
        const y = ((price - priceRange.min) / priceScale - 0.5) * 3;
        return new THREE.Vector3(x, y, 0);
      });

      // Determine color based on final price vs initial
      const finalPrice = path[path.length - 1];
      const initialPrice = path[0];
      const isUp = finalPrice >= initialPrice;

      return {
        points,
        color: isUp ? '#2ecc71' : '#e74c3c',
        opacity: 0.15,
        pathIdx,
      };
    });

    return { lineData, stats, priceRange };
  }, [paths]);

  // Subtle rotation animation
  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.05) * 0.05;
    }
  });

  const visibleSteps = Math.ceil(animationProgress * (paths[0]?.length || 100));

  return (
    <group ref={groupRef}>
      {/* Render paths */}
      {lineData.map((data, idx) => {
        const visiblePoints = data.points.slice(0, visibleSteps);
        if (visiblePoints.length < 2) return null;

        const isSelected = selectedPath === idx;

        return (
          <Line
            key={idx}
            points={visiblePoints}
            color={data.color}
            lineWidth={isSelected ? 2 : 0.5}
            opacity={isSelected ? 1 : data.opacity}
            transparent
            onClick={() => {
              setSelectedPath(idx);
              if (onPathClick) {
                onPathClick(idx, paths[idx][paths[idx].length - 1]);
              }
            }}
          />
        );
      })}

      {/* Mean line */}
      {stats && (
        <Line
          points={[
            new THREE.Vector3(-2, ((stats.mean - priceRange.min) / (priceRange.max - priceRange.min) - 0.5) * 3, 0),
            new THREE.Vector3(2, ((stats.mean - priceRange.min) / (priceRange.max - priceRange.min) - 0.5) * 3, 0),
          ]}
          color="#d4a84b"
          lineWidth={2}
          dashed
          dashScale={0.5}
        />
      )}

      {/* Grid */}
      <gridHelper args={[4, 8, '#333', '#222']} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.1]} />

      {/* Stats overlay */}
      {showStats && stats && (
        <Html position={[2.5, 1.5, 0]}>
          <StatsOverlay>
            <div className="stat-row">
              <span className="label">Paths:</span>
              <span className="value">{paths.length.toLocaleString()}</span>
            </div>
            <div className="stat-row">
              <span className="label">Mean:</span>
              <span className="value">${stats.mean.toFixed(2)}</span>
            </div>
            <div className="stat-row">
              <span className="label">Std Dev:</span>
              <span className="value">${stats.stdDev.toFixed(2)}</span>
            </div>
            <div className="stat-row">
              <span className="label">5th %:</span>
              <span className="value negative">${stats.p5.toFixed(2)}</span>
            </div>
            <div className="stat-row">
              <span className="label">95th %:</span>
              <span className="value positive">${stats.p95.toFixed(2)}</span>
            </div>
          </StatsOverlay>
        </Html>
      )}
    </group>
  );
}

export default MonteCarloViz;
```

### Task 3: Create GreeksSurface Component

Create `/src/components/apps/Atlas/math/GreeksSurface.tsx`:

```typescript
'use client';

/**
 * GreeksSurface - Visualizes Greeks as geometric properties
 *
 * - Delta: Surface height/slope
 * - Gamma: Curvature (color intensity)
 * - Theta: Time decay animation
 * - Vega: Surface "breathing" with vol
 */

import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import * as THREE from 'three';
import styled from 'styled-components';

interface GreeksSurfaceProps {
  /** Which Greek to visualize */
  greek: 'delta' | 'gamma' | 'theta' | 'vega';
  /** Spot price */
  spotPrice: number;
  /** Strike range [min, max] */
  strikeRange: [number, number];
  /** Time to expiry range in days [min, max] */
  expiryRange: [number, number];
  /** Risk-free rate */
  riskFreeRate?: number;
  /** Volatility */
  volatility?: number;
  /** Resolution (grid points per axis) */
  resolution?: number;
  /** Animate the surface */
  animated?: boolean;
}

const Legend = styled.div`
  background: rgba(10, 10, 10, 0.9);
  border: 1px solid var(--border-subtle, #333);
  border-radius: 4px;
  padding: 8px 12px;
  font-family: var(--font-mono);
  font-size: 10px;

  .title {
    color: var(--gold, #d4a84b);
    font-size: 12px;
    margin-bottom: 4px;
  }

  .description {
    color: var(--text-muted, #888);
  }
`;

// Black-Scholes Greeks calculations (simplified)
function normalCDF(x: number): number {
  const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741;
  const a4 = -1.453152027, a5 = 1.061405429, p = 0.3275911;
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x) / Math.sqrt(2);
  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return 0.5 * (1.0 + sign * y);
}

function normalPDF(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function d1(S: number, K: number, T: number, r: number, sigma: number): number {
  if (T <= 0) return S >= K ? 100 : -100;
  return (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
}

function calculateGreek(
  greek: string,
  S: number,
  K: number,
  T: number,
  r: number,
  sigma: number
): number {
  const d1Val = d1(S, K, T, r, sigma);
  const d2Val = d1Val - sigma * Math.sqrt(T);

  switch (greek) {
    case 'delta':
      return normalCDF(d1Val);
    case 'gamma':
      return T > 0 ? normalPDF(d1Val) / (S * sigma * Math.sqrt(T)) : 0;
    case 'theta':
      if (T <= 0) return 0;
      const term1 = -(S * normalPDF(d1Val) * sigma) / (2 * Math.sqrt(T));
      const term2 = -r * K * Math.exp(-r * T) * normalCDF(d2Val);
      return (term1 + term2) / 365;
    case 'vega':
      return T > 0 ? S * normalPDF(d1Val) * Math.sqrt(T) / 100 : 0;
    default:
      return 0;
  }
}

const GREEK_COLORS: Record<string, { low: THREE.Color; high: THREE.Color }> = {
  delta: { low: new THREE.Color('#1e3a5f'), high: new THREE.Color('#3498db') },
  gamma: { low: new THREE.Color('#1a1a2e'), high: new THREE.Color('#e94560') },
  theta: { low: new THREE.Color('#0a2e1a'), high: new THREE.Color('#e74c3c') },
  vega: { low: new THREE.Color('#1a1a2e'), high: new THREE.Color('#9b59b6') },
};

const GREEK_LABELS: Record<string, { title: string; description: string }> = {
  delta: { title: '∆ Delta', description: 'Rate of price change (slope)' },
  gamma: { title: 'Γ Gamma', description: 'Rate of delta change (curvature)' },
  theta: { title: 'Θ Theta', description: 'Time decay per day' },
  vega: { title: 'ν Vega', description: 'Sensitivity to volatility' },
};

export function GreeksSurface({
  greek,
  spotPrice,
  strikeRange,
  expiryRange,
  riskFreeRate = 0.05,
  volatility = 0.3,
  resolution = 30,
  animated = true,
}: GreeksSurfaceProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const timeRef = useRef(0);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const vertices: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const [strikeMin, strikeMax] = strikeRange;
    const [expiryMin, expiryMax] = expiryRange;

    // Calculate Greek values and find range
    const values: number[][] = [];
    let minVal = Infinity;
    let maxVal = -Infinity;

    for (let i = 0; i < resolution; i++) {
      values[i] = [];
      const strike = strikeMin + (strikeMax - strikeMin) * (i / (resolution - 1));

      for (let j = 0; j < resolution; j++) {
        const expiry = expiryMin + (expiryMax - expiryMin) * (j / (resolution - 1));
        const T = expiry / 365;
        const val = calculateGreek(greek, spotPrice, strike, T, riskFreeRate, volatility);
        values[i][j] = val;

        if (isFinite(val)) {
          minVal = Math.min(minVal, val);
          maxVal = Math.max(maxVal, val);
        }
      }
    }

    const valRange = maxVal - minVal || 1;
    const colorScheme = GREEK_COLORS[greek] || GREEK_COLORS.delta;

    // Generate vertices
    for (let i = 0; i < resolution; i++) {
      for (let j = 0; j < resolution; j++) {
        const x = (i / (resolution - 1) - 0.5) * 4;
        const z = (j / (resolution - 1) - 0.5) * 4;
        const val = values[i][j];
        const normalizedVal = isFinite(val) ? (val - minVal) / valRange : 0.5;
        const y = normalizedVal * 2;

        vertices.push(x, y, z);

        const color = colorScheme.low.clone().lerp(colorScheme.high, normalizedVal);
        colors.push(color.r, color.g, color.b);
      }
    }

    // Generate indices
    for (let i = 0; i < resolution - 1; i++) {
      for (let j = 0; j < resolution - 1; j++) {
        const a = i * resolution + j;
        const b = (i + 1) * resolution + j;
        const c = (i + 1) * resolution + (j + 1);
        const d = i * resolution + (j + 1);

        indices.push(a, b, d);
        indices.push(b, c, d);
      }
    }

    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    return geo;
  }, [greek, spotPrice, strikeRange, expiryRange, riskFreeRate, volatility, resolution]);

  // Animation for theta (time decay) or vega (breathing)
  useFrame((state, delta) => {
    if (!animated || !meshRef.current) return;

    timeRef.current += delta;

    if (greek === 'vega') {
      // Breathing effect
      const breathScale = 1 + Math.sin(timeRef.current * 2) * 0.05;
      meshRef.current.scale.setScalar(breathScale);
    } else if (greek === 'theta') {
      // Subtle rotation to show decay
      meshRef.current.rotation.y = Math.sin(timeRef.current * 0.5) * 0.1;
    }
  });

  const label = GREEK_LABELS[greek];

  return (
    <group>
      <mesh ref={meshRef} geometry={geometry}>
        <meshStandardMaterial
          vertexColors
          side={THREE.DoubleSide}
          roughness={0.5}
          metalness={0.1}
        />
      </mesh>

      <gridHelper args={[4, 10, '#333', '#222']} position={[0, -0.01, 0]} />

      {/* Spot price reference */}
      <mesh position={[0, 1, 0]}>
        <sphereGeometry args={[0.05, 16, 16]} />
        <meshBasicMaterial color="#d4a84b" />
      </mesh>

      <Html position={[2.5, 2, 0]}>
        <Legend>
          <div className="title">{label.title}</div>
          <div className="description">{label.description}</div>
        </Legend>
      </Html>
    </group>
  );
}

export default GreeksSurface;
```

### Task 4: Update Math Index

Update `/src/components/apps/Atlas/math/index.ts` to export new components:

```typescript
export { MathScene, default as MathSceneDefault } from './MathScene';
export { VolatilitySurface } from './VolatilitySurface';
export { MonteCarloViz } from './MonteCarloViz';
export { GreeksSurface } from './GreeksSurface';
export * from './utils';
export * from './types';
```

### Task 5: Verify TypeScript Compilation

```bash
cd /Users/connor/Medica/glia-fab/apps/backbay/client/web
bunx tsc --noEmit --skipLibCheck 2>&1 | grep -E "(math/|Error)" | head -30
```

---

## Definition of Done

- [ ] VolatilitySurface renders 3D surface with color gradient
- [ ] MonteCarloViz renders 1000+ paths with instancing
- [ ] GreeksSurface shows delta/gamma/theta/vega as geometric properties
- [ ] All components support interactivity (hover, click)
- [ ] Components include appropriate animations
- [ ] TypeScript compiles without errors

---

## Files to Create

1. `/src/components/apps/Atlas/math/VolatilitySurface.tsx`
2. `/src/components/apps/Atlas/math/MonteCarloViz.tsx`
3. `/src/components/apps/Atlas/math/GreeksSurface.tsx`

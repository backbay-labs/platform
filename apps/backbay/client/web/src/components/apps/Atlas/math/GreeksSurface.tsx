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
import { normalCDF, normalPDF } from './utils';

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

// Local d1 calculation with specialized boundary handling for surface visualization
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
  delta: { title: '\u0394 Delta', description: 'Rate of price change (slope)' },
  gamma: { title: '\u0393 Gamma', description: 'Rate of delta change (curvature)' },
  theta: { title: '\u0398 Theta', description: 'Time decay per day' },
  vega: { title: '\u03BD Vega', description: 'Sensitivity to volatility' },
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

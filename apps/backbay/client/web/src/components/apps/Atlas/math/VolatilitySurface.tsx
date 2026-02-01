'use client';

/**
 * VolatilitySurface - 3D parametric surface for implied volatility
 *
 * Renders strike × expiry × IV as an interactive 3D surface.
 * Color gradient: low vol (blue) → high vol (red)
 */

import { useMemo, useRef, useState } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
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

  // Memoize strike/expiry bounds to avoid recalculating on every pointer event
  const { strikeMin, strikeMax, expiryMin, expiryMax } = useMemo(() => ({
    strikeMin: Math.min(...strikes),
    strikeMax: Math.max(...strikes),
    expiryMin: Math.min(...expiries),
    expiryMax: Math.max(...expiries),
  }), [strikes, expiries]);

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
    const strikeRange = strikeMax - strikeMin || 1;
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
  }, [strikes, expiries, ivs, strikeMin, strikeMax, expiryMin, expiryMax]);

  // Subtle animation
  useFrame((state) => {
    if (animated && meshRef.current) {
      meshRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.1) * 0.02;
    }
  });

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (!e.point) return;

    // Use memoized bounds instead of recalculating on every pointer event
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
      {spotPrice && (() => {
        const normalizedSpot = ((spotPrice - strikeMin) / (strikeMax - strikeMin || 1) - 0.5) * 4;
        return (
          <Line
            points={[
              [normalizedSpot, 0, -2],
              [normalizedSpot, 2.5, 2],
            ]}
            color="#d4a84b"
            lineWidth={1}
            opacity={0.5}
            transparent
          />
        );
      })()}

      {/* Tooltip */}
      {hovered && (
        <Html position={hovered.position.toArray()} center>
          <Tooltip>
            <div><span className="label">Strike:</span><span className="value">${hovered.strike.toFixed(0)}</span></div>
            <div><span className="label">Expiry:</span><span className="value">{hovered.expiry}d</span></div>
            <div><span className="label">IV:</span><span className="value">{(hovered.iv * 100).toFixed(1)}%</span></div>
            <div><span className="label">IV Range:</span><span className="value">{(minIV * 100).toFixed(1)}% - {(maxIV * 100).toFixed(1)}%</span></div>
          </Tooltip>
        </Html>
      )}
    </group>
  );
}

export default VolatilitySurface;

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

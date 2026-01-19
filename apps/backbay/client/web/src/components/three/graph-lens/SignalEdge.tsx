'use client';

/**
 * Signal Edge
 *
 * 3D graph edge with signal-driven styling (confidence opacity, drift dashing).
 */

import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import React, { useMemo } from 'react';
import * as THREE from 'three';

import type { GraphEdge as GraphEdgeData } from '@/components/three/graph/types';
import type { SignalMap } from '@/types/primitives';
import { useSignalEdge } from '@/components/three/lens-signals';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

interface SignalEdgeProps {
  edge: GraphEdgeData;
  start: THREE.Vector3;
  end: THREE.Vector3;
  signals?: Partial<SignalMap>;
  isPathActive?: boolean;
  isDimmed?: boolean;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const SignalEdge: React.FC<SignalEdgeProps> = ({
  edge,
  start,
  end,
  signals,
  isPathActive = false,
  isDimmed = false,
}) => {
  // Get signal-driven styling
  const style = useSignalEdge({
    signals,
    isPathActive,
    isDimmed,
  });

  // Line points
  const points = useMemo(() => [start, end], [start, end]);

  // Compute opacity with pulse for active paths
  const [pulseOpacity, setPulseOpacity] = React.useState(style.opacity);

  useFrame(({ clock }) => {
    if (isPathActive) {
      const t = clock.elapsedTime;
      const pulse = 0.7 + 0.3 * Math.sin(t * 3);
      setPulseOpacity(style.opacity * pulse);
    }
  });

  const finalOpacity = isPathActive ? pulseOpacity : style.opacity;

  // Arrow for directed edges
  const arrowHelper = useMemo(() => {
    if (!edge.directed) return null;

    const length = start.distanceTo(end);
    const arrowLength = Math.min(0.3, length * 0.15);
    const arrowPosition = new THREE.Vector3().lerpVectors(start, end, 0.85);

    return { arrowLength, arrowPosition };
  }, [edge.directed, start, end]);

  return (
    <group>
      <Line
        points={points}
        color={style.color}
        lineWidth={style.lineWidth}
        transparent
        opacity={finalOpacity}
        dashed={style.isDashed}
        dashSize={style.dashSize}
        gapSize={style.gapSize}
        dashScale={style.dashScale}
      />

      {/* Arrow head for directed edges */}
      {arrowHelper && (
        <mesh position={arrowHelper.arrowPosition}>
          <coneGeometry args={[0.05, arrowHelper.arrowLength, 8]} />
          <meshBasicMaterial
            color={style.color}
            transparent
            opacity={style.opacity}
          />
        </mesh>
      )}
    </group>
  );
};

export default SignalEdge;

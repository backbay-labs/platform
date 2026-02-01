import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { Line2 } from 'three-stdlib';
import type { GraphEdge as GraphEdgeData } from './types';

interface GraphEdgeProps {
  edge: GraphEdgeData;
  start: THREE.Vector3;
  end: THREE.Vector3;
  isPathActive?: boolean;
  isDimmed?: boolean;
}

export const GraphEdge = ({ edge, start, end, isPathActive, isDimmed }: GraphEdgeProps) => {
  const lineRef = useRef<Line2>(null);

  const isAgentPath = edge.type === 'agentPath';
  const isSuggested = edge.type === 'suggested';
  const isDistraction = edge.type === 'distraction';

  const color =
    isPathActive || isAgentPath
      ? '#d4a84b'
      : isDistraction
        ? '#dc143c'
        : isSuggested
          ? '#cfd8ff'
          : '#6b8cbe';

  const opacity = isDimmed
    ? 0.03
    : isPathActive || isAgentPath
      ? 0.8
      : isDistraction
        ? 0.55
        : isSuggested
          ? 0.22
          : 0.08;

  const width = isPathActive || isAgentPath ? 2.3 : isDistraction ? 1.5 : 1;
  const dashed = isSuggested || isAgentPath || isPathActive || isDistraction;

  useFrame((_state, delta) => {
    if (lineRef.current && (isAgentPath || isPathActive || isSuggested || isDistraction)) {
      if (lineRef.current.material) {
        const speed = isPathActive ? 1.3 : isAgentPath ? 0.9 : isDistraction ? 0.3 : 0.5;
        lineRef.current.material.dashOffset -= delta * speed;
      }
    }
  });

  return (
    <Line
      ref={lineRef}
      points={[start, end]}
      color={color}
      transparent
      opacity={opacity}
      lineWidth={width}
      dashed={dashed}
      dashScale={isSuggested ? 2 : isDistraction ? 3 : 1.4}
      dashSize={isPathActive ? 0.22 : 0.16}
      gapSize={isPathActive ? 0.14 : 0.2}
      depthWrite={false}
      toneMapped={false}
    />
  );
};

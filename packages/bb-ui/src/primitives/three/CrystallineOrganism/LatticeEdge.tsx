/**
 * LatticeEdge
 *
 * Connection edge between organisms with type-based styling.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { LatticeEdgeProps } from "./types";
import { EDGE_STYLES, ORGANISM_COLORS } from "./constants";

export function LatticeEdge({
  edge,
  sourcePosition,
  targetPosition,
}: LatticeEdgeProps) {
  const lineRef = useRef<THREE.Line>(null);
  const style = EDGE_STYLES[edge.type];

  const points = useMemo(() => {
    return [
      new THREE.Vector3(...sourcePosition),
      new THREE.Vector3(...targetPosition),
    ];
  }, [sourcePosition, targetPosition]);

  const geometry = useMemo(() => {
    return new THREE.BufferGeometry().setFromPoints(points);
  }, [points]);

  // Get color based on edge type
  const color = useMemo(() => {
    switch (edge.type) {
      case "hierarchy":
        return ORGANISM_COLORS.kernel;
      case "data-flow":
        return ORGANISM_COLORS.task;
      case "dependency":
        return "#ffaa00";
      case "communication":
        return ORGANISM_COLORS.relay;
      case "speculative":
        return "#ffffff";
      default:
        return "#666666";
    }
  }, [edge.type]);

  // Animate pulse for communication edges
  useFrame(({ clock }) => {
    if (!lineRef.current) return;

    if (style.pulseGlow) {
      const t = clock.elapsedTime;
      const opacity = 0.3 + 0.2 * Math.sin(t * 3);
      (lineRef.current.material as THREE.LineBasicMaterial).opacity = opacity;
    }
  });

  return (
    <primitive object={new THREE.Line()} ref={lineRef} geometry={geometry}>
      <lineBasicMaterial
        color={color}
        transparent
        opacity={0.4 * edge.strength}
        linewidth={style.lineWidth}
        blending={THREE.AdditiveBlending}
      />
    </primitive>
  );
}

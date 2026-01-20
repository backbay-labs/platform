/**
 * Heartbeat
 *
 * Central pulse animation emanating from nucleus outward.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { HeartbeatProps } from "./types";
import { ANIMATION_CONFIG } from "./constants";

export function Heartbeat({ config, shellRadius }: HeartbeatProps) {
  const { bpm, intensity, color } = config;
  const { pulseRadiusMultiplier } = ANIMATION_CONFIG.heartbeat;

  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);

  // Convert BPM to seconds per beat
  const beatInterval = bpm > 0 ? 60 / bpm : 0;

  // Pulse rings - we'll animate scale and opacity
  const maxRadius = shellRadius * pulseRadiusMultiplier;

  useFrame(({ clock }) => {
    if (!meshRef.current || !materialRef.current || bpm === 0) return;

    const t = clock.elapsedTime;

    // Calculate pulse phase (0-1 within beat interval)
    const phase = beatInterval > 0 ? (t % beatInterval) / beatInterval : 0;

    // Scale expands from center
    const scale = phase * maxRadius;
    meshRef.current.scale.setScalar(Math.max(0.01, scale));

    // Opacity fades as it expands
    const opacity = (1 - phase) * intensity * 0.6;
    materialRef.current.opacity = opacity;
  });

  if (bpm === 0) return null;

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[1, 16, 16]} />
      <meshBasicMaterial
        ref={materialRef}
        color={color}
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.BackSide}
      />
    </mesh>
  );
}

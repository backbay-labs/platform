/**
 * Stress
 *
 * Membrane distortion and color shift for stress visualization.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { StressProps } from "./types";
import { ANIMATION_CONFIG, STATUS_COLORS } from "./constants";

export function Stress({ config, shellRadius, baseColor }: StressProps) {
  const { level, type } = config;
  const { pressureColorShift, errorColorShift, maxBulge } = ANIMATION_CONFIG.stress;

  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);

  const stressColor = useMemo(() => {
    if (level === 0) return baseColor;

    const base = new THREE.Color(baseColor);
    const target = new THREE.Color(
      type === "error" ? errorColorShift : pressureColorShift
    );

    return base.lerp(target, level * 0.7).getHexString();
  }, [baseColor, level, type]);

  useFrame(({ clock }) => {
    if (!meshRef.current || !materialRef.current || level === 0) return;

    const t = clock.elapsedTime;

    // Bulge effect based on stress level
    const bulgeAmount = level * maxBulge;
    const pulseFreq = type === "error" ? 8 : type === "timeout" ? 0.5 : 2;
    const pulse = 1 + bulgeAmount * Math.sin(t * pulseFreq);

    meshRef.current.scale.setScalar(shellRadius * 1.1 * pulse);

    // Opacity increases with stress
    materialRef.current.opacity = level * 0.3;
  });

  if (level === 0) return null;

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[1, 32, 32]} />
      <meshBasicMaterial
        ref={materialRef}
        color={`#${stressColor}`}
        transparent
        opacity={0}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        side={THREE.FrontSide}
      />
    </mesh>
  );
}

'use client';

import React, { useMemo, useRef } from 'react';
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface NexusClusterDockProps {
  clusterId: string;
  name: string;
  color?: string;
  position: [number, number, number];
  isActive?: boolean;
  isSprawled?: boolean;
  interactive?: boolean;
  onActivate?: (clusterId: string) => void;
}

export function NexusClusterDock({
  clusterId,
  name,
  color = '#d4a84b',
  position,
  isActive = false,
  isSprawled = false,
  interactive = false,
  onActivate,
}: NexusClusterDockProps) {
  const ringRef = useRef<THREE.Mesh>(null);
  const pillarRef = useRef<THREE.Mesh>(null);

  const baseColor = useMemo(() => new THREE.Color(color), [color]);
  const emissiveColor = useMemo(() => new THREE.Color(color).multiplyScalar(0.6), [color]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    const pulse = 0.5 + 0.5 * Math.sin(t * (isActive ? 2.2 : 1.3));

    const targetGlow = isActive ? 1.35 : isSprawled ? 0.95 : 0.45;
    const glow = targetGlow + pulse * (isActive ? 0.45 : 0.2);

    const ring = ringRef.current;
    if (ring) {
      const mat = ring.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = glow;
      ring.scale.setScalar(1 + pulse * (isActive ? 0.08 : 0.04));
    }

    const pillar = pillarRef.current;
    if (pillar) {
      const mat = pillar.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = glow * 0.6;
    }
  });

  return (
    <group position={position} userData={{ nexusClusterId: clusterId }}>
      <mesh
        ref={ringRef}
        rotation={[Math.PI / 2, 0, 0]}
        position={[0, 0.02, 0]}
        {...(interactive
          ? {
              onClick: (e) => {
                e.stopPropagation();
                onActivate?.(clusterId);
              },
            }
          : {})}
      >
        <torusGeometry args={[1.55, 0.065, 16, 80]} />
        <meshStandardMaterial
          color={baseColor}
          emissive={emissiveColor}
          emissiveIntensity={isActive ? 1.4 : 0.6}
          metalness={0.75}
          roughness={0.25}
        />
      </mesh>

      <mesh ref={pillarRef} position={[0, 0.65, 0]}>
        <cylinderGeometry args={[0.035, 0.06, 1.25, 12]} />
        <meshStandardMaterial
          color={baseColor}
          emissive={emissiveColor}
          emissiveIntensity={0.4}
          metalness={0.85}
          roughness={0.18}
        />
      </mesh>

      <mesh position={[0, 1.25, 0]}>
        <sphereGeometry args={[0.12, 16, 16]} />
        <meshStandardMaterial
          color={baseColor}
          emissive={emissiveColor}
          emissiveIntensity={1.1}
          metalness={0.2}
          roughness={0.05}
        />
      </mesh>

      <Text
        position={[0, 1.7, 0]}
        fontSize={0.28}
        letterSpacing={0.08}
        color={isActive ? '#ffffff' : 'rgba(255,255,255,0.75)'}
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.01}
        outlineColor="rgba(0,0,0,0.55)"
      >
        {name}
      </Text>
    </group>
  );
}

export default NexusClusterDock;


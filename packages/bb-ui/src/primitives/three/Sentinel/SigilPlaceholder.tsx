'use client';

import { useFrame } from '@react-three/fiber';
import React, { useMemo, useRef } from 'react';
import type { Group } from 'three';

const RING_SEGMENTS = 64;
const TICK_COUNT = 16;

export const SigilPlaceholder: React.FC<{ scale?: number }> = ({ scale = 1 }) => {
  const groupRef = useRef<Group>(null);
  const ticks = useMemo(() => Array.from({ length: TICK_COUNT }, (_, i) => i), []);

  useFrame((_, delta) => {
    if (!groupRef.current) return;
    groupRef.current.rotation.z += delta * 0.25;
    groupRef.current.rotation.x = 0.12;
  });

  return (
    <group ref={groupRef} scale={scale}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.62, 0.66, RING_SEGMENTS]} />
        <meshStandardMaterial
          color="#d4a84b"
          emissive="#d4a84b"
          emissiveIntensity={0.35}
          transparent
          opacity={0.6}
          metalness={0.4}
          roughness={0.3}
          toneMapped={false}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.44, 0.455, RING_SEGMENTS]} />
        <meshStandardMaterial
          color="#f2c96b"
          emissive="#f2c96b"
          emissiveIntensity={0.4}
          transparent
          opacity={0.7}
          metalness={0.35}
          roughness={0.35}
          toneMapped={false}
        />
      </mesh>
      <mesh rotation={[0, 0, 0]}>
        <torusGeometry args={[0.22, 0.01, 12, 96]} />
        <meshStandardMaterial
          color="#6b8cbe"
          emissive="#9bb4e3"
          emissiveIntensity={0.35}
          transparent
          opacity={0.6}
          metalness={0.2}
          roughness={0.2}
          toneMapped={false}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.12, 0.125, 32]} />
        <meshStandardMaterial
          color="#e6d3a3"
          emissive="#f2c96b"
          emissiveIntensity={0.4}
          transparent
          opacity={0.7}
          metalness={0.4}
          roughness={0.3}
          toneMapped={false}
        />
      </mesh>
      {ticks.map((i) => {
        const angle = (i / TICK_COUNT) * Math.PI * 2;
        const x = Math.cos(angle) * 0.74;
        const y = Math.sin(angle) * 0.74;
        return (
          <mesh key={`tick-${i}`} position={[x, y, 0]} rotation={[0, 0, angle]}>
            <boxGeometry args={[0.06, 0.012, 0.01]} />
            <meshStandardMaterial
              color="#d4a84b"
              emissive="#d4a84b"
              emissiveIntensity={0.3}
              transparent
              opacity={0.6}
              metalness={0.3}
              roughness={0.4}
              toneMapped={false}
            />
          </mesh>
        );
      })}
    </group>
  );
};

export default SigilPlaceholder;

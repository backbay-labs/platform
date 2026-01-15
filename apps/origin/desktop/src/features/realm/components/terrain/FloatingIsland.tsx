/**
 * FloatingIsland - Procedural floating landmass
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

interface FloatingIslandProps {
  position: [number, number, number];
  scale?: number;
  seed?: number;
  style?: "rocky" | "crystalline" | "organic" | "ancient";
}

/** Simple seeded random for procedural generation */
function seededRandom(seed: number) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

/** Generate island geometry based on seed */
function generateIslandGeometry(seed: number, style: string): THREE.BufferGeometry {
  const segments = 24;
  const baseRadius = 1;
  const height = 0.6;

  // Create base shape - flattened sphere with bottom cut off
  const geometry = new THREE.SphereGeometry(baseRadius, segments, segments, 0, Math.PI * 2, 0, Math.PI * 0.6);

  // Deform vertices for organic look
  const positions = geometry.attributes.position;
  const vertex = new THREE.Vector3();

  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);

    // Add noise based on position and seed
    const noise1 = seededRandom(seed + vertex.x * 100) * 0.3;
    const noise2 = seededRandom(seed + vertex.z * 100 + 50) * 0.3;
    const noise3 = seededRandom(seed + vertex.y * 100 + 100) * 0.2;

    // Scale based on height (flatter top, rougher bottom)
    const heightFactor = Math.max(0, -vertex.y) * 0.5;

    vertex.x += noise1 * (1 + heightFactor);
    vertex.z += noise2 * (1 + heightFactor);
    vertex.y += noise3 * heightFactor;

    // Flatten top slightly
    if (vertex.y > 0) {
      vertex.y *= 0.3;
    }

    // Add stalactite-like formations on bottom
    if (vertex.y < -0.3) {
      const stalactite = seededRandom(seed + i) > 0.7 ? seededRandom(seed + i * 2) * 0.5 : 0;
      vertex.y -= stalactite;
    }

    positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
  }

  geometry.computeVertexNormals();
  return geometry;
}

export function FloatingIsland({
  position,
  scale = 1,
  seed = 42,
  style = "rocky",
}: FloatingIslandProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  // Generate geometry once
  const geometry = useMemo(() => generateIslandGeometry(seed, style), [seed, style]);

  // Floating animation
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (meshRef.current) {
      meshRef.current.position.y = position[1] + Math.sin(t * 0.3 + seed) * 0.1;
      meshRef.current.rotation.y = Math.sin(t * 0.1 + seed) * 0.05;
    }
  });

  // Material colors based on style
  const colors = useMemo(() => {
    switch (style) {
      case "crystalline":
        return { base: "#1a1a2e", accent: "#4a9eff", emissive: "#2060aa" };
      case "organic":
        return { base: "#1a2a1a", accent: "#4ade80", emissive: "#22a060" };
      case "ancient":
        return { base: "#2a2520", accent: "#c9a227", emissive: "#806020" };
      default:
        return { base: "#1a1a1a", accent: "#666666", emissive: "#333333" };
    }
  }, [style]);

  return (
    <group position={position}>
      {/* Main island mesh */}
      <mesh ref={meshRef} geometry={geometry} scale={scale} castShadow receiveShadow>
        <meshStandardMaterial
          color={colors.base}
          roughness={0.8}
          metalness={0.2}
          flatShading
        />
      </mesh>

      {/* Top surface highlight */}
      <mesh position={[0, 0.15 * scale, 0]} scale={[scale * 0.9, scale * 0.1, scale * 0.9]}>
        <cylinderGeometry args={[0.8, 1, 0.1, 16]} />
        <meshStandardMaterial
          color={colors.accent}
          roughness={0.6}
          metalness={0.3}
          transparent
          opacity={0.3}
        />
      </mesh>

      {/* Subtle glow underneath */}
      <mesh
        ref={glowRef}
        position={[0, -0.5 * scale, 0]}
        scale={[scale * 1.2, scale * 0.3, scale * 1.2]}
      >
        <sphereGeometry args={[1, 16, 8]} />
        <meshBasicMaterial
          color={colors.emissive}
          transparent
          opacity={0.15}
        />
      </mesh>
    </group>
  );
}

export default FloatingIsland;

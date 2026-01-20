/**
 * OrganismShell
 *
 * Renders the crystalline shell (platonic solid) with status-based materials.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

import type { OrganismShellProps } from "./types";
import {
  ORGANISM_GEOMETRY,
  STATUS_MATERIALS,
  ANIMATION_CONFIG,
} from "./constants";

// Geometry factory - creates the appropriate platonic solid
function createGeometry(type: string, size: number): THREE.BufferGeometry {
  switch (type) {
    case "octahedron":
      return new THREE.OctahedronGeometry(size);
    case "icosahedron":
      return new THREE.IcosahedronGeometry(size, 0);
    case "dodecahedron":
      return new THREE.DodecahedronGeometry(size);
    case "tetrahedron":
      return new THREE.TetrahedronGeometry(size);
    case "box":
      return new THREE.BoxGeometry(size * 1.4, size * 1.4, size * 1.4);
    case "torus":
      return new THREE.TorusGeometry(size, size * 0.35, 16, 32);
    default:
      return new THREE.IcosahedronGeometry(size, 0);
  }
}

export function OrganismShell({
  type,
  status,
  color,
  size,
  selected = false,
  hovered = false,
}: OrganismShellProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const targetScaleRef = useRef(new THREE.Vector3(1, 1, 1));

  const geometryType = ORGANISM_GEOMETRY[type];
  const material = STATUS_MATERIALS[status];

  const geometry = useMemo(
    () => createGeometry(geometryType, size),
    [geometryType, size]
  );

  // Emissive color - shifts based on status
  const emissiveColor = useMemo(() => {
    if (status === "error") return "#ff0055";
    if (status === "speculative") return color; // Will shimmer via shader
    return color;
  }, [status, color]);

  useFrame(({ clock }, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const t = clock.elapsedTime;
    const scaleAlpha = 1 - Math.exp(-delta * 12);

    // Calculate target scale
    let targetScale = 1;
    if (selected) {
      targetScale = ANIMATION_CONFIG.select.scaleFactor;
    } else if (hovered) {
      targetScale = ANIMATION_CONFIG.hover.scaleFactor;
    }

    // Add subtle breathing animation for healthy status
    if (status === "healthy" && !selected && !hovered) {
      targetScale += 0.02 * Math.sin(t * 0.5);
    }

    // Error status gets a rapid flicker
    if (status === "error") {
      targetScale += 0.03 * Math.sin(t * 8);
    }

    // Speculative status gets shimmering scale
    if (status === "speculative") {
      targetScale += 0.02 * Math.sin(t * 2) * Math.cos(t * 3);
    }

    targetScaleRef.current.setScalar(targetScale);
    mesh.scale.lerp(targetScaleRef.current, scaleAlpha);

    // Slow rotation for visual interest
    mesh.rotation.y += delta * 0.1;
    mesh.rotation.x += delta * 0.05;
  });

  return (
    <group>
      {/* Main crystalline shell */}
      <mesh ref={meshRef} geometry={geometry}>
        <meshPhysicalMaterial
          color={color}
          emissive={emissiveColor}
          emissiveIntensity={material.emissiveIntensity}
          roughness={material.roughness}
          metalness={material.metalness}
          transparent
          opacity={material.opacity}
          transmission={material.transmission}
          ior={material.ior}
          thickness={size * 0.5}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Selection ring */}
      {selected && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[size * 1.4, size * 1.5, 32]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.6}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Hover glow */}
      {(hovered || selected) && (
        <mesh>
          <sphereGeometry args={[size * 1.6, 32, 32]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={selected ? 0.15 : 0.1}
            side={THREE.BackSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Error crack overlay - rendered as wireframe with displacement */}
      {status === "error" && (
        <mesh geometry={geometry}>
          <meshBasicMaterial
            color="#ff0055"
            wireframe
            transparent
            opacity={0.4}
          />
        </mesh>
      )}
    </group>
  );
}

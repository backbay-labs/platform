/**
 * DispatchTether - Energy connection between avatar and monument
 *
 * A glowing, animated energy line that connects the user's avatar to an
 * AI provider monument during active dispatches. Particles flow along the
 * tether based on direction (sending commands vs receiving results).
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Vec3, MonumentType } from "../../types";
import { TetherParticles } from "./TetherParticles";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type TetherDirection = "sending" | "receiving";

export interface DispatchTetherProps {
  /** Avatar position (source) */
  from: Vec3;
  /** Monument position (destination) */
  to: Vec3;
  /** Whether the tether is currently active */
  active: boolean;
  /** Intensity affects glow brightness and particle density (0-1) */
  intensity?: number;
  /** Direction of energy flow */
  direction?: TetherDirection;
  /** Monument type for color theming */
  monumentType?: MonumentType;
}

// -----------------------------------------------------------------------------
// Provider Colors (matching ProviderMonument)
// -----------------------------------------------------------------------------

const TETHER_COLORS: Record<MonumentType, { primary: string; emissive: string; glow: string }> = {
  claude: { primary: "#c9a227", emissive: "#ffd54f", glow: "#ff9800" },
  codex: { primary: "#4ade80", emissive: "#22c55e", glow: "#86efac" },
  opencode: { primary: "#4a9eff", emissive: "#60a5fa", glow: "#93c5fd" },
  crush: { primary: "#a78bfa", emissive: "#c084fc", glow: "#f472b6" },
};

// Default color for unspecified monument type
const DEFAULT_COLOR = { primary: "#60a5fa", emissive: "#93c5fd", glow: "#bfdbfe" };

// -----------------------------------------------------------------------------
// DispatchTether Component
// -----------------------------------------------------------------------------

export function DispatchTether({
  from,
  to,
  active,
  intensity = 0.7,
  direction = "sending",
  monumentType,
}: DispatchTetherProps) {
  const tubeRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);
  const waveOffsetRef = useRef(0);

  // Get colors based on monument type
  const colors = monumentType ? TETHER_COLORS[monumentType] : DEFAULT_COLOR;

  // Create the curved path between avatar and monument
  const { curve, tubeGeometry, glowGeometry } = useMemo(() => {
    const start = new THREE.Vector3(from.x, from.y, from.z);
    const end = new THREE.Vector3(to.x, to.y, to.z);

    // Calculate midpoint with arc height
    const midX = (from.x + to.x) / 2;
    const midZ = (from.z + to.z) / 2;
    const distance = start.distanceTo(end);
    // Arc height proportional to distance, minimum of 1.5 units
    const arcHeight = Math.max(from.y, to.y) + Math.max(1.5, distance * 0.3);

    // Create smooth curve with control points
    const curvePoints = [
      start,
      new THREE.Vector3(from.x, from.y + 0.5, from.z), // Rise from avatar
      new THREE.Vector3(midX, arcHeight, midZ), // Arc peak
      new THREE.Vector3(to.x, to.y + 1.0, to.z), // Descend to monument
      end,
    ];

    const catmullCurve = new THREE.CatmullRomCurve3(curvePoints);

    // Create tube geometry - thinner for the core
    const tube = new THREE.TubeGeometry(catmullCurve, 64, 0.025, 8, false);
    // Wider, more transparent for the glow
    const glow = new THREE.TubeGeometry(catmullCurve, 64, 0.08, 8, false);

    return { curve: catmullCurve, tubeGeometry: tube, glowGeometry: glow };
  }, [from.x, from.y, from.z, to.x, to.y, to.z]);

  // Animate the tether with wave effect
  useFrame(({ clock }) => {
    if (!active) return;

    const t = clock.elapsedTime;
    waveOffsetRef.current = t;

    // Pulsing glow effect
    if (glowRef.current) {
      const material = glowRef.current.material as THREE.MeshBasicMaterial;
      const pulse = 0.15 + Math.sin(t * 3) * 0.05 * intensity;
      material.opacity = pulse;
    }

    // Core tube subtle brightness variation
    if (tubeRef.current) {
      const material = tubeRef.current.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = 0.8 + Math.sin(t * 4) * 0.2 * intensity;
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Outer glow tube */}
      <mesh ref={glowRef} geometry={glowGeometry}>
        <meshBasicMaterial
          color={colors.glow}
          transparent
          opacity={0.15 * intensity}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>

      {/* Core energy tube */}
      <mesh ref={tubeRef} geometry={tubeGeometry}>
        <meshStandardMaterial
          color={colors.primary}
          emissive={colors.emissive}
          emissiveIntensity={0.8}
          roughness={0.3}
          metalness={0.6}
          transparent
          opacity={0.7 + intensity * 0.3}
        />
      </mesh>

      {/* Inner bright core */}
      <mesh geometry={new THREE.TubeGeometry(curve, 64, 0.01, 8, false)}>
        <meshBasicMaterial
          color="#ffffff"
          transparent
          opacity={0.5 * intensity}
        />
      </mesh>

      {/* Particle flow along the tether */}
      <TetherParticles
        curve={curve}
        direction={direction}
        intensity={intensity}
        color={colors.emissive}
        active={active}
      />

      {/* Connection point glow at avatar end */}
      <mesh position={[from.x, from.y, from.z]}>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshBasicMaterial
          color={colors.emissive}
          transparent
          opacity={0.6 * intensity}
        />
      </mesh>

      {/* Connection point glow at monument end */}
      <mesh position={[to.x, to.y, to.z]}>
        <sphereGeometry args={[0.1, 16, 16]} />
        <meshBasicMaterial
          color={colors.emissive}
          transparent
          opacity={0.7 * intensity}
        />
      </mesh>

      {/* Subtle ambient light along tether */}
      <pointLight
        position={[
          (from.x + to.x) / 2,
          Math.max(from.y, to.y) + 1.5,
          (from.z + to.z) / 2,
        ]}
        color={colors.emissive}
        intensity={intensity * 0.5}
        distance={4}
      />
    </group>
  );
}

export default DispatchTether;

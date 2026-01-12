/**
 * AnticipationLayer - Visual effects for building anticipation
 *
 * Renders anticipation effects for pending Money Moments:
 * - Seed stage (25-50%): Faint particle wisps
 * - Sprout stage (50-75%): Ghost structure outline
 * - Growth stage (75-90%): Rhythmic pulse ring
 * - Bloom stage (90-99%): Intense color, fast pulse
 * - Crescendo (99-100%): Maximum intensity before trigger
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { AnticipationState, AnticipationStage } from "./types";
import { getAnticipationStage } from "./types";
import type { Vec3, Color } from "../realm/types";

// =============================================================================
// UTILITIES
// =============================================================================

function hslToThreeColor(color: Color): THREE.Color {
  return new THREE.Color().setHSL(color.h / 360, color.s, color.l);
}

function vecToThree(v: Vec3): THREE.Vector3 {
  return new THREE.Vector3(v.x, v.y, v.z);
}

// =============================================================================
// PARTICLE WISPS (Seed Stage)
// =============================================================================

interface WispProps {
  position: Vec3;
  color: Color;
  intensity: number;
}

function ParticleWisps({ position, color, intensity }: WispProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const threeColor = useMemo(() => hslToThreeColor(color), [color]);

  const geometry = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const count = 20;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const theta = Math.random() * Math.PI * 2;
      const r = 0.5 + Math.random() * 0.5;
      positions[i * 3] = Math.cos(theta) * r;
      positions[i * 3 + 1] = Math.random() * 2;
      positions[i * 3 + 2] = Math.sin(theta) * r;

      velocities[i * 3] = (Math.random() - 0.5) * 0.01;
      velocities[i * 3 + 1] = 0.01 + Math.random() * 0.02;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.01;
    }

    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("velocity", new THREE.BufferAttribute(velocities, 3));
    return geo;
  }, []);

  useFrame((_, delta) => {
    if (!pointsRef.current) return;
    const positions = pointsRef.current.geometry.attributes.position;
    const velocities = pointsRef.current.geometry.attributes.velocity;

    for (let i = 0; i < positions.count; i++) {
      positions.array[i * 3] += (velocities.array as Float32Array)[i * 3] * delta * 60;
      positions.array[i * 3 + 1] += (velocities.array as Float32Array)[i * 3 + 1] * delta * 60;
      positions.array[i * 3 + 2] += (velocities.array as Float32Array)[i * 3 + 2] * delta * 60;

      // Reset if too high
      if (positions.array[i * 3 + 1] > 3) {
        positions.array[i * 3 + 1] = 0;
      }
    }
    positions.needsUpdate = true;
  });

  return (
    <points ref={pointsRef} position={[position.x, position.y, position.z]} geometry={geometry}>
      <pointsMaterial
        color={threeColor}
        size={0.08}
        transparent
        opacity={intensity * 0.6}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

// =============================================================================
// GHOST STRUCTURE (Sprout Stage)
// =============================================================================

interface GhostStructureProps {
  position: Vec3;
  color: Color;
  progress: number;
}

function GhostStructure({ position, color, progress }: GhostStructureProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const threeColor = useMemo(() => hslToThreeColor(color), [color]);

  // Opacity based on progress (0.5 to 0.75 maps to 0 to 0.5 opacity)
  const opacity = Math.min((progress - 0.5) * 2, 0.5);

  useFrame((state) => {
    if (!meshRef.current) return;
    // Gentle bob
    meshRef.current.position.y = position.y + Math.sin(state.clock.elapsedTime * 2) * 0.1;
    // Slow rotation
    meshRef.current.rotation.y += 0.005;
  });

  return (
    <mesh ref={meshRef} position={[position.x, position.y, position.z]}>
      <octahedronGeometry args={[0.5, 0]} />
      <meshBasicMaterial
        color={threeColor}
        transparent
        opacity={opacity}
        wireframe
        blending={THREE.AdditiveBlending}
      />
    </mesh>
  );
}

// =============================================================================
// PULSE RING (Growth Stage)
// =============================================================================

interface PulseRingProps {
  position: Vec3;
  color: Color;
  progress: number;
}

function PulseRing({ position, color, progress }: PulseRingProps) {
  const ringRef = useRef<THREE.Mesh>(null);
  const threeColor = useMemo(() => hslToThreeColor(color), [color]);

  // Pulse frequency increases with progress
  const pulseSpeed = 1 + (progress - 0.75) * 20; // 1Hz at 75%, up to 6Hz at 100%

  useFrame((state) => {
    if (!ringRef.current) return;
    const pulse = Math.sin(state.clock.elapsedTime * pulseSpeed * Math.PI * 2);
    const scale = 1 + pulse * 0.3;
    ringRef.current.scale.set(scale, scale, scale);

    const material = ringRef.current.material as THREE.MeshBasicMaterial;
    material.opacity = 0.3 + pulse * 0.2;
  });

  return (
    <mesh ref={ringRef} position={[position.x, position.y + 0.1, position.z]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.8, 1.0, 32]} />
      <meshBasicMaterial
        color={threeColor}
        transparent
        opacity={0.4}
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
}

// =============================================================================
// BLOOM EFFECT (Bloom Stage)
// =============================================================================

interface BloomEffectProps {
  position: Vec3;
  color: Color;
  progress: number;
}

function BloomEffect({ position, color, progress }: BloomEffectProps) {
  const groupRef = useRef<THREE.Group>(null);
  const threeColor = useMemo(() => hslToThreeColor(color), [color]);

  // Much faster pulse at bloom stage
  const pulseSpeed = 4 + (progress - 0.9) * 40;

  useFrame((state) => {
    if (!groupRef.current) return;
    const pulse = Math.sin(state.clock.elapsedTime * pulseSpeed * Math.PI * 2);
    const scale = 1.2 + pulse * 0.4;
    groupRef.current.scale.setScalar(scale);
    groupRef.current.rotation.y += 0.02;
  });

  return (
    <group ref={groupRef} position={[position.x, position.y, position.z]}>
      {/* Inner glow */}
      <mesh>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshBasicMaterial color={threeColor} transparent opacity={0.8} />
      </mesh>

      {/* Multiple pulse rings */}
      {[0, 1, 2].map((i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, (i * Math.PI) / 3]}>
          <ringGeometry args={[0.6 + i * 0.2, 0.7 + i * 0.2, 32]} />
          <meshBasicMaterial
            color={threeColor}
            transparent
            opacity={0.4 - i * 0.1}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      ))}

      {/* Vertical beam */}
      <mesh>
        <cylinderGeometry args={[0.05, 0.15, 3, 8]} />
        <meshBasicMaterial color={threeColor} transparent opacity={0.5} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

// =============================================================================
// CRESCENDO EFFECT (Final Stage)
// =============================================================================

interface CrescendoEffectProps {
  position: Vec3;
  color: Color;
}

function CrescendoEffect({ position, color }: CrescendoEffectProps) {
  const groupRef = useRef<THREE.Group>(null);
  const threeColor = useMemo(() => hslToThreeColor(color), [color]);

  useFrame((state) => {
    if (!groupRef.current) return;
    // Rapid pulsing
    const pulse = Math.sin(state.clock.elapsedTime * 20);
    groupRef.current.scale.setScalar(1.5 + pulse * 0.5);
    groupRef.current.rotation.y += 0.05;
  });

  return (
    <group ref={groupRef} position={[position.x, position.y, position.z]}>
      {/* Intense core */}
      <mesh>
        <sphereGeometry args={[0.4, 16, 16]} />
        <meshBasicMaterial color={threeColor} transparent opacity={1} />
      </mesh>

      {/* Outer glow shell */}
      <mesh>
        <sphereGeometry args={[0.8, 16, 16]} />
        <meshBasicMaterial color={threeColor} transparent opacity={0.3} side={THREE.BackSide} />
      </mesh>

      {/* Radiating rings */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} rotation={[(i * Math.PI) / 4, (i * Math.PI) / 6, 0]}>
          <torusGeometry args={[1 + i * 0.3, 0.02, 8, 32]} />
          <meshBasicMaterial color={threeColor} transparent opacity={0.6 - i * 0.1} />
        </mesh>
      ))}
    </group>
  );
}

// =============================================================================
// SINGLE ANTICIPATION EFFECT
// =============================================================================

interface AnticipationEffectProps {
  anticipation: AnticipationState;
}

function AnticipationEffect({ anticipation }: AnticipationEffectProps) {
  const stage = getAnticipationStage(anticipation.progress);

  if (stage === "dormant") {
    return null;
  }

  return (
    <group>
      {/* Always show wisps once we're past dormant */}
      <ParticleWisps
        position={anticipation.position}
        color={anticipation.color}
        intensity={Math.min(anticipation.progress * 2, 1)}
      />

      {/* Ghost structure at sprout stage */}
      {(stage === "sprout" || stage === "growth" || stage === "bloom" || stage === "crescendo") && (
        <GhostStructure position={anticipation.position} color={anticipation.color} progress={anticipation.progress} />
      )}

      {/* Pulse ring at growth stage */}
      {(stage === "growth" || stage === "bloom") && (
        <PulseRing position={anticipation.position} color={anticipation.color} progress={anticipation.progress} />
      )}

      {/* Bloom effect */}
      {stage === "bloom" && (
        <BloomEffect position={anticipation.position} color={anticipation.color} progress={anticipation.progress} />
      )}

      {/* Crescendo - maximum intensity */}
      {stage === "crescendo" && <CrescendoEffect position={anticipation.position} color={anticipation.color} />}
    </group>
  );
}

// =============================================================================
// MAIN LAYER
// =============================================================================

interface AnticipationLayerProps {
  anticipations: AnticipationState[];
  debug?: boolean;
}

/**
 * AnticipationLayer - Add to Realm scene to show anticipation effects
 *
 * Usage:
 * ```tsx
 * <Canvas>
 *   <AnticipationLayer anticipations={state.anticipations} />
 * </Canvas>
 * ```
 */
export function AnticipationLayer({ anticipations, debug = false }: AnticipationLayerProps) {
  return (
    <group name="anticipation-layer">
      {anticipations.map((anticipation) => (
        <AnticipationEffect key={anticipation.id} anticipation={anticipation} />
      ))}

      {debug && anticipations.length > 0 && (
        <mesh position={[0, 0.5, 0]}>
          <boxGeometry args={[0.3, 0.3, 0.3]} />
          <meshBasicMaterial color="cyan" wireframe />
        </mesh>
      )}
    </group>
  );
}

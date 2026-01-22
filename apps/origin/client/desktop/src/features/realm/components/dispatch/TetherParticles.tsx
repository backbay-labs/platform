/**
 * TetherParticles - Flowing particles along the dispatch tether
 *
 * A custom particle system using instanced meshes that flow along a bezier
 * curve path. Particles spawn at the source and despawn at the destination,
 * creating a visual representation of data/energy transfer.
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type ParticleDirection = "sending" | "receiving";

export interface TetherParticlesProps {
  /** The curve path to follow */
  curve: THREE.CatmullRomCurve3;
  /** Direction of particle flow */
  direction: ParticleDirection;
  /** Intensity affects speed and density (0-1) */
  intensity: number;
  /** Particle color */
  color: string;
  /** Whether particles are active */
  active: boolean;
}

// -----------------------------------------------------------------------------
// Particle State
// -----------------------------------------------------------------------------

interface ParticleState {
  /** Current position along curve (0-1) */
  t: number;
  /** Speed multiplier */
  speed: number;
  /** Size variation */
  scale: number;
  /** Offset from curve center */
  offset: THREE.Vector3;
  /** Phase for oscillation */
  phase: number;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const PARTICLE_COUNT = 40;
const BASE_SPEED = 0.008;
const SPAWN_RATE = 0.02; // Probability per frame to spawn a new particle

// -----------------------------------------------------------------------------
// TetherParticles Component
// -----------------------------------------------------------------------------

export function TetherParticles({
  curve,
  direction,
  intensity,
  color,
  active,
}: TetherParticlesProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const particleStates = useRef<ParticleState[]>([]);

  // Initialize particle states
  useMemo(() => {
    particleStates.current = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      particleStates.current.push({
        t: -1, // -1 means inactive
        speed: 0.8 + Math.random() * 0.4,
        scale: 0.5 + Math.random() * 0.5,
        offset: new THREE.Vector3(
          (Math.random() - 0.5) * 0.08,
          (Math.random() - 0.5) * 0.08,
          (Math.random() - 0.5) * 0.08
        ),
        phase: Math.random() * Math.PI * 2,
      });
    }
  }, []);

  // Temporary matrix and vector for instanced mesh updates
  const tempMatrix = useMemo(() => new THREE.Matrix4(), []);
  const tempPosition = useMemo(() => new THREE.Vector3(), []);
  const tempScale = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    if (!active || !meshRef.current) return;

    const t = clock.elapsedTime;
    const speedMultiplier = intensity * (direction === "sending" ? 1 : 1.2);

    // Spawn new particles
    const activeCount = particleStates.current.filter((p) => p.t >= 0).length;
    const targetCount = Math.floor(PARTICLE_COUNT * intensity);

    if (activeCount < targetCount && Math.random() < SPAWN_RATE * intensity) {
      // Find an inactive particle slot
      const inactive = particleStates.current.find((p) => p.t < 0);
      if (inactive) {
        inactive.t = direction === "sending" ? 0 : 1;
        // Randomize properties on spawn
        inactive.speed = 0.8 + Math.random() * 0.4;
        inactive.scale = 0.5 + Math.random() * 0.5;
        inactive.offset.set(
          (Math.random() - 0.5) * 0.08,
          (Math.random() - 0.5) * 0.08,
          (Math.random() - 0.5) * 0.08
        );
        inactive.phase = Math.random() * Math.PI * 2;
      }
    }

    // Update each particle
    particleStates.current.forEach((particle, i) => {
      if (particle.t < 0) {
        // Inactive particle - hide it
        tempMatrix.makeScale(0, 0, 0);
        meshRef.current!.setMatrixAt(i, tempMatrix);
        return;
      }

      // Move particle along curve
      const deltaT = BASE_SPEED * particle.speed * speedMultiplier;

      if (direction === "sending") {
        particle.t += deltaT;
        if (particle.t > 1) {
          particle.t = -1; // Despawn
          tempMatrix.makeScale(0, 0, 0);
          meshRef.current!.setMatrixAt(i, tempMatrix);
          return;
        }
      } else {
        particle.t -= deltaT;
        if (particle.t < 0) {
          particle.t = -1; // Despawn
          tempMatrix.makeScale(0, 0, 0);
          meshRef.current!.setMatrixAt(i, tempMatrix);
          return;
        }
      }

      // Get position on curve
      curve.getPoint(particle.t, tempPosition);

      // Add oscillating offset for organic movement
      const oscillation = Math.sin(t * 3 + particle.phase) * 0.02;
      tempPosition.add(particle.offset);
      tempPosition.y += oscillation;

      // Fade in/out at endpoints
      let opacity = 1;
      if (direction === "sending") {
        if (particle.t < 0.1) opacity = particle.t / 0.1;
        if (particle.t > 0.9) opacity = (1 - particle.t) / 0.1;
      } else {
        if (particle.t < 0.1) opacity = particle.t / 0.1;
        if (particle.t > 0.9) opacity = (1 - particle.t) / 0.1;
      }

      // Scale based on particle properties and fade
      const baseScale = 0.02 * particle.scale * intensity;
      const pulseScale = 1 + Math.sin(t * 5 + particle.phase) * 0.2;
      const finalScale = baseScale * pulseScale * opacity;

      tempScale.setScalar(finalScale);

      // Build transformation matrix
      tempMatrix.makeTranslation(tempPosition.x, tempPosition.y, tempPosition.z);
      tempMatrix.scale(tempScale);

      meshRef.current!.setMatrixAt(i, tempMatrix);
    });

    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, PARTICLE_COUNT]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.9}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

// -----------------------------------------------------------------------------
// Alternate implementation using Points for better performance
// (Use this if instanced meshes cause performance issues)
// -----------------------------------------------------------------------------

export function TetherParticlesPoints({
  curve,
  direction,
  intensity,
  color,
  active,
}: TetherParticlesProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const particleData = useRef<{ t: number; speed: number; phase: number }[]>([]);

  // Initialize particle data
  const positions = useMemo(() => {
    const count = PARTICLE_COUNT;
    const arr = new Float32Array(count * 3);
    particleData.current = [];

    for (let i = 0; i < count; i++) {
      particleData.current.push({
        t: -1,
        speed: 0.7 + Math.random() * 0.6,
        phase: Math.random() * Math.PI * 2,
      });
      arr[i * 3] = 0;
      arr[i * 3 + 1] = -1000; // Hide initially
      arr[i * 3 + 2] = 0;
    }

    return arr;
  }, []);

  const tempPosition = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    if (!active || !pointsRef.current) return;

    const t = clock.elapsedTime;
    const positionAttr = pointsRef.current.geometry.attributes.position;
    const posArray = positionAttr.array as Float32Array;
    const speedMultiplier = intensity;

    // Spawn and update particles
    const activeCount = particleData.current.filter((p) => p.t >= 0).length;
    const targetCount = Math.floor(PARTICLE_COUNT * intensity);

    if (activeCount < targetCount && Math.random() < SPAWN_RATE * intensity) {
      const inactive = particleData.current.find((p) => p.t < 0);
      if (inactive) {
        inactive.t = direction === "sending" ? 0 : 1;
        inactive.speed = 0.7 + Math.random() * 0.6;
        inactive.phase = Math.random() * Math.PI * 2;
      }
    }

    particleData.current.forEach((particle, i) => {
      if (particle.t < 0) {
        posArray[i * 3 + 1] = -1000; // Hide
        return;
      }

      const deltaT = BASE_SPEED * particle.speed * speedMultiplier;

      if (direction === "sending") {
        particle.t += deltaT;
        if (particle.t > 1) {
          particle.t = -1;
          posArray[i * 3 + 1] = -1000;
          return;
        }
      } else {
        particle.t -= deltaT;
        if (particle.t < 0) {
          particle.t = -1;
          posArray[i * 3 + 1] = -1000;
          return;
        }
      }

      curve.getPoint(particle.t, tempPosition);

      // Add subtle offset
      const offset = Math.sin(t * 3 + particle.phase) * 0.03;
      posArray[i * 3] = tempPosition.x + offset;
      posArray[i * 3 + 1] = tempPosition.y;
      posArray[i * 3 + 2] = tempPosition.z + offset;
    });

    positionAttr.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={PARTICLE_COUNT}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        color={color}
        size={0.06 * intensity}
        transparent
        opacity={0.8}
        sizeAttenuation
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}

export default TetherParticles;

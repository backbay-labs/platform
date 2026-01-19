"use client";

/**
 * GlyphAvatar - 3D animated agent avatar
 *
 * Visual representation of the agent with state-based animations
 * and trust tier visual treatments.
 */

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { AgentState, GlyphAvatarProps } from "./types";
import { AGENT_STATE_COLORS, AGENT_MODE_INTENSITY } from "./types";

// -----------------------------------------------------------------------------
// Inner Core - Pulsing center
// -----------------------------------------------------------------------------

interface InnerCoreProps {
  state: AgentState;
  intensity: number;
}

function InnerCore({ state, intensity }: InnerCoreProps) {
  const meshRef = React.useRef<THREE.Mesh>(null);
  const color = new THREE.Color(AGENT_STATE_COLORS[state]);

  useFrame((frameState) => {
    if (!meshRef.current) return;

    const t = frameState.clock.elapsedTime;

    // State-based animations
    switch (state) {
      case "idle":
        // Gentle breathing pulse
        meshRef.current.scale.setScalar(0.3 + Math.sin(t * 1.5) * 0.02);
        break;
      case "listening":
        // Quick responsive pulses
        meshRef.current.scale.setScalar(0.32 + Math.sin(t * 4) * 0.04);
        break;
      case "thinking":
        // Irregular, contemplative motion
        const thinkPulse = Math.sin(t * 2) * Math.sin(t * 3.7) * 0.05;
        meshRef.current.scale.setScalar(0.3 + thinkPulse);
        meshRef.current.rotation.y = t * 0.5;
        break;
      case "responding":
        // Confident, steady pulse
        meshRef.current.scale.setScalar(0.35 + Math.sin(t * 3) * 0.03);
        break;
      case "error":
        // Jittery, unstable
        meshRef.current.scale.setScalar(0.28 + Math.random() * 0.04);
        break;
    }
  });

  return (
    <mesh ref={meshRef}>
      <icosahedronGeometry args={[1, 2]} />
      <meshStandardMaterial
        color={color}
        emissive={color}
        emissiveIntensity={0.5 * intensity}
        metalness={0.8}
        roughness={0.2}
        transparent
        opacity={0.9}
      />
    </mesh>
  );
}

// -----------------------------------------------------------------------------
// Orbital Rings - State indicator rings
// -----------------------------------------------------------------------------

interface OrbitalRingsProps {
  state: AgentState;
  intensity: number;
}

function OrbitalRings({ state, intensity }: OrbitalRingsProps) {
  const ring1Ref = React.useRef<THREE.Mesh>(null);
  const ring2Ref = React.useRef<THREE.Mesh>(null);
  const ring3Ref = React.useRef<THREE.Mesh>(null);
  const color = new THREE.Color(AGENT_STATE_COLORS[state]);

  useFrame((frameState) => {
    const t = frameState.clock.elapsedTime;

    if (ring1Ref.current) {
      ring1Ref.current.rotation.x = t * 0.5;
      ring1Ref.current.rotation.y = t * 0.3;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.x = t * -0.4;
      ring2Ref.current.rotation.z = t * 0.5;
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.y = t * 0.6;
      ring3Ref.current.rotation.z = t * -0.3;
    }

    // State-based ring behavior
    if (state === "thinking") {
      // Speed up rotation when thinking
      if (ring1Ref.current) ring1Ref.current.rotation.y = t * 1.2;
      if (ring2Ref.current) ring2Ref.current.rotation.x = t * -1.0;
      if (ring3Ref.current) ring3Ref.current.rotation.z = t * 1.5;
    }
  });

  const ringOpacity = state === "idle" ? 0.2 : state === "error" ? 0.4 : 0.35;

  return (
    <group>
      {/* Primary ring */}
      <mesh ref={ring1Ref}>
        <torusGeometry args={[0.5, 0.015, 16, 64]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.3 * intensity}
          transparent
          opacity={ringOpacity * intensity}
        />
      </mesh>

      {/* Secondary ring */}
      <mesh ref={ring2Ref}>
        <torusGeometry args={[0.6, 0.01, 16, 64]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.2 * intensity}
          transparent
          opacity={ringOpacity * 0.7 * intensity}
        />
      </mesh>

      {/* Tertiary ring */}
      <mesh ref={ring3Ref}>
        <torusGeometry args={[0.7, 0.008, 16, 64]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.15 * intensity}
          transparent
          opacity={ringOpacity * 0.5 * intensity}
        />
      </mesh>
    </group>
  );
}

// -----------------------------------------------------------------------------
// Particle Field - Ambient particles
// -----------------------------------------------------------------------------

interface ParticleFieldProps {
  state: AgentState;
  intensity: number;
}

function ParticleField({ state, intensity }: ParticleFieldProps) {
  const pointsRef = React.useRef<THREE.Points>(null);
  const color = new THREE.Color(AGENT_STATE_COLORS[state]);

  // Generate particles
  const particles = React.useMemo(() => {
    const count = 50;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      // Spherical distribution
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const r = 0.4 + Math.random() * 0.4;

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      positions[i * 3 + 2] = r * Math.cos(phi);

      // Random velocities for animation
      velocities[i * 3] = (Math.random() - 0.5) * 0.02;
      velocities[i * 3 + 1] = (Math.random() - 0.5) * 0.02;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.02;
    }

    return { positions, velocities };
  }, []);

  useFrame((frameState) => {
    if (!pointsRef.current) return;

    const positions = pointsRef.current.geometry.attributes.position.array as Float32Array;
    const t = frameState.clock.elapsedTime;

    // State-based particle behavior
    const speed = state === "thinking" ? 2 : state === "listening" ? 1.5 : 1;

    for (let i = 0; i < positions.length / 3; i++) {
      const baseX = particles.positions[i * 3];
      const baseY = particles.positions[i * 3 + 1];
      const baseZ = particles.positions[i * 3 + 2];

      // Orbital motion around center
      const angle = t * speed * 0.5 + i * 0.1;
      const wobble = Math.sin(t * 2 + i) * 0.05;

      positions[i * 3] = baseX * Math.cos(angle) - baseZ * Math.sin(angle) + wobble;
      positions[i * 3 + 1] = baseY + Math.sin(t * 1.5 + i * 0.2) * 0.03;
      positions[i * 3 + 2] = baseX * Math.sin(angle) + baseZ * Math.cos(angle);
    }

    pointsRef.current.geometry.attributes.position.needsUpdate = true;
  });

  // Create geometry with positions
  const geometry = React.useMemo(() => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(particles.positions, 3));
    return geo;
  }, [particles.positions]);

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        color={color}
        size={0.02}
        transparent
        opacity={0.6 * intensity}
        sizeAttenuation
      />
    </points>
  );
}

// -----------------------------------------------------------------------------
// Glyph Avatar Container
// -----------------------------------------------------------------------------

export function GlyphAvatar({
  state,
  mode = "conversational",
  trustTier: _trustTier = "bronze",
  scale = 1,
  position = [0, 0, 0],
  onClick,
}: GlyphAvatarProps) {
  const groupRef = React.useRef<THREE.Group>(null);
  const intensity = AGENT_MODE_INTENSITY[mode];

  // Hover state
  const [isHovered, setIsHovered] = React.useState(false);

  // Gentle floating animation
  useFrame((frameState) => {
    if (!groupRef.current) return;

    const t = frameState.clock.elapsedTime;
    groupRef.current.position.y = position[1] + Math.sin(t * 0.8) * 0.05;

    // Subtle tilt based on state
    if (state === "listening") {
      groupRef.current.rotation.z = Math.sin(t * 2) * 0.05;
    } else if (state === "thinking") {
      groupRef.current.rotation.x = Math.sin(t * 0.5) * 0.1;
    }
  });

  return (
    <group
      ref={groupRef}
      position={position}
      scale={[scale, scale, scale]}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setIsHovered(true);
        document.body.style.cursor = onClick ? "pointer" : "default";
      }}
      onPointerOut={() => {
        setIsHovered(false);
        document.body.style.cursor = "auto";
      }}
    >
      {/* Inner core */}
      <InnerCore state={state} intensity={intensity} />

      {/* Orbital rings */}
      <OrbitalRings state={state} intensity={intensity} />

      {/* Particle field */}
      <ParticleField state={state} intensity={intensity} />

      {/* Hover glow */}
      {isHovered && (
        <mesh>
          <sphereGeometry args={[0.85, 32, 32]} />
          <meshBasicMaterial
            color={AGENT_STATE_COLORS[state]}
            transparent
            opacity={0.1}
          />
        </mesh>
      )}
    </group>
  );
}

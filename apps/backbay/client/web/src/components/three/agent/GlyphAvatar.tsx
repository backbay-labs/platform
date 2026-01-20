'use client';

/**
 * GlyphAvatar - Techno-Gothic Christian animated 3D agent avatar
 *
 * A sacred geometric glyph inspired by cathedral architecture:
 * - Chi-Rho / Cross core with emanating light
 * - Gothic pointed arch halo rings
 * - Stained glass color transitions
 * - Incense-like particle clouds
 * - Cathedral bell resonance pulses
 *
 * Follows Backbay color palette: cyan primary, gold sacred accents, rose for error
 */

import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { AgentState, AgentMood } from '@/lib/api/agent';

// -----------------------------------------------------------------------------
// Backbay Color Palette
// -----------------------------------------------------------------------------

const COLORS = {
  cyan: '#00f0ff',      // Primary
  emerald: '#00ff88',   // Success/speaking
  amber: '#ffaa00',     // Warning/sacred accent
  rose: '#ff0055',      // Error
  gold: '#ffd700',      // Sacred/trust
  muted: '#666666',     // Neutral
  deep: '#1a0a1f',      // Dark purple-black for depth
};

const STATE_COLORS: Record<AgentState, { primary: string; accent: string }> = {
  idle: { primary: COLORS.cyan, accent: COLORS.gold },
  listening: { primary: COLORS.cyan, accent: COLORS.amber },
  thinking: { primary: COLORS.amber, accent: COLORS.gold },
  speaking: { primary: COLORS.emerald, accent: COLORS.gold },
  error: { primary: COLORS.rose, accent: COLORS.amber },
};

const MOOD_INTENSITY: Record<AgentMood, number> = {
  neutral: 1.0,
  positive: 1.3,
  concerned: 0.85,
  alert: 1.5,
};

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

interface GlyphAvatarProps {
  state: AgentState;
  mood?: AgentMood;
  size?: 'sm' | 'md' | 'lg';
  position?: [number, number, number];
}

// -----------------------------------------------------------------------------
// Chi-Rho Cross Core
// -----------------------------------------------------------------------------

function SacredCore({
  state,
  primaryColor,
  accentColor,
  intensity,
}: {
  state: AgentState;
  primaryColor: THREE.Color;
  accentColor: THREE.Color;
  intensity: number;
}) {
  const verticalRef = useRef<THREE.Mesh>(null);
  const horizontalRef = useRef<THREE.Mesh>(null);
  const chiRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame((frameState) => {
    const t = frameState.clock.elapsedTime;

    // Breathing animation on all parts
    const breathe = 1 + Math.sin(t * 1.5) * 0.03 * intensity;

    if (verticalRef.current) {
      verticalRef.current.scale.set(breathe, breathe, breathe);
    }
    if (horizontalRef.current) {
      horizontalRef.current.scale.set(breathe, breathe, breathe);
    }

    // Chi (diagonal) rotation for thinking
    if (chiRef.current) {
      if (state === 'thinking') {
        chiRef.current.rotation.z += 0.015 * intensity;
      } else {
        // Gentle oscillation
        chiRef.current.rotation.z = Math.PI / 4 + Math.sin(t * 0.5) * 0.05;
      }
    }

    // Glow pulse
    if (glowRef.current) {
      const glowPulse = state === 'speaking'
        ? 1.4 + Math.sin(t * 8) * 0.2
        : state === 'error'
        ? 1.2 + Math.sin(t * 15) * 0.3
        : 1.2 + Math.sin(t * 2) * 0.1;
      glowRef.current.scale.setScalar(glowPulse * intensity);
    }

    // Error shake
    if (state === 'error' && verticalRef.current) {
      verticalRef.current.position.x = Math.sin(t * 25) * 0.02;
    }
  });

  const crossMaterial = useMemo(() => (
    <meshStandardMaterial
      color={primaryColor}
      emissive={primaryColor}
      emissiveIntensity={0.6 * intensity}
      metalness={0.7}
      roughness={0.3}
    />
  ), [primaryColor, intensity]);

  return (
    <group>
      {/* Inner glow sphere */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[0.18, 16, 16]} />
        <meshBasicMaterial
          color={accentColor}
          transparent
          opacity={0.15 * intensity}
        />
      </mesh>

      {/* Vertical beam of the cross */}
      <mesh ref={verticalRef}>
        <boxGeometry args={[0.04, 0.35, 0.04]} />
        {crossMaterial}
      </mesh>

      {/* Horizontal beam of the cross */}
      <mesh ref={horizontalRef} position={[0, 0.06, 0]}>
        <boxGeometry args={[0.22, 0.04, 0.04]} />
        {crossMaterial}
      </mesh>

      {/* Chi (X) overlay - the "Rho" part */}
      <group ref={chiRef} rotation={[0, 0, Math.PI / 4]}>
        <mesh>
          <boxGeometry args={[0.02, 0.25, 0.02]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={0.4 * intensity}
            metalness={0.8}
            roughness={0.2}
            transparent
            opacity={0.8}
          />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <boxGeometry args={[0.02, 0.25, 0.02]} />
          <meshStandardMaterial
            color={accentColor}
            emissive={accentColor}
            emissiveIntensity={0.4 * intensity}
            metalness={0.8}
            roughness={0.2}
            transparent
            opacity={0.8}
          />
        </mesh>
      </group>
    </group>
  );
}

// -----------------------------------------------------------------------------
// Gothic Halo Ring with Pointed Arches
// -----------------------------------------------------------------------------

function GothicHalo({
  radius,
  state,
  primaryColor,
  accentColor,
  intensity,
  rotationSpeed = 0.3,
}: {
  radius: number;
  state: AgentState;
  primaryColor: THREE.Color;
  accentColor: THREE.Color;
  intensity: number;
  rotationSpeed?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const pointCount = 8; // Gothic 8-point geometry

  useFrame((frameState) => {
    if (!groupRef.current) return;
    const t = frameState.clock.elapsedTime;

    // Rotation
    if (state === 'thinking') {
      groupRef.current.rotation.z += rotationSpeed * 0.05;
    } else if (state === 'listening') {
      groupRef.current.rotation.z = Math.sin(t * 2) * 0.1;
    } else {
      groupRef.current.rotation.z += rotationSpeed * 0.01;
    }

    // Pulse scale for speaking
    if (state === 'speaking') {
      const pulse = 1 + Math.sin(t * 6) * 0.05;
      groupRef.current.scale.setScalar(pulse);
    }
  });

  // Create pointed arch segments
  const archPoints = useMemo(() => {
    const points: THREE.Vector3[] = [];
    const segments = 64;

    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      // Add gothic "point" modulation
      const pointMod = 1 + Math.abs(Math.sin(angle * pointCount / 2)) * 0.08;
      const r = radius * pointMod;
      points.push(new THREE.Vector3(Math.cos(angle) * r, Math.sin(angle) * r, 0));
    }

    return points;
  }, [radius, pointCount]);

  const lineGeometry = useMemo(() => {
    const geometry = new THREE.BufferGeometry().setFromPoints(archPoints);
    return geometry;
  }, [archPoints]);

  return (
    <group ref={groupRef}>
      {/* Main halo ring */}
      <line>
        <primitive object={lineGeometry} attach="geometry" />
        <lineBasicMaterial
          color={primaryColor}
          transparent
          opacity={0.7 * intensity}
          linewidth={2}
        />
      </line>

      {/* Point markers at gothic arch peaks */}
      {Array.from({ length: pointCount }).map((_, i) => {
        const angle = (i / pointCount) * Math.PI * 2;
        const r = radius * 1.08;
        return (
          <mesh
            key={i}
            position={[Math.cos(angle) * r, Math.sin(angle) * r, 0]}
          >
            <sphereGeometry args={[0.015, 8, 8]} />
            <meshBasicMaterial
              color={accentColor}
              transparent
              opacity={0.9 * intensity}
            />
          </mesh>
        );
      })}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Sacred Light Rays (Aureole)
// -----------------------------------------------------------------------------

function AureoleRays({
  state,
  primaryColor,
  accentColor,
  intensity,
}: {
  state: AgentState;
  primaryColor: THREE.Color;
  accentColor: THREE.Color;
  intensity: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const rayCount = 12;

  useFrame((frameState) => {
    if (!groupRef.current) return;
    const t = frameState.clock.elapsedTime;

    // Gentle rotation
    groupRef.current.rotation.z = Math.sin(t * 0.3) * 0.1;

    // Pulse rays for different states
    groupRef.current.children.forEach((child, i) => {
      if (child instanceof THREE.Mesh) {
        const phase = (i / rayCount) * Math.PI * 2;
        let scale = 1;

        if (state === 'speaking') {
          scale = 1 + Math.sin(t * 8 + phase) * 0.3;
        } else if (state === 'thinking') {
          scale = 0.8 + Math.sin(t * 3 + phase) * 0.2;
        } else if (state === 'listening') {
          scale = 1.1 + Math.sin(t * 4 + phase * 2) * 0.1;
        } else {
          scale = 1 + Math.sin(t * 1.5 + phase) * 0.05;
        }

        child.scale.y = scale;
      }
    });
  });

  return (
    <group ref={groupRef}>
      {Array.from({ length: rayCount }).map((_, i) => {
        const angle = (i / rayCount) * Math.PI * 2;
        const isCardinal = i % 3 === 0;

        return (
          <mesh
            key={i}
            position={[0, 0, 0]}
            rotation={[0, 0, angle]}
          >
            <boxGeometry args={[0.008, isCardinal ? 0.5 : 0.35, 0.004]} />
            <meshStandardMaterial
              color={isCardinal ? accentColor : primaryColor}
              emissive={isCardinal ? accentColor : primaryColor}
              emissiveIntensity={0.3 * intensity}
              transparent
              opacity={(isCardinal ? 0.6 : 0.35) * intensity}
            />
          </mesh>
        );
      })}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Incense Particles (for thinking state)
// -----------------------------------------------------------------------------

function IncenseParticles({
  active,
  primaryColor,
  accentColor,
}: {
  active: boolean;
  primaryColor: THREE.Color;
  accentColor: THREE.Color;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const particleCount = 32;

  const { positions, velocities } = useMemo(() => {
    const pos = new Float32Array(particleCount * 3);
    const vel = new Float32Array(particleCount * 3);

    for (let i = 0; i < particleCount; i++) {
      // Start near center
      pos[i * 3] = (Math.random() - 0.5) * 0.2;
      pos[i * 3 + 1] = Math.random() * 0.1;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 0.2;

      // Upward spiral velocity
      const angle = Math.random() * Math.PI * 2;
      vel[i * 3] = Math.cos(angle) * 0.002;
      vel[i * 3 + 1] = 0.003 + Math.random() * 0.002;
      vel[i * 3 + 2] = Math.sin(angle) * 0.002;
    }

    return { positions: pos, velocities: vel };
  }, []);

  useFrame((frameState) => {
    if (!pointsRef.current || !active) return;
    const t = frameState.clock.elapsedTime;

    const posAttr = pointsRef.current.geometry.attributes.position;

    for (let i = 0; i < particleCount; i++) {
      let x = posAttr.getX(i) + velocities[i * 3];
      let y = posAttr.getY(i) + velocities[i * 3 + 1];
      let z = posAttr.getZ(i) + velocities[i * 3 + 2];

      // Add spiral motion
      const spiralAngle = t * 2 + i * 0.2;
      x += Math.cos(spiralAngle) * 0.001;
      z += Math.sin(spiralAngle) * 0.001;

      // Reset when too high
      if (y > 0.6) {
        x = (Math.random() - 0.5) * 0.1;
        y = 0;
        z = (Math.random() - 0.5) * 0.1;
      }

      posAttr.setXYZ(i, x, y, z);
    }

    posAttr.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        color={accentColor}
        size={0.025}
        transparent
        opacity={0.6}
        sizeAttenuation
      />
    </points>
  );
}

// -----------------------------------------------------------------------------
// Cathedral Bell Resonance (for speaking state)
// -----------------------------------------------------------------------------

function BellResonance({
  active,
  primaryColor,
}: {
  active: boolean;
  primaryColor: THREE.Color;
}) {
  const ring1Ref = useRef<THREE.Mesh>(null);
  const ring2Ref = useRef<THREE.Mesh>(null);
  const ring3Ref = useRef<THREE.Mesh>(null);

  useFrame((frameState) => {
    if (!active) return;
    const t = frameState.clock.elapsedTime;

    const refs = [ring1Ref, ring2Ref, ring3Ref];
    refs.forEach((ref, i) => {
      if (!ref.current) return;

      // Staggered expanding rings
      const phase = (t * 1.5 + i * 0.4) % 1.5;
      const scale = 0.2 + phase * 0.4;
      const opacity = Math.max(0, 1 - phase / 1.2);

      ref.current.scale.setScalar(scale);
      (ref.current.material as THREE.MeshBasicMaterial).opacity = opacity * 0.5;
    });
  });

  if (!active) return null;

  return (
    <group rotation={[Math.PI / 2, 0, 0]}>
      {[ring1Ref, ring2Ref, ring3Ref].map((ref, i) => (
        <mesh key={i} ref={ref}>
          <torusGeometry args={[1, 0.02, 8, 32]} />
          <meshBasicMaterial
            color={primaryColor}
            transparent
            opacity={0.4}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

const SIZE_SCALE: Record<'sm' | 'md' | 'lg', number> = {
  sm: 0.5,
  md: 0.8,
  lg: 1.2,
};

export function GlyphAvatar({
  state,
  mood = 'neutral',
  size = 'md',
  position = [0, 0, 0],
}: GlyphAvatarProps) {
  const groupRef = useRef<THREE.Group>(null);

  const { primary: primaryHex, accent: accentHex } = STATE_COLORS[state];
  const primaryColor = useMemo(() => new THREE.Color(primaryHex), [primaryHex]);
  const accentColor = useMemo(() => new THREE.Color(accentHex), [accentHex]);
  const intensity = MOOD_INTENSITY[mood];
  const scale = SIZE_SCALE[size];

  // Gentle floating animation
  useFrame((frameState) => {
    if (!groupRef.current) return;
    const t = frameState.clock.elapsedTime;
    groupRef.current.position.y = position[1] + Math.sin(t * 0.7) * 0.03;
  });

  return (
    <group ref={groupRef} position={position} scale={scale}>
      {/* Ambient point light from the avatar */}
      <pointLight
        color={primaryColor}
        intensity={0.4 * intensity}
        distance={4}
      />
      <pointLight
        color={accentColor}
        intensity={0.2 * intensity}
        distance={2}
        position={[0, 0.2, 0]}
      />

      {/* Sacred light rays (aureole) */}
      <AureoleRays
        state={state}
        primaryColor={primaryColor}
        accentColor={accentColor}
        intensity={intensity}
      />

      {/* Outer gothic halo */}
      <GothicHalo
        radius={0.55}
        state={state}
        primaryColor={primaryColor}
        accentColor={accentColor}
        intensity={intensity}
        rotationSpeed={-0.2}
      />

      {/* Inner gothic halo */}
      <GothicHalo
        radius={0.38}
        state={state}
        primaryColor={accentColor}
        accentColor={primaryColor}
        intensity={intensity}
        rotationSpeed={0.3}
      />

      {/* Chi-Rho cross core */}
      <SacredCore
        state={state}
        primaryColor={primaryColor}
        accentColor={accentColor}
        intensity={intensity}
      />

      {/* Incense particles (thinking) */}
      <IncenseParticles
        active={state === 'thinking'}
        primaryColor={primaryColor}
        accentColor={accentColor}
      />

      {/* Cathedral bell resonance (speaking) */}
      <BellResonance
        active={state === 'speaking'}
        primaryColor={primaryColor}
      />
    </group>
  );
}

export default GlyphAvatar;

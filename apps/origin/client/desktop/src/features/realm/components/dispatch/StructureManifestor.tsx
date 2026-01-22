/**
 * StructureManifestor - Animates structure spawning from ground
 *
 * When work completes, this component orchestrates a magical manifestation:
 * 1. Ground glows at spawn point (ring expanding outward)
 * 2. Wireframe rises (geometry outline only)
 * 3. Material fills in (solid surfaces appear)
 * 4. Final flash, structure settles
 * 5. Name label fades in
 *
 * The work literally becomes physical architecture.
 */

import { useRef, useState, useEffect, useCallback } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, Billboard, Sparkles } from "@react-three/drei";
import * as THREE from "three";
import type { Vec3 } from "../../types";
import { ManifestStructure } from "./ManifestStructure";
import {
  type ManifestStructureType,
  getMonumentColors,
  easeOutBack,
  easeOutCubic,
  easeOutExpo
} from "./manifestation-utils";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type ManifestationPhase =
  | "idle"
  | "glow"
  | "wireframe"
  | "fill"
  | "settle"
  | "complete";

export interface StructureManifestorProps {
  /** World position for manifestation */
  position: Vec3;
  /** Type of structure to manifest */
  structureType: ManifestStructureType;
  /** Whether manifestation is active */
  active: boolean;
  /** Called when manifestation completes */
  onComplete?: () => void;
  /** Display name for the structure */
  name: string;
  /** Monument type for color theming */
  monumentType: string;
  /** Complexity score 0-1 */
  complexity?: number;
  /** Total duration in seconds */
  duration?: number;
}

// -----------------------------------------------------------------------------
// Phase Timing (normalized 0-1)
// -----------------------------------------------------------------------------

const PHASE_TIMING = {
  glow: { start: 0, end: 0.15 },        // 0-15%: Ground glow appears
  wireframe: { start: 0.15, end: 0.5 }, // 15-50%: Wireframe rises
  fill: { start: 0.5, end: 0.85 },      // 50-85%: Material fills in
  settle: { start: 0.85, end: 1.0 }     // 85-100%: Final flourish
};

// -----------------------------------------------------------------------------
// Ground Glow Effect
// -----------------------------------------------------------------------------

interface GroundGlowProps {
  active: boolean;
  progress: number;
  color: string;
  glowColor: string;
}

function GroundGlow({ active, progress, color, glowColor }: GroundGlowProps) {
  const ringRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);
  const pulseRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!active) return;
    const t = clock.elapsedTime;

    // Expanding outer ring
    if (ringRef.current) {
      const scale = easeOutCubic(progress) * 1.5;
      ringRef.current.scale.setScalar(scale);
      const material = ringRef.current.material as THREE.MeshBasicMaterial;
      material.opacity = (1 - progress * 0.7) * 0.6;
    }

    // Inner ring with pulse
    if (innerRingRef.current) {
      const pulseScale = 0.5 + Math.sin(t * 8) * 0.1;
      innerRingRef.current.scale.setScalar(pulseScale + progress * 0.5);
    }

    // Central pulse
    if (pulseRef.current) {
      const pulse = 1 + Math.sin(t * 12) * 0.2;
      pulseRef.current.scale.setScalar(pulse * (1 - progress * 0.5));
    }
  });

  if (!active && progress === 0) return null;

  return (
    <group position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      {/* Outer expanding ring */}
      <mesh ref={ringRef}>
        <ringGeometry args={[0.3, 0.5, 32]} />
        <meshBasicMaterial
          color={glowColor}
          transparent
          opacity={0.5}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Inner glowing ring */}
      <mesh ref={innerRingRef}>
        <ringGeometry args={[0.1, 0.25, 32]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.7}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Central glow disc */}
      <mesh ref={pulseRef}>
        <circleGeometry args={[0.15, 32]} />
        <meshBasicMaterial
          color={glowColor}
          transparent
          opacity={0.4}
        />
      </mesh>
    </group>
  );
}

// -----------------------------------------------------------------------------
// Rising Particles Effect
// -----------------------------------------------------------------------------

interface RisingParticlesProps {
  active: boolean;
  progress: number;
  color: string;
}

function RisingParticles({ active, progress, color }: RisingParticlesProps) {
  const particlesRef = useRef<THREE.Points>(null);

  // Generate particle positions
  const { positions, velocities } = useRef({
    positions: new Float32Array(50 * 3),
    velocities: new Float32Array(50)
  }).current;

  useEffect(() => {
    // Initialize particle positions in a circle at ground level
    for (let i = 0; i < 50; i++) {
      const angle = (i / 50) * Math.PI * 2;
      const radius = 0.1 + Math.random() * 0.3;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = 0;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
      velocities[i] = 0.5 + Math.random() * 0.5;
    }
  }, [positions, velocities]);

  useFrame((_, delta) => {
    if (!active || !particlesRef.current) return;

    const posArray = particlesRef.current.geometry.attributes.position.array as Float32Array;

    for (let i = 0; i < 50; i++) {
      // Rise upward
      posArray[i * 3 + 1] += delta * velocities[i] * (1 + progress);

      // Reset when too high
      if (posArray[i * 3 + 1] > 1.5) {
        posArray[i * 3 + 1] = 0;
      }

      // Spiral inward as progress increases
      const angle = Math.atan2(posArray[i * 3 + 2], posArray[i * 3]);
      const radius = Math.sqrt(posArray[i * 3] ** 2 + posArray[i * 3 + 2] ** 2);
      const newRadius = radius * (1 - delta * 0.5 * progress);
      posArray[i * 3] = Math.cos(angle + delta * 2) * newRadius;
      posArray[i * 3 + 2] = Math.sin(angle + delta * 2) * newRadius;
    }

    particlesRef.current.geometry.attributes.position.needsUpdate = true;
  });

  if (!active) return null;

  return (
    <points ref={particlesRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={50}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        color={color}
        size={0.04}
        transparent
        opacity={0.8 * (1 - progress * 0.5)}
        sizeAttenuation
      />
    </points>
  );
}

// -----------------------------------------------------------------------------
// Emergence Beam Effect
// -----------------------------------------------------------------------------

interface EmergenceBeamProps {
  active: boolean;
  progress: number;
  color: string;
}

function EmergenceBeam({ active, progress, color }: EmergenceBeamProps) {
  const beamRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!active || !beamRef.current) return;
    const t = clock.elapsedTime;

    // Pulsing beam
    const pulse = 1 + Math.sin(t * 6) * 0.15;
    beamRef.current.scale.x = pulse * 0.5;
    beamRef.current.scale.z = pulse * 0.5;

    // Fade with progress
    const material = beamRef.current.material as THREE.MeshBasicMaterial;
    material.opacity = 0.3 * (1 - progress * 0.8);
  });

  if (!active) return null;

  return (
    <mesh ref={beamRef} position={[0, 2, 0]}>
      <cylinderGeometry args={[0.02, 0.15, 4, 8]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.3}
      />
    </mesh>
  );
}

// -----------------------------------------------------------------------------
// Final Flash Effect
// -----------------------------------------------------------------------------

interface FinalFlashProps {
  active: boolean;
  progress: number;
  color: string;
}

function FinalFlash({ active, progress, color }: FinalFlashProps) {
  const flashRef = useRef<THREE.Mesh>(null);
  const ringsRef = useRef<THREE.Mesh[]>([]);

  useFrame(() => {
    if (!active) return;

    // Expanding flash sphere
    if (flashRef.current) {
      const scale = easeOutExpo(progress) * 2;
      flashRef.current.scale.setScalar(scale);
      const material = flashRef.current.material as THREE.MeshBasicMaterial;
      material.opacity = (1 - progress) * 0.4;
    }

    // Expanding rings
    ringsRef.current.forEach((ring, i) => {
      if (ring) {
        const delay = i * 0.15;
        const ringProgress = Math.max(0, Math.min(1, (progress - delay) / (1 - delay)));
        const scale = easeOutCubic(ringProgress) * (2 + i * 0.5);
        ring.scale.setScalar(scale);
        const material = ring.material as THREE.MeshBasicMaterial;
        material.opacity = (1 - ringProgress) * 0.5;
      }
    });
  });

  if (!active) return null;

  return (
    <group position={[0, 0.5, 0]}>
      {/* Central flash */}
      <mesh ref={flashRef}>
        <sphereGeometry args={[0.3, 16, 16]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.4}
        />
      </mesh>

      {/* Expanding rings */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(el) => { if (el) ringsRef.current[i] = el; }}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, -0.3 + i * 0.2, 0]}
        >
          <ringGeometry args={[0.2, 0.25, 32]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.5}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Name Label Component
// -----------------------------------------------------------------------------

interface NameLabelProps {
  name: string;
  opacity: number;
  color: string;
  yOffset: number;
}

function NameLabel({ name, opacity, color, yOffset }: NameLabelProps) {
  return (
    <Billboard position={[0, yOffset, 0]}>
      <Text
        fontSize={0.12}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
        outlineWidth={0.015}
        outlineColor="#000000"
        fillOpacity={opacity}
        outlineOpacity={opacity}
      >
        {name}
      </Text>
      <Text
        position={[0, -0.15, 0]}
        fontSize={0.06}
        color={color}
        anchorX="center"
        anchorY="middle"
        fillOpacity={opacity * 0.8}
      >
        Manifested
      </Text>
    </Billboard>
  );
}

// -----------------------------------------------------------------------------
// Main StructureManifestor Component
// -----------------------------------------------------------------------------

export function StructureManifestor({
  position,
  structureType,
  active,
  onComplete,
  name,
  monumentType,
  complexity = 0.5,
  duration = 3
}: StructureManifestorProps) {
  const [phase, setPhase] = useState<ManifestationPhase>("idle");
  const [labelOpacity, setLabelOpacity] = useState(0);
  const progressRef = useRef(0);
  const completedRef = useRef(false);

  const colors = getMonumentColors(monumentType);

  // Reset when becoming inactive
  useEffect(() => {
    if (!active) {
      setPhase("idle");
      setLabelOpacity(0);
      progressRef.current = 0;
      completedRef.current = false;
    }
  }, [active]);

  // Main animation frame
  useFrame((_, delta) => {
    if (!active || phase === "complete") return;

    // Advance progress
    progressRef.current += delta / duration;
    const progress = Math.min(progressRef.current, 1);

    // Determine current phase based on progress
    if (progress < PHASE_TIMING.glow.end) {
      setPhase("glow");
    } else if (progress < PHASE_TIMING.wireframe.end) {
      setPhase("wireframe");
    } else if (progress < PHASE_TIMING.fill.end) {
      setPhase("fill");
    } else if (progress < PHASE_TIMING.settle.end) {
      setPhase("settle");
    } else if (!completedRef.current) {
      setPhase("complete");
      completedRef.current = true;

      // Fade in label
      const labelFadeStart = Date.now();
      const fadeLabel = () => {
        const elapsed = Date.now() - labelFadeStart;
        const fadeProgress = Math.min(elapsed / 500, 1);
        setLabelOpacity(easeOutCubic(fadeProgress));
        if (fadeProgress < 1) {
          requestAnimationFrame(fadeLabel);
        } else {
          onComplete?.();
        }
      };
      requestAnimationFrame(fadeLabel);
    }
  });

  // Calculate phase-specific progress
  const getPhaseProgress = useCallback((phaseName: keyof typeof PHASE_TIMING) => {
    const timing = PHASE_TIMING[phaseName];
    const progress = progressRef.current;
    if (progress < timing.start) return 0;
    if (progress > timing.end) return 1;
    return (progress - timing.start) / (timing.end - timing.start);
  }, []);

  // Structure visibility and properties
  const structureVisible = phase !== "idle" && phase !== "glow";
  const wireframe = phase === "wireframe";
  const structureOpacity = phase === "wireframe" ? 0.4 :
                          phase === "fill" ? 0.6 + getPhaseProgress("fill") * 0.4 :
                          1;

  // Structure rise animation
  const structureY = phase === "wireframe" ?
    easeOutBack(getPhaseProgress("wireframe")) * 0.3 - 0.3 :
    phase === "fill" || phase === "settle" || phase === "complete" ? 0 : -0.5;

  // Label position based on structure type
  const labelY = structureType === "code" ? 1.5 + complexity * 0.5 :
                 structureType === "documentation" ? 1.2 :
                 structureType === "test" ? 1.4 :
                 1.0;

  if (!active && phase === "idle") return null;

  return (
    <group position={[position.x, position.y, position.z]}>
      {/* Ground glow effect */}
      <GroundGlow
        active={phase === "glow" || phase === "wireframe"}
        progress={phase === "glow" ? getPhaseProgress("glow") : 1}
        color={colors.primary}
        glowColor={colors.glow}
      />

      {/* Rising particles */}
      <RisingParticles
        active={phase === "wireframe" || phase === "fill"}
        progress={phase === "wireframe" ? getPhaseProgress("wireframe") :
                 phase === "fill" ? getPhaseProgress("fill") : 0}
        color={colors.accent}
      />

      {/* Emergence beam from above */}
      {(phase === "wireframe" || phase === "fill") && (
        <EmergenceBeam
          active={true}
          progress={phase === "wireframe" ? getPhaseProgress("wireframe") :
                   getPhaseProgress("fill")}
          color={colors.glow}
        />
      )}

      {/* The manifesting structure */}
      {structureVisible && (
        <group position={[0, structureY, 0]}>
          <ManifestStructure
            type={structureType}
            complexity={complexity}
            monumentType={monumentType}
            name={name}
            wireframe={wireframe}
            opacity={structureOpacity}
            phase={phase}
          />
        </group>
      )}

      {/* Final flash effect */}
      <FinalFlash
        active={phase === "settle"}
        progress={getPhaseProgress("settle")}
        color={colors.glow}
      />

      {/* Ambient sparkles during manifestation */}
      {(phase === "fill" || phase === "settle") && (
        <Sparkles
          count={30}
          scale={[1, 1.5, 1]}
          position={[0, 0.5, 0]}
          size={2}
          speed={1.5}
          color={colors.accent}
          opacity={phase === "settle" ? 1 - getPhaseProgress("settle") : 0.8}
        />
      )}

      {/* Name label (fades in after complete) */}
      {phase === "complete" && (
        <NameLabel
          name={name}
          opacity={labelOpacity}
          color={colors.primary}
          yOffset={labelY}
        />
      )}

      {/* Point light during manifestation */}
      {phase !== "idle" && phase !== "complete" && (
        <pointLight
          position={[0, 0.5, 0]}
          color={colors.glow}
          intensity={phase === "settle" ? 2 : 1}
          distance={3}
        />
      )}
    </group>
  );
}

export default StructureManifestor;

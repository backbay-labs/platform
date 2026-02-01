/**
 * ManifestStructure - Structure meshes for completed work
 *
 * Renders different structure types based on the nature of completed work:
 * - code/feature: Crystalline tower - height based on complexity
 * - fix/patch: Repair node - glowing suture/weld aesthetic
 * - documentation: Tome pedestal - floating book/scroll shape
 * - test/validation: Shield obelisk - protective barrier look
 * - failed: Fractured shard - cracked, dim, unstable
 */

import { useRef, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Float, MeshDistortMaterial } from "@react-three/drei";
import * as THREE from "three";
import type { ManifestStructureType, MonumentColorScheme } from "./manifestation-utils";
import { getMonumentColors } from "./manifestation-utils";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface ManifestStructureProps {
  /** Structure type based on work result */
  type: ManifestStructureType;
  /** Complexity score 0-1 affects size/detail */
  complexity: number;
  /** Monument type for color theming */
  monumentType: string;
  /** Display name for the structure */
  name: string;
  /** Whether to render in wireframe mode */
  wireframe?: boolean;
  /** Material opacity for fade-in */
  opacity?: number;
  /** Phase of manifestation */
  phase?: "wireframe" | "fill" | "settle" | "complete";
}

// -----------------------------------------------------------------------------
// Crystalline Tower (code/feature)
// -----------------------------------------------------------------------------

function CrystallineTower({
  complexity,
  colors,
  wireframe,
  opacity,
  phase
}: {
  complexity: number;
  colors: MonumentColorScheme;
  wireframe: boolean;
  opacity: number;
  phase: string;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const mainCrystalRef = useRef<THREE.Mesh>(null);

  // Height scales with complexity (0.8 to 2.0)
  const height = 0.8 + complexity * 1.2;
  const segments = 4 + Math.floor(complexity * 4);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (groupRef.current && phase === "complete") {
      groupRef.current.rotation.y = t * 0.1;
    }
    if (mainCrystalRef.current) {
      const pulse = 1 + Math.sin(t * 2) * 0.02;
      mainCrystalRef.current.scale.setScalar(pulse);
    }
  });

  // Generate facet positions based on complexity
  const facets = useMemo(() => {
    const result: Array<{
      position: [number, number, number];
      rotation: [number, number, number];
      scale: number;
      height: number;
    }> = [];

    const count = 3 + Math.floor(complexity * 5);
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const radius = 0.15 + Math.random() * 0.1;
      const h = 0.2 + Math.random() * height * 0.6;
      result.push({
        position: [
          Math.cos(angle) * radius,
          h * 0.5,
          Math.sin(angle) * radius
        ],
        rotation: [
          (Math.random() - 0.5) * 0.3,
          angle,
          (Math.random() - 0.5) * 0.2
        ],
        scale: 0.3 + Math.random() * 0.3,
        height: h * 0.5
      });
    }
    return result;
  }, [complexity, height]);

  const emissiveIntensity = wireframe ? 0.2 : phase === "settle" ? 0.8 : 0.5;

  return (
    <group ref={groupRef}>
      {/* Base platform */}
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.25, 0.35, 0.1, 6]} />
        <meshStandardMaterial
          color={colors.dark}
          roughness={0.7}
          metalness={0.3}
          wireframe={wireframe}
          transparent
          opacity={opacity}
        />
      </mesh>

      {/* Main crystal spire */}
      <mesh ref={mainCrystalRef} position={[0, height / 2 + 0.1, 0]}>
        <cylinderGeometry args={[0.05, 0.18, height, segments]} />
        <meshStandardMaterial
          color={colors.primary}
          emissive={colors.glow}
          emissiveIntensity={emissiveIntensity}
          roughness={0.15}
          metalness={0.85}
          wireframe={wireframe}
          transparent
          opacity={opacity * 0.95}
        />
      </mesh>

      {/* Crystal tip */}
      <mesh position={[0, height + 0.15, 0]}>
        <octahedronGeometry args={[0.08, 0]} />
        <meshStandardMaterial
          color={colors.accent}
          emissive={colors.glow}
          emissiveIntensity={emissiveIntensity * 1.5}
          roughness={0.1}
          metalness={0.9}
          wireframe={wireframe}
          transparent
          opacity={opacity}
        />
      </mesh>

      {/* Surrounding facets */}
      {facets.map((facet, i) => (
        <mesh
          key={i}
          position={facet.position}
          rotation={facet.rotation}
          scale={facet.scale}
        >
          <cylinderGeometry args={[0.02, 0.06, facet.height, 4]} />
          <meshStandardMaterial
            color={colors.primary}
            emissive={colors.glow}
            emissiveIntensity={emissiveIntensity * 0.7}
            roughness={0.2}
            metalness={0.8}
            wireframe={wireframe}
            transparent
            opacity={opacity * 0.9}
          />
        </mesh>
      ))}

      {/* Inner glow */}
      {!wireframe && (
        <pointLight
          position={[0, height / 2, 0]}
          color={colors.glow}
          intensity={phase === "complete" ? 1 : 0.5}
          distance={2}
        />
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Repair Node (fix/patch)
// -----------------------------------------------------------------------------

function RepairNode({
  complexity,
  colors,
  wireframe,
  opacity,
  phase
}: {
  complexity: number;
  colors: MonumentColorScheme;
  wireframe: boolean;
  opacity: number;
  phase: string;
}) {
  const nodeRef = useRef<THREE.Group>(null);
  const pulseRef = useRef<THREE.Mesh>(null);
  const arcRefs = useRef<THREE.Mesh[]>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;

    if (nodeRef.current && phase === "complete") {
      nodeRef.current.rotation.y = t * 0.2;
    }

    // Pulse the central node
    if (pulseRef.current) {
      const pulse = 0.9 + Math.sin(t * 4) * 0.1;
      pulseRef.current.scale.setScalar(pulse);
    }

    // Animate welding arcs
    arcRefs.current.forEach((arc, i) => {
      if (arc) {
        const offset = (i / 4) * Math.PI * 2;
        arc.rotation.z = Math.sin(t * 3 + offset) * 0.3;
        const material = arc.material as THREE.MeshStandardMaterial;
        material.emissiveIntensity = 0.5 + Math.sin(t * 8 + offset) * 0.3;
      }
    });
  });

  const emissiveIntensity = wireframe ? 0.2 : phase === "settle" ? 1.2 : 0.6;
  const scale = 0.6 + complexity * 0.4;

  return (
    <group ref={nodeRef} scale={scale}>
      {/* Central repair node - icosahedron */}
      <Float speed={2} rotationIntensity={0.2} floatIntensity={0.15}>
        <mesh ref={pulseRef} position={[0, 0.4, 0]}>
          <icosahedronGeometry args={[0.2, 1]} />
          <meshStandardMaterial
            color={colors.primary}
            emissive={colors.glow}
            emissiveIntensity={emissiveIntensity}
            roughness={0.2}
            metalness={0.7}
            wireframe={wireframe}
            transparent
            opacity={opacity}
          />
        </mesh>
      </Float>

      {/* Welding/suture arcs */}
      {[0, 1, 2, 3].map((i) => {
        const angle = (i / 4) * Math.PI * 2;
        return (
          <mesh
            key={i}
            ref={(el) => { if (el) arcRefs.current[i] = el; }}
            position={[
              Math.cos(angle) * 0.25,
              0.4,
              Math.sin(angle) * 0.25
            ]}
            rotation={[Math.PI / 2, 0, angle]}
          >
            <torusGeometry args={[0.12, 0.015, 8, 16, Math.PI]} />
            <meshStandardMaterial
              color={colors.accent}
              emissive={colors.glow}
              emissiveIntensity={emissiveIntensity * 0.8}
              roughness={0.3}
              metalness={0.6}
              wireframe={wireframe}
              transparent
              opacity={opacity * 0.9}
            />
          </mesh>
        );
      })}

      {/* Base ring */}
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.15, 0.25, 32]} />
        <meshStandardMaterial
          color={colors.dark}
          emissive={colors.primary}
          emissiveIntensity={emissiveIntensity * 0.3}
          roughness={0.5}
          metalness={0.5}
          wireframe={wireframe}
          transparent
          opacity={opacity}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Healing glow */}
      {!wireframe && (
        <pointLight
          position={[0, 0.4, 0]}
          color={colors.glow}
          intensity={phase === "complete" ? 1.5 : 0.8}
          distance={1.5}
        />
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Tome Pedestal (documentation)
// -----------------------------------------------------------------------------

function TomePedestal({
  complexity,
  colors,
  wireframe,
  opacity,
  phase
}: {
  complexity: number;
  colors: MonumentColorScheme;
  wireframe: boolean;
  opacity: number;
  phase: string;
}) {
  const bookRef = useRef<THREE.Group>(null);
  const pageRefs = useRef<THREE.Mesh[]>([]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;

    // Gentle floating rotation
    if (bookRef.current) {
      bookRef.current.rotation.y = Math.sin(t * 0.5) * 0.2;
      bookRef.current.position.y = 0.6 + Math.sin(t) * 0.03;
    }

    // Animated page flutter
    pageRefs.current.forEach((page, i) => {
      if (page) {
        const offset = i * 0.1;
        page.rotation.y = Math.sin(t * 2 + offset) * 0.1;
      }
    });
  });

  const emissiveIntensity = wireframe ? 0.2 : phase === "settle" ? 0.8 : 0.4;
  const bookThickness = 0.08 + complexity * 0.08;
  const pageCount = 3 + Math.floor(complexity * 4);

  return (
    <group>
      {/* Stone pedestal */}
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.12, 0.18, 0.3, 8]} />
        <meshStandardMaterial
          color="#1a1a2e"
          roughness={0.8}
          metalness={0.2}
          wireframe={wireframe}
          transparent
          opacity={opacity}
        />
      </mesh>

      {/* Floating book group */}
      <Float speed={1.5} rotationIntensity={0.1} floatIntensity={0.2}>
        <group ref={bookRef} position={[0, 0.6, 0]} rotation={[0.2, 0, 0]}>
          {/* Book cover */}
          <mesh>
            <boxGeometry args={[0.25, bookThickness, 0.35]} />
            <meshStandardMaterial
              color={colors.primary}
              emissive={colors.glow}
              emissiveIntensity={emissiveIntensity * 0.5}
              roughness={0.4}
              metalness={0.5}
              wireframe={wireframe}
              transparent
              opacity={opacity}
            />
          </mesh>

          {/* Pages (visible from side) */}
          {Array.from({ length: pageCount }).map((_, i) => (
            <mesh
              key={i}
              ref={(el) => { if (el) pageRefs.current[i] = el; }}
              position={[0.005, -bookThickness / 2 + 0.01 + (i / pageCount) * (bookThickness - 0.02), 0]}
              rotation={[0, 0, 0]}
            >
              <planeGeometry args={[0.22, 0.32]} />
              <meshStandardMaterial
                color="#f5f5dc"
                emissive={colors.accent}
                emissiveIntensity={emissiveIntensity * 0.2}
                roughness={0.9}
                metalness={0}
                wireframe={wireframe}
                transparent
                opacity={opacity * 0.95}
                side={THREE.DoubleSide}
              />
            </mesh>
          ))}

          {/* Glowing runes on cover */}
          <mesh position={[0.001, bookThickness / 2 + 0.001, 0]}>
            <planeGeometry args={[0.15, 0.2]} />
            <meshBasicMaterial
              color={colors.glow}
              transparent
              opacity={wireframe ? 0 : opacity * 0.6}
            />
          </mesh>
        </group>
      </Float>

      {/* Knowledge aura */}
      {!wireframe && (
        <>
          <pointLight
            position={[0, 0.7, 0]}
            color={colors.glow}
            intensity={phase === "complete" ? 0.8 : 0.4}
            distance={1.5}
          />
          {/* Floating particles would go here */}
        </>
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Shield Obelisk (test/validation)
// -----------------------------------------------------------------------------

function ShieldObelisk({
  complexity,
  colors,
  wireframe,
  opacity,
  phase
}: {
  complexity: number;
  colors: MonumentColorScheme;
  wireframe: boolean;
  opacity: number;
  phase: string;
}) {
  const shieldRef = useRef<THREE.Mesh>(null);
  const barrierRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;

    // Shield pulse
    if (shieldRef.current && phase === "complete") {
      const pulse = 1 + Math.sin(t * 2) * 0.05;
      shieldRef.current.scale.setScalar(pulse);
    }

    // Barrier rotation and pulse
    if (barrierRef.current) {
      barrierRef.current.rotation.y = t * 0.3;
      const barrierPulse = 1 + Math.sin(t * 3) * 0.1;
      barrierRef.current.scale.setScalar(barrierPulse);
    }
  });

  const emissiveIntensity = wireframe ? 0.2 : phase === "settle" ? 1 : 0.5;
  const height = 0.6 + complexity * 0.5;

  return (
    <group>
      {/* Base platform - hexagonal */}
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.25, 0.3, 0.1, 6]} />
        <meshStandardMaterial
          color={colors.dark}
          roughness={0.6}
          metalness={0.4}
          wireframe={wireframe}
          transparent
          opacity={opacity}
        />
      </mesh>

      {/* Central obelisk */}
      <mesh position={[0, height / 2 + 0.1, 0]}>
        <cylinderGeometry args={[0.06, 0.12, height, 4]} />
        <meshStandardMaterial
          color={colors.primary}
          emissive={colors.glow}
          emissiveIntensity={emissiveIntensity}
          roughness={0.3}
          metalness={0.7}
          wireframe={wireframe}
          transparent
          opacity={opacity}
        />
      </mesh>

      {/* Shield emblem */}
      <Float speed={1} rotationIntensity={0.05} floatIntensity={0.1}>
        <mesh
          ref={shieldRef}
          position={[0, height + 0.2, 0]}
          rotation={[0, 0, 0]}
        >
          <octahedronGeometry args={[0.12, 0]} />
          <meshStandardMaterial
            color={colors.accent}
            emissive={colors.glow}
            emissiveIntensity={emissiveIntensity * 1.3}
            roughness={0.1}
            metalness={0.9}
            wireframe={wireframe}
            transparent
            opacity={opacity}
          />
        </mesh>
      </Float>

      {/* Protective barrier (hexagonal) */}
      <mesh
        ref={barrierRef}
        position={[0, 0.4, 0]}
      >
        <cylinderGeometry args={[0.35, 0.35, 0.6, 6, 1, true]} />
        <meshBasicMaterial
          color={colors.glow}
          transparent
          opacity={wireframe ? 0.1 : opacity * 0.15}
          side={THREE.DoubleSide}
          wireframe={true}
        />
      </mesh>

      {/* Barrier glow */}
      {!wireframe && (
        <pointLight
          position={[0, 0.5, 0]}
          color={colors.glow}
          intensity={phase === "complete" ? 1.2 : 0.6}
          distance={2}
        />
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Fractured Shard (failed)
// -----------------------------------------------------------------------------

function FracturedShard({
  complexity,
  colors,
  wireframe,
  opacity,
  phase
}: {
  complexity: number;
  colors: MonumentColorScheme;
  wireframe: boolean;
  opacity: number;
  phase: string;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const shardRefs = useRef<THREE.Mesh[]>([]);

  // Failed structures use dim, desaturated colors
  const failedColors = {
    primary: "#4a4a4a",
    glow: "#666666",
    accent: "#8b0000",
    dark: "#1a1a1a"
  };

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;

    // Unstable flickering rotation
    if (groupRef.current && phase === "complete") {
      groupRef.current.rotation.y = t * 0.05 + Math.sin(t * 5) * 0.02;
    }

    // Individual shard trembling
    shardRefs.current.forEach((shard, i) => {
      if (shard) {
        const offset = i * 0.5;
        shard.position.x += Math.sin(t * 10 + offset) * 0.001;
        shard.position.z += Math.cos(t * 8 + offset) * 0.001;
      }
    });
  });

  // Generate broken shard positions
  const shards = useMemo(() => {
    const result: Array<{
      position: [number, number, number];
      rotation: [number, number, number];
      scale: [number, number, number];
    }> = [];

    // Main broken piece
    result.push({
      position: [0, 0.25, 0],
      rotation: [0.1, 0, 0.15],
      scale: [1, 0.5, 1]
    });

    // Scattered fragments
    for (let i = 0; i < 4 + Math.floor(complexity * 3); i++) {
      const angle = (i / 6) * Math.PI * 2 + Math.random() * 0.5;
      const radius = 0.15 + Math.random() * 0.15;
      result.push({
        position: [
          Math.cos(angle) * radius,
          0.1 + Math.random() * 0.15,
          Math.sin(angle) * radius
        ],
        rotation: [
          Math.random() * 0.5,
          Math.random() * Math.PI,
          Math.random() * 0.5
        ],
        scale: [
          0.3 + Math.random() * 0.3,
          0.2 + Math.random() * 0.2,
          0.3 + Math.random() * 0.3
        ]
      });
    }
    return result;
  }, [complexity]);

  const emissiveIntensity = wireframe ? 0.1 : phase === "settle" ? 0.4 : 0.2;

  return (
    <group ref={groupRef}>
      {/* Crack marks on ground */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.1, 0.3, 6]} />
        <meshBasicMaterial
          color={failedColors.accent}
          transparent
          opacity={opacity * 0.3}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Broken shards */}
      {shards.map((shard, i) => (
        <mesh
          key={i}
          ref={(el) => { if (el) shardRefs.current[i] = el; }}
          position={shard.position}
          rotation={shard.rotation}
          scale={shard.scale}
        >
          <octahedronGeometry args={[0.15, 0]} />
          <MeshDistortMaterial
            color={failedColors.primary}
            emissive={failedColors.accent}
            emissiveIntensity={emissiveIntensity}
            roughness={0.6}
            metalness={0.3}
            wireframe={wireframe}
            transparent
            opacity={opacity * 0.85}
            distort={0.15}
            speed={2}
          />
        </mesh>
      ))}

      {/* Dim unstable glow */}
      {!wireframe && (
        <pointLight
          position={[0, 0.3, 0]}
          color={failedColors.accent}
          intensity={phase === "complete" ? 0.4 : 0.2}
          distance={1}
        />
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Main ManifestStructure Component
// -----------------------------------------------------------------------------

export function ManifestStructure({
  type,
  complexity,
  monumentType,
  name,
  wireframe = false,
  opacity = 1,
  phase = "complete"
}: ManifestStructureProps) {
  const colors = getMonumentColors(monumentType);

  const commonProps = {
    complexity,
    colors,
    wireframe,
    opacity,
    phase
  };

  const renderStructure = () => {
    switch (type) {
      case "code":
        return <CrystallineTower {...commonProps} />;
      case "fix":
        return <RepairNode {...commonProps} />;
      case "documentation":
        return <TomePedestal {...commonProps} />;
      case "test":
        return <ShieldObelisk {...commonProps} />;
      case "failed":
        return <FracturedShard {...commonProps} />;
      default:
        return <CrystallineTower {...commonProps} />;
    }
  };

  return (
    <group>
      {renderStructure()}
    </group>
  );
}

export default ManifestStructure;

/**
 * ProviderMonument - Base monument component for AI provider dispatch targets
 *
 * Monuments are the visual destination for sentinel drag-and-drop dispatch.
 * Each provider type has a distinctive mesh and aesthetic:
 * - Claude: Amber obelisk with inner flame
 * - Codex: Emerald crystalline spire
 * - OpenCode: Azure sphere on pedestal
 * - Crush: Prismatic shifting nexus
 */

import { useRef, useState, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Text, Billboard, Sparkles } from "@react-three/drei";
import * as THREE from "three";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type ProviderType = "claude" | "codex" | "opencode" | "crush";

export type MonumentState = "idle" | "targeted" | "active" | "saturated";

export interface QueuedTask {
  id: string;
  name: string;
}

export interface ProviderMonumentProps {
  /** Provider type determines visual style */
  type: ProviderType;
  /** World position */
  position: [number, number, number];
  /** Current state affects glow and animation */
  state: MonumentState;
  /** Called when a sentinel is dropped on this monument */
  onDrop?: (taskId: string) => void;
  /** Called when hover state changes */
  onHover?: (hovering: boolean) => void;
  /** Tasks queued at this monument */
  queue?: QueuedTask[];
}

// -----------------------------------------------------------------------------
// Provider Colors
// -----------------------------------------------------------------------------

const PROVIDER_COLORS: Record<ProviderType, { primary: string; emissive: string; accent: string }> = {
  claude: { primary: "#c9a227", emissive: "#ffd54f", accent: "#ff9800" },
  codex: { primary: "#4ade80", emissive: "#22c55e", accent: "#86efac" },
  opencode: { primary: "#4a9eff", emissive: "#60a5fa", accent: "#93c5fd" },
  crush: { primary: "#a78bfa", emissive: "#c084fc", accent: "#f472b6" },
};

const PROVIDER_NAMES: Record<ProviderType, string> = {
  claude: "Claude",
  codex: "Codex",
  opencode: "OpenCode",
  crush: "Crush",
};

// -----------------------------------------------------------------------------
// State-based intensity multipliers
// -----------------------------------------------------------------------------

function getStateIntensity(state: MonumentState): { glow: number; pulse: number; particles: boolean } {
  switch (state) {
    case "idle":
      return { glow: 0.3, pulse: 0.5, particles: false };
    case "targeted":
      return { glow: 0.8, pulse: 1.5, particles: true };
    case "active":
      return { glow: 1.0, pulse: 2.0, particles: true };
    case "saturated":
      return { glow: 0.15, pulse: 0.2, particles: false };
  }
}

// -----------------------------------------------------------------------------
// Claude Monument - Amber Obelisk
// -----------------------------------------------------------------------------

function ClaudeMonument({ state, hovered }: { state: MonumentState; hovered: boolean }) {
  const obeliskRef = useRef<THREE.Mesh>(null);
  const flameRef = useRef<THREE.Mesh>(null);
  const colors = PROVIDER_COLORS.claude;
  const { glow, pulse } = getStateIntensity(state);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;

    // Slow rotation for obelisk
    if (obeliskRef.current) {
      obeliskRef.current.rotation.y = t * 0.1 * pulse;
    }

    // Inner flame flicker
    if (flameRef.current) {
      const flicker = 0.8 + Math.sin(t * 8) * 0.1 + Math.sin(t * 13) * 0.1;
      flameRef.current.scale.setScalar(flicker);
      flameRef.current.position.y = 0.6 + Math.sin(t * 4) * 0.05;
    }
  });

  const baseIntensity = hovered ? glow * 1.5 : glow;

  return (
    <group>
      {/* Base pedestal - organic curves */}
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.4, 0.5, 0.2, 8]} />
        <meshStandardMaterial
          color="#2a2010"
          roughness={0.7}
          metalness={0.3}
        />
      </mesh>

      {/* Main obelisk - smooth monolith */}
      <mesh ref={obeliskRef} position={[0, 1.0, 0]}>
        <cylinderGeometry args={[0.15, 0.3, 1.6, 6]} />
        <meshStandardMaterial
          color={colors.primary}
          emissive={colors.emissive}
          emissiveIntensity={baseIntensity}
          roughness={0.4}
          metalness={0.6}
        />
      </mesh>

      {/* Obelisk tip - pointed */}
      <mesh position={[0, 1.9, 0]}>
        <coneGeometry args={[0.15, 0.3, 6]} />
        <meshStandardMaterial
          color={colors.primary}
          emissive={colors.emissive}
          emissiveIntensity={baseIntensity * 1.2}
          roughness={0.3}
          metalness={0.7}
        />
      </mesh>

      {/* Inner flame effect */}
      <mesh ref={flameRef} position={[0, 0.6, 0]}>
        <sphereGeometry args={[0.08, 8, 8]} />
        <meshBasicMaterial
          color={colors.accent}
          transparent
          opacity={0.6 + baseIntensity * 0.4}
        />
      </mesh>

      {/* Ambient glow sphere */}
      <mesh position={[0, 1.0, 0]}>
        <sphereGeometry args={[0.5, 16, 16]} />
        <meshBasicMaterial
          color={colors.emissive}
          transparent
          opacity={baseIntensity * 0.15}
          side={THREE.BackSide}
        />
      </mesh>

      {/* Point light for warmth */}
      <pointLight
        position={[0, 1.2, 0]}
        color={colors.emissive}
        intensity={baseIntensity * 2}
        distance={3}
      />
    </group>
  );
}

// -----------------------------------------------------------------------------
// Codex Monument - Emerald Crystalline Spire
// -----------------------------------------------------------------------------

function CodexMonument({ state, hovered }: { state: MonumentState; hovered: boolean }) {
  const spireRef = useRef<THREE.Group>(null);
  const particlesRef = useRef<THREE.Points>(null);
  const colors = PROVIDER_COLORS.codex;
  const { glow, pulse, particles: showParticles } = getStateIntensity(state);

  // Generate data stream particle positions
  const particlePositions = useMemo(() => {
    const positions = new Float32Array(60 * 3);
    for (let i = 0; i < 60; i++) {
      const angle = (i / 60) * Math.PI * 2;
      const radius = 0.2 + Math.random() * 0.15;
      positions[i * 3] = Math.cos(angle) * radius;
      positions[i * 3 + 1] = Math.random() * 2;
      positions[i * 3 + 2] = Math.sin(angle) * radius;
    }
    return positions;
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;

    // Subtle rotation
    if (spireRef.current) {
      spireRef.current.rotation.y = t * 0.15 * pulse;
    }

    // Animate data stream particles upward
    if (particlesRef.current && showParticles) {
      const positions = particlesRef.current.geometry.attributes.position.array as Float32Array;
      for (let i = 0; i < positions.length / 3; i++) {
        positions[i * 3 + 1] += 0.02 * pulse;
        if (positions[i * 3 + 1] > 2.5) {
          positions[i * 3 + 1] = 0;
        }
      }
      particlesRef.current.geometry.attributes.position.needsUpdate = true;
    }
  });

  const baseIntensity = hovered ? glow * 1.5 : glow;

  return (
    <group ref={spireRef}>
      {/* Base - angular platform */}
      <mesh position={[0, 0.08, 0]} rotation={[0, Math.PI / 6, 0]}>
        <cylinderGeometry args={[0.35, 0.45, 0.16, 6]} />
        <meshStandardMaterial
          color="#0a2010"
          roughness={0.6}
          metalness={0.4}
        />
      </mesh>

      {/* Main crystal spire - sharp facets */}
      <mesh position={[0, 0.9, 0]}>
        <cylinderGeometry args={[0.08, 0.25, 1.4, 5]} />
        <meshStandardMaterial
          color={colors.primary}
          emissive={colors.emissive}
          emissiveIntensity={baseIntensity}
          roughness={0.2}
          metalness={0.8}
          transparent
          opacity={0.9}
        />
      </mesh>

      {/* Crystal tip */}
      <mesh position={[0, 1.7, 0]}>
        <octahedronGeometry args={[0.12, 0]} />
        <meshStandardMaterial
          color={colors.accent}
          emissive={colors.emissive}
          emissiveIntensity={baseIntensity * 1.5}
          roughness={0.1}
          metalness={0.9}
        />
      </mesh>

      {/* Secondary crystal shards */}
      {[
        { pos: [0.15, 0.5, 0.1], rot: [0, 0, 0.3], scale: 0.5 },
        { pos: [-0.12, 0.6, -0.12], rot: [0, 1, -0.2], scale: 0.4 },
        { pos: [0.05, 0.4, -0.15], rot: [0, 2, 0.15], scale: 0.35 },
      ].map((shard, i) => (
        <mesh
          key={i}
          position={shard.pos as [number, number, number]}
          rotation={shard.rot as [number, number, number]}
          scale={shard.scale}
        >
          <cylinderGeometry args={[0.03, 0.08, 0.4, 4]} />
          <meshStandardMaterial
            color={colors.primary}
            emissive={colors.emissive}
            emissiveIntensity={baseIntensity * 0.8}
            roughness={0.2}
            metalness={0.8}
            transparent
            opacity={0.85}
          />
        </mesh>
      ))}

      {/* Data stream particles */}
      {(showParticles || state === "active") && (
        <points ref={particlesRef}>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              count={60}
              array={particlePositions}
              itemSize={3}
            />
          </bufferGeometry>
          <pointsMaterial
            color={colors.accent}
            size={0.03}
            transparent
            opacity={0.7}
            sizeAttenuation
          />
        </points>
      )}

      {/* Glow light */}
      <pointLight
        position={[0, 1.2, 0]}
        color={colors.emissive}
        intensity={baseIntensity * 2}
        distance={3}
      />
    </group>
  );
}

// -----------------------------------------------------------------------------
// OpenCode Monument - Azure Sphere on Pedestal
// -----------------------------------------------------------------------------

function OpenCodeMonument({ state, hovered }: { state: MonumentState; hovered: boolean }) {
  const sphereRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const colors = PROVIDER_COLORS.opencode;
  const { glow, pulse } = getStateIntensity(state);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;

    // Gentle sphere bobbing
    if (sphereRef.current) {
      sphereRef.current.position.y = 1.1 + Math.sin(t * pulse) * 0.05;
      sphereRef.current.rotation.y = t * 0.2;
    }

    // Ring rotation
    if (ringRef.current) {
      ringRef.current.rotation.z = t * 0.5 * pulse;
    }
  });

  const baseIntensity = hovered ? glow * 1.5 : glow;

  return (
    <group>
      {/* Clean pedestal base */}
      <mesh position={[0, 0.15, 0]}>
        <cylinderGeometry args={[0.3, 0.35, 0.3, 16]} />
        <meshStandardMaterial
          color="#101820"
          roughness={0.5}
          metalness={0.6}
        />
      </mesh>

      {/* Pedestal column */}
      <mesh position={[0, 0.55, 0]}>
        <cylinderGeometry args={[0.1, 0.15, 0.5, 8]} />
        <meshStandardMaterial
          color="#1a2530"
          roughness={0.4}
          metalness={0.7}
        />
      </mesh>

      {/* Main sphere - clean and minimal */}
      <mesh ref={sphereRef} position={[0, 1.1, 0]}>
        <sphereGeometry args={[0.25, 32, 32]} />
        <meshStandardMaterial
          color={colors.primary}
          emissive={colors.emissive}
          emissiveIntensity={baseIntensity}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Efficiency ring */}
      <mesh ref={ringRef} position={[0, 1.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.35, 0.015, 8, 32]} />
        <meshStandardMaterial
          color={colors.accent}
          emissive={colors.emissive}
          emissiveIntensity={baseIntensity * 0.8}
          roughness={0.3}
          metalness={0.7}
        />
      </mesh>

      {/* Second ring - perpendicular */}
      <mesh position={[0, 1.1, 0]} rotation={[0, 0, 0]}>
        <torusGeometry args={[0.35, 0.012, 8, 32]} />
        <meshStandardMaterial
          color={colors.accent}
          emissive={colors.emissive}
          emissiveIntensity={baseIntensity * 0.6}
          roughness={0.3}
          metalness={0.7}
          transparent
          opacity={0.8}
        />
      </mesh>

      {/* Inner glow */}
      <mesh position={[0, 1.1, 0]}>
        <sphereGeometry args={[0.15, 16, 16]} />
        <meshBasicMaterial
          color={colors.emissive}
          transparent
          opacity={baseIntensity * 0.5}
        />
      </mesh>

      {/* Point light */}
      <pointLight
        position={[0, 1.1, 0]}
        color={colors.emissive}
        intensity={baseIntensity * 1.5}
        distance={2.5}
      />
    </group>
  );
}

// -----------------------------------------------------------------------------
// Crush Monument - Prismatic Shifting Nexus
// -----------------------------------------------------------------------------

function CrushMonument({ state, hovered }: { state: MonumentState; hovered: boolean }) {
  const nexusRef = useRef<THREE.Group>(null);
  const crystalRefs = useRef<THREE.Mesh[]>([]);
  const colorPhaseRef = useRef(0);
  const colors = PROVIDER_COLORS.crush;
  const { glow, pulse, particles: showParticles } = getStateIntensity(state);

  // Multi-color cycling
  const cycleColors = useMemo(() => [
    "#a78bfa", // Purple
    "#f472b6", // Pink
    "#4ade80", // Green
    "#4a9eff", // Blue
    "#fbbf24", // Amber
  ], []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    colorPhaseRef.current = (t * pulse * 0.3) % cycleColors.length;

    // Chaotic rotation
    if (nexusRef.current) {
      nexusRef.current.rotation.y = t * 0.3 * pulse;
      nexusRef.current.rotation.x = Math.sin(t * 0.2) * 0.1;
    }

    // Animate individual crystals
    crystalRefs.current.forEach((crystal, i) => {
      if (crystal) {
        const offset = i * (Math.PI * 2 / 5);
        crystal.rotation.y = t * (0.5 + i * 0.1);
        crystal.rotation.z = Math.sin(t * 0.5 + offset) * 0.2;
        crystal.position.y = 0.9 + Math.sin(t * 2 + offset) * 0.08;

        // Color cycling on material
        const colorIndex = Math.floor((colorPhaseRef.current + i) % cycleColors.length);
        const material = crystal.material as THREE.MeshStandardMaterial;
        material.emissive.set(cycleColors[colorIndex]);
      }
    });
  });

  const baseIntensity = hovered ? glow * 1.5 : glow;

  return (
    <group ref={nexusRef}>
      {/* Unstable base platform */}
      <mesh position={[0, 0.1, 0]}>
        <dodecahedronGeometry args={[0.4, 0]} />
        <meshStandardMaterial
          color="#1a1025"
          roughness={0.5}
          metalness={0.5}
          flatShading
        />
      </mesh>

      {/* Central nexus core */}
      <mesh position={[0, 0.9, 0]}>
        <icosahedronGeometry args={[0.2, 0]} />
        <meshStandardMaterial
          color={colors.primary}
          emissive={colors.emissive}
          emissiveIntensity={baseIntensity * 1.2}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Orbiting prismatic crystals */}
      {[0, 1, 2, 3, 4].map((i) => {
        const angle = (i / 5) * Math.PI * 2;
        const radius = 0.35;
        return (
          <mesh
            key={i}
            ref={(el) => { if (el) crystalRefs.current[i] = el; }}
            position={[
              Math.cos(angle) * radius,
              0.9,
              Math.sin(angle) * radius,
            ]}
          >
            <octahedronGeometry args={[0.08, 0]} />
            <meshStandardMaterial
              color={cycleColors[i]}
              emissive={cycleColors[i]}
              emissiveIntensity={baseIntensity}
              roughness={0.1}
              metalness={0.9}
            />
          </mesh>
        );
      })}

      {/* Energy field effect */}
      <mesh position={[0, 0.9, 0]}>
        <sphereGeometry args={[0.5, 16, 16]} />
        <meshBasicMaterial
          color={colors.accent}
          transparent
          opacity={baseIntensity * 0.1}
          wireframe
        />
      </mesh>

      {/* Unstable energy particles */}
      {showParticles && (
        <Sparkles
          count={40}
          scale={[1, 1.5, 1]}
          position={[0, 0.9, 0]}
          size={2}
          speed={2}
          color={colors.accent}
          opacity={0.8}
        />
      )}

      {/* Multi-color point lights */}
      <pointLight
        position={[0, 1.2, 0]}
        color={colors.emissive}
        intensity={baseIntensity * 2}
        distance={3}
      />
      <pointLight
        position={[0, 0.6, 0]}
        color={colors.accent}
        intensity={baseIntensity}
        distance={2}
      />
    </group>
  );
}

// -----------------------------------------------------------------------------
// Beacon Effect (for targeted state)
// -----------------------------------------------------------------------------

function BeaconEffect({ color, intensity }: { color: string; intensity: number }) {
  const beamRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (beamRef.current) {
      const material = beamRef.current.material as THREE.MeshBasicMaterial;
      material.opacity = 0.15 + Math.sin(t * 4) * 0.1;
    }
  });

  return (
    <mesh ref={beamRef} position={[0, 4, 0]}>
      <cylinderGeometry args={[0.05, 0.3, 6, 8]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.2 * intensity}
      />
    </mesh>
  );
}

// -----------------------------------------------------------------------------
// Queue Display
// -----------------------------------------------------------------------------

function QueueDisplay({ queue, color }: { queue: QueuedTask[]; color: string }) {
  if (!queue || queue.length === 0) return null;

  return (
    <Billboard position={[0.6, 1.5, 0]}>
      <mesh>
        <planeGeometry args={[0.5, 0.15 + queue.length * 0.12]} />
        <meshBasicMaterial color="#0a0a0a" transparent opacity={0.85} />
      </mesh>
      {queue.slice(0, 3).map((task, i) => (
        <Text
          key={task.id}
          position={[0, 0.06 - i * 0.12, 0.01]}
          fontSize={0.05}
          color={color}
          anchorX="center"
          anchorY="middle"
          maxWidth={0.45}
        >
          {task.name.length > 15 ? task.name.substring(0, 15) + "..." : task.name}
        </Text>
      ))}
      {queue.length > 3 && (
        <Text
          position={[0, -0.3, 0.01]}
          fontSize={0.04}
          color="#666"
          anchorX="center"
        >
          +{queue.length - 3} more
        </Text>
      )}
    </Billboard>
  );
}

// -----------------------------------------------------------------------------
// Main ProviderMonument Component
// -----------------------------------------------------------------------------

export function ProviderMonument({
  type,
  position,
  state,
  onDrop,
  onHover,
  queue,
}: ProviderMonumentProps) {
  const [hovered, setHovered] = useState(false);
  const colors = PROVIDER_COLORS[type];
  const { particles: showParticles } = getStateIntensity(state);

  const handlePointerOver = () => {
    setHovered(true);
    onHover?.(true);
  };

  const handlePointerOut = () => {
    setHovered(false);
    onHover?.(false);
  };

  const handlePointerUp = (e: THREE.Event) => {
    // This would be triggered by the drag-and-drop system
    // For now, it serves as a click handler
    e.stopPropagation?.();
    // onDrop would be called by the DnD system with the task ID
  };

  const renderMonument = () => {
    switch (type) {
      case "claude":
        return <ClaudeMonument state={state} hovered={hovered} />;
      case "codex":
        return <CodexMonument state={state} hovered={hovered} />;
      case "opencode":
        return <OpenCodeMonument state={state} hovered={hovered} />;
      case "crush":
        return <CrushMonument state={state} hovered={hovered} />;
    }
  };

  return (
    <group
      position={position}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
      onPointerUp={handlePointerUp}
    >
      {/* Base drop target area (invisible) */}
      <mesh visible={false}>
        <cylinderGeometry args={[0.6, 0.6, 2.5, 8]} />
        <meshBasicMaterial transparent opacity={0} />
      </mesh>

      {/* Provider-specific monument */}
      {renderMonument()}

      {/* Beacon effect when targeted */}
      {state === "targeted" && (
        <BeaconEffect color={colors.emissive} intensity={1} />
      )}

      {/* Ambient particles for active/targeted states */}
      {showParticles && (
        <Sparkles
          count={30}
          scale={[1.5, 2, 1.5]}
          position={[0, 1, 0]}
          size={1.5}
          speed={state === "active" ? 1.5 : 0.8}
          color={colors.accent}
          opacity={0.6}
        />
      )}

      {/* Billboard label */}
      <Billboard position={[0, 2.3, 0]}>
        <Text
          fontSize={0.12}
          color={state === "saturated" ? "#666" : "#fff"}
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.015}
          outlineColor="#000"
        >
          {PROVIDER_NAMES[type]}
        </Text>
        {state === "saturated" && (
          <Text
            position={[0, -0.15, 0]}
            fontSize={0.06}
            color="#ff6b6b"
            anchorX="center"
          >
            At Capacity
          </Text>
        )}
      </Billboard>

      {/* Queue display */}
      <QueueDisplay queue={queue || []} color={colors.accent} />

      {/* Ground glow ring */}
      <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.5, 0.7, 32]} />
        <meshBasicMaterial
          color={colors.emissive}
          transparent
          opacity={
            state === "saturated" ? 0.1 :
            state === "targeted" ? 0.4 :
            state === "active" ? 0.3 :
            0.15
          }
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

export default ProviderMonument;

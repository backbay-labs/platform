/**
 * AgentCompanion - AI agent representation in the realm
 *
 * Each agent has a unique visual form and behavior based on their type.
 * They wander, work, rest, and respond to interactions.
 */

import { useRef, useMemo, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Float, Text, Billboard, Sparkles, MeshWobbleMaterial } from "@react-three/drei";
import * as THREE from "three";
import type { AgentCompanion as AgentCompanionType, Color, Vec3 } from "../../types";

interface OrbitState {
  /** Whether this companion is in orbit mode */
  isOrbiting: boolean;
  /** Center position of orbit */
  center: Vec3 | null;
  /** Orbit radius */
  radius: number;
  /** Orbit speed in radians/sec */
  speed: number;
}

interface AgentCompanionProps {
  companion: AgentCompanionType;
  onSelect?: () => void;
  /** Optional orbit configuration for working companions at monuments */
  orbitConfig?: OrbitState;
  /** Whether this companion is highlighted (from workcell tab hover) */
  highlighted?: boolean;
}

/** Convert HSL to hex */
function hslToHex(color: Color): string {
  const h = color.h / 360;
  const s = color.s;
  const l = color.l;

  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1/6) return p + (q - p) * 6 * t;
    if (t < 1/2) return q;
    if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const r = Math.round(hue2rgb(p, q, h + 1/3) * 255);
  const g = Math.round(hue2rgb(p, q, h) * 255);
  const b = Math.round(hue2rgb(p, q, h - 1/3) * 255);

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/** Agent type color mapping */
const AGENT_COLORS: Record<string, { primary: string; accent: string }> = {
  opus: { primary: "#c9a227", accent: "#ffd700" },
  codex: { primary: "#4ade80", accent: "#22c55e" },
  claude: { primary: "#f97316", accent: "#fb923c" },
  opencode: { primary: "#4a9eff", accent: "#60a5fa" },
  crush: { primary: "#a78bfa", accent: "#c084fc" },
  custom: { primary: "#64748b", accent: "#94a3b8" },
};

/** Sprite form - small floating orb */
function SpriteCompanion({ companion, onSelect, highlighted }: AgentCompanionProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const colors = AGENT_COLORS[companion.agentType] || AGENT_COLORS.custom;
  const isHighlighted = hovered || highlighted;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (meshRef.current) {
      // Bobbing motion - faster when highlighted
      const bobSpeed = highlighted ? 4 : 2;
      const bobAmplitude = highlighted ? 0.15 : 0.1;
      meshRef.current.position.y = Math.sin(t * bobSpeed + companion.mood) * bobAmplitude;

      // Behavior-based animation
      switch (companion.behavior) {
        case "working":
          meshRef.current.rotation.y = t * 2;
          break;
        case "exploring":
          meshRef.current.rotation.y = t * 0.5;
          meshRef.current.position.x = Math.sin(t * 0.3) * 0.2;
          break;
        case "resting":
          meshRef.current.scale.setScalar(0.9 + Math.sin(t * 0.5) * 0.05);
          break;
        default:
          meshRef.current.rotation.y = t * 0.3;
      }
    }
  });

  return (
    <group
      onClick={(e) => { e.stopPropagation(); onSelect?.(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <Float speed={highlighted ? 5 : 3} rotationIntensity={0.2} floatIntensity={highlighted ? 0.8 : 0.5}>
        <mesh ref={meshRef} scale={highlighted ? companion.config.scale * 1.3 : companion.config.scale}>
          <sphereGeometry args={[0.15, 16, 16]} />
          <meshStandardMaterial
            color={colors.primary}
            emissive={colors.accent}
            emissiveIntensity={isHighlighted ? 1.5 : companion.behavior === "working" ? 0.8 : 0.4}
            roughness={0.3}
            metalness={0.7}
          />
        </mesh>
      </Float>

      {/* Trail effect - enhanced when highlighted */}
      {(companion.config.trailEnabled || highlighted) && (
        <Sparkles
          count={highlighted ? 40 : 20}
          scale={highlighted ? 0.8 : 0.5}
          size={highlighted ? 2 : 1}
          speed={highlighted ? 1 : 0.5}
          color={colors.accent}
          opacity={highlighted ? 0.8 : 0.5}
        />
      )}

      {/* Working indicator */}
      {companion.behavior === "working" && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}>
          <ringGeometry args={[0.2, 0.25, 16]} />
          <meshBasicMaterial color={colors.accent} transparent opacity={0.4} />
        </mesh>
      )}

      {/* Highlight ring */}
      {highlighted && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, 0]}>
          <ringGeometry args={[0.3, 0.35, 32]} />
          <meshBasicMaterial color={colors.accent} transparent opacity={0.6} />
        </mesh>
      )}

      <pointLight
        intensity={isHighlighted ? 2 : 0.3}
        color={colors.accent}
        distance={highlighted ? 4 : 2}
      />
    </group>
  );
}

/** Creature form - animal-like entity */
function CreatureCompanion({ companion, onSelect }: AgentCompanionProps) {
  const groupRef = useRef<THREE.Group>(null);
  const bodyRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const colors = AGENT_COLORS[companion.agentType] || AGENT_COLORS.custom;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (groupRef.current) {
      // Hop motion for playful personality
      if (companion.personality === "playful") {
        groupRef.current.position.y = Math.abs(Math.sin(t * 3)) * 0.15;
      } else {
        groupRef.current.position.y = Math.sin(t * 1.5) * 0.05;
      }
    }
    if (bodyRef.current) {
      // Breathing
      const breathe = 1 + Math.sin(t * 2) * 0.05;
      bodyRef.current.scale.x = breathe;
      bodyRef.current.scale.z = breathe;
    }
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => { e.stopPropagation(); onSelect?.(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
      scale={companion.config.scale}
    >
      {/* Body */}
      <mesh ref={bodyRef}>
        <capsuleGeometry args={[0.12, 0.15, 8, 16]} />
        <MeshWobbleMaterial
          color={colors.primary}
          emissive={colors.accent}
          emissiveIntensity={hovered ? 0.6 : 0.3}
          roughness={0.5}
          metalness={0.3}
          factor={0.1}
          speed={2}
        />
      </mesh>

      {/* Eyes */}
      {[-0.06, 0.06].map((x, i) => (
        <mesh key={i} position={[x, 0.08, 0.1]}>
          <sphereGeometry args={[0.03, 8, 8]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      ))}

      {/* Ears/antennae */}
      {[-0.08, 0.08].map((x, i) => (
        <mesh key={`ear-${i}`} position={[x, 0.15, 0]} rotation={[0, 0, x > 0 ? -0.3 : 0.3]}>
          <coneGeometry args={[0.02, 0.08, 4]} />
          <meshStandardMaterial
            color={colors.accent}
            emissive={colors.accent}
            emissiveIntensity={0.5}
          />
        </mesh>
      ))}

      {/* Tail */}
      <mesh position={[0, -0.05, -0.12]} rotation={[0.5, 0, 0]}>
        <capsuleGeometry args={[0.02, 0.1, 4, 8]} />
        <meshStandardMaterial color={colors.primary} />
      </mesh>

      {companion.config.trailEnabled && (
        <Sparkles
          count={15}
          scale={0.4}
          size={0.8}
          speed={0.3}
          color={colors.accent}
          opacity={0.4}
        />
      )}
    </group>
  );
}

/** Construct form - mechanical/robotic */
function ConstructCompanion({ companion, onSelect, highlighted }: AgentCompanionProps) {
  const groupRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const colors = AGENT_COLORS[companion.agentType] || AGENT_COLORS.custom;
  const isHighlighted = hovered || highlighted;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (groupRef.current) {
      // Faster rotation when highlighted
      const rotSpeed = highlighted ? 0.5 : 0.2;
      groupRef.current.rotation.y = t * rotSpeed;
    }
    if (coreRef.current) {
      const coreSpeed = highlighted ? 1.5 : 0.5;
      coreRef.current.rotation.y = t * coreSpeed;
      coreRef.current.rotation.x = t * (coreSpeed * 0.6);
    }
  });

  const scaleMultiplier = highlighted ? 1.3 : 1;

  return (
    <group
      ref={groupRef}
      onClick={(e) => { e.stopPropagation(); onSelect?.(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
      scale={companion.config.scale * scaleMultiplier}
    >
      {/* Outer frame */}
      <mesh>
        <boxGeometry args={[0.25, 0.25, 0.25]} />
        <meshStandardMaterial
          color={highlighted ? colors.primary : "#1a1a1a"}
          roughness={0.3}
          metalness={0.9}
          wireframe
        />
      </mesh>

      {/* Inner core */}
      <mesh ref={coreRef}>
        <octahedronGeometry args={[0.1, 0]} />
        <meshStandardMaterial
          color={colors.primary}
          emissive={colors.accent}
          emissiveIntensity={isHighlighted ? 2 : companion.behavior === "working" ? 0.8 : 0.4}
          roughness={0.1}
          metalness={0.9}
        />
      </mesh>

      {/* Corner accents */}
      {[
        [1, 1, 1], [1, 1, -1], [1, -1, 1], [1, -1, -1],
        [-1, 1, 1], [-1, 1, -1], [-1, -1, 1], [-1, -1, -1],
      ].map(([x, y, z], i) => (
        <mesh key={i} position={[x * 0.12, y * 0.12, z * 0.12]}>
          <sphereGeometry args={[highlighted ? 0.025 : 0.015, 8, 8]} />
          <meshBasicMaterial color={colors.accent} />
        </mesh>
      ))}

      {/* Highlight sparkles */}
      {highlighted && (
        <Sparkles
          count={30}
          scale={0.6}
          size={2}
          speed={1.5}
          color={colors.accent}
          opacity={0.8}
        />
      )}

      {/* Status light */}
      <pointLight
        position={[0, 0.15, 0]}
        intensity={isHighlighted ? 3 : 0.5}
        color={companion.behavior === "working" ? "#4ade80" : colors.accent}
        distance={highlighted ? 3 : 1.5}
      />
    </group>
  );
}

/** Elemental form - pure energy being */
function ElementalCompanion({ companion, onSelect }: AgentCompanionProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const colors = AGENT_COLORS[companion.agentType] || AGENT_COLORS.custom;

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (groupRef.current) {
      groupRef.current.rotation.y = t * 0.4;
      groupRef.current.position.y = Math.sin(t * 2) * 0.1;
    }
  });

  return (
    <group
      ref={groupRef}
      onClick={(e) => { e.stopPropagation(); onSelect?.(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
      scale={companion.config.scale}
    >
      {/* Energy core */}
      <mesh>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshBasicMaterial color={colors.accent} />
      </mesh>

      {/* Orbital rings */}
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          rotation={[
            (i * Math.PI) / 3,
            (i * Math.PI) / 4,
            0,
          ]}
        >
          <torusGeometry args={[0.15 + i * 0.05, 0.008, 8, 32]} />
          <meshBasicMaterial
            color={colors.primary}
            transparent
            opacity={0.6 - i * 0.15}
          />
        </mesh>
      ))}

      {/* Sparkle effect */}
      <Sparkles
        count={companion.behavior === "working" ? 40 : 20}
        scale={0.5}
        size={2}
        speed={1}
        color={colors.accent}
        opacity={hovered ? 0.8 : 0.5}
      />

      <pointLight
        intensity={hovered ? 2 : 1}
        color={colors.accent}
        distance={2}
      />
    </group>
  );
}

/** Thought bubble for task display */
function ThoughtBubble({ text, visible }: { text: string; visible: boolean }) {
  if (!visible || !text) return null;

  return (
    <Billboard position={[0.3, 0.4, 0]}>
      <mesh>
        <planeGeometry args={[0.8, 0.25]} />
        <meshBasicMaterial color="#1a1a1a" transparent opacity={0.9} />
      </mesh>
      <Text
        position={[0, 0, 0.01]}
        fontSize={0.06}
        color="#ffffff"
        anchorX="center"
        anchorY="middle"
        maxWidth={0.7}
      >
        {text.length > 30 ? text.substring(0, 30) + "..." : text}
      </Text>
    </Billboard>
  );
}

/** Main AgentCompanion component */
export function AgentCompanion({ companion, onSelect, orbitConfig, highlighted }: AgentCompanionProps) {
  const groupRef = useRef<THREE.Group>(null);
  const angleRef = useRef(Math.random() * Math.PI * 2); // Random starting angle for orbit

  // Base position from companion state
  const basePosition: [number, number, number] = [
    companion.position.x,
    companion.position.y,
    companion.position.z,
  ];

  // Handle orbit animation for working companions
  useFrame(({ clock }) => {
    if (!groupRef.current) return;

    const elapsed = clock.elapsedTime;

    // Orbit animation when working at a monument
    if (orbitConfig?.isOrbiting && orbitConfig.center && companion.behavior === "working") {
      angleRef.current += orbitConfig.speed * 0.016; // Approximate 60fps delta
      const x = orbitConfig.center.x + Math.cos(angleRef.current) * orbitConfig.radius;
      const z = orbitConfig.center.z + Math.sin(angleRef.current) * orbitConfig.radius;
      const y = orbitConfig.center.y + 0.5 + Math.sin(elapsed * 2) * 0.3;
      groupRef.current.position.set(x, y, z);
    }
    // Returning animation - move toward target position (avatar)
    else if (companion.behavior === "returning" && companion.targetPosition) {
      const target = new THREE.Vector3(
        companion.targetPosition.x,
        companion.targetPosition.y,
        companion.targetPosition.z
      );
      groupRef.current.position.lerp(target, 0.02);
    }
    // Idle near avatar - gentle wander
    else if (companion.behavior === "idle") {
      const wanderX = Math.sin(elapsed * 0.5 + companion.mood) * 0.3;
      const wanderZ = Math.cos(elapsed * 0.3 + companion.mood * 2) * 0.3;
      groupRef.current.position.set(
        basePosition[0] + wanderX,
        basePosition[1] + Math.sin(elapsed) * 0.1,
        basePosition[2] + wanderZ
      );
    }
  });

  const renderCompanion = () => {
    const props = { companion, onSelect, highlighted };

    switch (companion.config.form) {
      case "sprite":
        return <SpriteCompanion {...props} />;
      case "creature":
        return <CreatureCompanion {...props} />;
      case "construct":
        return <ConstructCompanion {...props} />;
      case "elemental":
        return <ElementalCompanion {...props} />;
      default:
        return <SpriteCompanion {...props} />;
    }
  };

  // Happy sparkles when returning
  const showReturnSparkles = companion.behavior === "returning";

  return (
    <group ref={groupRef} position={basePosition}>
      {renderCompanion()}

      {/* Name label */}
      <Billboard position={[0, 0.35, 0]}>
        <Text
          fontSize={0.08}
          color="#ffffff"
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.01}
          outlineColor="#000000"
        >
          {companion.name}
        </Text>
      </Billboard>

      {/* Task thought bubble */}
      <ThoughtBubble
        text={companion.currentTask?.description || ""}
        visible={companion.behavior === "working"}
      />

      {/* Happy sparkles when task completes and returning */}
      {showReturnSparkles && (
        <Sparkles
          count={30}
          scale={0.6}
          size={3}
          speed={1.5}
          color="#4ade80"
          opacity={0.8}
        />
      )}
    </group>
  );
}

export default AgentCompanion;

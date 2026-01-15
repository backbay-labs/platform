/**
 * StructureMesh - Renders a realm structure with animations
 *
 * Each structure type has unique geometry and behavior.
 * Supports emergence animations, glow effects, and interactions.
 */

import { useRef, useMemo, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Float, Text, Billboard, MeshDistortMaterial } from "@react-three/drei";
import * as THREE from "three";
import type { Structure, StructureType, StructureState, Color } from "../../types";

interface StructureMeshProps {
  structure: Structure;
  selected: boolean;
  onSelect: () => void;
}

/** Convert HSL color to hex string */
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

/** Generate geometry for structure type */
function getStructureGeometry(type: StructureType, variant: number): THREE.BufferGeometry {
  switch (type) {
    case "spire":
      // Architectural tower
      return new THREE.ConeGeometry(0.3, 1.5 + variant * 0.3, 4 + variant * 2);

    case "garden":
      // Organic form
      return new THREE.IcosahedronGeometry(0.5 + variant * 0.1, variant);

    case "crystal":
      // Crystalline formation
      return new THREE.OctahedronGeometry(0.4 + variant * 0.1, 0);

    case "beacon":
      // Signal tower
      return new THREE.CylinderGeometry(0.15, 0.3, 1.2, 8);

    case "monument":
      // Achievement sculpture
      return new THREE.DodecahedronGeometry(0.5, 0);

    case "archive":
      // Collection cube
      return new THREE.BoxGeometry(0.7, 0.9, 0.7);

    case "nexus":
      // Central hub
      return new THREE.OctahedronGeometry(0.6, 2);

    case "portal":
      // Realm connection
      return new THREE.TorusGeometry(0.5, 0.12, 8, 24);

    default:
      return new THREE.SphereGeometry(0.4, 16, 16);
  }
}

/** Spire structure - tall architectural tower */
function SpireMesh({ structure, selected, onSelect }: StructureMeshProps) {
  const meshRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const color = hslToHex(structure.visual.color);
  const emissive = hslToHex(structure.visual.emissiveColor);

  useFrame(({ clock }) => {
    if (meshRef.current) {
      // Gentle sway
      meshRef.current.rotation.z = Math.sin(clock.elapsedTime * 0.5) * 0.02;
      // Emergence animation
      if (structure.state === "emerging") {
        meshRef.current.scale.y = structure.emergenceProgress;
      }
    }
  });

  return (
    <group ref={meshRef}>
      {/* Base */}
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.4, 0.5, 0.2, 6]} />
        <meshStandardMaterial color="#1a1a1a" roughness={0.8} />
      </mesh>

      {/* Main spire */}
      <Float speed={1} rotationIntensity={0.1} floatIntensity={0.2}>
        <mesh
          position={[0, 0.9, 0]}
          onClick={(e) => { e.stopPropagation(); onSelect(); }}
          onPointerOver={() => setHovered(true)}
          onPointerOut={() => setHovered(false)}
        >
          <coneGeometry args={[0.3, 1.5, 4 + structure.visual.variant.index * 2]} />
          <meshStandardMaterial
            color={color}
            emissive={emissive}
            emissiveIntensity={hovered || selected ? 0.8 : structure.visual.glowIntensity * 0.5}
            roughness={0.3}
            metalness={0.7}
          />
        </mesh>
      </Float>

      {/* Tip glow */}
      <pointLight
        position={[0, 1.8, 0]}
        intensity={hovered || selected ? 1.5 : 0.5}
        color={emissive}
        distance={3}
      />
    </group>
  );
}

/** Garden structure - organic growing form */
function GardenMesh({ structure, selected, onSelect }: StructureMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const color = hslToHex(structure.visual.color);
  const emissive = hslToHex(structure.visual.emissiveColor);

  useFrame(({ clock }) => {
    if (meshRef.current) {
      // Breathing animation
      const breathe = 1 + Math.sin(clock.elapsedTime * 0.8) * 0.05;
      meshRef.current.scale.setScalar(structure.visual.scale * breathe * structure.emergenceProgress);
    }
  });

  return (
    <group>
      {/* Organic base tendrils */}
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          position={[
            Math.cos((i / 4) * Math.PI * 2) * 0.3,
            0.1,
            Math.sin((i / 4) * Math.PI * 2) * 0.3,
          ]}
          rotation={[0.3, (i / 4) * Math.PI * 2, 0]}
        >
          <capsuleGeometry args={[0.05, 0.3, 4, 8]} />
          <meshStandardMaterial
            color={color}
            emissive={emissive}
            emissiveIntensity={0.2}
            roughness={0.6}
          />
        </mesh>
      ))}

      {/* Main form */}
      <Float speed={2} rotationIntensity={0.3} floatIntensity={0.4}>
        <mesh
          ref={meshRef}
          position={[0, 0.6, 0]}
          onClick={(e) => { e.stopPropagation(); onSelect(); }}
          onPointerOver={() => setHovered(true)}
          onPointerOut={() => setHovered(false)}
        >
          <icosahedronGeometry args={[0.5, structure.visual.variant.index]} />
          <MeshDistortMaterial
            color={color}
            emissive={emissive}
            emissiveIntensity={hovered || selected ? 0.6 : 0.3}
            roughness={0.4}
            metalness={0.3}
            distort={0.2}
            speed={2}
          />
        </mesh>
      </Float>
    </group>
  );
}

/** Crystal structure - geometric formation */
function CrystalMesh({ structure, selected, onSelect }: StructureMeshProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  const color = hslToHex(structure.visual.color);
  const emissive = hslToHex(structure.visual.emissiveColor);

  useFrame(({ clock }) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = clock.elapsedTime * 0.2;
    }
  });

  // Generate crystal cluster
  const crystals = useMemo(() => {
    const result: Array<{
      position: [number, number, number];
      rotation: [number, number, number];
      scale: number;
    }> = [];

    // Main crystal
    result.push({ position: [0, 0.5, 0], rotation: [0, 0, 0], scale: 1 });

    // Surrounding smaller crystals
    for (let i = 0; i < 4 + structure.visual.variant.index; i++) {
      const angle = (i / (4 + structure.visual.variant.index)) * Math.PI * 2;
      result.push({
        position: [
          Math.cos(angle) * 0.3,
          0.2 + Math.random() * 0.2,
          Math.sin(angle) * 0.3,
        ],
        rotation: [
          Math.random() * 0.3,
          angle,
          Math.random() * 0.3 - 0.15,
        ],
        scale: 0.4 + Math.random() * 0.3,
      });
    }

    return result;
  }, [structure.visual.variant.index]);

  return (
    <group
      ref={groupRef}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {crystals.map((crystal, i) => (
        <mesh
          key={i}
          position={crystal.position}
          rotation={crystal.rotation}
          scale={crystal.scale * structure.visual.scale * structure.emergenceProgress}
        >
          <octahedronGeometry args={[0.3, 0]} />
          <meshStandardMaterial
            color={color}
            emissive={emissive}
            emissiveIntensity={hovered || selected ? 0.8 : structure.visual.glowIntensity * 0.6}
            roughness={0.1}
            metalness={0.9}
            transparent
            opacity={0.9}
          />
        </mesh>
      ))}

      {/* Inner glow */}
      <pointLight
        position={[0, 0.5, 0]}
        intensity={hovered || selected ? 2 : 1}
        color={emissive}
        distance={2}
      />
    </group>
  );
}

/** Beacon structure - signal tower */
function BeaconMesh({ structure, selected, onSelect }: StructureMeshProps) {
  const beamRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const color = hslToHex(structure.visual.color);
  const emissive = hslToHex(structure.visual.emissiveColor);

  useFrame(({ clock }) => {
    if (beamRef.current) {
      // Pulsing beam
      const pulse = 0.5 + Math.sin(clock.elapsedTime * 3) * 0.5;
      beamRef.current.scale.y = 2 + pulse;
      (beamRef.current.material as THREE.MeshBasicMaterial).opacity = 0.1 + pulse * 0.2;
    }
  });

  return (
    <group
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {/* Base platform */}
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.4, 0.5, 0.1, 8]} />
        <meshStandardMaterial color="#1a1a1a" roughness={0.8} />
      </mesh>

      {/* Tower body */}
      <mesh position={[0, 0.6, 0]} scale={[1, structure.emergenceProgress, 1]}>
        <cylinderGeometry args={[0.15, 0.25, 1, 8]} />
        <meshStandardMaterial
          color={color}
          emissive={emissive}
          emissiveIntensity={0.3}
          roughness={0.4}
          metalness={0.6}
        />
      </mesh>

      {/* Beacon top */}
      <mesh position={[0, 1.2 * structure.emergenceProgress, 0]}>
        <sphereGeometry args={[0.15, 16, 16]} />
        <meshStandardMaterial
          color={emissive}
          emissive={emissive}
          emissiveIntensity={hovered || selected ? 2 : 1}
        />
      </mesh>

      {/* Light beam */}
      <mesh ref={beamRef} position={[0, 2.5, 0]}>
        <cylinderGeometry args={[0.02, 0.2, 3, 8]} />
        <meshBasicMaterial
          color={emissive}
          transparent
          opacity={0.2}
        />
      </mesh>

      {/* Top light */}
      <pointLight
        position={[0, 1.3, 0]}
        intensity={hovered || selected ? 3 : 1.5}
        color={emissive}
        distance={5}
      />
    </group>
  );
}

/** Nexus structure - central hub */
function NexusMesh({ structure, selected, onSelect }: StructureMeshProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const [hovered, setHovered] = useState(false);

  const color = hslToHex(structure.visual.color);
  const emissive = hslToHex(structure.visual.emissiveColor);

  useFrame(({ clock }) => {
    if (meshRef.current) {
      meshRef.current.rotation.y = clock.elapsedTime * 0.3;
      meshRef.current.rotation.x = Math.sin(clock.elapsedTime * 0.2) * 0.1;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = clock.elapsedTime * 0.5;
    }
  });

  return (
    <group
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      {/* Core */}
      <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.3}>
        <mesh ref={meshRef} position={[0, 0.8, 0]} scale={structure.visual.scale * structure.emergenceProgress}>
          <octahedronGeometry args={[0.5, 2]} />
          <MeshDistortMaterial
            color={color}
            emissive={emissive}
            emissiveIntensity={hovered || selected ? 1 : 0.6}
            roughness={0.2}
            metalness={0.8}
            distort={0.15}
            speed={1.5}
          />
        </mesh>
      </Float>

      {/* Orbital ring */}
      <mesh ref={ringRef} position={[0, 0.8, 0]} rotation={[Math.PI / 4, 0, 0]}>
        <torusGeometry args={[0.7, 0.02, 8, 32]} />
        <meshStandardMaterial
          color={emissive}
          emissive={emissive}
          emissiveIntensity={0.8}
        />
      </mesh>

      {/* Base glow */}
      <mesh position={[0, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.3, 0.8, 32]} />
        <meshBasicMaterial
          color={emissive}
          transparent
          opacity={0.2}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Central light */}
      <pointLight
        position={[0, 0.8, 0]}
        intensity={hovered || selected ? 3 : 2}
        color={emissive}
        distance={6}
      />
    </group>
  );
}

/** Generic monument */
function MonumentMesh({ structure, selected, onSelect }: StructureMeshProps) {
  const [hovered, setHovered] = useState(false);

  const color = hslToHex(structure.visual.color);
  const emissive = hslToHex(structure.visual.emissiveColor);

  return (
    <group
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerOver={() => setHovered(true)}
      onPointerOut={() => setHovered(false)}
    >
      <Float speed={1} rotationIntensity={0.15} floatIntensity={0.25}>
        <mesh position={[0, 0.6, 0]} scale={structure.visual.scale * structure.emergenceProgress}>
          <dodecahedronGeometry args={[0.4, 0]} />
          <meshStandardMaterial
            color={color}
            emissive={emissive}
            emissiveIntensity={hovered || selected ? 0.8 : 0.5}
            roughness={0.3}
            metalness={0.7}
          />
        </mesh>
      </Float>

      <pointLight
        position={[0, 0.6, 0]}
        intensity={hovered || selected ? 1.5 : 0.8}
        color={emissive}
        distance={3}
      />
    </group>
  );
}

/** Main StructureMesh component */
export function StructureMesh({ structure, selected, onSelect }: StructureMeshProps) {
  const worldPos: [number, number, number] = [
    structure.position.x,
    structure.position.y,
    structure.position.z,
  ];

  // Render appropriate mesh type
  const renderStructure = () => {
    const props = { structure, selected, onSelect };

    switch (structure.type) {
      case "spire":
        return <SpireMesh {...props} />;
      case "garden":
        return <GardenMesh {...props} />;
      case "crystal":
        return <CrystalMesh {...props} />;
      case "beacon":
        return <BeaconMesh {...props} />;
      case "nexus":
        return <NexusMesh {...props} />;
      case "monument":
        return <MonumentMesh {...props} />;
      default:
        return <MonumentMesh {...props} />;
    }
  };

  return (
    <group position={worldPos} rotation={[structure.rotation.x, structure.rotation.y, structure.rotation.z]}>
      {renderStructure()}

      {/* Label */}
      <Billboard position={[0, structure.visual.scale + 1.2, 0]}>
        <Text
          fontSize={0.15}
          color="white"
          anchorX="center"
          anchorY="middle"
          outlineWidth={0.02}
          outlineColor="#000000"
        >
          {structure.name}
        </Text>
      </Billboard>
    </group>
  );
}

export default StructureMesh;

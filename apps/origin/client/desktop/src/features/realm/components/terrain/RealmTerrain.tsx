/**
 * RealmTerrain - Procedural terrain system
 *
 * Generates floating islands, platforms, and environmental features
 * based on user's realm configuration and activity.
 */

import { useMemo } from "react";
import * as THREE from "three";
import { FloatingIsland } from "./FloatingIsland";
import type { TerrainConfig, TerrainStyle } from "../../types";

interface RealmTerrainProps {
  config: TerrainConfig;
  structureCount: number;
}

/** Seeded random for consistent generation */
function seededRandom(seed: number) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

/** Generate island positions in a spiral pattern */
function generateIslandPositions(
  seed: number,
  count: number,
  radius: number
): Array<{ position: [number, number, number]; scale: number; style: string }> {
  const islands: Array<{ position: [number, number, number]; scale: number; style: string }> = [];

  // Central main island
  islands.push({
    position: [0, 0, 0],
    scale: 3,
    style: "ancient",
  });

  // Surrounding islands in spiral
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const angle = i * goldenAngle + seededRandom(seed + i) * 0.5;
    const r = 4 + Math.sqrt(i) * 2.5 + seededRandom(seed + i * 2) * 2;
    const y = (seededRandom(seed + i * 3) - 0.5) * 4;

    const scale = 0.8 + seededRandom(seed + i * 4) * 1.2;
    const styles = ["rocky", "crystalline", "organic", "ancient"];
    const style = styles[Math.floor(seededRandom(seed + i * 5) * styles.length)];

    islands.push({
      position: [Math.cos(angle) * r, y, Math.sin(angle) * r],
      scale,
      style,
    });
  }

  return islands;
}

/** Floating rock debris */
function FloatingRocks({ seed, count }: { seed: number; count: number }) {
  const rocks = useMemo(() => {
    const result: Array<{
      position: [number, number, number];
      scale: number;
      rotation: [number, number, number];
    }> = [];

    for (let i = 0; i < count; i++) {
      const angle = seededRandom(seed + i) * Math.PI * 2;
      const r = 3 + seededRandom(seed + i + 100) * 15;
      const y = (seededRandom(seed + i + 200) - 0.5) * 8;

      result.push({
        position: [Math.cos(angle) * r, y, Math.sin(angle) * r],
        scale: 0.1 + seededRandom(seed + i + 300) * 0.3,
        rotation: [
          seededRandom(seed + i + 400) * Math.PI,
          seededRandom(seed + i + 500) * Math.PI,
          seededRandom(seed + i + 600) * Math.PI,
        ],
      });
    }

    return result;
  }, [seed, count]);

  return (
    <group>
      {rocks.map((rock, i) => (
        <mesh
          key={i}
          position={rock.position}
          scale={rock.scale}
          rotation={rock.rotation}
        >
          <dodecahedronGeometry args={[1, 0]} />
          <meshStandardMaterial
            color="#1a1a1a"
            roughness={0.9}
            metalness={0.1}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Energy bridges between islands */
function EnergyBridge({
  start,
  end,
  color,
}: {
  start: [number, number, number];
  end: [number, number, number];
  color: string;
}) {
  const curve = useMemo(() => {
    const midY = Math.max(start[1], end[1]) + 1;
    return new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(...start),
      new THREE.Vector3((start[0] + end[0]) / 2, midY, (start[2] + end[2]) / 2),
      new THREE.Vector3(...end)
    );
  }, [start, end]);

  const geometry = useMemo(() => {
    const points = curve.getPoints(32);
    return new THREE.BufferGeometry().setFromPoints(points);
  }, [curve]);

  return (
    <group>
      {/* Main bridge line */}
      <primitive object={new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.4,
        })
      )} />
      {/* Glow effect */}
      <primitive object={new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({
          color,
          transparent: true,
          opacity: 0.15,
          linewidth: 3,
        })
      )} />
    </group>
  );
}

/** Central nexus platform */
function NexusPlatform({ hue }: { hue: number }) {
  const color = `hsl(${hue}, 60%, 50%)`;
  const glowColor = `hsl(${hue}, 70%, 40%)`;

  return (
    <group position={[0, 0.2, 0]}>
      {/* Base ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.5, 2, 6]} />
        <meshStandardMaterial
          color={color}
          emissive={glowColor}
          emissiveIntensity={0.3}
          transparent
          opacity={0.8}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Inner glow */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <circleGeometry args={[1.5, 32]} />
        <meshBasicMaterial
          color={glowColor}
          transparent
          opacity={0.2}
        />
      </mesh>

      {/* Rune markings */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh
          key={i}
          rotation={[-Math.PI / 2, 0, (i / 6) * Math.PI * 2]}
          position={[
            Math.cos((i / 6) * Math.PI * 2) * 1.75,
            0.02,
            Math.sin((i / 6) * Math.PI * 2) * 1.75,
          ]}
        >
          <planeGeometry args={[0.3, 0.1]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.6}
          />
        </mesh>
      ))}

      {/* Pillar markers */}
      {[0, 2, 4].map((i) => (
        <mesh
          key={`pillar-${i}`}
          position={[
            Math.cos((i / 6) * Math.PI * 2) * 2.2,
            0.5,
            Math.sin((i / 6) * Math.PI * 2) * 2.2,
          ]}
        >
          <cylinderGeometry args={[0.05, 0.08, 1, 6]} />
          <meshStandardMaterial
            color="#1a1a1a"
            emissive={glowColor}
            emissiveIntensity={0.5}
          />
        </mesh>
      ))}
    </group>
  );
}

export function RealmTerrain({ config, structureCount }: RealmTerrainProps) {
  // Generate island layout
  const islands = useMemo(
    () => generateIslandPositions(config.seed, Math.max(5, structureCount), config.radius),
    [config.seed, structureCount, config.radius]
  );

  // Determine hue from style
  const themeHue = useMemo(() => {
    switch (config.style) {
      case "crystalline": return 220;
      case "organic": return 140;
      case "ancient_ruins": return 35;
      case "digital_void": return 280;
      default: return 45; // Gold for floating islands
    }
  }, [config.style]);

  return (
    <group>
      {/* Main floating islands */}
      {islands.map((island, i) => (
        <FloatingIsland
          key={i}
          position={island.position}
          scale={island.scale}
          seed={config.seed + i * 1000}
          style={island.style as any}
        />
      ))}

      {/* Central nexus platform */}
      <NexusPlatform hue={themeHue} />

      {/* Floating rock debris */}
      <FloatingRocks seed={config.seed + 5000} count={30} />

      {/* Energy bridges connecting main islands to center */}
      {islands.slice(1, 6).map((island, i) => (
        <EnergyBridge
          key={`bridge-${i}`}
          start={[0, 0.5, 0]}
          end={[island.position[0] * 0.4, island.position[1] + 0.5, island.position[2] * 0.4]}
          color={`hsl(${themeHue}, 60%, 50%)`}
        />
      ))}
    </group>
  );
}

export default RealmTerrain;

'use client';

import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Line, Html } from '@react-three/drei';
import * as THREE from 'three';
import type { Sigil } from '@/lib/sigil/types';
import { PALETTE_COLORS, RARITY_CONFIG } from '@/lib/sigil/types';

interface SigilCubeProps {
  sigil: Sigil;
  isHovered?: boolean;
  isSelected?: boolean;
  showLabel?: boolean;
  scale?: number;
  onClick?: () => void;
}

// Convert SVG path to 3D points for rendering
function pathToPoints(d: string, scale: number = 0.01): THREE.Vector3[] {
  const points: THREE.Vector3[] = [];

  // Simple path parser - handles M, L, and basic commands
  const commands = d.match(/[MLHVCSQTAZ][^MLHVCSQTAZ]*/gi) || [];

  let currentX = 0;
  let currentY = 0;

  commands.forEach((cmd) => {
    const type = cmd[0].toUpperCase();
    const args = cmd
      .slice(1)
      .trim()
      .split(/[\s,]+/)
      .map(parseFloat)
      .filter((n) => !isNaN(n));

    switch (type) {
      case 'M':
        currentX = args[0];
        currentY = args[1];
        points.push(new THREE.Vector3(currentX * scale, -currentY * scale, 0));
        break;
      case 'L':
        for (let i = 0; i < args.length; i += 2) {
          currentX = args[i];
          currentY = args[i + 1];
          points.push(new THREE.Vector3(currentX * scale, -currentY * scale, 0));
        }
        break;
      case 'H':
        currentX = args[0];
        points.push(new THREE.Vector3(currentX * scale, -currentY * scale, 0));
        break;
      case 'V':
        currentY = args[0];
        points.push(new THREE.Vector3(currentX * scale, -currentY * scale, 0));
        break;
      case 'Z':
        if (points.length > 0) {
          points.push(points[0].clone());
        }
        break;
      // For curves, approximate with line segments
      case 'Q':
      case 'C':
      case 'A':
        // Simplified: just move to endpoint
        if (args.length >= 2) {
          currentX = args[args.length - 2];
          currentY = args[args.length - 1];
          points.push(new THREE.Vector3(currentX * scale, -currentY * scale, 0));
        }
        break;
    }
  });

  return points;
}

export function SigilCube({
  sigil,
  isHovered = false,
  isSelected = false,
  showLabel = true,
  scale = 1,
  onClick,
}: SigilCubeProps) {
  const groupRef = useRef<THREE.Group>(null);
  const sigilRef = useRef<THREE.Group>(null);
  const timeOffset = useRef(Math.random() * Math.PI * 2);

  const colors = PALETTE_COLORS[sigil.palette];
  const rarityConfig = RARITY_CONFIG[sigil.rarity];

  // Convert sigil paths to 3D line data
  const lineData = useMemo(() => {
    return sigil.geometry.paths.map((path) => ({
      id: path.id,
      points: pathToPoints(path.d, 0.015),
      color: path.type === 'glyph' ? colors.primary : colors.secondary,
    }));
  }, [sigil.geometry.paths, colors]);

  // Animation
  useFrame((state) => {
    if (!groupRef.current || !sigilRef.current) return;

    const t = state.clock.elapsedTime + timeOffset.current;

    // Cube breathing
    const breathScale = 1 + Math.sin(t * 0.5) * 0.02;
    const hoverScale = isHovered ? 1.08 : 1;
    const totalScale = breathScale * hoverScale * scale;
    groupRef.current.scale.setScalar(totalScale);

    // Slow rotation
    groupRef.current.rotation.y = t * 0.1;

    // Sigil float animation
    sigilRef.current.position.y = Math.sin(t * 0.8) * 0.05;
    sigilRef.current.rotation.z = Math.sin(t * 0.3) * 0.05;
  });

  const boxSize = 1.5;
  const frameColor = isHovered ? colors.primary : '#4de0ff';

  return (
    <group ref={groupRef} onClick={onClick}>
      {/* Glass Slab Volume */}
      <mesh>
        <boxGeometry args={[boxSize, boxSize, boxSize]} />
        <meshPhysicalMaterial
          color="#001524"
          roughness={0.1}
          metalness={0.1}
          transparent
          opacity={0.25}
          transmission={0.3}
          thickness={0.5}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Wireframe Edges */}
      <mesh>
        <boxGeometry args={[boxSize * 1.02, boxSize * 1.02, boxSize * 1.02]} />
        <meshBasicMaterial
          color={frameColor}
          wireframe
          transparent
          opacity={isHovered ? 0.4 : 0.2}
        />
      </mesh>

      {/* Corner accents */}
      {[
        [-1, -1, -1],
        [-1, -1, 1],
        [-1, 1, -1],
        [-1, 1, 1],
        [1, -1, -1],
        [1, -1, 1],
        [1, 1, -1],
        [1, 1, 1],
      ].map((pos, i) => (
        <mesh
          key={i}
          position={[
            (pos[0] * boxSize) / 2,
            (pos[1] * boxSize) / 2,
            (pos[2] * boxSize) / 2,
          ]}
        >
          <sphereGeometry args={[0.03, 8, 8]} />
          <meshBasicMaterial color={colors.primary} transparent opacity={0.8} />
        </mesh>
      ))}

      {/* Sigil Geometry */}
      <group ref={sigilRef}>
        {lineData.map(({ id, points, color }) =>
          points.length >= 2 ? (
            <Line
              key={id}
              points={points}
              color={color}
              lineWidth={1.5}
              transparent
              opacity={0.9}
            />
          ) : null
        )}

        {/* Nodes */}
        {sigil.geometry.nodes.map((node) => (
          <mesh
            key={node.id}
            position={[
              node.position.x * 0.015,
              -node.position.y * 0.015,
              0,
            ]}
          >
            <sphereGeometry args={[node.radius * 0.015, 8, 8]} />
            <meshBasicMaterial
              color={node.type === 'terminal' ? colors.primary : colors.secondary}
              transparent
              opacity={0.9}
            />
          </mesh>
        ))}
      </group>

      {/* Glow effect sphere */}
      <mesh>
        <sphereGeometry args={[boxSize * 0.6, 16, 16]} />
        <meshBasicMaterial
          color={colors.primary}
          transparent
          opacity={0.05 + (isHovered ? 0.05 : 0)}
        />
      </mesh>

      {/* Label */}
      {showLabel && (
        <Html
          position={[0, -boxSize * 0.8, 0]}
          center
          distanceFactor={10}
          style={{ pointerEvents: 'none' }}
        >
          <div
            style={{
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: '10px',
              color: colors.primary,
              textAlign: 'center',
              whiteSpace: 'nowrap',
              textShadow: `0 0 8px ${colors.glow}`,
            }}
          >
            <div style={{ letterSpacing: '0.1em', marginBottom: '2px' }}>
              {sigil.intention.slice(0, 20)}
              {sigil.intention.length > 20 ? '...' : ''}
            </div>
            <div
              style={{
                fontSize: '8px',
                color: rarityConfig.color,
                letterSpacing: '0.15em',
              }}
            >
              {rarityConfig.label}
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

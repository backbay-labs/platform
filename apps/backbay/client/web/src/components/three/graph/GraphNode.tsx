import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { GraphNode as GraphNodeData } from './types';
import { getCategoryColor, getNodeSize } from './utils';

interface GraphNodeProps {
  node: GraphNodeData;
  position: THREE.Vector3;
  isSelected?: boolean;
  isHovered?: boolean;
  isPathActive?: boolean;
  isDimmed?: boolean;
  showLabel?: boolean;
  onClick?: (id: string) => void;
  onDoubleClick?: (id: string) => void;
  onHover?: (id: string | null) => void;
}

export const GraphNode = ({
  node,
  position,
  isSelected,
  isHovered,
  isPathActive,
  isDimmed,
  showLabel,
  onClick,
  onDoubleClick,
  onHover,
}: GraphNodeProps) => {
  const baseSize = useMemo(() => getNodeSize(node.weight), [node.weight]);
  const color = useMemo(() => getCategoryColor(node.category), [node.category]);

  const [localHover, setLocalHover] = useState(false);
  const isHighlighted = isSelected || isHovered || isPathActive || localHover;

  const emissiveColor = isPathActive
    ? new THREE.Color(color).lerp(new THREE.Color('#d4a84b'), 0.3)
    : color;

  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const didInitRef = useRef(false);
  const targetScaleRef = useRef(new THREE.Vector3(1, 1, 1));

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    const mesh = meshRef.current;
    if (!group || !mesh) return;

    const t = clock.elapsedTime;
    const positionAlpha = 1 - Math.exp(-delta * 8);
    const scaleAlpha = 1 - Math.exp(-delta * 12);

    const getScaleScalar = () => {
      if (isSelected) return 1.2;
      if (localHover) return 1.1;
      if (isPathActive) {
        return 1 + 0.05 * Math.sin((t * Math.PI * 2) / 2.5);
      }
      return 1 + 0.02 * Math.sin((t * Math.PI * 2) / 10);
    };

    if (!didInitRef.current) {
      group.position.copy(position);
      mesh.scale.setScalar(getScaleScalar());
      didInitRef.current = true;
      return;
    }

    group.position.lerp(position, positionAlpha);

    targetScaleRef.current.setScalar(getScaleScalar());
    mesh.scale.lerp(targetScaleRef.current, scaleAlpha);
  });

  return (
    <group ref={groupRef}>
      <mesh
        ref={meshRef}
        onClick={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onClick?.(node.id);
        }}
        onDoubleClick={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onDoubleClick?.(node.id);
        }}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setLocalHover(true);
          onHover?.(node.id);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          setLocalHover(false);
          onHover?.(null);
          document.body.style.cursor = 'auto';
        }}
      >
        <sphereGeometry args={[baseSize, 32, 32]} />
        <meshPhysicalMaterial
          color={color}
          emissive={emissiveColor}
          emissiveIntensity={isSelected ? 0.8 : localHover ? 0.6 : isPathActive ? 0.5 : 0.2}
          roughness={0.22}
          metalness={0.55}
          transparent
          opacity={isDimmed ? 0.15 : 0.9}
          transmission={0.2}
          thickness={0.5}
        />
      </mesh>

      {isHighlighted && (
        <mesh>
          <sphereGeometry args={[baseSize * (isSelected ? 2 : 1.6), 32, 32]} />
          <meshBasicMaterial
            color={emissiveColor}
            transparent
            opacity={isSelected ? 0.15 : 0.1}
            side={THREE.BackSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {isSelected && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[baseSize * 1.8, baseSize * 1.85, 64]} />
          <meshBasicMaterial
            color={color}
            side={THREE.DoubleSide}
            transparent
            opacity={0.6}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {(showLabel || isHighlighted) && (
        <Html distanceFactor={12} zIndexRange={[100, 0]} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              transform: `translateY(${isHighlighted ? '-12px' : '-8px'})`,
              opacity: isHighlighted ? 1 : 0.5,
            }}
          >
            <div
              style={{
                padding: '4px 8px',
                borderRadius: 12,
                border: isHighlighted ? '1px solid rgba(255,255,255,0.2)' : '1px solid transparent',
                background: isHighlighted ? 'rgba(0,0,0,0.7)' : 'transparent',
                boxShadow: isHighlighted ? '0 0 12px rgba(0,0,0,0.5)' : 'none',
                backdropFilter: isHighlighted ? 'blur(8px)' : 'none',
              }}
            >
              <div
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '9px',
                  fontWeight: 600,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: isHighlighted ? 'var(--text-bright)' : 'rgba(255,255,255,0.6)',
                  whiteSpace: 'nowrap',
                }}
              >
                {node.label}
              </div>
            </div>

            {isHighlighted && node.category && (
              <div
                style={{
                  marginTop: 6,
                  padding: '2px 6px',
                  borderRadius: 8,
                  border: `1px solid ${color}33`,
                  background: 'rgba(0,0,0,0.4)',
                  color,
                  fontFamily: 'var(--font-mono)',
                  fontSize: '7px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.18em',
                  boxShadow: `0 0 6px ${color}22`,
                }}
              >
                {node.category}
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
};

'use client';

/**
 * Signal Node
 *
 * 3D graph node with signal-driven styling.
 *
 * Features:
 * - Signal-driven colors, glow, and pulsing
 * - GPU-accelerated transforms using matrix operations
 * - Respects prefers-reduced-motion preference
 * - Uses will-change for performance hints
 */

import { Html } from '@react-three/drei';
import { ThreeEvent, useFrame } from '@react-three/fiber';
import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

import type { GraphNode as GraphNodeData } from '@/components/three/graph/types';
import type { SignalMap, NodeStatus, DisclosureLayer } from '@/types/primitives';
import { getNodeSize } from '@/components/three/graph/utils';
import { useSignalNode } from '@/components/three/lens-signals';
import { SignalBadges } from '@/components/three/lens-signals';
import { createSignalMap } from '@/lib/signals';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

interface SignalNodeProps {
  node: GraphNodeData;
  position: THREE.Vector3;
  signals?: Partial<SignalMap>;
  status?: NodeStatus;
  disclosureLayer: DisclosureLayer;
  isSelected?: boolean;
  isHovered?: boolean;
  isDimmed?: boolean;
  showLabel?: boolean;
  /** Whether user prefers reduced motion (disables pulse animations) */
  prefersReducedMotion?: boolean;
  onClick?: (id: string) => void;
  onDoubleClick?: (id: string) => void;
  onHover?: (id: string | null) => void;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const SignalNode: React.FC<SignalNodeProps> = ({
  node,
  position,
  signals: inputSignals,
  status,
  disclosureLayer,
  isSelected = false,
  isHovered = false,
  isDimmed = false,
  showLabel = true,
  prefersReducedMotion = false,
  onClick,
  onDoubleClick,
  onHover,
}) => {
  const baseSize = useMemo(() => getNodeSize(node.weight), [node.weight]);

  const [localHover, setLocalHover] = useState(false);
  const isHighlighted = isSelected || isHovered || localHover;

  // Create full signal map
  const signals = useMemo(() => createSignalMap(inputSignals ?? {}), [inputSignals]);

  // Get signal-driven styling
  const style = useSignalNode({
    nodeId: node.id,
    signals,
    status,
    isSelected,
    isHovered: isHovered || localHover,
    disclosureLayer,
  });

  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const didInitRef = useRef(false);
  const targetScaleRef = useRef(new THREE.Vector3(1, 1, 1));

  // Animation frame
  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    const mesh = meshRef.current;
    if (!group || !mesh) return;

    // Clamp delta to avoid huge jumps
    const clampedDelta = Math.min(delta, 0.1);
    const t = clock.elapsedTime;

    // Use faster alpha for reduced motion (more instant)
    const positionAlpha = prefersReducedMotion ? 1 : 1 - Math.exp(-clampedDelta * 8);
    const scaleAlpha = prefersReducedMotion ? 1 : 1 - Math.exp(-clampedDelta * 12);

    // Compute target scale
    const getScaleScalar = () => {
      if (isSelected) return 1.2;
      if (localHover) return 1.1;

      // Skip pulse animation if reduced motion is preferred
      if (prefersReducedMotion) return 1;

      if (style.shouldPulse) {
        // Pulse based on urgency (GPU-friendly sine wave)
        const pulsePhase = (t * Math.PI * 2) / style.pulsePeriod;
        return 1 + 0.06 * Math.sin(pulsePhase);
      }

      // Subtle breathing animation
      return 1 + 0.02 * Math.sin((t * Math.PI * 2) / 10);
    };

    // Initialize position
    if (!didInitRef.current) {
      group.position.copy(position);
      mesh.scale.setScalar(getScaleScalar());
      didInitRef.current = true;
      return;
    }

    // Animate position and scale
    group.position.lerp(position, positionAlpha);
    targetScaleRef.current.setScalar(getScaleScalar());
    mesh.scale.lerp(targetScaleRef.current, scaleAlpha);
  });

  // Compute final opacity (factor in dimming)
  const finalOpacity = isDimmed ? style.opacity * 0.15 : style.opacity;

  return (
    <group ref={groupRef}>
      {/* Main sphere */}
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
          color={style.color}
          emissive={style.emissiveColor}
          emissiveIntensity={style.emissiveIntensity}
          roughness={0.22}
          metalness={0.55}
          transparent
          opacity={finalOpacity}
          transmission={0.2}
          thickness={0.5}
        />
      </mesh>

      {/* Glow halo */}
      {(isHighlighted || style.glowOpacity > 0.05) && (
        <mesh>
          <sphereGeometry
            args={[baseSize * (1.4 + style.glowRadius), 32, 32]}
          />
          <meshBasicMaterial
            color={style.emissiveColor}
            transparent
            opacity={isDimmed ? style.glowOpacity * 0.2 : style.glowOpacity}
            side={THREE.BackSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Status/selection ring */}
      {style.showRing && style.ringColor && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[baseSize * 1.8, baseSize * 1.85, 64]} />
          <meshBasicMaterial
            color={style.ringColor}
            side={THREE.DoubleSide}
            transparent
            opacity={isDimmed ? 0.2 : 0.6}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Label */}
      {(showLabel || isHighlighted) && !isDimmed && (
        <Html distanceFactor={12} zIndexRange={[100, 0]} style={{ pointerEvents: 'none' }}>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              transform: `translateY(${isHighlighted ? '-12px' : '-8px'})`,
              opacity: isHighlighted ? 1 : 0.6,
              // GPU-accelerated transform hints
              willChange: prefersReducedMotion ? 'auto' : 'transform, opacity',
              transition: prefersReducedMotion ? 'none' : 'transform 0.15s ease-out, opacity 0.15s ease-out',
            }}
          >
            <div
              style={{
                padding: '4px 8px',
                borderRadius: 12,
                border: isHighlighted
                  ? '1px solid rgba(255,255,255,0.2)'
                  : '1px solid transparent',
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
                  color: isHighlighted ? '#ffffff' : 'rgba(255,255,255,0.6)',
                  whiteSpace: 'nowrap',
                }}
              >
                {node.label}
              </div>
            </div>
          </div>
        </Html>
      )}

      {/* Signal badges (L1+) */}
      {!isDimmed && (
        <SignalBadges
          signals={signals}
          status={status}
          disclosureLayer={disclosureLayer}
          offset={[0, baseSize + 0.5, 0]}
        />
      )}
    </group>
  );
};

export default SignalNode;

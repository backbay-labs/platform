'use client';

import React, { useRef, useMemo, useState } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type NexusItemType =
  | 'terminal'
  | 'browser-tab'
  | 'agent-task'
  | 'industry'
  | 'workcell'
  | 'trade'
  | 'cluster'
  | 'index'
  | 'app-window';

export type NexusItemStatus =
  | 'idle'
  | 'active'
  | 'running'
  | 'error'
  | 'complete'
  | 'pending';

export interface NexusItem {
  id: string;
  type: NexusItemType;
  label: string;
  status: NexusItemStatus;
  activityLevel: number; // 0-1 normalized
  position: THREE.Vector3;
  metadata?: {
    favicon?: string;
    workcellId?: string;
    taskId?: string;
    tradeId?: string;
    industryCode?: string;
  };
}

export interface SelectionModifiers {
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
}

interface NexusNodeProps {
  item: NexusItem;
  isSelected?: boolean;
  isHovered?: boolean;
  isDimmed?: boolean;
  /** Whether this item is currently focused (camera snapped to it) */
  isFocused?: boolean;
  /** Whether this is a leaf node (no children, clicking snaps camera) */
  isLeaf?: boolean;
  /** Opacity multiplier for layer stacking (0-1) */
  layerOpacity?: number;
  /** Whether this item is part of a multi-select group (for unified glow) */
  isMultiSelected?: boolean;
  onClick?: (modifiers?: SelectionModifiers) => void;
  onDoubleClick?: () => void;
  onPointerOver?: () => void;
  onPointerOut?: () => void;
  onContextMenu?: (e: ThreeEvent<MouseEvent>) => void;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const TYPE_COLORS: Record<NexusItemType, string> = {
  terminal: '#d4a84b',     // gold
  'browser-tab': '#4a6fa5', // steel blue
  'agent-task': '#00f0ff', // cyan
  industry: '#00ff88',     // green
  workcell: '#ff6b9d',     // pink
  trade: '#ffaa00',        // amber
  cluster: '#9966ff',      // purple
  index: '#888888',        // grey
  'app-window': '#6ca0dc', // light blue
};

const BASE_SIZE = 0.4;

// -----------------------------------------------------------------------------
// Geometry Components
// -----------------------------------------------------------------------------

interface ShapeMeshProps {
  size: number;
  color: string;
  emissiveColor: THREE.Color;
  emissiveIntensity: number;
  opacity: number;
  meshRef: React.RefObject<THREE.Mesh | null>;
}

/** Terminal: RoundedBox with screen-like appearance */
function TerminalShape({ size, color, emissiveColor, emissiveIntensity, opacity, meshRef }: ShapeMeshProps) {
  return (
    <RoundedBox
      ref={meshRef as React.RefObject<THREE.Mesh>}
      args={[size * 1.4, size, size * 0.2]}
      radius={0.02}
      smoothness={4}
    >
      <meshPhysicalMaterial
        color={color}
        emissive={emissiveColor}
        emissiveIntensity={emissiveIntensity}
        roughness={0.15}
        metalness={0.7}
        transparent
        opacity={opacity}
        transmission={0.1}
        thickness={0.3}
      />
    </RoundedBox>
  );
}

/** Browser Tab: Sphere with glossy appearance */
function BrowserTabShape({ size, color, emissiveColor, emissiveIntensity, opacity, meshRef }: ShapeMeshProps) {
  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[size * 0.5, 32, 32]} />
      <meshPhysicalMaterial
        color={color}
        emissive={emissiveColor}
        emissiveIntensity={emissiveIntensity}
        roughness={0.1}
        metalness={0.4}
        transparent
        opacity={opacity}
        transmission={0.25}
        thickness={0.5}
        clearcoat={1}
        clearcoatRoughness={0.1}
      />
    </mesh>
  );
}

/** Agent Task: Octahedron with sharp crystalline look */
function AgentTaskShape({ size, color, emissiveColor, emissiveIntensity, opacity, meshRef }: ShapeMeshProps) {
  return (
    <mesh ref={meshRef}>
      <octahedronGeometry args={[size * 0.45, 0]} />
      <meshPhysicalMaterial
        color={color}
        emissive={emissiveColor}
        emissiveIntensity={emissiveIntensity}
        roughness={0.05}
        metalness={0.9}
        transparent
        opacity={opacity}
        transmission={0.15}
        thickness={0.4}
      />
    </mesh>
  );
}

/** Industry: Icosahedron with organic feel */
function IndustryShape({ size, color, emissiveColor, emissiveIntensity, opacity, meshRef }: ShapeMeshProps) {
  return (
    <mesh ref={meshRef}>
      <icosahedronGeometry args={[size * 0.5, 1]} />
      <meshPhysicalMaterial
        color={color}
        emissive={emissiveColor}
        emissiveIntensity={emissiveIntensity}
        roughness={0.25}
        metalness={0.5}
        transparent
        opacity={opacity}
        transmission={0.1}
        thickness={0.3}
      />
    </mesh>
  );
}

/** Workcell: Dodecahedron with faceted beauty */
function WorkcellShape({ size, color, emissiveColor, emissiveIntensity, opacity, meshRef }: ShapeMeshProps) {
  return (
    <mesh ref={meshRef}>
      <dodecahedronGeometry args={[size * 0.45, 0]} />
      <meshPhysicalMaterial
        color={color}
        emissive={emissiveColor}
        emissiveIntensity={emissiveIntensity}
        roughness={0.2}
        metalness={0.6}
        transparent
        opacity={opacity}
        transmission={0.2}
        thickness={0.4}
      />
    </mesh>
  );
}

/** Trade: Small sphere with energetic look */
function TradeShape({ size, color, emissiveColor, emissiveIntensity, opacity, meshRef }: ShapeMeshProps) {
  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[size * 0.3, 24, 24]} />
      <meshPhysicalMaterial
        color={color}
        emissive={emissiveColor}
        emissiveIntensity={emissiveIntensity}
        roughness={0.05}
        metalness={0.8}
        transparent
        opacity={opacity}
        transmission={0.3}
        thickness={0.2}
      />
    </mesh>
  );
}

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

export function NexusNode({
  item,
  isSelected = false,
  isHovered = false,
  isDimmed = false,
  isFocused = false,
  isLeaf: _isLeaf = true, // Most items are leaf nodes by default (used for future drill-down behavior)
  layerOpacity = 1,
  isMultiSelected = false,
  onClick,
  onDoubleClick,
  onPointerOver,
  onPointerOut,
  onContextMenu,
}: NexusNodeProps) {
  const groupRef = useRef<THREE.Group>(null);
  const meshRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const glowRingRef = useRef<THREE.Mesh>(null);
  const didInitRef = useRef(false);
  const targetScaleRef = useRef(new THREE.Vector3(1, 1, 1));
  const flickerRef = useRef(0);

  // Focus animation state - tracks the scale pulse when item becomes focused
  const focusPulseRef = useRef(0);
  const wasFocusedRef = useRef(false);
  const focusGlowRef = useRef(0.3); // Glow intensity: 0.3 -> 0.8

  const [localHover, setLocalHover] = useState(false);
  const showHover = isHovered || localHover;

  // Base color from type
  const baseColor = TYPE_COLORS[item.type];

  // Scale based on activity level (0.8 to 1.2)
  const activityScale = 0.8 + item.activityLevel * 0.4;
  const effectiveSize = BASE_SIZE * activityScale;

  // Compute emissive color based on status
  const emissiveColor = useMemo(() => {
    const color = new THREE.Color(baseColor);
    if (item.status === 'error') {
      return color.lerp(new THREE.Color('#ff4444'), 0.6);
    }
    if (item.status === 'active' || item.status === 'running') {
      return color.lerp(new THREE.Color('#ffffff'), 0.15);
    }
    return color;
  }, [baseColor, item.status]);

  // Animation frame
  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    const mesh = meshRef.current;
    if (!group || !mesh) return;

    const t = clock.elapsedTime;
    const positionAlpha = 1 - Math.exp(-delta * 6);
    const scaleAlpha = 1 - Math.exp(-delta * 10);

    // Detect focus transition for pulse animation
    if (isFocused && !wasFocusedRef.current) {
      // Just became focused - start pulse animation
      focusPulseRef.current = 0;
      wasFocusedRef.current = true;
    } else if (!isFocused && wasFocusedRef.current) {
      // Lost focus
      wasFocusedRef.current = false;
      focusPulseRef.current = 0;
    }

    // Update focus pulse animation (500ms duration = 0.5s)
    // Scale: 1.0 -> 1.15 -> 1.0
    let focusPulseScale = 1;
    if (isFocused && focusPulseRef.current < 0.5) {
      focusPulseRef.current += delta;
      const progress = Math.min(focusPulseRef.current / 0.5, 1);
      // Sine curve for smooth pulse: 0 -> peak at 0.5 -> 0
      focusPulseScale = 1 + 0.15 * Math.sin(progress * Math.PI);
    }

    // Update focus glow intensity (0.3 -> 0.8 when focused)
    const targetGlow = isFocused ? 0.8 : 0.3;
    focusGlowRef.current += (targetGlow - focusGlowRef.current) * (1 - Math.exp(-delta * 8));

    // Compute target scale based on state
    const getScaleScalar = (): number => {
      // Focus pulse takes priority during animation
      if (isFocused && focusPulseRef.current < 0.5) {
        return focusPulseScale;
      }

      // Selection/hover takes priority
      if (isSelected) return 1.25;
      if (showHover) return 1.12;

      // Focused items stay slightly larger
      if (isFocused) return 1.1;

      // Error flicker effect
      if (item.status === 'error') {
        flickerRef.current += delta * 15;
        const flicker = Math.sin(flickerRef.current) * 0.5 + 0.5;
        return 1 + 0.08 * (flicker > 0.7 ? 1 : 0);
      }

      // Running spin scale pulse for agent-task
      if (item.type === 'agent-task' && item.status === 'running') {
        return 1 + 0.1 * Math.sin((t * Math.PI * 2) / 0.6);
      }

      // Active pulse (more prominent)
      if (item.status === 'active' || item.status === 'running') {
        return 1 + 0.06 * Math.sin((t * Math.PI * 2) / 1.8);
      }

      // Idle breathing (subtle)
      return 1 + 0.025 * Math.sin((t * Math.PI * 2) / 4);
    };

    // Initialize position
    if (!didInitRef.current) {
      group.position.copy(item.position);
      mesh.scale.setScalar(getScaleScalar());
      didInitRef.current = true;
      return;
    }

    // Smooth position lerp
    group.position.lerp(item.position, positionAlpha);

    // Smooth scale lerp
    targetScaleRef.current.setScalar(getScaleScalar());
    mesh.scale.lerp(targetScaleRef.current, scaleAlpha);

    // Spinning animation for agent-task type when running
    if (item.type === 'agent-task' && item.status === 'running') {
      mesh.rotation.y = t * 2.5;
      mesh.rotation.x = Math.sin(t * 1.2) * 0.15;
    }

    // Pulsing glow for industry type
    if (item.type === 'industry' && ringRef.current) {
      const pulse = 0.4 + Math.sin(t * 2) * 0.3;
      (ringRef.current.material as THREE.MeshBasicMaterial).opacity = pulse;
    }

    // Status ring rotation for workcell
    if (item.type === 'workcell' && ringRef.current) {
      ringRef.current.rotation.z = t * 0.8;
    }

    // Update focus glow ring opacity
    if (glowRingRef.current) {
      (glowRingRef.current.material as THREE.MeshBasicMaterial).opacity =
        focusGlowRef.current * 0.6;
    }
  });

  // Compute emissive intensity based on state
  const emissiveIntensity = useMemo(() => {
    if (isSelected) return 0.9;
    if (showHover) return 0.7;
    if (item.status === 'error') return 0.8;
    if (item.status === 'active' || item.status === 'running') return 0.55;
    return 0.25;
  }, [isSelected, showHover, item.status]);

  // Combine dimmed state with layer opacity
  const baseOpacity = isDimmed ? 0.2 : 0.92;
  const opacity = baseOpacity * layerOpacity;

  // Event handlers
  const handleClick = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    // Capture modifier keys for multi-select
    const modifiers: SelectionModifiers = {
      shiftKey: e.nativeEvent.shiftKey,
      metaKey: e.nativeEvent.metaKey,
      ctrlKey: e.nativeEvent.ctrlKey,
    };
    onClick?.(modifiers);
  };

  const handleDoubleClick = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onDoubleClick?.();
  };

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setLocalHover(true);
    document.body.style.cursor = 'pointer';
    onPointerOver?.();
  };

  const handlePointerOut = () => {
    setLocalHover(false);
    document.body.style.cursor = 'auto';
    onPointerOut?.();
  };

  const handleContextMenu = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    onContextMenu?.(e);
  };

  // Shape props
  const shapeProps: ShapeMeshProps = {
    size: effectiveSize,
    color: baseColor,
    emissiveColor,
    emissiveIntensity,
    opacity,
    meshRef,
  };

  // Render shape based on type
  const renderShape = () => {
    switch (item.type) {
      case 'terminal':
        return <TerminalShape {...shapeProps} />;
      case 'browser-tab':
      case 'app-window':
        return <BrowserTabShape {...shapeProps} />;
      case 'agent-task':
        return <AgentTaskShape {...shapeProps} />;
      case 'industry':
      case 'index':
        return <IndustryShape {...shapeProps} />;
      case 'workcell':
        return <WorkcellShape {...shapeProps} />;
      case 'trade':
        return <TradeShape {...shapeProps} />;
      case 'cluster':
        return <WorkcellShape {...shapeProps} />; // Clusters use dodecahedron too
      default:
        return <BrowserTabShape {...shapeProps} />;
    }
  };

  // Glow sphere size based on state
  // Multi-select uses a slightly larger glow for unified effect
  const glowSize = isMultiSelected ? 2.4 : isSelected ? 2.2 : showHover ? 1.8 : 1.5;
  const showGlow =
    isSelected ||
    isMultiSelected ||
    showHover ||
    item.status === 'active' ||
    item.status === 'running';

  // Multi-select uses a unified gold glow color for visual cohesion
  const MULTI_SELECT_GLOW_COLOR = '#d4a84b'; // Gold - matches Backbay theme

  return (
    <group ref={groupRef}>
      {/* Interactive wrapper */}
      <group
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onContextMenu={handleContextMenu}
      >
        {/* Main shape */}
        {renderShape()}
      </group>

      {/* Outer glow sphere (additive blending) */}
      {/* Multi-select uses unified gold glow for visual cohesion */}
      {showGlow && !isDimmed && (
        <mesh>
          <sphereGeometry args={[effectiveSize * glowSize, 24, 24]} />
          <meshBasicMaterial
            color={
              item.status === 'error'
                ? '#ff4444'
                : isMultiSelected
                  ? MULTI_SELECT_GLOW_COLOR
                  : emissiveColor
            }
            transparent
            opacity={isMultiSelected ? 0.22 : isSelected ? 0.18 : showHover ? 0.14 : 0.1}
            side={THREE.BackSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Status ring for workcell type */}
      {item.type === 'workcell' && !isDimmed && (
        <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[effectiveSize * 1.3, effectiveSize * 1.38, 64]} />
          <meshBasicMaterial
            color={item.status === 'error' ? '#ff4444' : baseColor}
            side={THREE.DoubleSide}
            transparent
            opacity={isSelected || showHover ? 0.7 : 0.45}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Pulsing glow ring for industry type */}
      {item.type === 'industry' && !isDimmed && (
        <mesh ref={ringRef} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[effectiveSize * 1.4, effectiveSize * 1.6, 64]} />
          <meshBasicMaterial
            color={baseColor}
            side={THREE.DoubleSide}
            transparent
            opacity={0.5}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Selection orbit ring */}
      {/* Multi-select uses unified gold ring for visual cohesion */}
      {(isSelected || isMultiSelected) && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[effectiveSize * 1.9, effectiveSize * 1.95, 64]} />
          <meshBasicMaterial
            color={isMultiSelected ? MULTI_SELECT_GLOW_COLOR : baseColor}
            side={THREE.DoubleSide}
            transparent
            opacity={isMultiSelected ? 0.75 : 0.65}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Focus glow ring - shows when item is focused */}
      {isFocused && !isDimmed && (
        <mesh ref={glowRingRef} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[effectiveSize * 2.1, effectiveSize * 2.3, 64]} />
          <meshBasicMaterial
            color={baseColor}
            side={THREE.DoubleSide}
            transparent
            opacity={0.5}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Trail particles for trade type */}
      {item.type === 'trade' && !isDimmed && (
        <>
          {[0, 1, 2].map((i) => (
            <TrailParticle
              key={i}
              index={i}
              size={effectiveSize}
              color={baseColor}
            />
          ))}
        </>
      )}

      {/* Label on hover */}
      {(showHover || isSelected) && (
        <Html
          distanceFactor={10}
          zIndexRange={[100, 0]}
          style={{ pointerEvents: 'none' }}
        >
          <div
            className={`
              flex flex-col items-center transition-all duration-150
              ${isSelected || showHover ? 'scale-100 opacity-100' : 'scale-90 opacity-0'}
            `}
            style={{ transform: 'translateY(-24px)' }}
          >
            <div
              className={`
                px-2.5 py-1 rounded-md border backdrop-blur-md
                ${
                  isSelected
                    ? 'bg-black/85 border-white/30 shadow-[0_0_16px_rgba(0,0,0,0.6)]'
                    : 'bg-black/70 border-white/20'
                }
              `}
            >
              <div className="text-[10px] font-mono font-medium text-white whitespace-nowrap tracking-wide">
                {item.label}
              </div>
            </div>

            {/* Type chip */}
            {isSelected && (
              <div
                className="text-[8px] uppercase tracking-[0.15em] font-bold mt-1 px-2 py-0.5 rounded border bg-black/50 backdrop-blur-sm"
                style={{
                  color: baseColor,
                  borderColor: `${baseColor}40`,
                  boxShadow: `0 0 8px ${baseColor}30`,
                }}
              >
                {item.type.replace('-', ' ')}
              </div>
            )}

            {/* Status indicator */}
            {item.status !== 'idle' && (
              <div
                className="flex items-center gap-1.5 mt-1 text-[8px] uppercase tracking-widest font-semibold"
                style={{
                  color:
                    item.status === 'error'
                      ? '#ff4444'
                      : item.status === 'complete'
                      ? '#00ff88'
                      : '#ffffff80',
                }}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    item.status === 'running' ? 'animate-pulse' : ''
                  }`}
                  style={{
                    backgroundColor:
                      item.status === 'error'
                        ? '#ff4444'
                        : item.status === 'active' || item.status === 'running'
                        ? '#00f0ff'
                        : item.status === 'complete'
                        ? '#00ff88'
                        : '#888888',
                  }}
                />
                {item.status}
              </div>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Trail Particle (for trade type)
// -----------------------------------------------------------------------------

interface TrailParticleProps {
  index: number;
  size: number;
  color: string;
}

function TrailParticle({ index, size, color }: TrailParticleProps) {
  const meshRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    if (!meshRef.current) return;

    const t = clock.elapsedTime;
    const offset = index * 0.4;
    const phase = ((t * 1.5 + offset) % 2) - 1; // -1 to 1

    // Move along a trailing path behind the node
    meshRef.current.position.z = phase * size * 2;
    meshRef.current.position.y = Math.sin(phase * Math.PI) * size * 0.3;

    // Fade based on distance
    const dist = Math.abs(phase);
    (meshRef.current.material as THREE.MeshBasicMaterial).opacity =
      0.5 * (1 - dist * 0.7);

    // Scale shrinks as it trails
    const scale = 0.15 * (1 - dist * 0.5);
    meshRef.current.scale.setScalar(scale);
  });

  return (
    <mesh ref={meshRef}>
      <sphereGeometry args={[size, 12, 12]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.5}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </mesh>
  );
}

export default NexusNode;

"use client";

/**
 * NexusOrganismNode
 *
 * Wrapper component that renders a NexusItem as a CrystallineOrganism.
 * Bridges the Nexus console system to the emotion-driven organism visualization.
 *
 * Features:
 * - Maps NexusItem → CrystallineOrganismProps via nexusAdapter
 * - Preserves Nexus-specific interactions (selection, sprawl, context menu)
 * - Adds activity-based scaling to match original NexusNode behavior
 * - Supports layered opacity for sprawl transitions
 */

import * as React from "react";
import { useRef, useMemo, useCallback } from "react";
import { useFrame, ThreeEvent } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import {
  CrystallineOrganism,
  nexusAdapter,
  getNexusOrganismScale,
  canSprawlInto,
  type NexusItem,
} from "@backbay/bb-ui/primitives";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SelectionModifiers {
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
}

interface NexusOrganismNodeProps {
  item: NexusItem;
  isSelected?: boolean;
  isHovered?: boolean;
  isDimmed?: boolean;
  /** Whether this item is currently focused (camera snapped to it) */
  isFocused?: boolean;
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

const TYPE_COLORS: Record<NexusItem["type"], string> = {
  terminal: "#d4a84b",
  "browser-tab": "#4a6fa5",
  "agent-task": "#00f0ff",
  industry: "#00ff88",
  workcell: "#ff6b9d",
  trade: "#ffaa00",
  cluster: "#9966ff",
  index: "#888888",
  "app-window": "#6ca0dc",
};

// -----------------------------------------------------------------------------
// Trail Particles (for trade type)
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
    const phase = ((t * 1.5 + offset) % 2) - 1;

    meshRef.current.position.z = phase * size * 2;
    meshRef.current.position.y = Math.sin(phase * Math.PI) * size * 0.3;

    const dist = Math.abs(phase);
    (meshRef.current.material as THREE.MeshBasicMaterial).opacity =
      0.5 * (1 - dist * 0.7);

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

// -----------------------------------------------------------------------------
// Main Component
// -----------------------------------------------------------------------------

export function NexusOrganismNode({
  item,
  isSelected = false,
  isHovered = false,
  isDimmed = false,
  isFocused = false,
  layerOpacity = 1,
  isMultiSelected = false,
  onClick,
  onDoubleClick,
  onPointerOver,
  onPointerOut,
  onContextMenu,
}: NexusOrganismNodeProps) {
  const groupRef = useRef<THREE.Group>(null);
  const didInitRef = useRef(false);

  // Convert NexusItem to CrystallineOrganism props
  const organismProps = useMemo(
    () => nexusAdapter.toOrganism(item),
    [item]
  );

  // Scale based on activity level (matches original NexusNode)
  const activityScale = getNexusOrganismScale(item);

  // Base color from type (for additional effects)
  const baseColor = TYPE_COLORS[item.type];

  // Can this item be sprawled into?
  const isSprawlable = canSprawlInto(item);

  // Position lerping for smooth transitions
  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;

    if (!didInitRef.current) {
      group.position.copy(item.position);
      didInitRef.current = true;
      return;
    }

    const alpha = 1 - Math.exp(-delta * 6);
    group.position.lerp(item.position, alpha);
  });

  // Event handlers
  const handleClick = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      const modifiers: SelectionModifiers = {
        shiftKey: e.nativeEvent.shiftKey,
        metaKey: e.nativeEvent.metaKey,
        ctrlKey: e.nativeEvent.ctrlKey,
      };
      onClick?.(modifiers);
    },
    [onClick]
  );

  const handleDoubleClick = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      onDoubleClick?.();
    },
    [onDoubleClick]
  );

  const handlePointerOver = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      document.body.style.cursor = isSprawlable ? "pointer" : "default";
      onPointerOver?.();
    },
    [isSprawlable, onPointerOver]
  );

  const handlePointerOut = useCallback(() => {
    document.body.style.cursor = "auto";
    onPointerOut?.();
  }, [onPointerOut]);

  const handleContextMenu = useCallback(
    (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      onContextMenu?.(e);
    },
    [onContextMenu]
  );

  // Compute effective size for additional effects
  const effectiveSize = 0.4 * activityScale;

  return (
    <group ref={groupRef}>
      {/* CrystallineOrganism with Nexus props */}
      <CrystallineOrganism.CrystallineOrganism
        {...organismProps}
        position={[0, 0, 0]} // Position handled by group
        selected={isSelected || isMultiSelected}
        hovered={isHovered}
        onSelect={() => onClick?.()}
        onSprawl={isSprawlable ? () => onDoubleClick?.() : undefined}
      />

      {/* Interactive wrapper for pointer events */}
      <mesh
        visible={false}
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onContextMenu={handleContextMenu}
      >
        <sphereGeometry args={[effectiveSize * 2, 16, 16]} />
        <meshBasicMaterial transparent opacity={0} />
      </mesh>

      {/* Multi-select unified glow */}
      {isMultiSelected && !isDimmed && (
        <mesh>
          <sphereGeometry args={[effectiveSize * 2.5, 24, 24]} />
          <meshBasicMaterial
            color="#d4a84b"
            transparent
            opacity={0.22 * layerOpacity}
            side={THREE.BackSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}

      {/* Focus ring */}
      {isFocused && !isDimmed && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[effectiveSize * 2.1, effectiveSize * 2.3, 64]} />
          <meshBasicMaterial
            color={baseColor}
            side={THREE.DoubleSide}
            transparent
            opacity={0.5 * layerOpacity}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}

      {/* Trail particles for trade type */}
      {item.type === "trade" && !isDimmed && (
        <>
          {[0, 1, 2].map((i) => (
            <TrailParticle key={i} index={i} size={effectiveSize} color={baseColor} />
          ))}
        </>
      )}

      {/* Label on hover/selection */}
      {(isHovered || isSelected) && (
        <Html
          distanceFactor={10}
          zIndexRange={[100, 0]}
          style={{ pointerEvents: "none" }}
        >
          <div
            className={`
              flex flex-col items-center transition-all duration-150
              ${isSelected || isHovered ? "scale-100 opacity-100" : "scale-90 opacity-0"}
            `}
            style={{ transform: "translateY(-24px)" }}
          >
            <div
              className={`
                px-2.5 py-1 rounded-md border backdrop-blur-md
                ${
                  isSelected
                    ? "bg-black/85 border-white/30 shadow-[0_0_16px_rgba(0,0,0,0.6)]"
                    : "bg-black/70 border-white/20"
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
                {item.type.replace("-", " ")}
              </div>
            )}

            {/* Sprawl hint */}
            {isSprawlable && isHovered && !isSelected && (
              <div className="text-[8px] uppercase tracking-widest text-white/50 mt-1">
                Double-click to expand
              </div>
            )}

            {/* Status indicator */}
            {item.status !== "idle" && (
              <div
                className="flex items-center gap-1.5 mt-1 text-[8px] uppercase tracking-widest font-semibold"
                style={{
                  color:
                    item.status === "error"
                      ? "#ff4444"
                      : item.status === "complete"
                        ? "#00ff88"
                        : "#ffffff80",
                }}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    item.status === "running" ? "animate-pulse" : ""
                  }`}
                  style={{
                    backgroundColor:
                      item.status === "error"
                        ? "#ff4444"
                        : item.status === "active" || item.status === "running"
                          ? "#00f0ff"
                          : item.status === "complete"
                            ? "#00ff88"
                            : "#888888",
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

export default NexusOrganismNode;

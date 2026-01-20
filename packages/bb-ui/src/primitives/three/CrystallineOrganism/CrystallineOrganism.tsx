/**
 * CrystallineOrganism
 *
 * Main component that composes shell + internal activity systems.
 */

import { useRef, useCallback, useState } from "react";
import { Html } from "@react-three/drei";
import { ThreeEvent, useFrame } from "@react-three/fiber";
import { motion } from "framer-motion";
import * as THREE from "three";

import type { CrystallineOrganismProps } from "./types";
import { ORGANISM_COLORS, ORGANISM_BASE_SIZE } from "./constants";
import { OrganismShell } from "./OrganismShell";
import { Heartbeat } from "./Heartbeat";
import { Metabolism } from "./Metabolism";
import { Stress } from "./Stress";

export function CrystallineOrganism({
  id,
  type,
  label,
  status,
  activity,
  children,
  sprawled = false,
  selected = false,
  hovered = false,
  onSelect,
  onSprawl,
  onCollapse,
  onContextMenu,
  onHover,
  position = [0, 0, 0],
  scale = 1,
}: CrystallineOrganismProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [isLocalHovered, setIsLocalHovered] = useState(false);

  const color = ORGANISM_COLORS[type];
  const baseSize = ORGANISM_BASE_SIZE[type] * scale;

  const effectiveHovered = hovered || isLocalHovered;

  // Handle click - select or sprawl depending on whether it has children
  const handleClick = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (children && children.length > 0 && !sprawled) {
        onSprawl?.(id);
      } else {
        onSelect?.(id);
      }
    },
    [id, children, sprawled, onSprawl, onSelect]
  );

  const handleDoubleClick = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (sprawled) {
        onCollapse?.(id);
      } else if (children && children.length > 0) {
        onSprawl?.(id);
      }
    },
    [id, sprawled, children, onSprawl, onCollapse]
  );

  const handleContextMenu = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      const pos = groupRef.current?.position ?? new THREE.Vector3();
      onContextMenu?.(id, pos);
    },
    [id, onContextMenu]
  );

  const handlePointerOver = useCallback(
    (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setIsLocalHovered(true);
      onHover?.(id);
      document.body.style.cursor = "pointer";
    },
    [id, onHover]
  );

  const handlePointerOut = useCallback(() => {
    setIsLocalHovered(false);
    onHover?.(null);
    document.body.style.cursor = "auto";
  }, [onHover]);

  // Animate position
  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;

    const targetPos = new THREE.Vector3(...position);
    group.position.lerp(targetPos, 1 - Math.exp(-delta * 8));
  });

  return (
    <group ref={groupRef} position={position}>
      {/* Interaction mesh - invisible but clickable */}
      <mesh
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
      >
        <sphereGeometry args={[baseSize * 1.5, 16, 16]} />
        <meshBasicMaterial visible={false} />
      </mesh>

      {/* Crystalline shell */}
      <OrganismShell
        type={type}
        status={status}
        color={color}
        size={baseSize}
        selected={selected}
        hovered={effectiveHovered}
      />

      {/* Internal activity systems */}
      <Heartbeat config={activity.heartbeat} shellRadius={baseSize} />
      <Metabolism config={activity.metabolism} shellRadius={baseSize} />
      <Stress config={activity.stress} shellRadius={baseSize} baseColor={color} />

      {/* Label */}
      {(label && (effectiveHovered || selected)) && (
        <Html
          distanceFactor={12}
          zIndexRange={[100, 0]}
          style={{ pointerEvents: "none" }}
        >
          <motion.div
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: -baseSize * 40 - 12 }}
            transition={{ duration: 0.15 }}
            className="flex flex-col items-center"
          >
            <div
              className="px-2 py-1 rounded-full border backdrop-blur-md bg-black/80 border-white/25 shadow-lg"
            >
              <div className="text-[10px] font-mono font-semibold whitespace-nowrap text-white">
                {label}
              </div>
            </div>

            {/* Type chip */}
            <div
              className="text-[7px] uppercase tracking-[0.18em] font-bold mt-1 px-1.5 py-px rounded border bg-black/40 backdrop-blur-sm"
              style={{
                color: color,
                borderColor: `${color}33`,
                boxShadow: `0 0 6px ${color}22`,
              }}
            >
              {type}
            </div>

            {/* Status indicator */}
            {status !== "healthy" && (
              <div
                className="text-[6px] uppercase tracking-wider mt-0.5 px-1 py-px rounded"
                style={{
                  color: status === "error" ? "#ff0055" :
                         status === "degraded" ? "#ffaa00" :
                         status === "offline" ? "#666" : "#00f0ff",
                  backgroundColor: "rgba(0,0,0,0.6)",
                }}
              >
                {status}
              </div>
            )}
          </motion.div>
        </Html>
      )}

      {/* Children count indicator when not sprawled */}
      {children && children.length > 0 && !sprawled && (
        <Html
          distanceFactor={16}
          zIndexRange={[50, 0]}
          style={{ pointerEvents: "none" }}
          position={[0, -baseSize * 1.2, 0]}
        >
          <div className="text-[8px] font-mono text-white/50 bg-black/40 px-1 rounded">
            +{children.length}
          </div>
        </Html>
      )}
    </group>
  );
}

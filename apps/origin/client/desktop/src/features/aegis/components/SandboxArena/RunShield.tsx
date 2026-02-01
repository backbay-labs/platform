/**
 * RunShield - Wrapper mapping ShellRunStatus to SecurityShield
 *
 * Maps sandbox run state to shield visual properties:
 * - Running, no violations → active (cyan)
 * - Running, has violations → warning (orange)
 * - Running, many violations (>5) → breach (red)
 * - Stopped/exited → offline (gray)
 */

import { useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { SecurityShield } from "@backbay/bb-ui";
import type { ShieldStatus } from "@backbay/bb-ui";
import type { ShellRunStatus } from "@/services/aegisService";
import type { Group } from "three";

export interface RunShieldProps {
  run: ShellRunStatus;
  position: [number, number, number];
  isSelected: boolean;
  isHovered: boolean;
  onSelect: () => void;
  onHover: (hovered: boolean) => void;
}

/**
 * Map run state to shield status
 */
function mapRunToStatus(run: ShellRunStatus): ShieldStatus {
  if (!run.running) {
    return "offline";
  }
  if (run.violationCount > 5) {
    return "breach";
  }
  if (run.violationCount > 0) {
    return "warning";
  }
  return "active";
}

/**
 * Calculate shield level (0-1) based on run health
 */
function calculateLevel(run: ShellRunStatus): number {
  if (!run.running) {
    return 0;
  }
  // Level decreases as violations increase
  return Math.max(0.1, 1 - run.violationCount / 10);
}

export function RunShield({
  run,
  position,
  isSelected,
  isHovered,
  onSelect,
  onHover,
}: RunShieldProps) {
  const groupRef = useRef<Group>(null);
  const [localHovered, setLocalHovered] = useState(false);

  const status = mapRunToStatus(run);
  const level = calculateLevel(run);

  // Subtle hover/selection animation
  useFrame((_, delta) => {
    if (!groupRef.current) return;

    const targetScale = isHovered || isSelected ? 1.05 : 1;
    const currentScale = groupRef.current.scale.x;
    const newScale = currentScale + (targetScale - currentScale) * delta * 5;
    groupRef.current.scale.setScalar(newScale);
  });

  const handlePointerOver = () => {
    setLocalHovered(true);
    onHover(true);
    document.body.style.cursor = "pointer";
  };

  const handlePointerOut = () => {
    setLocalHovered(false);
    onHover(false);
    document.body.style.cursor = "default";
  };

  // Extract command name for label
  const commandName = run.command.split("/").pop()?.split(" ")[0] || run.command;

  return (
    <group
      ref={groupRef}
      position={position}
      onClick={onSelect}
      onPointerOver={handlePointerOver}
      onPointerOut={handlePointerOut}
    >
      {/* Selection ring at base */}
      {isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.48, 0]}>
          <ringGeometry args={[1.4, 1.6, 32]} />
          <meshBasicMaterial
            color={status === "breach" ? "#ff4444" : status === "warning" ? "#ffaa00" : "#00f0ff"}
            transparent
            opacity={0.6}
          />
        </mesh>
      )}

      {/* Hover glow ring */}
      {localHovered && !isSelected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.47, 0]}>
          <ringGeometry args={[1.35, 1.45, 32]} />
          <meshBasicMaterial color="#00f0ff" transparent opacity={0.3} />
        </mesh>
      )}

      {/* The SecurityShield itself */}
      <SecurityShield
        level={level}
        status={status}
        threatsBlocked={run.violationCount}
        radius={1.5}
        showStats={false}
        animationSpeed={status === "breach" ? 2 : status === "warning" ? 1.5 : 1}
      />

      {/* Label below shield */}
      <Html
        position={[0, -1.2, 0]}
        center
        distanceFactor={10}
        style={{
          pointerEvents: "none",
          userSelect: "none",
        }}
      >
        <div
          style={{
            background: "rgba(0, 0, 0, 0.7)",
            padding: "4px 8px",
            borderRadius: "4px",
            fontSize: "11px",
            fontFamily: "var(--font-mono, monospace)",
            color: status === "offline" ? "#666" : "#fff",
            whiteSpace: "nowrap",
            border: `1px solid ${
              status === "breach"
                ? "rgba(255, 68, 68, 0.5)"
                : status === "warning"
                  ? "rgba(255, 170, 0, 0.5)"
                  : status === "active"
                    ? "rgba(0, 240, 255, 0.3)"
                    : "rgba(100, 100, 100, 0.3)"
            }`,
          }}
        >
          {commandName}
          {run.running && (
            <span
              style={{
                marginLeft: "6px",
                width: "6px",
                height: "6px",
                borderRadius: "50%",
                background:
                  status === "breach"
                    ? "#ff4444"
                    : status === "warning"
                      ? "#ffaa00"
                      : "#00ff88",
                display: "inline-block",
                animation: "pulse 2s infinite",
              }}
            />
          )}
        </div>
      </Html>
    </group>
  );
}

export default RunShield;

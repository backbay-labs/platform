/**
 * EmptyArena - Empty state when no sandbox runs exist
 *
 * Displays a single large offline shield in the center
 * with an HTML overlay prompting to start a new run.
 */

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import { SecurityShield } from "@backbay/bb-ui";
import type { Group } from "three";

export interface EmptyArenaProps {
  onNewRun: () => void;
}

export function EmptyArena({ onNewRun }: EmptyArenaProps) {
  const groupRef = useRef<Group>(null);

  // Subtle breathing animation
  useFrame((state) => {
    if (!groupRef.current) return;
    const breathe = Math.sin(state.clock.elapsedTime * 0.5) * 0.02 + 1;
    groupRef.current.scale.setScalar(breathe);
  });

  return (
    <group ref={groupRef} position={[0, 0, 0]}>
      {/* Large centered offline shield - use low level for dim visibility */}
      <SecurityShield
        level={0.15}
        status="offline"
        threatsBlocked={0}
        radius={2}
        showStats={false}
        animationSpeed={0.3}
      />

      {/* Overlay text */}
      <Html
        position={[0, 0, 0]}
        center
        distanceFactor={8}
        style={{
          pointerEvents: "auto",
          userSelect: "none",
        }}
      >
        <div
          style={{
            textAlign: "center",
            color: "#888",
            maxWidth: "220px",
          }}
        >
          <p
            style={{
              margin: "0 0 12px 0",
              fontSize: "13px",
              lineHeight: "1.5",
            }}
          >
            No active sandbox runs.
            <br />
            Start one to monitor AI agents.
          </p>
          <button
            onClick={onNewRun}
            style={{
              background: "linear-gradient(180deg, #46b5c0 0%, #3a8fd9 100%)",
              border: "none",
              color: "#000",
              padding: "8px 16px",
              borderRadius: "6px",
              fontSize: "12px",
              fontWeight: 500,
              cursor: "pointer",
              boxShadow: "0 2px 8px rgba(58, 143, 217, 0.3)",
              transition: "all 0.2s ease",
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = "translateY(-1px)";
              e.currentTarget.style.boxShadow = "0 4px 12px rgba(58, 143, 217, 0.4)";
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = "translateY(0)";
              e.currentTarget.style.boxShadow = "0 2px 8px rgba(58, 143, 217, 0.3)";
            }}
          >
            + New Sandbox Run
          </button>
        </div>
      </Html>
    </group>
  );
}

export default EmptyArena;

/**
 * SandboxArena - 3D visualization of sandbox runs as security shields
 *
 * Uses SecurityShield from bb-ui to render each active run as a
 * protective dome with status-based visual effects.
 */

import { Suspense } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, PerspectiveCamera } from "@react-three/drei";
import type { ShellRunStatus } from "@/services/aegisService";
import { RunShield } from "./RunShield";
import { EmptyArena } from "./EmptyArena";
import "./SandboxArena.css";

export interface SandboxArenaProps {
  runs: ShellRunStatus[];
  selectedRunId: string | null;
  hoveredRunId: string | null;
  onRunSelect: (runId: string | null) => void;
  onRunHover: (runId: string | null) => void;
  onNewRun: () => void;
}

export function SandboxArena({
  runs,
  selectedRunId,
  hoveredRunId,
  onRunSelect,
  onRunHover,
  onNewRun,
}: SandboxArenaProps) {
  // Calculate horizontal offset to center shields
  const totalWidth = runs.length * 4;
  const offset = (totalWidth - 4) / 2;

  return (
    <div className="sandbox-arena">
      <Canvas
        className="sandbox-arena__canvas"
        gl={{ antialias: true, alpha: true }}
        dpr={[1, 2]}
      >
        <PerspectiveCamera makeDefault position={[0, 2.5, 8]} fov={50} />
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          minPolarAngle={Math.PI / 4}
          maxPolarAngle={Math.PI / 2.2}
          minAzimuthAngle={-Math.PI / 6}
          maxAzimuthAngle={Math.PI / 6}
        />

        {/* Lighting */}
        <ambientLight intensity={0.3} />
        <directionalLight position={[5, 10, 5]} intensity={0.5} />
        <pointLight position={[0, 5, 0]} intensity={0.3} color="#00f0ff" />

        {/* Ground plane with subtle grid */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
          <planeGeometry args={[30, 30]} />
          <meshStandardMaterial
            color="#0a0a0a"
            transparent
            opacity={0.8}
            roughness={0.9}
          />
        </mesh>

        {/* Grid lines */}
        <gridHelper
          args={[30, 30, "#1a3a4a", "#0d1a20"]}
          position={[0, -0.49, 0]}
        />

        <Suspense fallback={null}>
          {runs.length === 0 ? (
            <EmptyArena onNewRun={onNewRun} />
          ) : (
            runs.map((run, index) => (
              <RunShield
                key={run.runId}
                run={run}
                position={[index * 4 - offset, 0, 0]}
                isSelected={selectedRunId === run.runId}
                isHovered={hoveredRunId === run.runId}
                onSelect={() => onRunSelect(run.runId)}
                onHover={(hovered) => onRunHover(hovered ? run.runId : null)}
              />
            ))
          )}
        </Suspense>
      </Canvas>
    </div>
  );
}

export default SandboxArena;

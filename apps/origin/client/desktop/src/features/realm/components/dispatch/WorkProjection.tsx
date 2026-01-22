/**
 * WorkProjection - 3D holographic panel showing streaming work output
 *
 * A sci-fi holographic display that floats beside provider monuments,
 * showing real-time streaming output from dispatch operations.
 * Uses @react-three/drei Html component for text rendering in 3D space.
 */

import { useRef, useState, useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Billboard } from "@react-three/drei";
import * as THREE from "three";
import type { ActiveDispatch, Vec3, MonumentType } from "../../types";
import { ProjectionContent } from "./ProjectionContent";
import { useProjectionStream } from "./useProjectionStream";
import "./work-projection.css";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface WorkProjectionProps {
  /** Active dispatch data */
  dispatch: ActiveDispatch;
  /** Monument position (projection floats beside it) */
  monumentPosition: Vec3;
  /** Whether the projection is visible */
  visible: boolean;
  /** Called when user closes the projection */
  onClose?: () => void;
  /** Called when user wants to expand to full view */
  onExpand?: () => void;
  /** Whether projection is minimized to status indicator only */
  minimized?: boolean;
  /** Called when minimized state changes */
  onMinimizedChange?: (minimized: boolean) => void;
}

// -----------------------------------------------------------------------------
// Monument color mapping
// -----------------------------------------------------------------------------

const MONUMENT_COLORS: Record<MonumentType, { primary: string; glow: string; accent: string }> = {
  claude: { primary: "#c9a227", glow: "#ffd54f", accent: "#ff9800" },
  codex: { primary: "#4ade80", glow: "#22c55e", accent: "#86efac" },
  opencode: { primary: "#4a9eff", glow: "#60a5fa", accent: "#93c5fd" },
  crush: { primary: "#a78bfa", glow: "#c084fc", accent: "#f472b6" },
};

const STATUS_COLORS: Record<string, string> = {
  running: "#4a9eff",
  completed: "#4ade80",
  failed: "#ef4444",
};

// -----------------------------------------------------------------------------
// Holographic Frame Component
// -----------------------------------------------------------------------------

interface HolographicFrameProps {
  width: number;
  height: number;
  color: string;
  glowColor: string;
  opacity: number;
  pulseIntensity?: number;
}

function HolographicFrame({
  width,
  height,
  color,
  glowColor,
  opacity,
  pulseIntensity = 0,
}: HolographicFrameProps) {
  const frameRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.MeshBasicMaterial>(null);
  const edgeMaterialRef = useRef<THREE.LineBasicMaterial>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const pulse = 1 + Math.sin(t * 3) * 0.1 * pulseIntensity;

    if (materialRef.current) {
      materialRef.current.opacity = opacity * pulse * 0.15;
    }
    if (edgeMaterialRef.current) {
      edgeMaterialRef.current.opacity = opacity * pulse * 0.8;
    }
  });

  // Create edge geometry for frame outline
  const edgeGeometry = useMemo(() => {
    const hw = width / 2;
    const hh = height / 2;
    const corners = [
      new THREE.Vector3(-hw, -hh, 0),
      new THREE.Vector3(hw, -hh, 0),
      new THREE.Vector3(hw, hh, 0),
      new THREE.Vector3(-hw, hh, 0),
      new THREE.Vector3(-hw, -hh, 0),
    ];
    const geometry = new THREE.BufferGeometry().setFromPoints(corners);
    return geometry;
  }, [width, height]);

  // Create corner accent geometry
  const cornerGeometry = useMemo(() => {
    const hw = width / 2;
    const hh = height / 2;
    const cornerSize = 0.15;
    const corners: THREE.Vector3[][] = [
      // Top-left
      [
        new THREE.Vector3(-hw, hh - cornerSize, 0),
        new THREE.Vector3(-hw, hh, 0),
        new THREE.Vector3(-hw + cornerSize, hh, 0),
      ],
      // Top-right
      [
        new THREE.Vector3(hw - cornerSize, hh, 0),
        new THREE.Vector3(hw, hh, 0),
        new THREE.Vector3(hw, hh - cornerSize, 0),
      ],
      // Bottom-right
      [
        new THREE.Vector3(hw, -hh + cornerSize, 0),
        new THREE.Vector3(hw, -hh, 0),
        new THREE.Vector3(hw - cornerSize, -hh, 0),
      ],
      // Bottom-left
      [
        new THREE.Vector3(-hw + cornerSize, -hh, 0),
        new THREE.Vector3(-hw, -hh, 0),
        new THREE.Vector3(-hw, -hh + cornerSize, 0),
      ],
    ];
    return corners.map((pts) => new THREE.BufferGeometry().setFromPoints(pts));
  }, [width, height]);

  return (
    <group ref={frameRef}>
      {/* Background plane - translucent */}
      <mesh>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          ref={materialRef}
          color={color}
          transparent
          opacity={opacity * 0.15}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Outer frame line */}
      <line geometry={edgeGeometry}>
        <lineBasicMaterial
          ref={edgeMaterialRef}
          color={glowColor}
          transparent
          opacity={opacity * 0.8}
          linewidth={1}
        />
      </line>

      {/* Corner accents */}
      {cornerGeometry.map((geo, i) => (
        <line key={i} geometry={geo}>
          <lineBasicMaterial
            color={glowColor}
            transparent
            opacity={opacity}
            linewidth={2}
          />
        </line>
      ))}

      {/* Glow effect */}
      <mesh position={[0, 0, -0.01]}>
        <planeGeometry args={[width + 0.1, height + 0.1]} />
        <meshBasicMaterial
          color={glowColor}
          transparent
          opacity={opacity * 0.08}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

// -----------------------------------------------------------------------------
// Minimized Status Indicator
// -----------------------------------------------------------------------------

interface MinimizedIndicatorProps {
  status: string;
  color: string;
  onClick: () => void;
}

function MinimizedIndicator({ status, color, onClick }: MinimizedIndicatorProps) {
  const meshRef = useRef<THREE.Mesh>(null);
  const glowRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (meshRef.current) {
      meshRef.current.rotation.y = t * 0.5;
      const scale = 1 + Math.sin(t * 4) * 0.1;
      meshRef.current.scale.setScalar(scale);
    }
    if (glowRef.current) {
      const glowScale = 1.2 + Math.sin(t * 3) * 0.15;
      glowRef.current.scale.setScalar(glowScale);
    }
  });

  return (
    <group onClick={onClick}>
      {/* Main indicator */}
      <mesh ref={meshRef}>
        <octahedronGeometry args={[0.15, 0]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.8}
          roughness={0.2}
          metalness={0.8}
        />
      </mesh>

      {/* Glow sphere */}
      <mesh ref={glowRef}>
        <sphereGeometry args={[0.2, 16, 16]} />
        <meshBasicMaterial
          color={color}
          transparent
          opacity={0.2}
        />
      </mesh>

      {/* Point light */}
      <pointLight color={color} intensity={0.5} distance={2} />
    </group>
  );
}

// -----------------------------------------------------------------------------
// Scan Line Effect
// -----------------------------------------------------------------------------

function ScanLineEffect({ height, color }: { height: number; color: string }) {
  const lineRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (lineRef.current) {
      // Scan from top to bottom, repeat
      const cycle = (t * 0.5) % 1;
      lineRef.current.position.y = (height / 2) - cycle * height;
      lineRef.current.material.opacity = 0.3 * (1 - Math.abs(cycle - 0.5) * 2);
    }
  });

  return (
    <mesh ref={lineRef} position={[0, 0, 0.02]}>
      <planeGeometry args={[2.1, 0.02]} />
      <meshBasicMaterial
        color={color}
        transparent
        opacity={0.3}
      />
    </mesh>
  );
}

// -----------------------------------------------------------------------------
// Main WorkProjection Component
// -----------------------------------------------------------------------------

export function WorkProjection({
  dispatch,
  monumentPosition,
  visible,
  onClose,
  onExpand,
  minimized = false,
  onMinimizedChange,
}: WorkProjectionProps) {
  const groupRef = useRef<THREE.Group>(null);
  const [localMinimized, setLocalMinimized] = useState(minimized);
  const [fadeIn, setFadeIn] = useState(0);

  // Get monument colors
  const monumentType = dispatch.monumentType as MonumentType;
  const colors = MONUMENT_COLORS[monumentType] || MONUMENT_COLORS.claude;
  const statusColor = STATUS_COLORS[dispatch.status] || STATUS_COLORS.running;

  // Stream simulation
  const { output, status, elapsedTime, isStreaming } = useProjectionStream({
    task: dispatch.task,
    active: visible && !localMinimized,
  });

  // Offset from monument - float to the right and up
  const offset: [number, number, number] = [2.5, 2, 0];
  const position: [number, number, number] = [
    monumentPosition.x + offset[0],
    monumentPosition.y + offset[1],
    monumentPosition.z + offset[2],
  ];

  // Panel dimensions
  const panelWidth = 2.2;
  const panelHeight = 1.6;

  // Fade in animation
  useEffect(() => {
    if (visible) {
      setFadeIn(0);
      const animation = { value: 0 };
      const startTime = Date.now();
      const duration = 300;

      const animate = () => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
        setFadeIn(eased);
        if (progress < 1) {
          requestAnimationFrame(animate);
        }
      };
      requestAnimationFrame(animate);
    } else {
      setFadeIn(0);
    }
  }, [visible]);

  // Sync local minimized state
  useEffect(() => {
    setLocalMinimized(minimized);
  }, [minimized]);

  const handleMinimizeToggle = () => {
    const newMinimized = !localMinimized;
    setLocalMinimized(newMinimized);
    onMinimizedChange?.(newMinimized);
  };

  if (!visible) return null;

  // Render minimized state
  if (localMinimized) {
    return (
      <group position={position}>
        <MinimizedIndicator
          status={dispatch.status}
          color={statusColor}
          onClick={handleMinimizeToggle}
        />
      </group>
    );
  }

  return (
    <group ref={groupRef} position={position}>
      <Billboard follow={true} lockX={false} lockY={false} lockZ={false}>
        {/* Holographic frame in 3D */}
        <HolographicFrame
          width={panelWidth}
          height={panelHeight}
          color={colors.primary}
          glowColor={colors.glow}
          opacity={fadeIn}
          pulseIntensity={status === "running" ? 1 : 0.3}
        />

        {/* Scan line effect when running */}
        {status === "running" && (
          <ScanLineEffect height={panelHeight} color={colors.glow} />
        )}

        {/* HTML content overlay */}
        <Html
          transform
          scale={0.4}
          position={[0, 0, 0.05]}
          className="work-projection-html"
          style={{
            opacity: fadeIn,
            pointerEvents: fadeIn > 0.5 ? "auto" : "none",
          }}
        >
          <div
            className={`work-projection work-projection--${monumentType}`}
            style={{
              "--projection-primary": colors.primary,
              "--projection-glow": colors.glow,
              "--projection-accent": colors.accent,
              "--projection-status": statusColor,
            } as React.CSSProperties}
          >
            <ProjectionContent
              output={output || dispatch.output || ""}
              status={status || dispatch.status}
              elapsedTime={elapsedTime || (Date.now() - dispatch.startedAt)}
              taskName={dispatch.task}
              isStreaming={isStreaming}
              maxLines={40}
            />

            {/* Control buttons */}
            <div className="work-projection__controls">
              <button
                className="work-projection__btn work-projection__btn--minimize"
                onClick={handleMinimizeToggle}
                title="Minimize"
              >
                <span>_</span>
              </button>
              {onExpand && (
                <button
                  className="work-projection__btn work-projection__btn--expand"
                  onClick={onExpand}
                  title="Expand"
                >
                  <span>&#x26F6;</span>
                </button>
              )}
              {onClose && (
                <button
                  className="work-projection__btn work-projection__btn--close"
                  onClick={onClose}
                  title="Close"
                >
                  <span>&times;</span>
                </button>
              )}
            </div>
          </div>
        </Html>

        {/* Ambient point light */}
        <pointLight
          position={[0, 0, 0.5]}
          color={colors.glow}
          intensity={0.3 * fadeIn}
          distance={3}
        />
      </Billboard>

      {/* Connection line to monument */}
      <ConnectionLine
        from={[0, -panelHeight / 2 - 0.1, 0]}
        to={[-offset[0], -offset[1], -offset[2]]}
        color={colors.glow}
        opacity={fadeIn * 0.4}
      />
    </group>
  );
}

// -----------------------------------------------------------------------------
// Connection Line Component
// -----------------------------------------------------------------------------

interface ConnectionLineProps {
  from: [number, number, number];
  to: [number, number, number];
  color: string;
  opacity: number;
}

function ConnectionLine({ from, to, color, opacity }: ConnectionLineProps) {
  const lineRef = useRef<THREE.Line>(null);
  const dashRef = useRef(0);

  const geometry = useMemo(() => {
    // Create a curved path
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const mid = new THREE.Vector3(
      (from[0] + to[0]) / 2,
      (from[1] + to[1]) / 2 + 0.3,
      (from[2] + to[2]) / 2
    );

    const curve = new THREE.QuadraticBezierCurve3(start, mid, end);
    const points = curve.getPoints(20);
    return new THREE.BufferGeometry().setFromPoints(points);
  }, [from, to]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    dashRef.current = t * 2;
    if (lineRef.current && lineRef.current.material) {
      (lineRef.current.material as THREE.LineDashedMaterial).dashOffset = -dashRef.current;
    }
  });

  return (
    <line ref={lineRef} geometry={geometry}>
      <lineDashedMaterial
        color={color}
        transparent
        opacity={opacity}
        dashSize={0.1}
        gapSize={0.05}
      />
    </line>
  );
}

export default WorkProjection;

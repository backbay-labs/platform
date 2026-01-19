"use client";

/**
 * ReceiptOrbit - Receipts orbiting around a parent entity
 *
 * Receipts are displayed as rings that orbit around their parent job,
 * with color and animation based on verification status.
 */

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { Receipt } from "@backbay/contract";
import { RECEIPT_VISUALS } from "./types";
import type { ReceiptOrbitProps } from "./types";

// -----------------------------------------------------------------------------
// Single Receipt Badge
// -----------------------------------------------------------------------------

interface ReceiptBadgeProps {
  receipt: Receipt;
  orbitAngle: number;
  orbitRadius: number;
  orbitSpeed: number;
  isSelected: boolean;
  isHovered: boolean;
  onClick: () => void;
  onHover: (hovered: boolean) => void;
}

function ReceiptBadge({
  receipt,
  orbitAngle,
  orbitRadius,
  orbitSpeed,
  isSelected,
  isHovered,
  onClick,
  onHover,
}: ReceiptBadgeProps) {
  const groupRef = React.useRef<THREE.Group>(null);
  const meshRef = React.useRef<THREE.Mesh>(null);
  const visual = RECEIPT_VISUALS[receipt.status];
  const baseSize = visual.size || 0.15;

  // Track current angle for orbit animation
  const angleRef = React.useRef(orbitAngle);

  useFrame((state, delta) => {
    if (!groupRef.current || !meshRef.current) return;

    // Orbit animation
    angleRef.current += delta * orbitSpeed;
    const x = Math.cos(angleRef.current) * orbitRadius;
    const z = Math.sin(angleRef.current) * orbitRadius;
    groupRef.current.position.set(x, 0, z);

    // Face outward from center
    groupRef.current.lookAt(0, 0, 0);
    groupRef.current.rotateY(Math.PI);

    // Pulse for failed receipts
    if (visual.pulse) {
      const pulse = Math.sin(state.clock.elapsedTime * 4) * 0.15 + 1;
      meshRef.current.scale.setScalar(baseSize * pulse);
    }
  });

  const color = new THREE.Color(visual.color);

  return (
    <group ref={groupRef}>
      {/* Ring shape for receipt */}
      <mesh
        ref={meshRef}
        scale={[baseSize, baseSize, baseSize]}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          onHover(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          onHover(false);
          document.body.style.cursor = "auto";
        }}
      >
        <torusGeometry args={[1, 0.3, 16, 32]} />
        <meshStandardMaterial
          color={color}
          transparent
          opacity={visual.opacity}
          emissive={color}
          emissiveIntensity={isSelected ? 0.5 : isHovered ? 0.4 : visual.emissiveIntensity || 0.1}
          metalness={0.4}
          roughness={0.6}
        />
      </mesh>

      {/* Inner fill for passed receipts */}
      {receipt.status === "passed" && (
        <mesh scale={[baseSize * 0.6, baseSize * 0.6, baseSize * 0.1]}>
          <circleGeometry args={[1, 32]} />
          <meshBasicMaterial color={color} transparent opacity={0.3} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* X mark for failed receipts */}
      {receipt.status === "failed" && (
        <group scale={[baseSize, baseSize, baseSize]}>
          <mesh rotation={[0, 0, Math.PI / 4]}>
            <boxGeometry args={[1.2, 0.15, 0.1]} />
            <meshBasicMaterial color={color} />
          </mesh>
          <mesh rotation={[0, 0, -Math.PI / 4]}>
            <boxGeometry args={[1.2, 0.15, 0.1]} />
            <meshBasicMaterial color={color} />
          </mesh>
        </group>
      )}

      {/* Selection indicator */}
      {isSelected && (
        <mesh rotation={[Math.PI / 2, 0, 0]} scale={[baseSize * 1.5, baseSize * 1.5, 1]}>
          <ringGeometry args={[1.3, 1.5, 32]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.4} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Hover label */}
      {isHovered && (
        <Html
          position={[0, baseSize + 0.3, 0]}
          center
          style={{ pointerEvents: "none" }}
        >
          <div className="bg-black/80 text-white text-xs px-2 py-1 rounded font-mono whitespace-nowrap">
            <div style={{ color: visual.color }}>RECEIPT</div>
            <div className="text-white/60">{receipt.id.slice(0, 8)}</div>
            <div className={`text-xs ${
              receipt.status === "passed" ? "text-emerald-400" :
              receipt.status === "failed" ? "text-rose-400" : "text-cyan-400/60"
            }`}>
              {receipt.status}
            </div>
            <div className="text-white/40">
              {receipt.gates.filter((g) => g.result === "pass").length}/{receipt.gates.length} gates
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Orbit Path Visualization
// -----------------------------------------------------------------------------

interface OrbitPathProps {
  radius: number;
  color: string;
  opacity: number;
}

function OrbitPath({ radius, color, opacity }: OrbitPathProps) {
  const points = React.useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const segments = 64;
    for (let i = 0; i <= segments; i++) {
      const angle = (i / segments) * Math.PI * 2;
      pts.push(new THREE.Vector3(
        Math.cos(angle) * radius,
        0,
        Math.sin(angle) * radius
      ));
    }
    return pts;
  }, [radius]);

  const lineGeometry = React.useMemo(() => {
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    return geometry;
  }, [points]);

  return (
    <line>
      <primitive object={lineGeometry} attach="geometry" />
      <lineBasicMaterial color={color} transparent opacity={opacity} />
    </line>
  );
}

// -----------------------------------------------------------------------------
// Receipt Orbit Container
// -----------------------------------------------------------------------------

export function ReceiptOrbit({
  receipts,
  parentPosition,
  orbitRadius = 0.8,
  selectedIds = [],
  hoveredId = null,
  onReceiptClick,
  onReceiptHover,
}: ReceiptOrbitProps) {
  // Calculate orbit speed - slower for more receipts
  const orbitSpeed = 0.3 / Math.max(receipts.length, 1);

  // Calculate starting angles for each receipt
  const receiptAngles = React.useMemo(() => {
    return receipts.map((_, index) => (index / receipts.length) * Math.PI * 2);
  }, [receipts.length]);

  // Determine orbit path color based on dominant status
  const orbitColor = React.useMemo(() => {
    const passed = receipts.filter((r) => r.status === "passed").length;
    const failed = receipts.filter((r) => r.status === "failed").length;
    if (failed > 0) return RECEIPT_VISUALS.failed.color;
    if (passed === receipts.length && receipts.length > 0) return RECEIPT_VISUALS.passed.color;
    return RECEIPT_VISUALS.pending.color;
  }, [receipts]);

  if (receipts.length === 0) return null;

  return (
    <group position={parentPosition}>
      {/* Orbit path */}
      <OrbitPath radius={orbitRadius} color={orbitColor} opacity={0.2} />

      {/* Receipt badges */}
      {receipts.map((receipt, index) => (
        <ReceiptBadge
          key={receipt.id}
          receipt={receipt}
          orbitAngle={receiptAngles[index]}
          orbitRadius={orbitRadius}
          orbitSpeed={orbitSpeed}
          isSelected={selectedIds.includes(receipt.id)}
          isHovered={hoveredId === receipt.id}
          onClick={() => onReceiptClick?.(receipt)}
          onHover={(hovered) => onReceiptHover?.(hovered ? receipt : null)}
        />
      ))}
    </group>
  );
}

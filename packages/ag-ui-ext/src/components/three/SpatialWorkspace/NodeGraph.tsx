"use client";

/**
 * NodeGraph - 3D visualization of network nodes
 *
 * Operator, fab, verifier, and relay nodes displayed as geometric shapes
 * with trust tier materials and status indicators.
 */

import * as React from "react";
import { useFrame } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";
import type { Node, NodeType } from "@backbay/contract";
import { NODE_VISUALS, NODE_STATUS_MODIFIERS, TRUST_RING_CONFIG } from "./types";
import type { NodeGraphProps } from "./types";

// -----------------------------------------------------------------------------
// Node Shape Components
// -----------------------------------------------------------------------------

interface NodeShapeProps {
  type: NodeType;
  size: number;
}

function NodeShape({ type, size }: NodeShapeProps) {
  const visual = NODE_VISUALS[type];

  switch (visual.shape) {
    case "octahedron":
      return <octahedronGeometry args={[size, 0]} />;
    case "box":
      return <boxGeometry args={[size * 1.4, size * 1.4, size * 1.4]} />;
    case "icosahedron":
      return <icosahedronGeometry args={[size, 0]} />;
    case "torus":
      return <torusGeometry args={[size, size * 0.3, 16, 32]} />;
    default:
      return <sphereGeometry args={[size, 32, 32]} />;
  }
}

// -----------------------------------------------------------------------------
// Single Network Node
// -----------------------------------------------------------------------------

interface NetworkNodeProps {
  node: Node;
  position: THREE.Vector3;
  isSelected: boolean;
  isHovered: boolean;
  onClick: () => void;
  onHover: (hovered: boolean) => void;
}

function NetworkNode({ node, position, isSelected, isHovered, onClick, onHover }: NetworkNodeProps) {
  const meshRef = React.useRef<THREE.Mesh>(null);
  const visual = NODE_VISUALS[node.type];
  const statusMod = NODE_STATUS_MODIFIERS[node.status];
  const tierConfig = TRUST_RING_CONFIG[node.trust_tier];

  const baseSize = visual.size || 0.3;

  // Rotation animation
  useFrame((state) => {
    if (!meshRef.current) return;

    // Rotate the shape
    meshRef.current.rotation.y = state.clock.elapsedTime * 0.5;
    if (node.type === "operator") {
      meshRef.current.rotation.x = state.clock.elapsedTime * 0.3;
    }

    // Flicker for degraded status
    if (statusMod.pulse) {
      const flicker = Math.sin(state.clock.elapsedTime * 8) * 0.15 + 0.85;
      meshRef.current.scale.setScalar(baseSize * flicker);
    }
  });

  const color = new THREE.Color(visual.color);
  const tierColor = new THREE.Color(tierConfig.color);

  return (
    <group position={position}>
      {/* Main node shape */}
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
        <NodeShape type={node.type} size={1} />
        <meshStandardMaterial
          color={color}
          transparent
          opacity={visual.opacity * statusMod.opacity}
          emissive={color}
          emissiveIntensity={isSelected ? 0.4 : isHovered ? 0.3 : 0.1}
          metalness={tierConfig.metalness}
          roughness={tierConfig.roughness}
        />
      </mesh>

      {/* Trust tier indicator ring */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -baseSize * 0.5, 0]}>
        <ringGeometry args={[baseSize * 0.8, baseSize * 1.0, 32]} />
        <meshStandardMaterial
          color={tierColor}
          metalness={tierConfig.metalness}
          roughness={tierConfig.roughness}
          transparent
          opacity={0.6}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Selection indicator */}
      {isSelected && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[baseSize * 1.3, baseSize * 1.4, 32]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.5} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Status indicator (offline/degraded) */}
      {node.status !== "online" && (
        <mesh position={[baseSize * 0.6, baseSize * 0.6, 0]}>
          <sphereGeometry args={[0.08, 16, 16]} />
          <meshBasicMaterial
            color={node.status === "offline" ? "#666666" : "#ffaa00"}
          />
        </mesh>
      )}

      {/* Hover label */}
      {isHovered && (
        <Html
          position={[0, baseSize + 0.4, 0]}
          center
          style={{ pointerEvents: "none" }}
        >
          <div className="bg-black/80 text-white text-xs px-2 py-1 rounded font-mono whitespace-nowrap">
            <div style={{ color: visual.color }}>{node.type.toUpperCase()}</div>
            <div className="text-white/60">{node.id.slice(0, 8)}</div>
            <div className="flex items-center gap-2">
              <span className={`text-xs ${
                node.status === "online" ? "text-emerald-400" :
                node.status === "degraded" ? "text-amber-400" : "text-white/40"
              }`}>
                {node.status}
              </span>
              <span style={{ color: tierConfig.color }} className="text-xs">
                {node.trust_tier}
              </span>
            </div>
            <div className="text-white/40">{node.uptime_percent.toFixed(1)}% uptime</div>
          </div>
        </Html>
      )}
    </group>
  );
}

// -----------------------------------------------------------------------------
// Node Graph Container
// -----------------------------------------------------------------------------

export function NodeGraph({
  nodes,
  selectedIds = [],
  hoveredId = null,
  onNodeClick,
  onNodeHover,
  showConnections = true,
  position = [0, 0, 0],
}: NodeGraphProps) {
  // Calculate node positions based on type clusters
  const nodePositions = React.useMemo(() => {
    const positions = new Map<string, THREE.Vector3>();

    // Group by type
    const byType: Record<NodeType, Node[]> = {
      operator: [],
      fab: [],
      verifier: [],
      relay: [],
    };

    nodes.forEach((node) => {
      if (byType[node.type]) {
        byType[node.type].push(node);
      }
    });

    // Position each type cluster
    const typeConfig: Record<NodeType, { angle: number; distance: number }> = {
      operator: { angle: 0, distance: 2 },
      fab: { angle: Math.PI / 2, distance: 2 },
      verifier: { angle: Math.PI, distance: 2 },
      relay: { angle: -Math.PI / 2, distance: 2 },
    };

    (Object.entries(byType) as [NodeType, Node[]][]).forEach(([type, typeNodes]) => {
      const config = typeConfig[type];
      const baseX = Math.cos(config.angle) * config.distance;
      const baseZ = Math.sin(config.angle) * config.distance;

      typeNodes.forEach((node, index) => {
        // Spread nodes within cluster
        const clusterAngle = (index / Math.max(typeNodes.length, 1)) * Math.PI * 2;
        const clusterRadius = typeNodes.length > 1 ? 0.8 : 0;
        const x = baseX + Math.cos(clusterAngle) * clusterRadius;
        const z = baseZ + Math.sin(clusterAngle) * clusterRadius;
        const y = (Math.random() - 0.5) * 0.5;

        positions.set(node.id, new THREE.Vector3(x, y, z));
      });
    });

    return positions;
  }, [nodes]);

  // Generate connection lines between nodes that share capabilities
  const connections = React.useMemo(() => {
    if (!showConnections) return [];

    const lines: Array<{ from: string; to: string; color: string }> = [];

    // Create connections between operators and their associated nodes
    nodes.forEach((node) => {
      if (node.type === "operator") {
        // Connect to verifiers and fab nodes
        nodes.forEach((other) => {
          if (other.id !== node.id && (other.type === "verifier" || other.type === "fab")) {
            // Check if they share capabilities
            const sharedCaps = node.capabilities.filter((cap) =>
              other.capabilities.includes(cap)
            );
            if (sharedCaps.length > 0) {
              lines.push({
                from: node.id,
                to: other.id,
                color: NODE_VISUALS[other.type].color,
              });
            }
          }
        });
      }
    });

    return lines;
  }, [nodes, showConnections]);

  return (
    <group position={position}>
      {/* Connection lines */}
      {connections.map((conn, index) => {
        const fromPos = nodePositions.get(conn.from);
        const toPos = nodePositions.get(conn.to);
        if (!fromPos || !toPos) return null;

        const points = [fromPos, toPos];
        const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);

        return (
          <line key={`conn-${index}`}>
            <primitive object={lineGeometry} attach="geometry" />
            <lineBasicMaterial color={conn.color} transparent opacity={0.15} />
          </line>
        );
      })}

      {/* Network nodes */}
      {nodes.map((node) => {
        const pos = nodePositions.get(node.id);
        if (!pos) return null;

        return (
          <NetworkNode
            key={node.id}
            node={node}
            position={pos}
            isSelected={selectedIds.includes(node.id)}
            isHovered={hoveredId === node.id}
            onClick={() => onNodeClick?.(node)}
            onHover={(hovered) => onNodeHover?.(hovered ? node : null)}
          />
        );
      })}
    </group>
  );
}

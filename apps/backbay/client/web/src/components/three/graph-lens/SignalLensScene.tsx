'use client';

/**
 * Signal Lens Scene
 *
 * Three.js scene for SignalLens with signal-driven node/edge rendering.
 */

import { OrbitControls, Stars } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';

import type { GraphNodeId, GraphSnapshot, LayoutMode } from '@/components/three/graph/types';
import type { SignalMap, NodeStatus, DisclosureLayer } from '@/types/primitives';
import { layoutFibonacci, layoutForce, layoutRing, layoutCustom } from '@/components/three/graph/utils';

import { SignalNode } from './SignalNode';
import { SignalEdge } from './SignalEdge';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface SignalLensSceneProps {
  graph: GraphSnapshot;
  nodeSignals?: Record<string, Partial<SignalMap>>;
  nodeStatuses?: Record<string, NodeStatus>;
  selectedNodeId?: string | null;
  hoveredNodeId?: string | null;
  disclosureLayer: DisclosureLayer;
  layout?: LayoutMode;
  onNodeClick?: (id: GraphNodeId) => void;
  onNodeHover?: (id: GraphNodeId | null) => void;
  onNodeDoubleClick?: (id: GraphNodeId) => void;
  onBackgroundClick?: () => void;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export const SignalLensScene: React.FC<SignalLensSceneProps> = ({
  graph,
  nodeSignals = {},
  nodeStatuses = {},
  selectedNodeId,
  hoveredNodeId,
  disclosureLayer,
  layout = 'fibonacci',
  onNodeClick,
  onNodeHover,
  onNodeDoubleClick,
  onBackgroundClick,
}) => {
  const { camera } = useThree();
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const groupRef = useRef<THREE.Group>(null);

  const [positions, setPositions] = useState<Map<string, THREE.Vector3>>(new Map());

  // Compute layout
  useEffect(() => {
    let newPositions: Map<string, THREE.Vector3>;

    switch (layout) {
      case 'force':
        newPositions = layoutForce(graph.nodes, graph.edges, {});
        break;
      case 'ring':
        newPositions = layoutRing(graph.nodes, {});
        break;
      case 'custom':
        newPositions = layoutCustom(graph.nodes);
        break;
      case 'fibonacci':
      default:
        newPositions = layoutFibonacci(graph.nodes, {});
        break;
    }

    setPositions(newPositions);
  }, [graph, layout]);

  // Focus camera on selected node
  useEffect(() => {
    if (selectedNodeId && controlsRef.current) {
      const pos = positions.get(selectedNodeId);
      if (pos) {
        // Smooth transition to focus on selected node
        const target = controlsRef.current.target;
        const startTarget = target.clone();
        const startTime = Date.now();
        const duration = 400;

        const animate = () => {
          const elapsed = Date.now() - startTime;
          const t = Math.min(elapsed / duration, 1);
          const eased = 1 - Math.pow(1 - t, 3); // easeOutCubic

          target.lerpVectors(startTarget, pos, eased);

          if (t < 1) {
            requestAnimationFrame(animate);
          }
        };

        animate();
      }
    }
  }, [selectedNodeId, positions]);

  // Subtle rotation when idle
  useFrame((_state, delta) => {
    if (groupRef.current && !selectedNodeId && disclosureLayer === 'L0') {
      groupRef.current.rotation.y += delta * 0.015;
    }
  });

  // Compute which nodes to highlight at L0 (top urgent/drifted)
  const glanceHighlightIds = useMemo(() => {
    if (disclosureLayer !== 'L0') return new Set<string>();

    const scored = graph.nodes
      .map((n) => {
        const signals = nodeSignals[n.id];
        const urgency = signals?.urgency ?? 0;
        const drift = signals?.drift ?? 0;
        const score = urgency * 0.6 + drift * 0.4;
        return { id: n.id, score };
      })
      .filter((x) => x.score > 0.2)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    return new Set(scored.map((x) => x.id));
  }, [graph.nodes, nodeSignals, disclosureLayer]);

  // Compute local subgraph for L2 focus
  const focusSubgraphIds = useMemo(() => {
    if (disclosureLayer !== 'L2' && disclosureLayer !== 'L3') return new Set<string>();
    if (!selectedNodeId) return new Set<string>();

    const result = new Set<string>([selectedNodeId]);

    // 1 hop
    graph.edges.forEach((e) => {
      if (e.source === selectedNodeId) result.add(e.target);
      if (e.target === selectedNodeId) result.add(e.source);
    });

    // 2 hops (optional, for larger graphs)
    const hop1 = new Set(result);
    graph.edges.forEach((e) => {
      if (hop1.has(e.source) && !result.has(e.target)) result.add(e.target);
      if (hop1.has(e.target) && !result.has(e.source)) result.add(e.source);
    });

    return result;
  }, [graph.edges, selectedNodeId, disclosureLayer]);

  // Determine node disclosure level
  const getNodeDisclosure = (nodeId: string): DisclosureLayer => {
    if (selectedNodeId === nodeId) return disclosureLayer;
    if (hoveredNodeId === nodeId) return disclosureLayer === 'L0' ? 'L0' : 'L1';
    return 'L0';
  };

  // Determine if node should be dimmed
  const isNodeDimmed = (nodeId: string): boolean => {
    if (disclosureLayer === 'L0') {
      // At L0, dim nodes that aren't in glance highlight
      return glanceHighlightIds.size > 0 && !glanceHighlightIds.has(nodeId);
    }

    if (disclosureLayer === 'L2' || disclosureLayer === 'L3') {
      // At L2/L3, dim nodes outside focus subgraph
      return focusSubgraphIds.size > 0 && !focusSubgraphIds.has(nodeId);
    }

    return false;
  };

  // Determine if edge should be dimmed
  const isEdgeDimmed = (sourceId: string, targetId: string): boolean => {
    if (disclosureLayer === 'L2' || disclosureLayer === 'L3') {
      return !focusSubgraphIds.has(sourceId) || !focusSubgraphIds.has(targetId);
    }
    return false;
  };

  return (
    <>
      {/* Environment */}
      <color attach="background" args={['#070609']} />
      <fog attach="fog" args={['#070609', 8, 25]} />
      <Stars radius={90} depth={40} count={1800} factor={3} saturation={0} fade speed={0.3} />

      {/* Lighting */}
      <ambientLight intensity={0.2} />
      <pointLight position={[10, 10, 10]} intensity={0.5} color="#6b8cbe" />
      <pointLight position={[-10, -5, -10]} intensity={0.3} color="#dc143c" />
      <hemisphereLight args={['#070609', '#000000', 0.5]} />

      {/* Controls */}
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.05}
        rotateSpeed={0.5}
        minDistance={3}
        maxDistance={16}
      />

      {/* Background click target */}
      <mesh visible={false} scale={[100, 100, 100]} onClick={() => onBackgroundClick?.()}>
        <sphereGeometry args={[1, 16, 16]} />
        <meshBasicMaterial side={THREE.BackSide} />
      </mesh>

      {/* Graph */}
      <group ref={groupRef}>
        {/* Edges */}
        {graph.edges.map((edge) => {
          const start = positions.get(edge.source);
          const end = positions.get(edge.target);
          if (!start || !end) return null;

          const edgeSignals = {
            confidence: nodeSignals[edge.source]?.confidence ?? 1,
            drift: Math.max(
              nodeSignals[edge.source]?.drift ?? 0,
              nodeSignals[edge.target]?.drift ?? 0
            ),
          };

          return (
            <SignalEdge
              key={edge.id}
              edge={edge}
              start={start}
              end={end}
              signals={edgeSignals}
              isDimmed={isEdgeDimmed(edge.source, edge.target)}
              isPathActive={
                selectedNodeId !== null &&
                (edge.source === selectedNodeId || edge.target === selectedNodeId)
              }
            />
          );
        })}

        {/* Nodes */}
        {graph.nodes.map((node) => {
          const pos = positions.get(node.id);
          if (!pos) return null;

          const signals = nodeSignals[node.id];
          const status = nodeStatuses[node.id];
          const nodeDisclosure = getNodeDisclosure(node.id);

          return (
            <SignalNode
              key={node.id}
              node={node}
              position={pos}
              signals={signals}
              status={status}
              disclosureLayer={nodeDisclosure}
              isSelected={selectedNodeId === node.id}
              isHovered={hoveredNodeId === node.id}
              isDimmed={isNodeDimmed(node.id)}
              showLabel={
                nodeDisclosure !== 'L0' ||
                glanceHighlightIds.has(node.id) ||
                graph.nodes.length < 15
              }
              onClick={onNodeClick}
              onDoubleClick={onNodeDoubleClick}
              onHover={onNodeHover}
            />
          );
        })}
      </group>
    </>
  );
};

export default SignalLensScene;

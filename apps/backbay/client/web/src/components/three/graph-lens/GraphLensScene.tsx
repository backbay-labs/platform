'use client';

import { useFrame } from '@react-three/fiber';
import React, { useCallback, useRef } from 'react';
import * as THREE from 'three';

import { GlyphObject } from '@/components/three/glyph/GlyphObject';
import type { GlyphState } from '@/components/three/glyph/types';
import { Graph3D } from '@/components/three/graph/Graph3D';
import type { Graph3DHandle, GraphNodeId } from '@/components/three/graph/types';

import { getModeConfig, type GraphLensSceneProps } from './types';

interface GraphGlyphProps {
  state: GlyphState;
  targetPosRef: React.MutableRefObject<THREE.Vector3>;
}

const GraphGlyph: React.FC<GraphGlyphProps> = ({ state, targetPosRef }) => {
  const rootRef = useRef<THREE.Group>(null);

  useFrame(() => {
    if (!rootRef.current) return;
    rootRef.current.position.lerp(targetPosRef.current, 0.05);
  });

  return (
    <group ref={rootRef}>
      <GlyphObject state={state} variant="graph" />
    </group>
  );
};

export const GraphLensScene: React.FC<GraphLensSceneProps> = ({
  graph,
  mode,
  focusNodeId,
  goalNodeId,
  routeNodeIds = [],
  highImpactNodeIds = [],
  distractionNodeIds = [],
  layout = 'fibonacci',
  onFocusChange,
  onModeChange,
  onNodeDoubleClick,
}) => {
  const graphRef = useRef<Graph3DHandle>(null);
  const targetPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));

  const modeConfig = getModeConfig(
    mode,
    focusNodeId,
    highImpactNodeIds,
    routeNodeIds,
    distractionNodeIds
  );

  useFrame((state) => {
    if (!graphRef.current) return;

    if (mode === 'overview') {
      const t = state.clock.getElapsedTime();
      targetPosRef.current.set(Math.sin(t * 0.2) * 5, 2, Math.cos(t * 0.2) * 5);
    } else if (focusNodeId) {
      const nodePos = graphRef.current.getNodePosition(focusNodeId);
      if (nodePos) {
        targetPosRef.current.copy(nodePos).add(new THREE.Vector3(0, 2.5, 2));

        if (mode === 'routePlanning' && goalNodeId) {
          const goalPos = graphRef.current.getNodePosition(goalNodeId);
          if (goalPos) {
            const time = state.clock.getElapsedTime();
            const alpha = (Math.sin(time) + 1) / 2;
            const offsetGoal = goalPos.clone().add(new THREE.Vector3(0, 2.5, 2));
            targetPosRef.current.lerp(offsetGoal, alpha);
          }
        }
      }
    }
  });

  const handleNodeClick = useCallback(
    (nodeId: GraphNodeId) => {
      onFocusChange?.(nodeId);
    },
    [onFocusChange]
  );

  const handleNodeDoubleClick = useCallback(
    (nodeId: GraphNodeId) => {
      onNodeDoubleClick?.(nodeId);
      if (!onNodeDoubleClick && onModeChange) {
        onModeChange(mode === 'overview' ? 'shrinkToNow' : 'overview');
      }
    },
    [onNodeDoubleClick, onModeChange, mode]
  );

  const handleBackgroundClick = useCallback(() => {
    onFocusChange?.(null);
    if (mode !== 'overview') {
      onModeChange?.('overview');
    }
  }, [onFocusChange, onModeChange, mode]);

  return (
    <>
      <color attach="background" args={['#070609']} />
      <fog attach="fog" args={['#070609', 18, 60]} />

      <ambientLight intensity={0.12} />
      <directionalLight position={[8, 10, 5]} intensity={0.5} color="#f2c96b" />
      <pointLight position={[10, 10, 10]} intensity={0.4} color="#6b8cbe" />
      <pointLight position={[-10, -5, -10]} intensity={0.25} color="#dc143c" />

      <Graph3D
        ref={graphRef}
        graph={graph}
        layout={layout}
        dimUnhighlighted={modeConfig.dimUnhighlighted}
        highlightedNodeIds={modeConfig.highlightedNodeIds}
        focusedPath={modeConfig.focusedPath}
        selectedNodeId={focusNodeId}
        maxNodeCountForLabels={modeConfig.maxLabels}
        agentActivity={{
          mode: modeConfig.glyphState === 'thinking' ? 'weaving' : 'idle',
        }}
        embedMode={true}
        onNodeClick={handleNodeClick}
        onNodeDoubleClick={handleNodeDoubleClick}
        onBackgroundClick={handleBackgroundClick}
      />

      <GraphGlyph state={modeConfig.glyphState} targetPosRef={targetPosRef} />
    </>
  );
};

export default GraphLensScene;

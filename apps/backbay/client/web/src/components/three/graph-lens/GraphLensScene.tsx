'use client';

import { useFrame, useThree } from '@react-three/fiber';
import React, { useCallback, useEffect, useRef } from 'react';
import * as THREE from 'three';

import { GlyphObject } from '@/components/three/glyph/GlyphObject';
import type { GlyphState } from '@/components/three/glyph/types';
import { Graph3D } from '@/components/three/graph/Graph3D';
import type { Graph3DHandle, GraphNodeId } from '@/components/three/graph/types';

import { getLaneKey, type LaneKey } from '@/components/three/graph/utils';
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
  cameraPreset = 'home',
  laneHighlightNodeIds,
  onFocusChange,
  onModeChange,
  onNodeDoubleClick,
  onLaneAnchors,
  onCompassChange,
}) => {
  const graphRef = useRef<Graph3DHandle>(null);
  const targetPosRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const lastLaneHashRef = useRef('');
  const lastCompassRef = useRef(0);
  const { camera } = useThree();

  const modeConfig = getModeConfig(
    mode,
    focusNodeId,
    highImpactNodeIds,
    routeNodeIds,
    distractionNodeIds
  );
  const effectiveConfig =
    laneHighlightNodeIds && laneHighlightNodeIds.length > 0
      ? {
          ...modeConfig,
          highlightedNodeIds: laneHighlightNodeIds,
          focusedPath: [],
          dimUnhighlighted: true,
          maxLabels: Math.max(modeConfig.maxLabels, 24),
        }
      : modeConfig;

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

  useFrame(() => {
    if (!graphRef.current) return;

    if (layout === 'lanes' && onLaneAnchors) {
      const laneStats: Record<LaneKey, { count: number; sum: THREE.Vector3 }> = {
        plan: { count: 0, sum: new THREE.Vector3() },
        execute: { count: 0, sum: new THREE.Vector3() },
        distract: { count: 0, sum: new THREE.Vector3() },
        other: { count: 0, sum: new THREE.Vector3() },
      };

      graph.nodes.forEach((node) => {
        const pos = graphRef.current?.getNodePosition(node.id);
        if (!pos) return;
        const laneKey = getLaneKey(node.category);
        laneStats[laneKey].count += 1;
        laneStats[laneKey].sum.add(pos);
      });

      const anchors = (Object.keys(laneStats) as LaneKey[])
        .filter((key) => laneStats[key].count > 0)
        .map((key) => {
          const stat = laneStats[key];
          const avg = stat.sum.clone().multiplyScalar(1 / stat.count);
          const projected = avg.clone().project(camera);
          const x = (projected.x + 1) / 2;
          return { key, x, count: stat.count };
        })
        .filter((anchor) => !Number.isNaN(anchor.x));

      const hash = anchors
        .map((anchor) => `${anchor.key}:${anchor.count}:${anchor.x.toFixed(3)}`)
        .join('|');

      if (hash !== lastLaneHashRef.current) {
        lastLaneHashRef.current = hash;
        onLaneAnchors(anchors);
      }
    }

    if (layout !== 'lanes' && onCompassChange) {
      const target = focusNodeId
        ? graphRef.current?.getNodePosition(focusNodeId) ?? new THREE.Vector3(0, 0, 0)
        : new THREE.Vector3(0, 0, 0);

      const direction = target.clone().sub(camera.position).normalize();
      const angle = Math.atan2(direction.x, -direction.z);
      const delta = Math.atan2(
        Math.sin(angle - lastCompassRef.current),
        Math.cos(angle - lastCompassRef.current)
      );
      if (Math.abs(delta) > 0.02) {
        lastCompassRef.current = angle;
        onCompassChange(angle);
      }
    }
  });

  useEffect(() => {
    if (!graphRef.current) return;
    graphRef.current.setCameraPreset(cameraPreset, { focusNodeId });
  }, [cameraPreset, focusNodeId, layout]);

  useEffect(() => {
    if (!graphRef.current || !focusNodeId || cameraPreset === 'plan') return;
    graphRef.current.focusNode(focusNodeId, { animateCamera: true });
  }, [cameraPreset, focusNodeId]);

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
        navigationMode={layout === 'lanes' ? 'plan' : 'orbit'}
        dimUnhighlighted={effectiveConfig.dimUnhighlighted}
        highlightedNodeIds={effectiveConfig.highlightedNodeIds}
        focusedPath={effectiveConfig.focusedPath}
        selectedNodeId={focusNodeId}
        maxNodeCountForLabels={effectiveConfig.maxLabels}
        agentActivity={{
          mode: effectiveConfig.glyphState === 'thinking' ? 'weaving' : 'idle',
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

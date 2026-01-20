'use client';

import React, { useCallback, useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { QuantumField } from '@backbay/bb-ui';
import { useActiveClusterId, useNexusClusters } from '@/state/nexusStore';

interface NexusClusterFieldAnchorsProps {
  bus: QuantumField.FieldBus;
  planeY: number;
  baseStrength?: number;
  activeStrength?: number;
}

export function NexusClusterFieldAnchors({
  bus,
  planeY,
  baseStrength = 0.55,
  activeStrength = 0.9,
}: NexusClusterFieldAnchorsProps) {
  const clusters = useNexusClusters();
  const activeClusterId = useActiveClusterId();
  const { camera, gl } = useThree();
  const hasInitializedRef = useRef(false);
  const prevActiveRef = useRef<string | null>(null);

  const emitAnchor = useCallback(
    (clusterId: string, strength: number) => {
      const cluster = clusters[clusterId];
      if (!cluster) return;
      const pos = cluster.position ?? { x: 0, y: 0, z: 0 };

      const projected = new THREE.Vector3(pos.x, planeY, pos.z).project(camera);
      if (Math.abs(projected.x) > 1.15 || Math.abs(projected.y) > 1.15) return;

      const rect = gl.domElement.getBoundingClientRect();
      const clientX = rect.left + (projected.x + 1) * 0.5 * rect.width;
      const clientY = rect.top + (1 - (projected.y + 1) * 0.5) * rect.height;

      bus.emit({
        kind: 'latch',
        id: `nexus-cluster-${clusterId}`,
        anchorId: `cluster-${clusterId}`,
        mode: 'add',
        clientX,
        clientY,
        strength,
        ts: Date.now(),
      });
    },
    [bus, camera, clusters, gl.domElement, planeY]
  );

  useEffect(() => {
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;

    for (const clusterId of Object.keys(clusters)) {
      emitAnchor(clusterId, clusterId === activeClusterId ? activeStrength : baseStrength);
    }
  }, [activeClusterId, activeStrength, baseStrength, clusters, emitAnchor]);

  useEffect(() => {
    if (!activeClusterId) return;

    const prev = prevActiveRef.current;
    if (prev && prev !== activeClusterId) {
      emitAnchor(prev, baseStrength);
    }
    emitAnchor(activeClusterId, activeStrength);
    prevActiveRef.current = activeClusterId;
  }, [activeClusterId, activeStrength, baseStrength, emitAnchor]);

  return null;
}

export default NexusClusterFieldAnchors;


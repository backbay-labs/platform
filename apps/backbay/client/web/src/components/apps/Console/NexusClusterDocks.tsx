'use client';

import React, { useMemo } from 'react';
import {
  useActiveClusterId,
  useNexusClusters,
  useNexusStore,
} from '@/state/nexusStore';
import { NexusClusterDock } from './NexusClusterDock';

interface NexusClusterDocksProps {
  controlMode: 'camera' | 'explore';
}

export function NexusClusterDocks({ controlMode }: NexusClusterDocksProps) {
  const clusters = useNexusClusters();
  const activeClusterId = useActiveClusterId();
  const setActiveCluster = useNexusStore((s) => s.setActiveCluster);

  const clusterList = useMemo(() => Object.values(clusters), [clusters]);

  return (
    <>
      {clusterList.map((cluster) => {
        const pos = cluster.position ?? { x: 0, y: 0, z: 0 };
        return (
          <NexusClusterDock
            key={cluster.id}
            clusterId={cluster.id}
            name={cluster.name}
            color={cluster.color}
            position={[pos.x, pos.y, pos.z]}
            isActive={cluster.id === activeClusterId}
            isSprawled={cluster.sprawled}
            interactive={controlMode === 'camera'}
            onActivate={() => setActiveCluster(cluster.id)}
          />
        );
      })}
    </>
  );
}

export default NexusClusterDocks;


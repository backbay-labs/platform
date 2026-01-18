'use client';

import { useMemo, useState } from 'react';
import styled from 'styled-components';
import { GraphLens } from '@/components/three/graph-lens/GraphLens';
import type { GraphLensMode } from '@/components/three/graph-lens/types';
import type { GraphNodeId, GraphSnapshot } from '@/components/three/graph/types';

const Container = styled.div`
  width: 100%;
  height: 100%;
  padding: 16px;
  background: linear-gradient(160deg, rgba(7, 6, 9, 0.9), rgba(10, 9, 12, 0.98));
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
`;

const Title = styled.div`
  font-family: var(--font-display);
  font-size: 14px;
  letter-spacing: 0.22em;
  text-transform: uppercase;
  color: rgba(212, 168, 75, 0.9);
`;

const SubTitle = styled.div`
  font-family: var(--font-mono);
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.18em;
  color: rgba(148, 163, 184, 0.8);
`;

export function GraphLensCathedral({ id }: { id: string }) {
  const graph = useMemo<GraphSnapshot>(
    () => ({
      nodes: [
        { id: 'vow', label: 'Vow', category: 'Mission', weight: 0.9 },
        { id: 'discipline', label: 'Discipline', category: 'Ritual', weight: 0.7 },
        { id: 'canon', label: 'Canon', category: 'Doctrine', weight: 0.6 },
        { id: 'operations', label: 'Operations', category: 'Systems', weight: 0.8 },
        { id: 'leak-1', label: 'Distraction', category: 'Distraction', weight: 0.4 },
        { id: 'leak-2', label: 'Noise', category: 'Distraction', weight: 0.3 },
        { id: 'route', label: 'Route', category: 'Plan', weight: 0.5 },
      ],
      edges: [
        { id: 'vow-discipline', source: 'vow', target: 'discipline', type: 'requires' },
        { id: 'discipline-canon', source: 'discipline', target: 'canon', type: 'relates' },
        { id: 'canon-operations', source: 'canon', target: 'operations', type: 'requires' },
        { id: 'vow-route', source: 'vow', target: 'route', type: 'agentPath' },
        { id: 'route-operations', source: 'route', target: 'operations', type: 'agentPath' },
        { id: 'leak-1-vow', source: 'leak-1', target: 'vow', type: 'distraction' },
        { id: 'leak-2-operations', source: 'leak-2', target: 'operations', type: 'distraction' },
      ],
    }),
    [id]
  );

  const [mode, setMode] = useState<GraphLensMode>('overview');
  const [focusNodeId, setFocusNodeId] = useState<GraphNodeId | undefined>('vow');

  const routeNodeIds = useMemo<GraphNodeId[]>(() => ['vow', 'route', 'operations'], []);
  const highImpactNodeIds = useMemo<GraphNodeId[]>(() => ['operations', 'canon'], []);
  const distractionNodeIds = useMemo<GraphNodeId[]>(() => ['leak-1', 'leak-2'], []);

  return (
    <Container>
      <Header>
        <div>
          <Title>Graph Lens</Title>
          <SubTitle>Cathedral topology view</SubTitle>
        </div>
      </Header>

      <GraphLens
        graph={graph}
        mode={mode}
        focusNodeId={focusNodeId}
        goalNodeId="operations"
        routeNodeIds={routeNodeIds}
        highImpactNodeIds={highImpactNodeIds}
        distractionNodeIds={distractionNodeIds}
        layout="fibonacci"
        onFocusChange={(id) => setFocusNodeId(id ?? undefined)}
        onModeChange={(next) => setMode(next)}
        onPlanRequest={() => setMode('routePlanning')}
        onLeaksRequest={() => setMode('attentionLeaks')}
      />
    </Container>
  );
}

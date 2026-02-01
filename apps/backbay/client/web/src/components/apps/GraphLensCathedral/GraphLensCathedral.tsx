'use client';

import { useMemo, useState } from 'react';
import styled from 'styled-components';
import { useIsWindowFocused } from '@/state/windowStore';
import { AppControlStrip } from '@/components/shared/AppControlStrip';
import { GraphLens } from '@/components/three/graph-lens/GraphLens';
import type { GraphLensMode } from '@/components/three/graph-lens/types';
import type { GraphNodeId, GraphSnapshot, LayoutMode } from '@/components/three/graph/types';
import { ActivityLensPanel } from './ActivityLensPanel';
import { buildActivityLensFixture } from './activityLensFixtures';
import { useActivityLens } from '@/hooks/useActivityLens';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  padding: 16px;
  background: linear-gradient(160deg, rgba(7, 6, 9, 0.9), rgba(10, 9, 12, 0.98));
  gap: 12px;
`;

const HeaderInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const Main = styled.div`
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(280px, 1fr);
  gap: 16px;

  @media (max-width: 980px) {
    grid-template-columns: 1fr;
    grid-template-rows: minmax(420px, 1fr) auto;
  }
`;

const GraphPane = styled.div`
  min-height: 520px;
`;

const ActivityPane = styled.div`
  min-height: 520px;
  display: flex;
`;

export function GraphLensCathedral({ id }: { id: string }) {
  // Get window focus state for AppControlStrip
  const isFocused = useIsWindowFocused(id);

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
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('fibonacci');

  const routeNodeIds = useMemo<GraphNodeId[]>(() => ['vow', 'route', 'operations'], []);
  const highImpactNodeIds = useMemo<GraphNodeId[]>(() => ['operations', 'canon'], []);
  const distractionNodeIds = useMemo<GraphNodeId[]>(() => ['leak-1', 'leak-2'], []);
  const fallbackPayload = useMemo(() => buildActivityLensFixture(Date.now()), []);
  const { payload, error, isLoading, isLive } = useActivityLens({
    fallbackPayload,
    pollIntervalMs: 12000,
  });
  const activityPayload = payload ?? fallbackPayload;
  const statusLabel = error ? 'offline' : isLive ? 'live' : isLoading ? 'loading' : 'polling';

  return (
    <Container>
      <AppControlStrip
        windowId={id}
        glyph="◎"
        connectionStatus={statusLabel === 'live' ? 'live' : statusLabel === 'offline' ? 'offline' : 'delayed'}
        isFocused={isFocused}
      >
        <HeaderInfo>
          <span>GRAPH LENS</span>
          <span>·</span>
          <span>CATHEDRAL</span>
        </HeaderInfo>
      </AppControlStrip>

      <Main>
        <GraphPane>
          <GraphLens
            graph={graph}
            mode={mode}
            focusNodeId={focusNodeId}
            goalNodeId="operations"
            routeNodeIds={routeNodeIds}
            highImpactNodeIds={highImpactNodeIds}
            distractionNodeIds={distractionNodeIds}
            layout={layoutMode}
            onFocusChange={(id) => setFocusNodeId(id ?? undefined)}
            onModeChange={(next) => setMode(next)}
            onLayoutChange={setLayoutMode}
            onPlanRequest={() => setMode('routePlanning')}
            onLeaksRequest={() => setMode('attentionLeaks')}
          />
        </GraphPane>
        <ActivityPane>
          <ActivityLensPanel payload={activityPayload} statusLabel={statusLabel} />
        </ActivityPane>
      </Main>
    </Container>
  );
}

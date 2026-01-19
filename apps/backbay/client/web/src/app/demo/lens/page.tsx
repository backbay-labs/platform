'use client';

/**
 * Demo: Lens + Console
 *
 * Interactive demo page for SignalLens with progressive disclosure.
 * Shows a sample graph with signal values and the Signal Inspector panel.
 */

import { useState, useCallback, useMemo } from 'react';
import styled from 'styled-components';

import { SignalLens } from '@/components/three/graph-lens/SignalLens';
import type { GraphSnapshot } from '@/components/three/graph/types';
import type { SignalMap, NodeStatus, ActionType, DisclosureLayer } from '@/types/primitives';
import { useLensStore } from '@/state/lensStore';

// -----------------------------------------------------------------------------
// Sample Data (hardcoded for now, will move to demoData.ts)
// -----------------------------------------------------------------------------

const SAMPLE_GRAPH: GraphSnapshot = {
  nodes: [
    { id: 'kernel', label: 'Kernel', category: 'core', weight: 1 },
    { id: 'scheduler', label: 'Scheduler', category: 'core', weight: 0.8 },
    { id: 'dispatcher', label: 'Dispatcher', category: 'core', weight: 0.7 },
    { id: 'workcell-1', label: 'Workcell Alpha', category: 'workcell', weight: 0.5 },
    { id: 'workcell-2', label: 'Workcell Beta', category: 'workcell', weight: 0.5 },
    { id: 'workcell-3', label: 'Workcell Gamma', category: 'workcell', weight: 0.5 },
    { id: 'gate-pytest', label: 'Gate: pytest', category: 'gate', weight: 0.6 },
    { id: 'gate-mypy', label: 'Gate: mypy', category: 'gate', weight: 0.6 },
    { id: 'gate-ruff', label: 'Gate: ruff', category: 'gate', weight: 0.6 },
    { id: 'fab-critic', label: 'Fab Critic', category: 'fab', weight: 0.7 },
    { id: 'asset-car', label: 'Asset: Car', category: 'asset', weight: 0.4 },
    { id: 'asset-building', label: 'Asset: Building', category: 'asset', weight: 0.4 },
  ],
  edges: [
    { id: 'e1', source: 'kernel', target: 'scheduler', type: 'requires' },
    { id: 'e2', source: 'scheduler', target: 'dispatcher', type: 'requires' },
    { id: 'e3', source: 'dispatcher', target: 'workcell-1', type: 'default' },
    { id: 'e4', source: 'dispatcher', target: 'workcell-2', type: 'default' },
    { id: 'e5', source: 'dispatcher', target: 'workcell-3', type: 'default' },
    { id: 'e6', source: 'workcell-1', target: 'gate-pytest', type: 'requires' },
    { id: 'e7', source: 'workcell-2', target: 'gate-mypy', type: 'requires' },
    { id: 'e8', source: 'workcell-3', target: 'gate-ruff', type: 'requires' },
    { id: 'e9', source: 'gate-pytest', target: 'fab-critic', type: 'relates' },
    { id: 'e10', source: 'fab-critic', target: 'asset-car', type: 'default' },
    { id: 'e11', source: 'fab-critic', target: 'asset-building', type: 'default' },
    { id: 'e12', source: 'asset-car', target: 'asset-building', type: 'suggested' },
  ],
};

const SAMPLE_SIGNALS: Record<string, Partial<SignalMap>> = {
  kernel: { urgency: 0.2, confidence: 0.95, drift: 0.05, effort: 0.3, focus: 0, cost: 0.1, risk: 0.01 },
  scheduler: { urgency: 0.6, confidence: 0.8, drift: 0.15, effort: 0.5, focus: 0, cost: 0.2, risk: 0.12 },
  dispatcher: { urgency: 0.3, confidence: 0.9, drift: 0.1, effort: 0.4, focus: 0, cost: 0.15, risk: 0.03 },
  'workcell-1': { urgency: 0.7, confidence: 0.6, drift: 0.35, effort: 0.8, focus: 0, cost: 0.4, risk: 0.28 },
  'workcell-2': { urgency: 0.4, confidence: 0.85, drift: 0.08, effort: 0.3, focus: 0, cost: 0.25, risk: 0.06 },
  'workcell-3': { urgency: 0.2, confidence: 0.9, drift: 0.05, effort: 0.2, focus: 0, cost: 0.1, risk: 0.02 },
  'gate-pytest': { urgency: 0.8, confidence: 0.3, drift: 0.4, effort: 0.6, focus: 0, cost: 0.3, risk: 0.56 },
  'gate-mypy': { urgency: 0.3, confidence: 0.95, drift: 0.02, effort: 0.2, focus: 0, cost: 0.1, risk: 0.015 },
  'gate-ruff': { urgency: 0.1, confidence: 0.98, drift: 0.01, effort: 0.1, focus: 0, cost: 0.05, risk: 0.002 },
  'fab-critic': { urgency: 0.5, confidence: 0.7, drift: 0.25, effort: 0.7, focus: 0, cost: 0.5, risk: 0.15 },
  'asset-car': { urgency: 0.6, confidence: 0.5, drift: 0.45, effort: 0.9, focus: 0, cost: 0.6, risk: 0.3 },
  'asset-building': { urgency: 0.4, confidence: 0.75, drift: 0.2, effort: 0.5, focus: 0, cost: 0.35, risk: 0.1 },
};

const SAMPLE_STATUSES: Record<string, NodeStatus> = {
  kernel: 'ok',
  scheduler: 'running',
  dispatcher: 'ok',
  'workcell-1': 'running',
  'workcell-2': 'ok',
  'workcell-3': 'ok',
  'gate-pytest': 'failed',
  'gate-mypy': 'ok',
  'gate-ruff': 'ok',
  'fab-critic': 'stale',
  'asset-car': 'stale',
  'asset-building': 'ok',
};

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const Page = styled.div`
  min-height: 100vh;
  background: linear-gradient(
      165deg,
      ${({ theme }) => theme.colors.bgVoid} 0%,
      ${({ theme }) => theme.colors.bgBase} 40%,
      #0d0c10 100%
    ),
    radial-gradient(
      ellipse at 30% 20%,
      ${({ theme }) => theme.colors.goldGlow},
      transparent 60%
    );
  color: ${({ theme }) => theme.colors.gold};
  font-family: ${({ theme }) => theme.fonts.mono};
`;

const Header = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.5rem 2rem;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.h1`
  font-family: ${({ theme }) => theme.fonts.display};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.gold};
  margin: 0;
`;

const HeaderActions = styled.div`
  display: flex;
  gap: 0.75rem;
`;

const Button = styled.button<{ $variant?: 'primary' | 'secondary' }>`
  padding: 0.5rem 1rem;
  border-radius: 6px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  text-transform: uppercase;
  letter-spacing: 0.12em;
  cursor: pointer;
  transition: ${({ theme }) => theme.transitions.fast};

  ${({ $variant, theme }) =>
    $variant === 'primary'
      ? `
    background: ${theme.colors.gold};
    color: ${theme.colors.bgVoid};
    border: 1px solid ${theme.colors.gold};

    &:hover {
      background: ${theme.colors.goldDim};
      border-color: ${theme.colors.goldDim};
    }
  `
      : `
    background: transparent;
    color: ${theme.colors.gold};
    border: 1px solid ${theme.colors.borderMid};

    &:hover {
      border-color: ${theme.colors.gold};
      background: ${theme.colors.goldGlow};
    }
  `}
`;

const Main = styled.main`
  padding: 2rem;
`;

const LensContainer = styled.div`
  width: 100%;
  height: 520px;
  margin-bottom: 1.5rem;
`;

const InspectorPanel = styled.div`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 12px;
  padding: 1.25rem;
`;

const InspectorHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
  padding-bottom: 0.75rem;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const InspectorTitle = styled.h2`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.16em;
  color: ${({ theme }) => theme.colors.textDim};
  margin: 0;
`;

const DevBadge = styled.span`
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.18em;
  text-transform: uppercase;
  background: ${({ theme }) => theme.colors.steelGlow};
  color: ${({ theme }) => theme.colors.steelBright};
  border: 1px solid ${({ theme }) => theme.colors.steel};
`;

const InspectorContent = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
`;

const InspectorSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;

const SectionLabel = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.xs};
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const NodeIdValue = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: ${({ theme }) => theme.fontWeights.medium};
  color: ${({ theme }) => theme.colors.gold};
`;

const SignalGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 0.5rem;
`;

const SignalItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.4rem 0.6rem;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 6px;
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const SignalName = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
  text-transform: capitalize;
`;

const SignalValue = styled.span<{ $value: number }>`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  color: ${({ $value, theme }) =>
    $value >= 0.7
      ? theme.colors.crimson
      : $value >= 0.4
        ? theme.colors.gold
        : theme.colors.textBase};
`;

const StatusBadge = styled.span<{ $status: NodeStatus }>`
  padding: 4px 10px;
  border-radius: 6px;
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.12em;

  ${({ $status, theme }) => {
    switch ($status) {
      case 'ok':
        return `
          background: rgba(34, 197, 94, 0.15);
          color: #22c55e;
          border: 1px solid rgba(34, 197, 94, 0.3);
        `;
      case 'running':
        return `
          background: ${theme.colors.steelGlow};
          color: ${theme.colors.steelBright};
          border: 1px solid ${theme.colors.steel};
        `;
      case 'failed':
        return `
          background: ${theme.colors.crimsonGlow};
          color: ${theme.colors.crimson};
          border: 1px solid ${theme.colors.crimsonDim};
        `;
      case 'stale':
        return `
          background: ${theme.colors.goldGlow};
          color: ${theme.colors.goldDim};
          border: 1px solid ${theme.colors.goldDim};
        `;
      default:
        return `
          background: ${theme.colors.bgRaised};
          color: ${theme.colors.textMuted};
          border: 1px solid ${theme.colors.borderSubtle};
        `;
    }
  }}
`;

const DisclosurePill = styled.span<{ $layer: DisclosureLayer }>`
  padding: 4px 10px;
  border-radius: 6px;
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  letter-spacing: 0.16em;

  ${({ $layer, theme }) => {
    switch ($layer) {
      case 'L3':
        return `
          background: ${theme.colors.goldGlow};
          color: ${theme.colors.gold};
          border: 1px solid ${theme.colors.gold};
        `;
      case 'L2':
        return `
          background: ${theme.colors.steelGlow};
          color: ${theme.colors.steelBright};
          border: 1px solid ${theme.colors.steel};
        `;
      case 'L1':
        return `
          background: rgba(255, 255, 255, 0.05);
          color: ${theme.colors.textDim};
          border: 1px solid ${theme.colors.borderMid};
        `;
      default:
        return `
          background: transparent;
          color: ${theme.colors.textMuted};
          border: 1px solid ${theme.colors.borderSubtle};
        `;
    }
  }}
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 2rem;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

const ActionLog = styled.div`
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ActionLogTitle = styled.h3`
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: ${({ theme }) => theme.colors.textMuted};
  margin: 0 0 0.5rem 0;
`;

const ActionLogList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
  max-height: 120px;
  overflow-y: auto;

  &::-webkit-scrollbar {
    width: 4px;
  }

  &::-webkit-scrollbar-track {
    background: ${({ theme }) => theme.colors.bgRaised};
  }

  &::-webkit-scrollbar-thumb {
    background: ${({ theme }) => theme.colors.borderMid};
    border-radius: 2px;
  }
`;

const ActionLogItem = styled.li`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0;
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};

  &:not(:last-child) {
    border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  }
`;

const ActionType = styled.span`
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: ${({ theme }) => theme.fontWeights.bold};
  text-transform: uppercase;
  letter-spacing: 0.1em;
  background: ${({ theme }) => theme.colors.goldGlow};
  color: ${({ theme }) => theme.colors.gold};
`;

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export default function LensDemoPage() {
  // Local state
  const [graph, setGraph] = useState<GraphSnapshot>(SAMPLE_GRAPH);
  const [nodeSignals, setNodeSignals] = useState<Record<string, Partial<SignalMap>>>(SAMPLE_SIGNALS);
  const [nodeStatuses, setNodeStatuses] = useState<Record<string, NodeStatus>>(SAMPLE_STATUSES);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [actionLog, setActionLog] = useState<Array<{ type: ActionType; targetId: string; time: number }>>([]);

  // Get disclosure layer from store
  const disclosureLayer = useLensStore((s) => s.disclosureLayer);

  // Get signals for selected node
  const selectedSignals = useMemo(() => {
    if (!selectedNodeId) return null;
    return nodeSignals[selectedNodeId] ?? null;
  }, [selectedNodeId, nodeSignals]);

  // Get status for selected node
  const selectedStatus = useMemo(() => {
    if (!selectedNodeId) return null;
    return nodeStatuses[selectedNodeId] ?? 'ok';
  }, [selectedNodeId, nodeStatuses]);

  // Handle node selection
  const handleNodeSelect = useCallback((nodeId: string | null) => {
    setSelectedNodeId(nodeId);
  }, []);

  // Handle action
  const handleAction = useCallback((type: ActionType, targetId: string, targetId2?: string) => {
    setActionLog((prev) => [
      { type, targetId, time: Date.now() },
      ...prev.slice(0, 19), // Keep last 20
    ]);
  }, []);

  // Reset to initial state
  const handleReset = useCallback(() => {
    setGraph(SAMPLE_GRAPH);
    setNodeSignals(SAMPLE_SIGNALS);
    setNodeStatuses(SAMPLE_STATUSES);
    setSelectedNodeId(null);
    setActionLog([]);
    useLensStore.getState().clearFocus();
  }, []);

  // Open docs (placeholder)
  const handleOpenDocs = useCallback(() => {
    window.open('/docs/specs/backbay/lens-console-primitives.md', '_blank');
  }, []);

  // Format signal value for display
  const formatSignal = (value: number) => value.toFixed(2);

  // Format timestamp for action log
  const formatTime = (time: number) => {
    const date = new Date(time);
    return `${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}:${date.getSeconds().toString().padStart(2, '0')}`;
  };

  // Signal keys to display
  const signalKeys: (keyof SignalMap)[] = ['urgency', 'confidence', 'drift', 'effort', 'focus', 'cost', 'risk'];

  return (
    <Page>
      <Header>
        <Title>Demo: Lens + Console</Title>
        <HeaderActions>
          <Button $variant="secondary" onClick={handleReset}>
            Reset
          </Button>
          <Button $variant="secondary" onClick={handleOpenDocs}>
            Docs
          </Button>
        </HeaderActions>
      </Header>

      <Main>
        <LensContainer>
          <SignalLens
            graph={graph}
            nodeSignals={nodeSignals}
            nodeStatuses={nodeStatuses}
            layout="fibonacci"
            showConsole={true}
            onAction={handleAction}
            onNodeSelect={handleNodeSelect}
          />
        </LensContainer>

        <InspectorPanel>
          <InspectorHeader>
            <InspectorTitle>Signal Inspector</InspectorTitle>
            <DevBadge>Dev Mode</DevBadge>
          </InspectorHeader>

          {selectedNodeId && selectedSignals ? (
            <InspectorContent>
              <InspectorSection>
                <SectionLabel>Selected Node</SectionLabel>
                <NodeIdValue>{selectedNodeId}</NodeIdValue>
              </InspectorSection>

              <InspectorSection>
                <SectionLabel>Status</SectionLabel>
                <StatusBadge $status={selectedStatus ?? 'ok'}>{selectedStatus}</StatusBadge>
              </InspectorSection>

              <InspectorSection>
                <SectionLabel>Disclosure Layer</SectionLabel>
                <DisclosurePill $layer={disclosureLayer}>{disclosureLayer}</DisclosurePill>
              </InspectorSection>

              <InspectorSection style={{ gridColumn: '1 / -1' }}>
                <SectionLabel>Signal Values</SectionLabel>
                <SignalGrid>
                  {signalKeys.map((key) => (
                    <SignalItem key={key}>
                      <SignalName>{key}</SignalName>
                      <SignalValue $value={selectedSignals[key] ?? 0}>
                        {formatSignal(selectedSignals[key] ?? 0)}
                      </SignalValue>
                    </SignalItem>
                  ))}
                </SignalGrid>
              </InspectorSection>
            </InspectorContent>
          ) : (
            <EmptyState>
              Select a node to inspect its signals
            </EmptyState>
          )}

          {actionLog.length > 0 && (
            <ActionLog>
              <ActionLogTitle>Action Log</ActionLogTitle>
              <ActionLogList>
                {actionLog.map((action, idx) => (
                  <ActionLogItem key={`${action.time}-${idx}`}>
                    <ActionType>{action.type}</ActionType>
                    <span>{action.targetId}</span>
                    <span style={{ marginLeft: 'auto', opacity: 0.5 }}>{formatTime(action.time)}</span>
                  </ActionLogItem>
                ))}
              </ActionLogList>
            </ActionLog>
          )}
        </InspectorPanel>
      </Main>
    </Page>
  );
}

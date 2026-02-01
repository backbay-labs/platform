'use client';

/**
 * Pipeline Panel
 *
 * Visual node editor for composing agent-powered strategies.
 * Wraps PipelineCanvas with controls and integrates with atlasStore.
 *
 * Wired to atlasStore for pipeline persistence.
 */

import { useState, useCallback, useRef, useMemo, useEffect } from 'react';
import styled from 'styled-components';
import { ReactFlowProvider } from '@xyflow/react';
import { PipelineCanvas, type PipelineNode, type PipelineEdge } from '../pipeline/PipelineCanvas';
import {
  createPipelineRunner,
  type PipelineMetrics,
} from '../pipeline/runner/PipelineRunner';
import { useFieldEmitters } from '@/providers/FieldBusProvider';
import {
  useActivePipeline,
  usePipelines,
  useAtlasStore,
  type Pipeline as StorePipeline,
  type PipelineNode as StoreNode,
  type PipelineEdge as StoreEdge,
} from '@/state/atlasStore';

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  flex-shrink: 0;
`;

const TitleSection = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const PipelineName = styled.input`
  background: transparent;
  border: 1px solid transparent;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.gold};
  padding: 4px 8px;
  border-radius: 4px;

  &:hover {
    border-color: ${({ theme }) => theme.colors.borderSubtle};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.gold};
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const StatusBadge = styled.span<{ $status: string }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 3px;
  background: ${({ $status, theme }) => {
    switch ($status) {
      case 'running':
        return 'rgba(46, 204, 113, 0.2)';
      case 'paused':
        return 'rgba(243, 156, 18, 0.2)';
      case 'error':
        return 'rgba(255, 107, 107, 0.2)';
      default:
        return 'rgba(136, 136, 136, 0.2)';
    }
  }};
  color: ${({ $status }) => {
    switch ($status) {
      case 'running':
        return '#2ecc71';
      case 'paused':
        return '#f39c12';
      case 'error':
        return '#ff6b6b';
      default:
        return '#888';
    }
  }};
`;

const Controls = styled.div`
  display: flex;
  gap: 8px;
`;

const ControlButton = styled.button<{ $variant?: 'primary' | 'danger' }>`
  padding: 6px 12px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  background: ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return theme.colors.gold;
      case 'danger':
        return '#ff6b6b';
      default:
        return theme.colors.bgRaised;
    }
  }};
  color: ${({ $variant, theme }) =>
    $variant === 'primary' ? '#000' : theme.colors.textBase};
  border: 1px solid ${({ $variant, theme }) => {
    switch ($variant) {
      case 'primary':
        return theme.colors.gold;
      case 'danger':
        return '#ff6b6b';
      default:
        return theme.colors.borderMid;
    }
  }};
  border-radius: 4px;
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover:not(:disabled) {
    opacity: 0.9;
    transform: translateY(-1px);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const CanvasArea = styled.div`
  flex: 1;
  min-height: 0;
  position: relative;
`;

const NodePalette = styled.div`
  position: absolute;
  top: 8px;
  left: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px;
  background: rgba(10, 10, 10, 0.9);
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 6px;
  z-index: 10;
`;

const PaletteItem = styled.div<{ $color: string }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 10px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ $color }) => $color};
  border: 1px solid ${({ $color }) => $color}33;
  border-radius: 4px;
  cursor: grab;
  transition: all 0.1s ease;

  &:hover {
    background: ${({ $color }) => $color}11;
    border-color: ${({ $color }) => $color};
  }

  &:active {
    cursor: grabbing;
  }
`;

const PaletteIcon = styled.span`
  font-size: 12px;
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 6px 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  flex-shrink: 0;
`;

const MetricsRow = styled.div`
  display: flex;
  gap: 16px;
`;

const Metric = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};

  strong {
    color: ${({ theme }) => theme.colors.textBase};
  }
`;

const CostDisplay = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  color: ${({ theme }) => theme.colors.gold};
  font-weight: 600;
`;

const BillingPanel = styled.div`
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 8px;
  background: rgba(212, 168, 75, 0.08);
  border: 1px solid ${({ theme }) => theme.colors.gold}33;
  border-radius: 4px;
`;

const BillingItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const BillingLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 8px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-transform: uppercase;
  letter-spacing: 0.05em;
`;

const BillingValue = styled.span<{ $positive?: boolean; $negative?: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ $positive, $negative, theme }) =>
    $positive ? '#2ecc71' : $negative ? '#ff6b6b' : theme.colors.gold};
`;

const SelectedNodeInfo = styled.div`
  padding: 4px 8px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border-radius: 4px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

// =============================================================================
// Demo Data
// =============================================================================

// Example nodes for demo
const DEMO_NODES: PipelineNode[] = [
  {
    id: 'source-1',
    type: 'source',
    position: { x: 50, y: 100 },
    data: {
      label: 'ETH Price',
      type: 'source',
      sourceType: 'price',
      instrument: 'ETHUSDT',
      status: 'idle',
    },
  },
  {
    id: 'agent-1',
    type: 'agent',
    position: { x: 250, y: 100 },
    data: {
      label: 'Sentiment',
      type: 'agent',
      agentType: 'AGT-SENT',
      provider: 'FAB-042',
      cost: 12,
      costUnit: '/hr',
      quality: 4,
      status: 'idle',
    },
  },
  {
    id: 'transform-1',
    type: 'transform',
    position: { x: 450, y: 100 },
    data: {
      label: 'Threshold',
      type: 'transform',
      transformType: 'threshold',
      config: {
        threshold: 0.7,
        operator: '>',
      },
      status: 'idle',
    },
  },
  {
    id: 'sink-1',
    type: 'sink',
    position: { x: 650, y: 100 },
    data: {
      label: 'Stage Order',
      type: 'sink',
      sinkType: 'order',
      config: {
        instrument: 'ETHUSDT',
        side: 'buy',
        quantity: 0.1,
        orderType: 'market',
      },
      status: 'idle',
    },
  },
];

const DEMO_EDGES: PipelineEdge[] = [
  { id: 'e1', source: 'source-1', target: 'agent-1', type: 'data' },
  { id: 'e2', source: 'agent-1', sourceHandle: 'processed', target: 'transform-1', type: 'data' },
  { id: 'e3', source: 'transform-1', sourceHandle: 'pass', target: 'sink-1', targetHandle: 'trigger', type: 'data' },
];

// =============================================================================
// Default Pipeline (for seeding store)
// =============================================================================

// Convert PipelineCanvas nodes/edges to store-compatible format
const toStoreNodes = (nodes: PipelineNode[]): StoreNode[] =>
  nodes.map((n) => ({
    id: n.id,
    type: n.type as StoreNode['type'],
    position: n.position,
    data: n.data as StoreNode['data'],
  }));

const toStoreEdges = (edges: PipelineEdge[]): StoreEdge[] =>
  edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? undefined,
    targetHandle: e.targetHandle ?? undefined,
    type: e.type,
  }));

const createDefaultPipeline = (showDemo: boolean): StorePipeline => ({
  id: `pipeline-${Date.now()}`,
  name: 'New Pipeline',
  nodes: showDemo ? toStoreNodes(DEMO_NODES) : [],
  edges: showDemo ? toStoreEdges(DEMO_EDGES) : [],
  status: 'idle',
  cost: { compute: 0, data: 0, total: 0 },
  metrics: { signalsGenerated: 0, ordersStaged: 0, runtime: 0 },
});

// =============================================================================
// Component
// =============================================================================

interface PipelinePanelProps {
  pipelineId?: string;
  showDemo?: boolean;
}

export function PipelinePanel({ pipelineId, showDemo = true }: PipelinePanelProps) {
  const pipelines = usePipelines();
  const activePipeline = useActivePipeline();
  const addPipeline = useAtlasStore((s) => s.addPipeline);
  const updatePipeline = useAtlasStore((s) => s.updatePipeline);
  const setActivePipeline = useAtlasStore((s) => s.setActivePipeline);

  const [selectedNode, setSelectedNode] = useState<PipelineNode | null>(null);
  const runnerRef = useRef<ReturnType<typeof createPipelineRunner> | null>(null);

  const { emitBurst } = useFieldEmitters();

  // Seed a default pipeline if none exists
  useEffect(() => {
    if (pipelines.length === 0) {
      const newPipeline = createDefaultPipeline(showDemo);
      addPipeline(newPipeline);
    } else if (!activePipeline && pipelines.length > 0) {
      setActivePipeline(pipelines[0].id);
    }
  }, [pipelines.length, activePipeline, addPipeline, setActivePipeline, showDemo]);

  // Use the active pipeline from store, or a fallback
  const pipeline = activePipeline || {
    id: 'temp',
    name: 'New Pipeline',
    nodes: [] as PipelineNode[],
    edges: [] as PipelineEdge[],
    status: 'idle' as const,
    cost: { compute: 0, data: 0, total: 0 },
    metrics: { signalsGenerated: 0, ordersStaged: 0, runtime: 0 },
  };

  // Node palette items
  const paletteItems = useMemo(
    () => [
      { type: 'source', icon: '◇', label: 'Source', color: '#ffd700' },
      { type: 'agent', icon: '⚙', label: 'Agent', color: '#00bcd4' },
      { type: 'transform', icon: '△', label: 'Transform', color: '#ffffff' },
      { type: 'sink', icon: '▽', label: 'Sink', color: '#2ecc71' },
    ],
    []
  );

  // Handle pipeline name change
  const handleNameChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (activePipeline) {
        updatePipeline(activePipeline.id, { name: e.target.value });
      }
    },
    [activePipeline, updatePipeline]
  );

  // Handle nodes change
  const handleNodesChange = useCallback((nodes: PipelineNode[]) => {
    if (activePipeline) {
      updatePipeline(activePipeline.id, { nodes: toStoreNodes(nodes) });
    }
  }, [activePipeline, updatePipeline]);

  // Handle edges change
  const handleEdgesChange = useCallback((edges: PipelineEdge[]) => {
    if (activePipeline) {
      updatePipeline(activePipeline.id, { edges: toStoreEdges(edges) });
    }
  }, [activePipeline, updatePipeline]);

  // Handle node selection
  const handleNodeSelect = useCallback((node: PipelineNode | null) => {
    setSelectedNode(node);
  }, []);

  // Run pipeline
  const handleRun = useCallback(async () => {
    if (!activePipeline || pipeline.status === 'running') return;

    updatePipeline(activePipeline.id, { status: 'running' });

    const runner = createPipelineRunner(pipeline.nodes, pipeline.edges, {
      simulationDelay: 800,
      onNodeStateChange: (nodeId, status) => {
        if (activePipeline) {
          const updatedNodes = pipeline.nodes.map((n) =>
            n.id === nodeId
              ? { ...n, data: { ...n.data, status } as StoreNode['data'] }
              : n
          );
          updatePipeline(activePipeline.id, { nodes: updatedNodes as StoreNode[] });
        }
      },
      onSignal: (signal) => {
        console.log('[Pipeline] Signal:', signal);
      },
      onOrder: (order) => {
        console.log('[Pipeline] Order:', order);
        emitBurst(window.innerWidth / 2, window.innerHeight / 2, 0.6);
      },
      onAlert: (alert) => {
        console.log('[Pipeline] Alert:', alert);
      },
      onComplete: (metrics) => {
        if (activePipeline) {
          updatePipeline(activePipeline.id, {
            status: 'idle',
            metrics: {
              signalsGenerated: metrics.signalsGenerated,
              ordersStaged: metrics.ordersStaged,
              runtime: metrics.runtime,
            },
          });
        }
      },
      onError: (error) => {
        console.error('[Pipeline] Error:', error);
      },
    });

    runnerRef.current = runner;

    try {
      await runner.run();
    } catch (error) {
      if (activePipeline) {
        updatePipeline(activePipeline.id, { status: 'error' });
      }
    }
  }, [activePipeline, pipeline.nodes, pipeline.edges, pipeline.status, updatePipeline, emitBurst]);

  // Stop pipeline
  const handleStop = useCallback(() => {
    runnerRef.current?.stop();
    if (activePipeline) {
      updatePipeline(activePipeline.id, { status: 'idle' });
    }
  }, [activePipeline, updatePipeline]);

  // Clear pipeline
  const handleClear = useCallback(() => {
    if (activePipeline) {
      updatePipeline(activePipeline.id, {
        nodes: [],
        edges: [],
        status: 'idle',
        metrics: { signalsGenerated: 0, ordersStaged: 0, runtime: 0 },
      });
    }
    setSelectedNode(null);
  }, [activePipeline, updatePipeline]);

  // Drag from palette
  const handlePaletteDragStart = useCallback(
    (e: React.DragEvent, nodeType: string) => {
      e.dataTransfer.setData('application/reactflow', nodeType);
      e.dataTransfer.effectAllowed = 'move';
    },
    []
  );

  // Calculate estimated cost
  const estimatedCost = useMemo(() => {
    return pipeline.nodes
      .filter((n) => n.data.type === 'agent')
      .reduce((sum, n) => sum + ((n.data as { cost?: number }).cost || 0), 0);
  }, [pipeline.nodes]);

  return (
    <Container>
      <Header>
        <TitleSection>
          <PipelineName
            value={pipeline.name}
            onChange={handleNameChange}
            placeholder="Pipeline Name"
          />
          <StatusBadge $status={pipeline.status}>{pipeline.status}</StatusBadge>
        </TitleSection>

        <Controls>
          {pipeline.status === 'running' ? (
            <ControlButton onClick={handleStop} $variant="danger">
              Stop
            </ControlButton>
          ) : (
            <ControlButton
              onClick={handleRun}
              $variant="primary"
              disabled={pipeline.nodes.length === 0}
            >
              Run
            </ControlButton>
          )}
          <ControlButton onClick={handleClear}>Clear</ControlButton>
        </Controls>
      </Header>

      <CanvasArea>
        <NodePalette>
          {paletteItems.map((item) => (
            <PaletteItem
              key={item.type}
              $color={item.color}
              draggable
              onDragStart={(e) => handlePaletteDragStart(e, item.type)}
            >
              <PaletteIcon>{item.icon}</PaletteIcon>
              {item.label}
            </PaletteItem>
          ))}
        </NodePalette>

        <ReactFlowProvider>
          <PipelineCanvas
            initialNodes={pipeline.nodes}
            initialEdges={pipeline.edges}
            onNodesChange={handleNodesChange}
            onEdgesChange={handleEdgesChange}
            onNodeSelect={handleNodeSelect}
            readOnly={pipeline.status === 'running'}
          />
        </ReactFlowProvider>
      </CanvasArea>

      <Footer>
        <MetricsRow>
          <Metric>
            <strong>{pipeline.nodes.length}</strong> nodes
          </Metric>
          <Metric>
            <strong>{pipeline.edges.length}</strong> edges
          </Metric>
          {pipeline.metrics && (
            <>
              <Metric>
                <strong>{pipeline.metrics.signalsGenerated}</strong> signals
              </Metric>
              <Metric>
                <strong>{pipeline.metrics.ordersStaged}</strong> orders
              </Metric>
            </>
          )}
        </MetricsRow>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <BillingPanel>
            <BillingItem>
              <BillingLabel>Est. Cost</BillingLabel>
              <BillingValue>${estimatedCost.toFixed(2)}/hr</BillingValue>
            </BillingItem>
            {pipeline.metrics && pipeline.metrics.runtime > 0 && (
              <>
                <BillingItem>
                  <BillingLabel>Runtime</BillingLabel>
                  <BillingValue>{(pipeline.metrics.runtime / 1000).toFixed(1)}s</BillingValue>
                </BillingItem>
                <BillingItem>
                  <BillingLabel>Session Cost</BillingLabel>
                  <BillingValue $negative={(pipeline.cost?.total || 0) > 0}>
                    ${((pipeline.cost?.compute || 0) + (estimatedCost * pipeline.metrics.runtime / 3600000)).toFixed(4)}
                  </BillingValue>
                </BillingItem>
              </>
            )}
          </BillingPanel>
          {selectedNode && (
            <SelectedNodeInfo>
              Selected: {selectedNode.data.label || selectedNode.id}
            </SelectedNodeInfo>
          )}
        </div>
      </Footer>
    </Container>
  );
}

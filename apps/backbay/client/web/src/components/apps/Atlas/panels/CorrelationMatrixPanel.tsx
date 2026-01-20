'use client';

/**
 * Correlation Matrix Panel
 *
 * Interactive heatmap showing correlations between instruments.
 * Uses Canvas 2D for rendering (fast, no WebGL overhead for simple heatmap).
 * Connects to atlasStore for correlation data.
 */

import { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import styled from 'styled-components';
import {
  useCorrelationMatrix,
  useAnomalies,
  useAtlasStore,
  type CorrelationAnomaly,
} from '@/state/atlasStore';
import { useFieldEmitters } from '@/providers/FieldBusProvider';

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  display: flex;
  flex-direction: column;
  height: 100%;
`;

const Header = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const Title = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const ViewToggle = styled.div`
  display: flex;
  gap: 4px;
`;

const ToggleButton = styled.button<{ $active: boolean }>`
  padding: 4px 8px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  background: ${({ $active, theme }) =>
    $active ? theme.colors.bgRaised : 'transparent'};
  border: 1px solid ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.borderMid};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.gold : theme.colors.textMuted};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.gold};
  }
`;

const HeatmapContainer = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const Canvas = styled.canvas`
  width: 100%;
  height: 100%;
`;

const Tooltip = styled.div<{ $x: number; $y: number; $visible: boolean }>`
  position: absolute;
  left: ${({ $x }) => $x}px;
  top: ${({ $y }) => $y}px;
  transform: translate(-50%, -100%);
  padding: 6px 10px;
  background: ${({ theme }) => theme.colors.bgRaised};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: 4px;
  pointer-events: none;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transition: opacity 0.15s ease;
  z-index: 100;
`;

const TooltipTitle = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  margin-bottom: 2px;
`;

const TooltipValue = styled.div<{ $value: number }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 12px;
  font-weight: 700;
  color: ${({ $value }) => {
    if ($value > 0.5) return '#2ecc71';
    if ($value < -0.5) return '#ff6b6b';
    return '#f1c40f';
  }};
`;

const AnomaliesList = styled.div`
  flex: 1;
  overflow-y: auto;
`;

const AnomalyRow = styled.div`
  display: flex;
  gap: 10px;
  padding: 10px 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  cursor: pointer;
  transition: background 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgRaised};
  }
`;

const AnomalyIcon = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 14px;
  color: #f1c40f;
`;

const AnomalyContent = styled.div`
  flex: 1;
`;

const AnomalyPair = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textBright};
  margin-bottom: 2px;
`;

const AnomalyMeta = styled.div`
  display: flex;
  gap: 12px;
`;

const MetaText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const DeltaText = styled.span<{ $significant: boolean }>`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  font-weight: 600;
  color: ${({ $significant }) => ($significant ? '#ff6b6b' : '#f1c40f')};
`;

const Footer = styled.div`
  display: flex;
  justify-content: space-between;
  padding: 6px 12px;
  background: ${({ theme }) => theme.colors.bgBase};
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const FooterText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex: 1;
  gap: 8px;
  padding: 24px;
`;

const GraphContainer = styled.div`
  flex: 1;
  position: relative;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.bgVoid};
`;

const GraphSvg = styled.svg`
  width: 100%;
  height: 100%;
`;

const EmptyText = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 11px;
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
`;

const ComputeButton = styled.button`
  padding: 8px 16px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.gold};
  color: ${({ theme }) => theme.colors.gold};
  cursor: pointer;
  transition: all 0.1s ease;

  &:hover {
    background: rgba(255, 215, 0, 0.1);
  }
`;

// =============================================================================
// Helpers
// =============================================================================

function correlationToColor(value: number): string {
  // Map correlation (-1 to 1) to color
  // Negative = red, Zero = yellow, Positive = green
  if (value > 0) {
    const intensity = Math.min(value, 1);
    const r = Math.floor(255 * (1 - intensity * 0.7));
    const g = Math.floor(200 + 55 * intensity);
    const b = Math.floor(100 * (1 - intensity));
    return `rgb(${r}, ${g}, ${b})`;
  } else {
    const intensity = Math.min(Math.abs(value), 1);
    const r = Math.floor(200 + 55 * intensity);
    const g = Math.floor(150 * (1 - intensity * 0.5));
    const b = Math.floor(100 * (1 - intensity));
    return `rgb(${r}, ${g}, ${b})`;
  }
}

function formatTime(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  return `${Math.floor(diff / 3600000)}h ago`;
}

// =============================================================================
// Force-Directed Graph Helpers
// =============================================================================

interface GraphNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface GraphEdge {
  source: string;
  target: string;
  weight: number; // Correlation value (-1 to 1)
}

function useForceSimulation(
  symbols: string[],
  correlations: number[][],
  containerWidth: number,
  containerHeight: number
) {
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const frameRef = useRef<number>(0);
  const nodesRef = useRef<GraphNode[]>([]);

  // Initialize or update nodes when symbols change
  useEffect(() => {
    if (symbols.length === 0 || containerWidth === 0 || containerHeight === 0) {
      setNodes([]);
      return;
    }

    // Initialize nodes in a circle
    const centerX = containerWidth / 2;
    const centerY = containerHeight / 2;
    const radius = Math.min(containerWidth, containerHeight) * 0.35;

    const newNodes: GraphNode[] = symbols.map((symbol, i) => {
      const angle = (i / symbols.length) * Math.PI * 2;
      return {
        id: symbol,
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius,
        vx: 0,
        vy: 0,
      };
    });

    nodesRef.current = newNodes;
    setNodes(newNodes);
  }, [symbols.join(','), containerWidth, containerHeight]);

  // Run force simulation
  useEffect(() => {
    if (nodesRef.current.length < 2 || correlations.length === 0) return;

    const centerX = containerWidth / 2;
    const centerY = containerHeight / 2;
    const alpha = 0.3;
    const alphaDecay = 0.02;
    let currentAlpha = alpha;

    const simulate = () => {
      if (currentAlpha < 0.001) return;

      const nodes = nodesRef.current;
      const n = nodes.length;

      // Apply forces
      for (let i = 0; i < n; i++) {
        // Center gravity
        nodes[i].vx += (centerX - nodes[i].x) * 0.01 * currentAlpha;
        nodes[i].vy += (centerY - nodes[i].y) * 0.01 * currentAlpha;

        // Repulsion between nodes
        for (let j = i + 1; j < n; j++) {
          const dx = nodes[j].x - nodes[i].x;
          const dy = nodes[j].y - nodes[i].y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const repulsion = 2000 / (dist * dist);

          nodes[i].vx -= (dx / dist) * repulsion * currentAlpha;
          nodes[i].vy -= (dy / dist) * repulsion * currentAlpha;
          nodes[j].vx += (dx / dist) * repulsion * currentAlpha;
          nodes[j].vy += (dy / dist) * repulsion * currentAlpha;

          // Attraction based on correlation (stronger correlation = closer)
          if (correlations[i] && correlations[i][j] !== undefined) {
            const corr = Math.abs(correlations[i][j]);
            const idealDist = 150 * (1 - corr * 0.7); // 45-150 range
            const attraction = (dist - idealDist) * 0.02 * corr;

            nodes[i].vx += (dx / dist) * attraction * currentAlpha;
            nodes[i].vy += (dy / dist) * attraction * currentAlpha;
            nodes[j].vx -= (dx / dist) * attraction * currentAlpha;
            nodes[j].vy -= (dy / dist) * attraction * currentAlpha;
          }
        }
      }

      // Apply velocities with damping
      for (let i = 0; i < n; i++) {
        nodes[i].vx *= 0.6;
        nodes[i].vy *= 0.6;
        nodes[i].x += nodes[i].vx;
        nodes[i].y += nodes[i].vy;

        // Boundary constraints
        const margin = 30;
        nodes[i].x = Math.max(margin, Math.min(containerWidth - margin, nodes[i].x));
        nodes[i].y = Math.max(margin, Math.min(containerHeight - margin, nodes[i].y));
      }

      currentAlpha -= alphaDecay;
      setNodes([...nodes]);
      frameRef.current = requestAnimationFrame(simulate);
    };

    frameRef.current = requestAnimationFrame(simulate);

    return () => {
      cancelAnimationFrame(frameRef.current);
    };
  }, [correlations, containerWidth, containerHeight]);

  // Build edges from correlations
  const edges: GraphEdge[] = useMemo(() => {
    const result: GraphEdge[] = [];
    const n = symbols.length;

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (correlations[i] && correlations[i][j] !== undefined) {
          const weight = correlations[i][j];
          // Only show edges with significant correlation
          if (Math.abs(weight) > 0.2) {
            result.push({
              source: symbols[i],
              target: symbols[j],
              weight,
            });
          }
        }
      }
    }

    return result;
  }, [symbols, correlations]);

  return { nodes, edges };
}

// =============================================================================
// Component
// =============================================================================

type ViewMode = 'heatmap' | 'graph' | 'anomalies';

interface CorrelationMatrixPanelProps {
  onPairClick?: (symbolA: string, symbolB: string) => void;
}

export function CorrelationMatrixPanel({ onPairClick }: CorrelationMatrixPanelProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('heatmap');
  const [tooltip, setTooltip] = useState<{
    x: number;
    y: number;
    visible: boolean;
    symbolA: string;
    symbolB: string;
    value: number;
  }>({ x: 0, y: 0, visible: false, symbolA: '', symbolB: '', value: 0 });
  const [graphDimensions, setGraphDimensions] = useState({ width: 0, height: 0 });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const graphContainerRef = useRef<HTMLDivElement>(null);

  const correlationMatrix = useCorrelationMatrix();
  const anomalies = useAnomalies();
  const watchlist = useAtlasStore((s) => s.watchlist);
  const computeCorrelationMatrix = useAtlasStore((s) => s.computeCorrelationMatrix);

  const { emitBurst, emitHover, emitHoverLeave } = useFieldEmitters();

  // Track graph container dimensions
  useEffect(() => {
    if (!graphContainerRef.current || viewMode !== 'graph') return;

    const updateDimensions = () => {
      if (graphContainerRef.current) {
        const rect = graphContainerRef.current.getBoundingClientRect();
        setGraphDimensions({ width: rect.width, height: rect.height });
      }
    };

    updateDimensions();

    const observer = new ResizeObserver(updateDimensions);
    observer.observe(graphContainerRef.current);

    return () => observer.disconnect();
  }, [viewMode]);

  // Force-directed graph
  const { nodes, edges } = useForceSimulation(
    correlationMatrix?.symbols || [],
    correlationMatrix?.values || [],
    graphDimensions.width,
    graphDimensions.height
  );

  // Create node position map for edge rendering
  const nodePositionMap = useMemo(() => {
    const map = new Map<string, { x: number; y: number }>();
    nodes.forEach((node) => map.set(node.id, { x: node.x, y: node.y }));
    return map;
  }, [nodes]);

  // Compute cell dimensions
  const cellInfo = useMemo(() => {
    if (!correlationMatrix) return null;
    const n = correlationMatrix.symbols.length;
    return { n, symbols: correlationMatrix.symbols };
  }, [correlationMatrix]);

  // Draw heatmap
  useEffect(() => {
    if (!canvasRef.current || !containerRef.current || !correlationMatrix) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    // Set canvas size
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const { symbols, values } = correlationMatrix;
    const n = symbols.length;
    if (n === 0) return;

    // Calculate dimensions
    const labelWidth = 60;
    const labelHeight = 40;
    const availableWidth = rect.width - labelWidth;
    const availableHeight = rect.height - labelHeight;
    const cellSize = Math.min(availableWidth / n, availableHeight / n, 50);

    // Clear canvas
    ctx.fillStyle = '#0a0a0f';
    ctx.fillRect(0, 0, rect.width, rect.height);

    // Draw cells
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const x = labelWidth + j * cellSize;
        const y = labelHeight + i * cellSize;
        const value = values[i][j];

        ctx.fillStyle = correlationToColor(value);
        ctx.fillRect(x + 1, y + 1, cellSize - 2, cellSize - 2);

        // Draw value text for diagonal
        if (i === j) {
          ctx.fillStyle = '#fff';
          ctx.font = '9px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('1.0', x + cellSize / 2, y + cellSize / 2);
        }
      }
    }

    // Draw column labels (top)
    ctx.fillStyle = '#888';
    ctx.font = '9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let j = 0; j < n; j++) {
      const x = labelWidth + j * cellSize + cellSize / 2;
      const label = symbols[j].length > 6 ? symbols[j].slice(0, 5) + '..' : symbols[j];
      ctx.save();
      ctx.translate(x, labelHeight - 4);
      ctx.rotate(-Math.PI / 4);
      ctx.fillText(label, 0, 0);
      ctx.restore();
    }

    // Draw row labels (left)
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < n; i++) {
      const y = labelHeight + i * cellSize + cellSize / 2;
      const label = symbols[i].length > 6 ? symbols[i].slice(0, 5) + '..' : symbols[i];
      ctx.fillText(label, labelWidth - 4, y);
    }
  }, [correlationMatrix]);

  // Handle mouse events
  const handleMouseMove = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!correlationMatrix || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const { symbols, values } = correlationMatrix;
    const n = symbols.length;
    if (n === 0) return;

    const labelWidth = 60;
    const labelHeight = 40;
    const availableWidth = rect.width - labelWidth;
    const availableHeight = rect.height - labelHeight;
    const cellSize = Math.min(availableWidth / n, availableHeight / n, 50);

    const col = Math.floor((x - labelWidth) / cellSize);
    const row = Math.floor((y - labelHeight) / cellSize);

    if (col >= 0 && col < n && row >= 0 && row < n) {
      setTooltip({
        x: event.clientX - rect.left,
        y: event.clientY - rect.top - 10,
        visible: true,
        symbolA: symbols[row],
        symbolB: symbols[col],
        value: values[row][col],
      });
      emitHover(event.clientX, event.clientY, 'probe');
    } else {
      setTooltip((prev) => ({ ...prev, visible: false }));
    }
  }, [correlationMatrix, emitHover]);

  const handleMouseLeave = useCallback(() => {
    setTooltip((prev) => ({ ...prev, visible: false }));
    emitHoverLeave();
  }, [emitHoverLeave]);

  const handleClick = useCallback((event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!correlationMatrix || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    const { symbols } = correlationMatrix;
    const n = symbols.length;
    if (n === 0) return;

    const labelWidth = 60;
    const labelHeight = 40;
    const availableWidth = rect.width - labelWidth;
    const availableHeight = rect.height - labelHeight;
    const cellSize = Math.min(availableWidth / n, availableHeight / n, 50);

    const col = Math.floor((x - labelWidth) / cellSize);
    const row = Math.floor((y - labelHeight) / cellSize);

    if (col >= 0 && col < n && row >= 0 && row < n) {
      onPairClick?.(symbols[row], symbols[col]);
      emitBurst(event.clientX, event.clientY, 0.5);
    }
  }, [correlationMatrix, onPairClick, emitBurst]);

  const handleCompute = useCallback(() => {
    computeCorrelationMatrix(watchlist);
  }, [computeCorrelationMatrix, watchlist]);

  const handleAnomalyClick = useCallback((anomaly: CorrelationAnomaly, event: React.MouseEvent) => {
    onPairClick?.(anomaly.symbolA, anomaly.symbolB);
    emitBurst(event.clientX, event.clientY, 0.6);
  }, [onPairClick, emitBurst]);

  return (
    <Container>
      <Header>
        <Title>Correlation Matrix</Title>
        <ViewToggle>
          <ToggleButton $active={viewMode === 'heatmap'} onClick={() => setViewMode('heatmap')}>
            HEAT
          </ToggleButton>
          <ToggleButton $active={viewMode === 'graph'} onClick={() => setViewMode('graph')}>
            GRAPH
          </ToggleButton>
          <ToggleButton $active={viewMode === 'anomalies'} onClick={() => setViewMode('anomalies')}>
            ANOM ({anomalies.length})
          </ToggleButton>
        </ViewToggle>
      </Header>

      {viewMode === 'heatmap' ? (
        correlationMatrix && correlationMatrix.symbols.length > 0 ? (
          <HeatmapContainer ref={containerRef}>
            <Canvas
              ref={canvasRef}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseLeave}
              onClick={handleClick}
            />
            <Tooltip
              $x={tooltip.x}
              $y={tooltip.y}
              $visible={tooltip.visible}
            >
              <TooltipTitle>{tooltip.symbolA} × {tooltip.symbolB}</TooltipTitle>
              <TooltipValue $value={tooltip.value}>
                ρ = {tooltip.value.toFixed(3)}
              </TooltipValue>
            </Tooltip>
          </HeatmapContainer>
        ) : (
          <EmptyState>
            <EmptyText>
              No correlation data yet.
              <br />
              Need price history to compute correlations.
            </EmptyText>
            <ComputeButton onClick={handleCompute}>
              Compute Matrix
            </ComputeButton>
          </EmptyState>
        )
      ) : viewMode === 'graph' ? (
        correlationMatrix && correlationMatrix.symbols.length > 0 ? (
          <GraphContainer ref={graphContainerRef}>
            <GraphSvg>
              {/* Edges */}
              {edges.map((edge) => {
                const source = nodePositionMap.get(edge.source);
                const target = nodePositionMap.get(edge.target);
                if (!source || !target) return null;

                const strokeColor = edge.weight > 0
                  ? `rgba(46, 204, 113, ${Math.abs(edge.weight)})`
                  : `rgba(255, 107, 107, ${Math.abs(edge.weight)})`;
                const strokeWidth = 1 + Math.abs(edge.weight) * 2;

                return (
                  <line
                    key={`${edge.source}-${edge.target}`}
                    x1={source.x}
                    y1={source.y}
                    x2={target.x}
                    y2={target.y}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeOpacity={0.6}
                    onClick={(e) => {
                      onPairClick?.(edge.source, edge.target);
                      emitBurst(e.clientX, e.clientY, 0.5);
                    }}
                    style={{ cursor: 'pointer' }}
                  />
                );
              })}
              {/* Nodes */}
              {nodes.map((node) => (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  style={{ cursor: 'pointer' }}
                  onClick={(e) => {
                    emitBurst(e.clientX, e.clientY, 0.4);
                  }}
                  onMouseMove={(e) => emitHover(e.clientX, e.clientY, 'probe')}
                  onMouseLeave={emitHoverLeave}
                >
                  <circle
                    r={16}
                    fill="#1a1a2e"
                    stroke="#d4a84b"
                    strokeWidth={2}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fill="#d4a84b"
                    fontSize={8}
                    fontFamily="monospace"
                    fontWeight={600}
                  >
                    {node.id.length > 6 ? node.id.slice(0, 5) + '..' : node.id}
                  </text>
                </g>
              ))}
            </GraphSvg>
          </GraphContainer>
        ) : (
          <EmptyState>
            <EmptyText>
              No correlation data yet.
              <br />
              Need price history to compute correlations.
            </EmptyText>
            <ComputeButton onClick={handleCompute}>
              Compute Matrix
            </ComputeButton>
          </EmptyState>
        )
      ) : (
        <AnomaliesList>
          {anomalies.length === 0 ? (
            <EmptyState>
              <EmptyText>
                No correlation anomalies detected.
                <br />
                Anomalies appear when correlations deviate from baseline.
              </EmptyText>
            </EmptyState>
          ) : (
            anomalies.map((anomaly, i) => (
              <AnomalyRow
                key={`${anomaly.symbolA}-${anomaly.symbolB}-${i}`}
                onClick={(e) => handleAnomalyClick(anomaly, e)}
              >
                <AnomalyIcon>~</AnomalyIcon>
                <AnomalyContent>
                  <AnomalyPair>{anomaly.symbolA} × {anomaly.symbolB}</AnomalyPair>
                  <AnomalyMeta>
                    <MetaText>{formatTime(anomaly.timestamp)}</MetaText>
                    <MetaText>baseline: {anomaly.baseline.toFixed(2)}</MetaText>
                    <MetaText>current: {anomaly.current.toFixed(2)}</MetaText>
                    <DeltaText $significant={Math.abs(anomaly.delta) > 0.3}>
                      Δ {anomaly.delta > 0 ? '+' : ''}{anomaly.delta.toFixed(2)}
                    </DeltaText>
                  </AnomalyMeta>
                </AnomalyContent>
              </AnomalyRow>
            ))
          )}
        </AnomaliesList>
      )}

      <Footer>
        <FooterText>
          {correlationMatrix
            ? `${correlationMatrix.symbols.length} ASSETS`
            : 'NO DATA'}
        </FooterText>
        <FooterText>
          {correlationMatrix
            ? `UPD: ${formatTime(correlationMatrix.lastUpdate)}`
            : ''}
        </FooterText>
      </Footer>
    </Container>
  );
}

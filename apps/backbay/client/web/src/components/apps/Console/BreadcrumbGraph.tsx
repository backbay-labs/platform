'use client';

/**
 * BreadcrumbGraph
 *
 * Mini node-graph popup that appears when hovering over a breadcrumb segment.
 * Shows items at that level plus their connections.
 * Clicking any node navigates directly to it.
 *
 * Design spec: lines 201-224
 */

import { useMemo, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import {
  useNexusStore,
  type NexusItem,
  type NexusCluster,
  type NexusItemType,
} from '@/state/nexusStore';

// -----------------------------------------------------------------------------
// Animation Keyframes
// -----------------------------------------------------------------------------

const fadeIn = keyframes`
  from {
    opacity: 0;
    transform: translateY(4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
`;

// -----------------------------------------------------------------------------
// Styled Components
// -----------------------------------------------------------------------------

const GraphContainer = styled.div`
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  margin-top: 8px;
  min-width: 280px;
  max-width: 400px;
  padding: 16px;
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderMid};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5);
  animation: ${fadeIn} 0.15s ease-out;
  z-index: 200;

  /* Connector arrow */
  &::before {
    content: '';
    position: absolute;
    top: -6px;
    left: 50%;
    transform: translateX(-50%);
    width: 12px;
    height: 12px;
    background: ${({ theme }) => theme.colors.bgSurface};
    border-left: 1px solid ${({ theme }) => theme.colors.borderMid};
    border-top: 1px solid ${({ theme }) => theme.colors.borderMid};
    transform: translateX(-50%) rotate(45deg);
  }
`;

const GraphHeader = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ClusterIcon = styled.div<{ $color: string }>`
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: ${({ $color }) => $color}22;
  border: 1px solid ${({ $color }) => $color}44;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: ${({ $color }) => $color};
`;

const ClusterName = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: ${({ theme }) => theme.fontWeights.semibold};
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textBase};
`;

const ItemCount = styled.span`
  margin-left: auto;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

const GraphArea = styled.div`
  position: relative;
  min-height: 120px;
  max-height: 200px;
  overflow: hidden;
`;

const NodesGrid = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  justify-content: center;
`;

const NodeCard = styled.button<{ $color: string; $isActive: boolean }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: ${({ $isActive, $color, theme }) =>
    $isActive ? `${$color}15` : theme.colors.bgRaised};
  border: 1px solid ${({ $isActive, $color, theme }) =>
    $isActive ? $color : theme.colors.borderSubtle};
  border-radius: ${({ theme }) => theme.spacing.borderRadius};
  cursor: pointer;
  transition: all 0.15s ease;
  max-width: 160px;
  min-width: 100px;

  &:hover {
    background: ${({ $color }) => $color}15;
    border-color: ${({ $color }) => $color};
    transform: translateY(-1px);
  }

  &:active {
    transform: translateY(0);
  }
`;

const NodeDot = styled.div<{ $color: string; $status: string }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  flex-shrink: 0;
  box-shadow: ${({ $status, $color }) =>
    $status === 'active' || $status === 'running'
      ? `0 0 8px ${$color}`
      : 'none'};
`;

const NodeLabel = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textBase};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  text-align: left;
`;

const NodeType = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: 9px;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  color: ${({ theme }) => theme.colors.textMuted};
  flex-shrink: 0;
`;

const ConnectionsSection = styled.div`
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.borderSubtle};
`;

const ConnectionsLabel = styled.div`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  margin-bottom: 8px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
`;

const ConnectionItem = styled.div<{ $color: string }>`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 10px;
  background: ${({ theme }) => theme.colors.bgVoid};
  border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  border-radius: 4px;
  margin-bottom: 6px;

  &:last-child {
    margin-bottom: 0;
  }
`;

const ConnectionLine = styled.div<{ $color: string }>`
  width: 20px;
  height: 2px;
  background: linear-gradient(
    90deg,
    ${({ $color }) => $color},
    transparent
  );
`;

const ConnectionTarget = styled.span`
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textDim};
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 24px;
  font-family: ${({ theme }) => theme.fonts.mono};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  color: ${({ theme }) => theme.colors.textMuted};
`;

// -----------------------------------------------------------------------------
// Type Helpers
// -----------------------------------------------------------------------------

const TYPE_COLORS: Record<NexusItemType, string> = {
  cluster: '#9966ff',
  terminal: '#d4a84b',
  'browser-tab': '#4a6fa5',
  'agent-task': '#00f0ff',
  industry: '#00ff88',
  workcell: '#ff6b9d',
  trade: '#ffaa00',
  index: '#888888',
  'app-window': '#6ca0dc',
};

const CLUSTER_TYPE_COLORS: Record<NexusCluster['type'], string> = {
  workspace: '#d4a84b',
  project: '#00f0ff',
  custom: '#4a6fa5',
};

const CLUSTER_ICONS: Record<NexusCluster['type'], string> = {
  workspace: '\u25A1',
  project: '\u25B3',
  custom: '\u25C7',
};

const formatItemType = (type: NexusItemType): string => {
  return type.replace('-', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};

// -----------------------------------------------------------------------------
// Props
// -----------------------------------------------------------------------------

export interface BreadcrumbGraphProps {
  /** The cluster to display */
  cluster: NexusCluster;
  /** Current focused item ID (if any) */
  focusedItemId?: string | null;
  /** Callback when a node is clicked */
  onNodeClick?: (itemId: string) => void;
  /** Callback when a cluster is clicked (to sprawl it) */
  onClusterClick?: (clusterId: string) => void;
}

// -----------------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------------

export function BreadcrumbGraph({
  cluster,
  focusedItemId,
  onNodeClick,
  onClusterClick,
}: BreadcrumbGraphProps) {
  const items = useNexusStore((s) => s.items);
  const clusters = useNexusStore((s) => s.clusters);

  // Get items in this cluster
  const clusterItems = useMemo(() => {
    return cluster.items
      .map((id) => items[id])
      .filter((item): item is NexusItem => item !== undefined);
  }, [cluster.items, items]);

  // Find cross-cluster connections
  const crossClusterConnections = useMemo(() => {
    const connections: Array<{
      fromId: string;
      fromTitle: string;
      toId: string;
      toTitle: string;
      toCluster: string;
      type: string;
      color: string;
    }> = [];

    clusterItems.forEach((item) => {
      item.connections?.forEach((conn) => {
        const targetItem = items[conn.targetId];
        if (targetItem && targetItem.clusterId !== cluster.id) {
          const targetCluster = targetItem.clusterId
            ? clusters[targetItem.clusterId]
            : null;
          connections.push({
            fromId: item.id,
            fromTitle: item.title,
            toId: conn.targetId,
            toTitle: targetItem.title,
            toCluster: targetCluster?.name ?? 'Unknown',
            type: conn.type,
            color: item.color ?? TYPE_COLORS[item.type] ?? '#888888',
          });
        }
      });
    });

    return connections;
  }, [clusterItems, items, clusters, cluster.id]);

  const handleNodeClick = useCallback(
    (itemId: string) => {
      onNodeClick?.(itemId);
    },
    [onNodeClick]
  );

  const handleClusterHeaderClick = useCallback(() => {
    onClusterClick?.(cluster.id);
  }, [cluster.id, onClusterClick]);

  const clusterColor = cluster.color ?? CLUSTER_TYPE_COLORS[cluster.type];
  const clusterIcon = CLUSTER_ICONS[cluster.type];

  if (clusterItems.length === 0) {
    return (
      <GraphContainer onClick={(e) => e.stopPropagation()}>
        <GraphHeader onClick={handleClusterHeaderClick} style={{ cursor: 'pointer' }}>
          <ClusterIcon $color={clusterColor}>{clusterIcon}</ClusterIcon>
          <ClusterName>{cluster.name}</ClusterName>
        </GraphHeader>
        <EmptyState>No items in this cluster</EmptyState>
      </GraphContainer>
    );
  }

  return (
    <GraphContainer onClick={(e) => e.stopPropagation()}>
      <GraphHeader onClick={handleClusterHeaderClick} style={{ cursor: 'pointer' }}>
        <ClusterIcon $color={clusterColor}>{clusterIcon}</ClusterIcon>
        <ClusterName>{cluster.name}</ClusterName>
        <ItemCount>{clusterItems.length} items</ItemCount>
      </GraphHeader>

      <GraphArea>
        <NodesGrid>
          {clusterItems.slice(0, 8).map((item) => {
            const itemColor = item.color ?? TYPE_COLORS[item.type] ?? '#888888';
            const isActive = focusedItemId === item.id;

            return (
              <NodeCard
                key={item.id}
                $color={itemColor}
                $isActive={isActive}
                onClick={() => handleNodeClick(item.id)}
                title={`${item.title} - ${formatItemType(item.type)}`}
              >
                <NodeDot $color={itemColor} $status={item.status} />
                <NodeLabel>{item.title}</NodeLabel>
                <NodeType>{item.type.split('-')[0]}</NodeType>
              </NodeCard>
            );
          })}
          {clusterItems.length > 8 && (
            <NodeCard
              $color="#666666"
              $isActive={false}
              onClick={handleClusterHeaderClick}
            >
              <NodeDot $color="#666666" $status="idle" />
              <NodeLabel>+{clusterItems.length - 8} more</NodeLabel>
            </NodeCard>
          )}
        </NodesGrid>
      </GraphArea>

      {crossClusterConnections.length > 0 && (
        <ConnectionsSection>
          <ConnectionsLabel>
            Cross-cluster ({crossClusterConnections.length})
          </ConnectionsLabel>
          {crossClusterConnections.slice(0, 3).map((conn, index) => (
            <ConnectionItem key={`${conn.fromId}-${conn.toId}-${index}`} $color={conn.color}>
              <NodeDot $color={conn.color} $status="idle" />
              <ConnectionTarget>{conn.fromTitle}</ConnectionTarget>
              <ConnectionLine $color={conn.color} />
              <ConnectionTarget>
                {conn.toTitle} <span style={{ opacity: 0.6 }}>({conn.toCluster})</span>
              </ConnectionTarget>
            </ConnectionItem>
          ))}
          {crossClusterConnections.length > 3 && (
            <ConnectionItem $color="#666666">
              <ConnectionTarget style={{ opacity: 0.6 }}>
                +{crossClusterConnections.length - 3} more connections
              </ConnectionTarget>
            </ConnectionItem>
          )}
        </ConnectionsSection>
      )}
    </GraphContainer>
  );
}

export default BreadcrumbGraph;

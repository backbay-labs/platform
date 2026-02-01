'use client';

/**
 * IndustryGraph
 *
 * 3D graph visualization of industries and workcells using bb-ui Graph3D.
 */

import { useRef, useCallback, useMemo } from 'react';
import { Graph3D, type Graph3DHandle, type GraphNodeId } from '@backbay/bb-ui';
import type { Industry, Workcell, SystemNode } from './types';
import { createGraphSnapshot } from './types';

// Default system nodes (KDOT, AEGIS)
const DEFAULT_SYSTEM_NODES: SystemNode[] = [
  { id: 'kdot', type: 'kdot', name: 'KDOT', status: 'online' },
  { id: 'aegis', type: 'aegis', name: 'AEGIS', status: 'online' },
];

export interface IndustryGraphProps {
  industries: Industry[];
  workcells: Workcell[];
  systemNodes?: SystemNode[];

  // Selection
  selectedNodeId?: string | null;
  onNodeSelect?: (nodeId: string | null, category: string) => void;

  // Actions
  onNodeDoubleClick?: (nodeId: string, category: string) => void;

  // Layout
  layout?: 'fibonacci' | 'force' | 'ring';

  // Visual options
  dimUnhighlighted?: boolean;
  embedMode?: boolean;
}

export function IndustryGraph({
  industries,
  workcells,
  systemNodes = DEFAULT_SYSTEM_NODES,
  selectedNodeId,
  onNodeSelect,
  onNodeDoubleClick,
  layout = 'fibonacci',
  dimUnhighlighted = true,
  embedMode = true,
}: IndustryGraphProps) {
  const graphRef = useRef<Graph3DHandle>(null);

  // Build graph snapshot from data
  const graph = useMemo(() => {
    // Create connections: all industries connect to KDOT and AEGIS
    const connections: { source: string; target: string; type: string }[] = [];

    industries.forEach(industry => {
      // Connect to verification nodes
      connections.push({ source: industry.id, target: 'kdot', type: 'requires' });
      connections.push({ source: industry.id, target: 'aegis', type: 'requires' });
    });

    // Connect workcells to industries they're associated with
    workcells.forEach(wc => {
      // For now, connect active workcells to all active industries
      industries
        .filter(ind => ind.status === 'active')
        .forEach(ind => {
          connections.push({ source: wc.id, target: ind.id, type: 'relates' });
        });
    });

    return createGraphSnapshot(industries, workcells, systemNodes, connections);
  }, [industries, workcells, systemNodes]);

  // Handle node click
  const handleNodeClick = useCallback((id: GraphNodeId) => {
    const node = graph.nodes.find(n => n.id === id);
    if (node) {
      onNodeSelect?.(id, node.category || 'unknown');

      // Focus camera on clicked node
      graphRef.current?.focusNode(id, { animateCamera: false });
    }
  }, [graph.nodes, onNodeSelect]);

  // Handle node double-click (open terminal)
  const handleNodeDoubleClick = useCallback((id: GraphNodeId) => {
    const node = graph.nodes.find(n => n.id === id);
    if (node) {
      onNodeDoubleClick?.(id, node.category || 'unknown');
    }
  }, [graph.nodes, onNodeDoubleClick]);

  // Handle background click (deselect)
  const handleBackgroundClick = useCallback(() => {
    onNodeSelect?.(null, '');
  }, [onNodeSelect]);

  // Determine which nodes to highlight based on selection
  const highlightedNodeIds = useMemo(() => {
    if (!selectedNodeId) return [];

    // Highlight connected nodes
    const connected = new Set<string>();
    connected.add(selectedNodeId);

    graph.edges.forEach(edge => {
      if (edge.source === selectedNodeId) connected.add(edge.target);
      if (edge.target === selectedNodeId) connected.add(edge.source);
    });

    return Array.from(connected);
  }, [selectedNodeId, graph.edges]);

  return (
    <Graph3D
      ref={graphRef}
      graph={graph}
      selectedNodeId={selectedNodeId}
      highlightedNodeIds={highlightedNodeIds}
      dimUnhighlighted={dimUnhighlighted}
      layout={layout}
      layoutOptions={{
        spacing: 2.5,
        radius: 4,
      }}
      onNodeClick={handleNodeClick}
      onNodeDoubleClick={handleNodeDoubleClick}
      onBackgroundClick={handleBackgroundClick}
      maxNodeCountForLabels={50}
      embedMode={embedMode}
    />
  );
}

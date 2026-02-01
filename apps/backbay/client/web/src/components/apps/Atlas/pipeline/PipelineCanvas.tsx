'use client';

/**
 * Pipeline Canvas
 *
 * React Flow wrapper for the visual pipeline composer.
 * Styled to match Backbay dark aesthetic.
 */

import { useCallback, useState, useMemo } from 'react';
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type Node,
  type Edge,
  type OnNodesChange,
  type OnEdgesChange,
  type OnConnect,
  type NodeTypes,
  type EdgeTypes,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import styled from 'styled-components';

import { SourceNode } from './nodes/SourceNode';
import { AgentNode } from './nodes/AgentNode';
import { TransformNode } from './nodes/TransformNode';
import { SinkNode } from './nodes/SinkNode';
import { DataEdge } from './edges/DataEdge';
import { validateConnection, type PortType } from './validation/portTypes';

// =============================================================================
// Types
// =============================================================================

export interface PipelineNodeData {
  label: string;
  type: 'source' | 'agent' | 'transform' | 'sink';
  config?: Record<string, unknown>;
  status?: 'idle' | 'running' | 'error' | 'success';
  portType?: PortType;
  // Allow additional properties for specific node types
  [key: string]: unknown;
}

export interface PipelineNode extends Node {
  data: PipelineNodeData;
}

export interface PipelineEdge extends Edge {
  data?: {
    dataType?: PortType;
    animated?: boolean;
  };
}

export interface PipelineCanvasProps {
  initialNodes?: PipelineNode[];
  initialEdges?: PipelineEdge[];
  onNodesChange?: (nodes: PipelineNode[]) => void;
  onEdgesChange?: (edges: PipelineEdge[]) => void;
  onNodeSelect?: (node: PipelineNode | null) => void;
  readOnly?: boolean;
}

// =============================================================================
// Styled Components
// =============================================================================

const Container = styled.div`
  width: 100%;
  height: 100%;
  background: ${({ theme }) => theme.colors.bgVoid};

  /* Override React Flow default styles */
  .react-flow__background {
    background: ${({ theme }) => theme.colors.bgVoid};
  }

  .react-flow__controls {
    background: ${({ theme }) => theme.colors.bgRaised};
    border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
    border-radius: 4px;

    button {
      background: ${({ theme }) => theme.colors.bgRaised};
      border-color: ${({ theme }) => theme.colors.borderSubtle};
      color: ${({ theme }) => theme.colors.textMuted};

      &:hover {
        background: ${({ theme }) => theme.colors.bgSurface};
        color: ${({ theme }) => theme.colors.gold};
      }

      svg {
        fill: currentColor;
      }
    }
  }

  .react-flow__minimap {
    background: ${({ theme }) => theme.colors.bgRaised};
    border: 1px solid ${({ theme }) => theme.colors.borderSubtle};
    border-radius: 4px;
  }

  .react-flow__attribution {
    display: none;
  }

  /* Selection styling */
  .react-flow__node.selected {
    box-shadow: 0 0 0 2px ${({ theme }) => theme.colors.gold};
  }

  /* Edge styling */
  .react-flow__edge-path {
    stroke: ${({ theme }) => theme.colors.borderMid};
    stroke-width: 2;
  }

  .react-flow__edge.selected .react-flow__edge-path,
  .react-flow__edge:hover .react-flow__edge-path {
    stroke: ${({ theme }) => theme.colors.gold};
  }
`;

// =============================================================================
// Node and Edge Types
// =============================================================================

const nodeTypes: NodeTypes = {
  source: SourceNode,
  agent: AgentNode,
  transform: TransformNode,
  sink: SinkNode,
};

const edgeTypes: EdgeTypes = {
  data: DataEdge,
};

// =============================================================================
// Default Theme Config
// =============================================================================

const defaultEdgeOptions = {
  type: 'data',
  animated: true,
  style: {
    stroke: '#333',
    strokeWidth: 2,
  },
};

const proOptions = { hideAttribution: true };

// =============================================================================
// Component
// =============================================================================

export function PipelineCanvas({
  initialNodes = [],
  initialEdges = [],
  onNodesChange: onNodesChangeCallback,
  onEdgesChange: onEdgesChangeCallback,
  onNodeSelect,
  readOnly = false,
}: PipelineCanvasProps) {
  const [nodes, setNodes] = useState<PipelineNode[]>(initialNodes);
  const [edges, setEdges] = useState<PipelineEdge[]>(initialEdges);

  // Handle node changes
  const onNodesChange: OnNodesChange = useCallback(
    (changes) => {
      setNodes((nds) => {
        const updated = applyNodeChanges(changes, nds) as PipelineNode[];
        onNodesChangeCallback?.(updated);
        return updated;
      });
    },
    [onNodesChangeCallback]
  );

  // Handle edge changes
  const onEdgesChange: OnEdgesChange = useCallback(
    (changes) => {
      setEdges((eds) => {
        const updated = applyEdgeChanges(changes, eds) as PipelineEdge[];
        onEdgesChangeCallback?.(updated);
        return updated;
      });
    },
    [onEdgesChangeCallback]
  );

  // Handle new connections with port validation
  const onConnect: OnConnect = useCallback(
    (params) => {
      if (readOnly) return;

      // Get source and target nodes
      const sourceNode = nodes.find((n) => n.id === params.source);
      const targetNode = nodes.find((n) => n.id === params.target);

      if (!sourceNode || !targetNode) return;

      // Validate connection
      const isValid = validateConnection(
        sourceNode.data.type,
        targetNode.data.type,
        params.sourceHandle || 'output',
        params.targetHandle || 'input'
      );

      if (!isValid) {
        console.warn('[Pipeline] Invalid connection:', params);
        return;
      }

      setEdges((eds) => {
        const newEdge: PipelineEdge = {
          ...params,
          id: `${params.source}-${params.target}`,
          type: 'data',
          animated: true,
          data: {
            dataType: sourceNode.data.portType || 'any',
          },
        };
        const updated = addEdge(newEdge, eds) as PipelineEdge[];
        onEdgesChangeCallback?.(updated);
        return updated;
      });
    },
    [nodes, readOnly, onEdgesChangeCallback]
  );

  // Handle node selection
  const onNodeClick = useCallback(
    (_event: React.MouseEvent, node: Node) => {
      onNodeSelect?.(node as PipelineNode);
    },
    [onNodeSelect]
  );

  const onPaneClick = useCallback(() => {
    onNodeSelect?.(null);
  }, [onNodeSelect]);

  // Minimap node color
  const getMinimapNodeColor = useCallback((node: Node) => {
    const pipelineNode = node as PipelineNode;
    switch (pipelineNode.data.type) {
      case 'source':
        return '#ffd700'; // Gold
      case 'agent':
        return '#00bcd4'; // Cyan
      case 'transform':
        return '#ffffff'; // White
      case 'sink':
        return '#2ecc71'; // Green
      default:
        return '#666666';
    }
  }, []);

  return (
    <Container>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={readOnly ? undefined : onNodesChange}
        onEdgesChange={readOnly ? undefined : onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onPaneClick={onPaneClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        defaultEdgeOptions={defaultEdgeOptions}
        proOptions={proOptions}
        fitView
        snapToGrid
        snapGrid={[16, 16]}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        elementsSelectable={true}
        panOnScroll
        selectionOnDrag
        panOnDrag={[1, 2]} // Middle and right mouse button
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={16}
          size={1}
          color="#222"
        />
        <Controls showInteractive={!readOnly} />
        <MiniMap
          nodeColor={getMinimapNodeColor}
          maskColor="rgba(0, 0, 0, 0.8)"
          style={{
            backgroundColor: '#0a0a0a',
          }}
        />
      </ReactFlow>
    </Container>
  );
}

export default PipelineCanvas;

/**
 * Industry Graph Types
 *
 * Types for visualizing industries and workcells as a 3D graph.
 */

import type { GraphNode, GraphEdge, GraphSnapshot } from '@backbay/bb-ui';

// -----------------------------------------------------------------------------
// Industry Types
// -----------------------------------------------------------------------------

export type IndustryType = 'api' | 'agent' | 'kernel' | 'pipeline' | 'custom';
export type IndustryStatus = 'active' | 'idle' | 'deploying' | 'error';

export interface Industry {
  id: string;
  name: string;
  type: IndustryType;
  status: IndustryStatus;
  description?: string;
  endpoint?: string;
  createdAt: string;
  // Connections to other nodes
  connectedWorkcells?: string[];
  connectedNodes?: string[]; // KDOT, AEGIS, etc.
}

// -----------------------------------------------------------------------------
// Workcell Types (from existing terminal store)
// -----------------------------------------------------------------------------

export type WorkcellStatus = 'idle' | 'active' | 'locked';

export interface Workcell {
  id: string;
  path: string;
  branch?: string;
  status: WorkcellStatus;
}

// -----------------------------------------------------------------------------
// System Node Types (KDOT, AEGIS, etc.)
// -----------------------------------------------------------------------------

export type SystemNodeType = 'kdot' | 'aegis' | 'relay' | 'storage';

export interface SystemNode {
  id: string;
  type: SystemNodeType;
  name: string;
  status: 'online' | 'degraded' | 'offline';
}

// -----------------------------------------------------------------------------
// Graph Node Categories
// -----------------------------------------------------------------------------

export type NodeCategory = 'industry' | 'workcell' | 'system';

// -----------------------------------------------------------------------------
// Visual Configuration
// -----------------------------------------------------------------------------

export interface NodeVisualConfig {
  color: string;
  emissive?: string;
  emissiveIntensity?: number;
  shape: 'sphere' | 'octahedron' | 'icosahedron' | 'box' | 'torus';
  size: number;
  pulse?: boolean;
}

/** Visual mapping for industry types */
export const INDUSTRY_VISUALS: Record<IndustryType, NodeVisualConfig> = {
  api: {
    color: '#d4a84b', // gold
    emissive: '#d4a84b',
    emissiveIntensity: 0.3,
    shape: 'octahedron',
    size: 0.5,
  },
  agent: {
    color: '#ff6b9d', // pink
    emissive: '#ff6b9d',
    emissiveIntensity: 0.25,
    shape: 'icosahedron',
    size: 0.45,
  },
  kernel: {
    color: '#00f0ff', // cyan
    emissive: '#00f0ff',
    emissiveIntensity: 0.3,
    shape: 'octahedron',
    size: 0.55,
  },
  pipeline: {
    color: '#a67c35', // goldDim
    emissive: '#a67c35',
    emissiveIntensity: 0.2,
    shape: 'box',
    size: 0.4,
  },
  custom: {
    color: '#cccccc',
    shape: 'sphere',
    size: 0.4,
  },
};

/** Visual mapping for industry statuses */
export const INDUSTRY_STATUS_MODIFIERS: Record<IndustryStatus, { opacity: number; pulse: boolean }> = {
  active: { opacity: 1.0, pulse: true },
  idle: { opacity: 0.6, pulse: false },
  deploying: { opacity: 0.8, pulse: true },
  error: { opacity: 1.0, pulse: true },
};

/** Visual mapping for workcell status */
export const WORKCELL_VISUALS: NodeVisualConfig = {
  color: '#4a6fa5', // steel
  emissive: '#4a6fa5',
  emissiveIntensity: 0.15,
  shape: 'sphere',
  size: 0.35,
};

export const WORKCELL_STATUS_MODIFIERS: Record<WorkcellStatus, { opacity: number; pulse: boolean }> = {
  active: { opacity: 1.0, pulse: true },
  idle: { opacity: 0.5, pulse: false },
  locked: { opacity: 0.7, pulse: false },
};

/** Visual mapping for system nodes */
export const SYSTEM_NODE_VISUALS: Record<SystemNodeType, NodeVisualConfig> = {
  kdot: {
    color: '#00ff88', // green
    emissive: '#00ff88',
    emissiveIntensity: 0.3,
    shape: 'icosahedron',
    size: 0.4,
  },
  aegis: {
    color: '#ff5500', // orange-red
    emissive: '#ff5500',
    emissiveIntensity: 0.25,
    shape: 'octahedron',
    size: 0.4,
  },
  relay: {
    color: '#ffaa00', // amber
    emissive: '#ffaa00',
    emissiveIntensity: 0.2,
    shape: 'torus',
    size: 0.3,
  },
  storage: {
    color: '#6b8cbe', // steelBright
    shape: 'box',
    size: 0.35,
  },
};

// -----------------------------------------------------------------------------
// Conversion Utilities
// -----------------------------------------------------------------------------

export function industryToGraphNode(industry: Industry): GraphNode {
  return {
    id: industry.id,
    label: industry.name,
    category: 'industry',
    status: industry.status === 'active' ? 'active' :
            industry.status === 'error' ? 'blocked' : 'normal',
    weight: industry.status === 'active' ? 0.9 : 0.5,
    meta: {
      type: industry.type,
      industryStatus: industry.status,
      endpoint: industry.endpoint,
    },
  };
}

export function workcellToGraphNode(workcell: Workcell): GraphNode {
  return {
    id: workcell.id,
    label: workcell.id.replace('workcell-', '').slice(0, 8),
    category: 'workcell',
    status: workcell.status === 'active' ? 'active' : 'normal',
    weight: workcell.status === 'active' ? 0.7 : 0.4,
    meta: {
      path: workcell.path,
      branch: workcell.branch,
      workcellStatus: workcell.status,
    },
  };
}

export function systemNodeToGraphNode(node: SystemNode): GraphNode {
  return {
    id: node.id,
    label: node.name,
    category: 'system',
    status: node.status === 'online' ? 'normal' :
            node.status === 'degraded' ? 'candidate' : 'blocked',
    weight: 0.8,
    meta: {
      systemType: node.type,
      systemStatus: node.status,
    },
  };
}

export function createGraphSnapshot(
  industries: Industry[],
  workcells: Workcell[],
  systemNodes: SystemNode[],
  connections?: { source: string; target: string; type?: string }[]
): GraphSnapshot {
  const nodes: GraphNode[] = [
    ...industries.map(industryToGraphNode),
    ...workcells.map(workcellToGraphNode),
    ...systemNodes.map(systemNodeToGraphNode),
  ];

  const edges: GraphEdge[] = connections?.map((conn, i) => ({
    id: `edge-${i}`,
    source: conn.source,
    target: conn.target,
    type: (conn.type as GraphEdge['type']) || 'default',
    weight: 0.5,
  })) || [];

  // Auto-generate edges for industry->workcell connections
  industries.forEach(industry => {
    industry.connectedWorkcells?.forEach(wcId => {
      edges.push({
        id: `edge-${industry.id}-${wcId}`,
        source: industry.id,
        target: wcId,
        type: 'relates',
        weight: 0.6,
      });
    });

    industry.connectedNodes?.forEach(nodeId => {
      edges.push({
        id: `edge-${industry.id}-${nodeId}`,
        source: industry.id,
        target: nodeId,
        type: 'requires',
        weight: 0.7,
      });
    });
  });

  return { nodes, edges };
}

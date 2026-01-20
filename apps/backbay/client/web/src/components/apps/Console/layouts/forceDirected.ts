/**
 * Force-Directed Layout Algorithm
 *
 * Positions items based on connection strength using a simple spring simulation.
 * Connected items attract each other, all items repel to prevent overlap.
 * Creates organic, relationship-revealing layouts.
 */

import type { NexusConnection } from '@/state/nexusStore';
import type { GridPosition, LayoutConfig } from './gridSnap';

export interface ForceDirectedConfig extends Partial<LayoutConfig> {
  /** Repulsion force strength between all nodes */
  repulsion: number;
  /** Attraction force strength for connected nodes */
  attraction: number;
  /** Target distance for connected nodes */
  linkDistance: number;
  /** Damping factor (0-1) to stabilize simulation */
  damping: number;
  /** Number of simulation iterations */
  iterations: number;
  /** Minimum distance to prevent division by zero */
  minDistance: number;
}

export interface ForceItem {
  id: string;
  connections?: NexusConnection[];
}

interface ForceNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  connections: Set<string>;
  connectionStrengths: Map<string, number>;
}

const DEFAULT_FORCE_CONFIG: ForceDirectedConfig = {
  spacing: 2.5,
  layerY: 0,
  baseZ: 0,
  centerX: 0,
  centerZ: 0,
  repulsion: 50,
  attraction: 0.1,
  linkDistance: 3,
  damping: 0.85,
  iterations: 100,
  minDistance: 0.5,
};

/**
 * Simple 2D force-directed layout simulation.
 * Uses spring forces for connections and repulsion for all pairs.
 */
function runForceSimulation(
  nodes: Map<string, ForceNode>,
  config: ForceDirectedConfig
): void {
  const { repulsion, attraction, linkDistance, damping, iterations, minDistance } =
    config;

  const nodeArray = Array.from(nodes.values());
  const nodeCount = nodeArray.length;

  for (let iter = 0; iter < iterations; iter++) {
    // Apply forces
    for (let i = 0; i < nodeCount; i++) {
      const nodeA = nodeArray[i];

      // Repulsion from all other nodes
      for (let j = i + 1; j < nodeCount; j++) {
        const nodeB = nodeArray[j];

        const dx = nodeB.x - nodeA.x;
        const dy = nodeB.y - nodeA.y;
        const distSq = dx * dx + dy * dy;
        const dist = Math.max(Math.sqrt(distSq), minDistance);

        // Coulomb repulsion: F = k / r^2
        const force = repulsion / (dist * dist);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;

        nodeA.vx -= fx;
        nodeA.vy -= fy;
        nodeB.vx += fx;
        nodeB.vy += fy;
      }

      // Attraction to connected nodes (spring force)
      for (const [targetId, strength] of nodeA.connectionStrengths) {
        const target = nodes.get(targetId);
        if (!target) continue;

        const dx = target.x - nodeA.x;
        const dy = target.y - nodeA.y;
        const dist = Math.max(Math.sqrt(dx * dx + dy * dy), minDistance);

        // Hooke's law: F = k * (dist - restLength)
        const displacement = dist - linkDistance;
        const force = attraction * displacement * strength;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;

        nodeA.vx += fx;
        nodeA.vy += fy;
      }

      // Center gravity (weak pull toward center)
      const centerForce = 0.01;
      nodeA.vx -= nodeA.x * centerForce;
      nodeA.vy -= nodeA.y * centerForce;
    }

    // Update positions with velocity and damping
    for (const node of nodeArray) {
      node.x += node.vx;
      node.y += node.vy;
      node.vx *= damping;
      node.vy *= damping;
    }
  }
}

/**
 * Initialize force nodes with random positions in a circle.
 */
function initializeNodes(
  items: ForceItem[],
  allItemIds: Set<string>
): Map<string, ForceNode> {
  const nodes = new Map<string, ForceNode>();
  const count = items.length;

  items.forEach((item, index) => {
    // Start in a circular arrangement
    const angle = (2 * Math.PI * index) / count;
    const radius = Math.sqrt(count) * 1.5;

    const connections = new Set<string>();
    const connectionStrengths = new Map<string, number>();

    // Build connection set (only include connections to items in this layout)
    item.connections?.forEach((conn) => {
      if (allItemIds.has(conn.targetId)) {
        connections.add(conn.targetId);
        connectionStrengths.set(conn.targetId, conn.strength ?? 0.5);
      }
    });

    nodes.set(item.id, {
      id: item.id,
      x: Math.cos(angle) * radius,
      y: Math.sin(angle) * radius,
      vx: 0,
      vy: 0,
      connections,
      connectionStrengths,
    });
  });

  return nodes;
}

/**
 * Calculate force-directed layout positions for items.
 *
 * @param items - Array of items with connection data
 * @param layerIndex - Layer index for Y positioning
 * @param config - Layout configuration
 * @returns Map of item ID to grid position
 */
export function calculateForceDirectedLayout(
  items: ForceItem[],
  layerIndex: number = 0,
  config: Partial<ForceDirectedConfig> = {}
): Map<string, GridPosition> {
  const mergedConfig = { ...DEFAULT_FORCE_CONFIG, ...config };
  const positions = new Map<string, GridPosition>();

  if (items.length === 0) {
    return positions;
  }

  // Single item: center it
  if (items.length === 1) {
    positions.set(items[0].id, {
      x: mergedConfig.centerX ?? 0,
      y: (mergedConfig.layerY ?? 0) + layerIndex * 4,
      z: (mergedConfig.centerZ ?? 0) + (mergedConfig.baseZ ?? 0) - layerIndex * 2,
      col: 0,
      row: 0,
    });
    return positions;
  }

  // Build set of item IDs for filtering connections
  const allItemIds = new Set(items.map((i) => i.id));

  // Initialize nodes
  const nodes = initializeNodes(items, allItemIds);

  // Run simulation
  runForceSimulation(nodes, mergedConfig);

  // Convert simulation positions to grid positions
  const layerY = (mergedConfig.layerY ?? 0) + layerIndex * 4;
  const baseZ = (mergedConfig.baseZ ?? 0) - layerIndex * 2;
  const centerX = mergedConfig.centerX ?? 0;
  const centerZ = mergedConfig.centerZ ?? 0;

  nodes.forEach((node, id) => {
    positions.set(id, {
      x: centerX + node.x,
      y: layerY,
      z: centerZ + node.y + baseZ, // Simulation Y maps to world Z
      col: Math.round(node.x), // Approximate grid coords
      row: Math.round(node.y),
    });
  });

  return positions;
}

/**
 * Calculate stagger delays based on connection centrality.
 * More connected items appear first (they're central).
 */
export function calculateForceStaggerDelays(
  items: ForceItem[],
  baseDelay: number = 30
): Map<string, number> {
  const delays = new Map<string, number>();

  // Count connections for each item
  const connectionCounts = new Map<string, number>();
  items.forEach((item) => {
    connectionCounts.set(item.id, item.connections?.length ?? 0);
  });

  // Sort by connection count (descending)
  const sorted = [...items].sort((a, b) => {
    const countA = connectionCounts.get(a.id) ?? 0;
    const countB = connectionCounts.get(b.id) ?? 0;
    return countB - countA;
  });

  // Assign delays based on rank
  sorted.forEach((item, index) => {
    delays.set(item.id, index * baseDelay);
  });

  return delays;
}

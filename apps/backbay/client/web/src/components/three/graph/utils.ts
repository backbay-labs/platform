import * as THREE from 'three';
import { GraphEdge, GraphNode, LayoutOptions } from './types';

export const CATEGORY_COLORS: Record<string, string> = {
  Mission: '#d4a84b',
  MissionA: '#d4a84b',
  MissionB: '#6b8cbe',
  MissionC: '#dc143c',
  Systems: '#6b8cbe',
  Ritual: '#f2c96b',
  Doctrine: '#cfd8ff',
  Distraction: '#dc143c',
  Plan: '#d4a84b',
  Step: '#9aa4b4',
  Task: '#9aa4b4',
  Rest: '#6b8cbe',
  Admin: '#9aa4b4',
};

export const getCategoryColor = (category?: string) => {
  if (CATEGORY_COLORS[category || '']) return CATEGORY_COLORS[category || ''];
  if (category?.startsWith('Mission')) return CATEGORY_COLORS.Mission;
  return '#888888';
};

export const getNodeSize = (weight: number = 0.5) => {
  const baseRadius = 0.14;
  const maxBump = 0.05;
  return baseRadius + weight * maxBump;
};

export function layoutFibonacci(
  nodes: GraphNode[],
  options: LayoutOptions = {}
): Map<string, THREE.Vector3> {
  const positions = new Map<string, THREE.Vector3>();
  const radius = options.radius ?? 4;

  nodes.forEach((node, i) => {
    const phi = Math.acos(-1 + (2 * i) / nodes.length);
    const theta = Math.sqrt(nodes.length * Math.PI) * phi;

    positions.set(
      node.id,
      new THREE.Vector3(
        radius * Math.cos(theta) * Math.sin(phi),
        radius * Math.sin(theta) * Math.sin(phi),
        radius * Math.cos(phi)
      )
    );
  });

  return positions;
}

export function layoutRing(
  nodes: GraphNode[],
  options: LayoutOptions = {}
): Map<string, THREE.Vector3> {
  const positions = new Map<string, THREE.Vector3>();
  const radius = options.radius ?? 4;

  nodes.forEach((node, i) => {
    const angle = (i / nodes.length) * Math.PI * 2;
    positions.set(
      node.id,
      new THREE.Vector3(Math.sin(angle) * radius, 0, -Math.cos(angle) * radius)
    );
  });

  return positions;
}

export function layoutCustom(nodes: GraphNode[]): Map<string, THREE.Vector3> {
  const positions = new Map<string, THREE.Vector3>();

  nodes.forEach((node) => {
    if (node.positionHint) {
      positions.set(node.id, new THREE.Vector3(...node.positionHint));
    } else {
      positions.set(node.id, new THREE.Vector3(0, 0, 0));
    }
  });

  return positions;
}

export type LaneKey = 'plan' | 'execute' | 'distract' | 'other';

export const LANE_KEYS: LaneKey[] = ['plan', 'execute', 'distract', 'other'];

export const LANE_LABELS: Record<LaneKey, string> = {
  plan: 'Plan',
  execute: 'Execute',
  distract: 'Distract',
  other: 'Other',
};

export function getLaneKey(category?: string): LaneKey {
  const value = category ?? '';
  if (value === 'Distraction') return 'distract';
  if (value === 'Plan' || value.startsWith('Mission') || value === 'Doctrine') return 'plan';
  if (
    value === 'Systems' ||
    value === 'Ritual' ||
    value === 'Task' ||
    value === 'Step' ||
    value === 'Admin' ||
    value === 'Rest'
  ) {
    return 'execute';
  }
  return 'other';
}

export function layoutLanes(
  nodes: GraphNode[],
  options: LayoutOptions = {}
): Map<string, THREE.Vector3> {
  const positions = new Map<string, THREE.Vector3>();
  const laneSpacing = options.radius ?? 3.2;
  const rowSpacing = options.spacing ?? 1.1;

  const lanes: Record<LaneKey, GraphNode[]> = {
    plan: [],
    execute: [],
    distract: [],
    other: [],
  };

  nodes.forEach((node) => {
    lanes[getLaneKey(node.category)].push(node);
  });

  const activeLanes = LANE_KEYS.filter((laneKey) => lanes[laneKey].length > 0);
  const laneCount = activeLanes.length || 1;

  activeLanes.forEach((laneKey, laneIndex) => {
    const laneNodes = lanes[laneKey].sort((a, b) => {
      const weightDelta = (b.weight ?? 0.5) - (a.weight ?? 0.5);
      if (weightDelta !== 0) return weightDelta;
      return a.label.localeCompare(b.label);
    });
    const offset = (laneNodes.length - 1) / 2;
    const x = (laneIndex - (laneCount - 1) / 2) * laneSpacing;

    laneNodes.forEach((node, idx) => {
      const y = (offset - idx) * rowSpacing;
      positions.set(node.id, new THREE.Vector3(x, y, 0));
    });
  });

  return positions;
}

export function layoutForce(
  nodes: GraphNode[],
  edges: GraphEdge[],
  options: LayoutOptions = {}
): Map<string, THREE.Vector3> {
  const positions = new Map<string, THREE.Vector3>();
  const velocities = new Map<string, THREE.Vector3>();

  nodes.forEach((node, i) => {
    const phi = Math.acos(-1 + (2 * i) / nodes.length);
    const theta = Math.sqrt(nodes.length * Math.PI) * phi;
    const r = options.radius ?? 4;

    positions.set(
      node.id,
      new THREE.Vector3(
        r * Math.cos(theta) * Math.sin(phi),
        r * Math.sin(theta) * Math.sin(phi),
        r * Math.cos(phi)
      )
    );
    velocities.set(node.id, new THREE.Vector3(0, 0, 0));
  });

  const iterations = options.iterations ?? 120;
  const repelStrength = options.repelStrength ?? 8;
  const linkStrength = options.linkStrength ?? 0.8;
  const gravity = options.gravity ?? 0.05;
  const damping = 0.8;

  for (let i = 0; i < iterations; i += 1) {
    for (let j = 0; j < nodes.length; j += 1) {
      for (let k = j + 1; k < nodes.length; k += 1) {
        const nodeA = nodes[j];
        const nodeB = nodes[k];
        const posA = positions.get(nodeA.id)!;
        const posB = positions.get(nodeB.id)!;

        const delta = new THREE.Vector3().subVectors(posA, posB);
        let dist = delta.length();
        if (dist === 0) {
          dist = 0.01;
          delta.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
        }

        const force = delta.normalize().multiplyScalar(repelStrength / (dist * dist));
        velocities.get(nodeA.id)!.add(force);
        velocities.get(nodeB.id)!.sub(force);
      }
    }

    edges.forEach((edge) => {
      if (!positions.has(edge.source) || !positions.has(edge.target)) return;
      const posA = positions.get(edge.source)!;
      const posB = positions.get(edge.target)!;

      const delta = new THREE.Vector3().subVectors(posB, posA);
      const dist = delta.length();
      const idealDist = options.spacing ?? 1.5;

      const force = delta.normalize().multiplyScalar((dist - idealDist) * linkStrength);

      velocities.get(edge.source)!.add(force);
      velocities.get(edge.target)!.sub(force);
    });

    nodes.forEach((node) => {
      const pos = positions.get(node.id)!;
      const force = pos.clone().negate().multiplyScalar(gravity);
      velocities.get(node.id)!.add(force);
    });

    nodes.forEach((node) => {
      const vel = velocities.get(node.id)!;
      vel.multiplyScalar(damping);
      positions.get(node.id)!.add(vel);
    });
  }

  return positions;
}

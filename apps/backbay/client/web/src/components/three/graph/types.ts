import * as THREE from 'three';

export type GraphNodeId = string;

export interface GraphNode {
  id: GraphNodeId;
  label: string;
  category?: string;
  weight?: number;
  status?: 'normal' | 'active' | 'candidate' | 'completed' | 'blocked';
  pinned?: boolean;
  positionHint?: [number, number, number];
  meta?: Record<string, unknown>;
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
}

export interface GraphEdge {
  id: string;
  source: GraphNodeId;
  target: GraphNodeId;
  type?: 'default' | 'requires' | 'relates' | 'suggested' | 'agentPath' | 'distraction';
  weight?: number;
  directed?: boolean;
}

export interface GraphSnapshot {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface AgentActivity {
  mode: 'idle' | 'weaving' | 'updating' | 'explaining';
  activeNodeIds?: GraphNodeId[];
  activeEdgeIds?: string[];
}

export type LayoutMode = 'fibonacci' | 'force' | 'ring' | 'custom' | 'lanes';

export type CameraPreset = 'home' | 'plan' | 'focus';

export interface LayoutOptions {
  spacing?: number;
  radius?: number;
  repelStrength?: number;
  linkStrength?: number;
  gravity?: number;
  animateLayout?: boolean;
  iterations?: number;
}

export interface Graph3DHandle {
  focusNode(id: GraphNodeId, options?: { animateCamera?: boolean }): void;
  setCameraPreset(preset: CameraPreset, options?: { focusNodeId?: GraphNodeId }): void;
  pulseNode(id: GraphNodeId, options?: { duration?: number }): void;
  highlightPath(ids: GraphNodeId[], options?: { animate?: boolean }): void;
  showDiff(
    oldGraph: GraphSnapshot,
    newGraph: GraphSnapshot,
    options?: { mode?: 'fade' | 'morph' }
  ): void;
  setLayout(layout: LayoutMode, opts?: LayoutOptions): void;
  getNodePosition(id: GraphNodeId): THREE.Vector3 | undefined;
}

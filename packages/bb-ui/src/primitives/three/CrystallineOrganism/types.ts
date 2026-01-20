/**
 * CrystallineOrganism Types
 *
 * Types for the crystalline organism 3D primitive - a unified visualization
 * for units of work (kernel, workcell, agent, task) in the Backbay Nexus.
 */

import type { Vector3 } from "three";

// -----------------------------------------------------------------------------
// Organism Types
// -----------------------------------------------------------------------------

export type OrganismType =
  | "kernel"    // Octahedron - orchestrator
  | "workcell"  // Dodecahedron - sandbox
  | "agent"     // Icosahedron - worker
  | "task"      // Tetrahedron - atomic work
  | "storage"   // Cube - persistence
  | "relay"     // Torus - router
  | "swarm";    // Collection boundary

export type OrganismStatus =
  | "healthy"     // Glass/transparent facets
  | "degraded"    // Frosted facets
  | "error"       // Cracked facets
  | "offline"     // Solid/opaque facets
  | "speculative"; // Iridescent facets

// -----------------------------------------------------------------------------
// Activity System
// -----------------------------------------------------------------------------

export interface HeartbeatConfig {
  /** Beats per minute: 60 = healthy, 120 = stressed, 0 = dead */
  bpm: number;
  /** Pulse brightness 0-1 */
  intensity: number;
  /** Pulse color, typically matches organism base color */
  color: string;
}

export interface MetabolismConfig {
  /** Number of particles in flow */
  particleCount: number;
  /** Particles per second throughput */
  flowRate: number;
  /** Flow pattern: radial from center, orbital around, or chaotic */
  channels: "radial" | "orbital" | "chaotic";
  /** Particle color, typically amber for tokens */
  color: string;
}

export interface StressConfig {
  /** Stress level 0-1 */
  level: number;
  /** Type of stress visualization */
  type: "pressure" | "error" | "timeout";
}

export interface OrganismActivity {
  heartbeat: HeartbeatConfig;
  metabolism: MetabolismConfig;
  stress: StressConfig;
}

// -----------------------------------------------------------------------------
// Lattice Connections
// -----------------------------------------------------------------------------

export type LatticeEdgeType =
  | "hierarchy"      // Solid line, parent color
  | "data-flow"      // Animated particles
  | "dependency"     // Dashed line
  | "communication"  // Pulsing glow
  | "speculative";   // Dotted, iridescent

export interface LatticeEdge {
  id: string;
  source: string;
  target: string;
  type: LatticeEdgeType;
  /** 0-1, affects visual thickness */
  strength: number;
  bidirectional: boolean;
}

// -----------------------------------------------------------------------------
// Component Props
// -----------------------------------------------------------------------------

export interface CrystallineOrganismProps {
  // Identity
  id: string;
  type: OrganismType;
  label?: string;

  // Visual state
  status: OrganismStatus;
  activity: OrganismActivity;

  // Containment
  children?: CrystallineOrganismProps[];
  sprawled?: boolean;

  // Interaction
  selected?: boolean;
  hovered?: boolean;
  onSelect?: (id: string) => void;
  onSprawl?: (id: string) => void;
  onCollapse?: (id: string) => void;
  onContextMenu?: (id: string, position: Vector3) => void;
  onHover?: (id: string | null) => void;

  // Position (managed by layout algorithm)
  position?: [number, number, number];
  scale?: number;
}

export interface OrganismShellProps {
  type: OrganismType;
  status: OrganismStatus;
  color: string;
  size: number;
  selected?: boolean;
  hovered?: boolean;
}

export interface HeartbeatProps {
  config: HeartbeatConfig;
  shellRadius: number;
}

export interface MetabolismProps {
  config: MetabolismConfig;
  shellRadius: number;
}

export interface StressProps {
  config: StressConfig;
  shellRadius: number;
  baseColor: string;
}

export interface LatticeEdgeProps {
  edge: LatticeEdge;
  sourcePosition: [number, number, number];
  targetPosition: [number, number, number];
}

export interface OrganismLatticeProps {
  organisms: CrystallineOrganismProps[];
  edges: LatticeEdge[];
  layout: "hex-grid" | "force-directed" | "radial" | "manual";
  sprawlStack: string[];
  onSprawlChange?: (stack: string[]) => void;
  onSelectionChange?: (ids: string[]) => void;
}

export interface BreadcrumbProps {
  stack: string[];
  labels: Record<string, string>;
  onNavigate: (toIndex: number) => void;
}

// -----------------------------------------------------------------------------
// Layout Types
// -----------------------------------------------------------------------------

export interface HexGridPosition {
  q: number; // axial coordinate
  r: number; // axial coordinate
  x: number; // world x
  z: number; // world z
}

export interface LayoutResult {
  positions: Map<string, [number, number, number]>;
}

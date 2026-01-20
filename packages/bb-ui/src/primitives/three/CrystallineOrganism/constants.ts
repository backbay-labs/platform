/**
 * CrystallineOrganism Constants
 *
 * Visual configuration for organism types, statuses, and animations.
 */

import type { OrganismType, OrganismStatus, OrganismActivity } from "./types";

// -----------------------------------------------------------------------------
// Color Palette
// -----------------------------------------------------------------------------

export const ORGANISM_COLORS: Record<OrganismType, string> = {
  kernel:   "#00f0ff", // cyan - orchestration
  agent:    "#ff6b9d", // pink - AI workers
  workcell: "#8b5cf6", // purple - sandboxes
  task:     "#ffaa00", // amber - work units
  storage:  "#4a6fa5", // steel - persistence
  relay:    "#00ff88", // green - communication
  swarm:    "#ffffff", // white - collection
} as const;

export const STATUS_COLORS: Record<string, string> = {
  error:   "#ff0055",
  warning: "#ffaa00",
  success: "#00ff88",
} as const;

// -----------------------------------------------------------------------------
// Geometry Configuration
// -----------------------------------------------------------------------------

export type GeometryType =
  | "octahedron"
  | "icosahedron"
  | "dodecahedron"
  | "tetrahedron"
  | "box"
  | "torus";

export const ORGANISM_GEOMETRY: Record<OrganismType, GeometryType> = {
  kernel:   "octahedron",
  agent:    "icosahedron",
  workcell: "dodecahedron",
  task:     "tetrahedron",
  storage:  "box",
  relay:    "torus",
  swarm:    "icosahedron", // swarm uses icosahedron at large scale
} as const;

export const ORGANISM_BASE_SIZE: Record<OrganismType, number> = {
  kernel:   0.6,
  agent:    0.45,
  workcell: 0.5,
  task:     0.35,
  storage:  0.4,
  relay:    0.35,
  swarm:    0.8,
} as const;

// -----------------------------------------------------------------------------
// Material Configuration by Status
// -----------------------------------------------------------------------------

export interface StatusMaterial {
  opacity: number;
  transmission: number;
  roughness: number;
  metalness: number;
  emissiveIntensity: number;
  ior: number; // index of refraction
}

export const STATUS_MATERIALS: Record<OrganismStatus, StatusMaterial> = {
  healthy: {
    opacity: 0.9,
    transmission: 0.6,
    roughness: 0.1,
    metalness: 0.3,
    emissiveIntensity: 0.2,
    ior: 1.5,
  },
  degraded: {
    opacity: 0.85,
    transmission: 0.2,
    roughness: 0.4,
    metalness: 0.2,
    emissiveIntensity: 0.15,
    ior: 1.3,
  },
  error: {
    opacity: 0.95,
    transmission: 0.1,
    roughness: 0.3,
    metalness: 0.4,
    emissiveIntensity: 0.5,
    ior: 1.2,
  },
  offline: {
    opacity: 0.6,
    transmission: 0.0,
    roughness: 0.8,
    metalness: 0.1,
    emissiveIntensity: 0.05,
    ior: 1.0,
  },
  speculative: {
    opacity: 0.7,
    transmission: 0.4,
    roughness: 0.2,
    metalness: 0.5,
    emissiveIntensity: 0.3,
    ior: 2.0, // high IOR for iridescence
  },
} as const;

// -----------------------------------------------------------------------------
// Animation Timing
// -----------------------------------------------------------------------------

export const ANIMATION_CONFIG = {
  // Sprawl transition
  sprawl: {
    shellExpandDuration: 150,
    childrenStaggerDelay: 30,
    childrenAnimateDuration: 250,
    latticeFormDelay: 250,
    latticeFormDuration: 150,
    totalDuration: 500,
    easing: "cubic-bezier(0.4, 0, 0.2, 1)",
  },

  // Interaction
  hover: {
    scaleFactor: 1.1,
    duration: 150,
  },
  select: {
    scaleFactor: 1.15,
    duration: 200,
  },

  // Internal activity
  heartbeat: {
    minBpm: 0,
    maxBpm: 180,
    pulseRadiusMultiplier: 0.8,
  },
  metabolism: {
    maxParticles: 100,
    particleSize: 0.02,
    trailLength: 5,
  },
  stress: {
    pressureColorShift: "#ffaa00",
    errorColorShift: "#ff0055",
    maxBulge: 0.1,
  },
} as const;

// -----------------------------------------------------------------------------
// Default Activity Presets
// -----------------------------------------------------------------------------

export const DEFAULT_ACTIVITY: OrganismActivity = {
  heartbeat: { bpm: 60, intensity: 0.5, color: "#00f0ff" },
  metabolism: { particleCount: 20, flowRate: 10, channels: "orbital", color: "#ffaa00" },
  stress: { level: 0, type: "pressure" },
};

export const ACTIVITY_PRESETS: Record<string, OrganismActivity> = {
  idle: {
    heartbeat: { bpm: 40, intensity: 0.3, color: "#00f0ff" },
    metabolism: { particleCount: 5, flowRate: 2, channels: "radial", color: "#ffaa00" },
    stress: { level: 0, type: "pressure" },
  },
  active: {
    heartbeat: { bpm: 72, intensity: 0.7, color: "#00f0ff" },
    metabolism: { particleCount: 40, flowRate: 25, channels: "orbital", color: "#ffaa00" },
    stress: { level: 0.1, type: "pressure" },
  },
  busy: {
    heartbeat: { bpm: 100, intensity: 0.9, color: "#ffaa00" },
    metabolism: { particleCount: 80, flowRate: 50, channels: "orbital", color: "#ffaa00" },
    stress: { level: 0.4, type: "pressure" },
  },
  error: {
    heartbeat: { bpm: 140, intensity: 1.0, color: "#ff0055" },
    metabolism: { particleCount: 10, flowRate: 5, channels: "chaotic", color: "#ff0055" },
    stress: { level: 0.8, type: "error" },
  },
  offline: {
    heartbeat: { bpm: 0, intensity: 0, color: "#4a6fa5" },
    metabolism: { particleCount: 0, flowRate: 0, channels: "radial", color: "#4a6fa5" },
    stress: { level: 0, type: "pressure" },
  },
} as const;

// -----------------------------------------------------------------------------
// Hex Grid Layout
// -----------------------------------------------------------------------------

export const HEX_GRID_CONFIG = {
  size: 1.2,        // Distance between hex centers
  height: 0,        // Y position for grid plane
  maxRadius: 5,     // Maximum grid radius in hex units
} as const;

// -----------------------------------------------------------------------------
// Lattice Edge Styles
// -----------------------------------------------------------------------------

export const EDGE_STYLES = {
  hierarchy: {
    lineWidth: 2,
    dashArray: null,
    particleFlow: false,
    pulseGlow: false,
  },
  "data-flow": {
    lineWidth: 1.5,
    dashArray: null,
    particleFlow: true,
    pulseGlow: false,
  },
  dependency: {
    lineWidth: 1,
    dashArray: [0.1, 0.05],
    particleFlow: false,
    pulseGlow: false,
  },
  communication: {
    lineWidth: 1.5,
    dashArray: null,
    particleFlow: false,
    pulseGlow: true,
  },
  speculative: {
    lineWidth: 1,
    dashArray: [0.03, 0.03],
    particleFlow: false,
    pulseGlow: true,
  },
} as const;

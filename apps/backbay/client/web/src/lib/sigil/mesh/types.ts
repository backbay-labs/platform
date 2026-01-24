/**
 * Sigil 3D Mesh Generation Types
 * Types for generating physical sigil objects from 2D geometry
 */

import type * as THREE from 'three';

/**
 * Extrusion style determines edge treatment and surface texture
 */
export type ExtrusionStyle = 'flat' | 'beveled' | 'crystal' | 'organic';

/**
 * Physical form variants for different use cases
 */
export type MeshVariant = 'pendant' | 'cube' | 'monument' | 'ring' | 'coin';

/**
 * Animation rig configuration for dynamic mesh behavior
 */
export interface AnimationRig {
  /** Scale-based breathing animation */
  breathing: boolean;
  /** Continuous Y-axis rotation */
  rotation: boolean;
  /** Glow burst on activation events */
  activation: boolean;
  /** Current animation state */
  state?: AnimationState;
}

/**
 * Runtime animation state tracked per mesh
 */
export interface AnimationState {
  /** Current breathing scale offset (0-1) */
  breathPhase: number;
  /** Current rotation angle in radians */
  rotationAngle: number;
  /** Activation intensity (0-1, decays over time) */
  activationIntensity: number;
  /** Last update timestamp */
  lastUpdate: number;
}

/**
 * Complete sigil mesh with geometry and metadata
 */
export interface SigilMesh {
  /** THREE.js BufferGeometry for rendering */
  geometry: THREE.BufferGeometry;
  /** Extrusion style used */
  style: ExtrusionStyle;
  /** Physical variant type */
  variant: MeshVariant;
  /** Optional animation rig configuration */
  animationRig?: AnimationRig;
  /** Mesh bounds for positioning */
  bounds: MeshBounds;
  /** Generation metadata */
  metadata: MeshMetadata;
}

/**
 * Bounding box for mesh positioning
 */
export interface MeshBounds {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
  center: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
}

/**
 * Metadata about mesh generation
 */
export interface MeshMetadata {
  /** Sigil ID used to generate */
  sigilId: string;
  /** Generation timestamp */
  createdAt: number;
  /** Triangle count */
  triangleCount: number;
  /** Vertex count */
  vertexCount: number;
}

/**
 * Configuration options for extrusion
 */
export interface ExtrusionOptions {
  /** Depth of extrusion (default: 0.1 units) */
  depth?: number;
  /** Bevel size for beveled style (default: 0.02) */
  bevelSize?: number;
  /** Bevel segments for beveled style (default: 3) */
  bevelSegments?: number;
  /** Noise amplitude for crystal/organic (default: 0.05) */
  noiseAmplitude?: number;
  /** Subdivision level for organic (default: 2) */
  subdivisionLevel?: number;
  /** Scale factor for final mesh */
  scale?: number;
}

/**
 * Configuration for variant generation
 */
export interface VariantOptions {
  /** Extrusion style to apply */
  style?: ExtrusionStyle;
  /** Scale multiplier */
  scale?: number;
  /** Enable animation rig */
  animated?: boolean;
}

/**
 * Export format options
 */
export interface ExportOptions {
  /** Include animation data in export */
  includeAnimations?: boolean;
  /** Embed textures in file */
  embedTextures?: boolean;
  /** Binary format (smaller file size) */
  binary?: boolean;
}

/**
 * Default extrusion parameters by style
 */
export const EXTRUSION_DEFAULTS: Record<ExtrusionStyle, ExtrusionOptions> = {
  flat: {
    depth: 0.1,
    scale: 1,
  },
  beveled: {
    depth: 0.1,
    bevelSize: 0.02,
    bevelSegments: 3,
    scale: 1,
  },
  crystal: {
    depth: 0.15,
    noiseAmplitude: 0.05,
    scale: 1,
  },
  organic: {
    depth: 0.12,
    noiseAmplitude: 0.03,
    subdivisionLevel: 2,
    scale: 1,
  },
};

/**
 * Animation timing constants
 */
export const ANIMATION_TIMING = {
  /** Breathing cycle duration in ms */
  BREATHING_PERIOD: 3000,
  /** Breathing amplitude (scale factor) */
  BREATHING_AMPLITUDE: 0.05,
  /** Rotation speed in radians per second */
  ROTATION_SPEED: 0.5,
  /** Activation decay time in ms */
  ACTIVATION_DECAY: 1000,
  /** Peak activation intensity */
  ACTIVATION_PEAK: 1.0,
};

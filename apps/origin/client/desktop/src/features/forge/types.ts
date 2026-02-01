/**
 * Forge Primitives - Core Type Definitions
 *
 * Five primitives that compose into any creative workflow:
 * - Build: A process that creates something
 * - Experiment: A collection of builds exploring a space
 * - Artifact: A versioned output with lineage
 * - Deployment: Making artifacts available somewhere
 * - Storage: Where artifacts live
 */

// =============================================================================
// ENUMS & LITERALS
// =============================================================================

/** What kind of thing is being built */
export type ContentType =
  | "world"
  | "level"
  | "asset"
  | "character"
  | "prop"
  | "texture"
  | "material"
  | "config"
  | "audio"
  | "game";

/** Output file types */
export type ArtifactFormat =
  | "glb"
  | "gltf"
  | "blend"
  | "json"
  | "yaml"
  | "png"
  | "jpg"
  | "exr"
  | "wav"
  | "ogg"
  | "tres"
  | "tscn"
  | "zip";

/** Where deployments go */
export type DeployTarget =
  | "gallery"      // Internal asset gallery
  | "godot"        // Godot runtime for testing
  | "web"          // Web export
  | "export"       // File system export
  | "cdn";         // Cloud CDN

/** How experiments explore */
export type ExperimentStrategy =
  | "evolution"    // Genetic/evolutionary
  | "sweep"        // Parameter sweep
  | "ab_test"      // A/B comparison
  | "manual";      // Human-guided

/** Build/Deployment status */
export type ProcessStatus =
  | "queued"
  | "running"
  | "complete"
  | "failed"
  | "cancelled";

/** Experiment status */
export type ExperimentStatus =
  | "running"
  | "paused"
  | "complete"
  | "archived";

/** Quality gate verdict */
export type GateVerdict = "pass" | "fail" | "pending" | "skipped";

// =============================================================================
// REFERENCES (lightweight pointers)
// =============================================================================

export interface BuildRef {
  id: string;
}

export interface ArtifactRef {
  id: string;
  version?: number;
}

export interface ExperimentRef {
  id: string;
}

export interface StorageRef {
  id: string;
}

export interface DeploymentRef {
  id: string;
}

// =============================================================================
// BUILD
// =============================================================================

export interface BuildInputs {
  /** Text prompt for generation */
  prompt?: string;
  /** Random seed for reproducibility */
  seed?: number;
  /** Parent artifact to iterate on */
  parent?: ArtifactRef;
  /** Arbitrary parameters */
  parameters?: Record<string, unknown>;
  /** Source files */
  sources?: string[];
}

export interface BuildMetrics {
  /** Total duration in seconds */
  duration: number;
  /** Estimated cost (tokens, compute, etc.) */
  cost?: number;
  /** Steps completed */
  stepsCompleted?: number;
  /** Total steps */
  stepsTotal?: number;
}

export interface LogEntry {
  timestamp: string;
  level: "debug" | "info" | "warn" | "error";
  message: string;
  source?: string;
}

export interface Build {
  id: string;
  /** What kind of thing is being built */
  type: ContentType;
  /** Human-readable name */
  name: string;
  /** Current status */
  status: ProcessStatus;

  // What goes in
  inputs: BuildInputs;

  // What comes out
  outputs: ArtifactRef[];

  // Observability
  logs: LogEntry[];
  metrics: BuildMetrics;
  error?: string;

  // Lineage
  experiment?: ExperimentRef;
  generation?: number;

  // Timestamps
  createdAt: string;
  updatedAt: string;
  completedAt?: string;
}

// =============================================================================
// EXPERIMENT
// =============================================================================

export interface ParameterRange {
  name: string;
  type: "continuous" | "discrete" | "categorical";
  min?: number;
  max?: number;
  step?: number;
  values?: string[];
  current?: number | string;
}

export interface MetricDefinition {
  name: string;
  /** Higher is better, or lower is better */
  direction: "maximize" | "minimize";
  /** Weight for multi-objective */
  weight?: number;
}

export interface Experiment {
  id: string;
  name: string;
  description?: string;
  /** How the experiment explores */
  strategy: ExperimentStrategy;
  status: ExperimentStatus;

  // The search
  hypothesis?: string;
  searchSpace: ParameterRange[];
  objectives: MetricDefinition[];

  // Results
  builds: BuildRef[];
  /** Pareto-optimal builds */
  frontier: BuildRef[];
  /** Single best (if objectives reducible) */
  best?: BuildRef;

  // Progress
  generation: number;
  maxGenerations?: number;

  // Timestamps
  createdAt: string;
  updatedAt: string;
}

// =============================================================================
// ARTIFACT
// =============================================================================

export interface QualityReport {
  fitness: number;
  gateVerdict: GateVerdict;
  criticScores: Record<string, number>;
  warnings?: string[];
  errors?: string[];
}

export interface ArtifactMetadata {
  /** For 3D models */
  vertices?: number;
  triangles?: number;
  materials?: string[];
  dimensions?: { x: number; y: number; z: number };

  /** For images */
  width?: number;
  height?: number;
  channels?: number;

  /** For audio */
  duration?: number;
  sampleRate?: number;

  /** For configs */
  schema?: string;

  /** Arbitrary */
  [key: string]: unknown;
}

export interface Artifact {
  id: string;
  /** Output format */
  format: ArtifactFormat;
  /** What kind of content */
  contentType: ContentType;
  /** Human-readable name */
  name: string;
  /** Version number */
  version: number;
  /** Content hash for deduplication */
  hash: string;

  // Location
  storage: StorageRef;
  path: string;
  size: number;

  // Quality
  quality?: QualityReport;

  // Lineage
  build: BuildRef;
  /** Parent artifacts this derived from */
  parents: ArtifactRef[];

  // Rich metadata
  metadata: ArtifactMetadata;

  // Thumbnails
  thumbnailUrl?: string;
  previewUrl?: string;

  // Timestamps
  createdAt: string;
}

// =============================================================================
// DEPLOYMENT
// =============================================================================

export interface DeploymentConfig {
  /** For godot: scene settings */
  scene?: string;
  /** For web: hosting config */
  subdomain?: string;
  /** For export: output path */
  outputPath?: string;
  /** Arbitrary */
  [key: string]: unknown;
}

export interface Deployment {
  id: string;
  name: string;
  /** Artifacts being deployed (can bundle multiple) */
  artifacts: ArtifactRef[];
  /** Where it's going */
  target: DeployTarget;
  /** Current status */
  status: ProcessStatus;

  // Result
  endpoint?: string;
  config: DeploymentConfig;
  error?: string;

  // Timestamps
  createdAt: string;
  updatedAt: string;
  deployedAt?: string;
}

// =============================================================================
// STORAGE
// =============================================================================

export interface StorageUsage {
  used: number;
  quota: number;
  /** By content type */
  byType: Record<ContentType, number>;
}

export interface Storage {
  id: string;
  name: string;
  type: "local" | "s3" | "git-lfs" | "cdn";
  root: string;

  usage: StorageUsage;
  artifacts: ArtifactRef[];

  // Status
  connected: boolean;
  lastSyncAt?: string;
}

// =============================================================================
// UI STATE
// =============================================================================

export type ForgeViewMode =
  | "builds"
  | "experiments"
  | "artifacts"
  | "deployments"
  | "storage";

export type EntityType =
  | "build"
  | "experiment"
  | "artifact"
  | "deployment"
  | "storage";

export interface ForgeFilters {
  entityTypes: EntityType[];
  contentTypes: ContentType[];
  statuses: ProcessStatus[];
  formats: ArtifactFormat[];
  timeRange: [string, string] | null;
  searchQuery: string;
  experimentId?: string;
}

export interface ForgeSelection {
  id: string;
  type: EntityType;
}

// =============================================================================
// HELPER TYPES
// =============================================================================

/** Entity union for generic handling */
export type ForgeEntity =
  | { type: "build"; data: Build }
  | { type: "experiment"; data: Experiment }
  | { type: "artifact"; data: Artifact }
  | { type: "deployment"; data: Deployment }
  | { type: "storage"; data: Storage };

/** Action payloads for new entities */
export interface NewBuildPayload {
  type: ContentType;
  name: string;
  inputs: BuildInputs;
  experimentId?: string;
}

export interface NewExperimentPayload {
  name: string;
  strategy: ExperimentStrategy;
  searchSpace: ParameterRange[];
  objectives: MetricDefinition[];
  parentArtifact?: ArtifactRef;
}

export interface NewDeploymentPayload {
  name: string;
  artifacts: ArtifactRef[];
  target: DeployTarget;
  config?: DeploymentConfig;
}

// =============================================================================
// SESSION DATA
// =============================================================================

/**
 * ForgeSessionData - Persisted workspace state for Forge sessions
 *
 * Each Forge session stores this data to restore the user's exact view state
 * when they return to a session.
 */
export interface ForgeSessionData {
  /** Current view mode */
  viewMode: ForgeViewMode;
  /** Current filter selections */
  filters: Partial<ForgeFilters>;
  /** Currently selected entity ID */
  selectedEntityId?: string;
  /** Type of selected entity */
  selectedEntityType?: EntityType;
  /** Whether inspector drawer is open */
  inspectorOpen: boolean;
  /** Whether inspector is pinned (stays open) */
  inspectorPinned: boolean;
}

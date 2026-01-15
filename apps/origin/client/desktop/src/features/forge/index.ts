/**
 * Forge Feature - Unified Creation Studio
 *
 * Exports the main view and all related types/hooks.
 */

// Main view
export { ForgeView } from "./ForgeView";
export { default } from "./ForgeView";

// Context and hooks
export { ForgeProvider, useForge } from "./ForgeContext";

// Types
export type {
  // Content types
  ContentType,
  ProcessStatus,
  ArtifactFormat,
  DeployTarget,
  ExperimentStatus,
  ExperimentStrategy,
  GateVerdict,
  // Primitives
  Build,
  BuildInputs,
  BuildMetrics,
  BuildRef,
  Experiment,
  ExperimentRef,
  Artifact,
  ArtifactRef,
  ArtifactMetadata,
  QualityReport,
  Deployment,
  DeploymentRef,
  DeploymentConfig,
  Storage,
  StorageRef,
  StorageUsage,
  // State
  ForgeViewMode,
  ForgeFilters,
  ForgeSelection,
  EntityType,
  ForgeEntity,
  LogEntry,
} from "./types";

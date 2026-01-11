/**
 * Runs feature - Cyntra runs and artifact management
 *
 * Modular architecture:
 * - RunsView: Main view component
 * - components/: RunSidebar, RunHero, ArtifactList, ArtifactPreview, RunOutput, NewRunModal
 * - hooks/: useJobEvents, useArtifacts, useArtifactCache
 */

// Main view
export { RunsView, RunsView2 } from "./RunsView";

// Components
export {
  RunSidebar,
  RunHero,
  ArtifactList,
  ArtifactPreview,
  RunOutput,
  NewRunModal,
  getRunStatus,
  formatTimestamp,
} from "./components";
export type { RunStatus, RunStatusInfo } from "./components";

// Hooks
export { useJobEvents, useArtifacts, useArtifactCache } from "./hooks";

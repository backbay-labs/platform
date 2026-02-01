/**
 * Signal System
 *
 * Core signal computation and UI token mapping.
 */

// Computation functions
export {
  computeDrift,
  computeRisk,
  computeSignalMap,
  createSignalMap,
  tokenSimilarity,
  editSimilarity,
  combinedSimilarity,
  decayFocus,
  clamp,
} from './compute';

// UI token functions
export {
  // Constants
  URGENCY_HUE_RANGE,
  CONFIDENCE_OPACITY_RANGE,
  DRIFT_DASH,
  FOCUS_GLOW,
  PULSE_PERIOD_RANGE,
  STATUS_COLORS,
  // Signal-to-token
  urgencyToHue,
  urgencyToColor,
  confidenceToOpacity,
  driftToDashArray,
  focusToGlow,
  focusToBoxShadow,
  urgencyToPulsePeriod,
  urgencyToPulseAnimation,
  // Composite
  computeNodeTokens,
  computeEdgeTokens,
  signalsToCSSVars,
  // Types
  type NodeTokenStyles,
  type EdgeTokenStyles,
} from './tokens';

// Re-export types for convenience
export type {
  SignalValue,
  Signals,
  DerivedSignals,
  SignalMap,
  DriftInputs,
  NodeStatus,
  StatusInfo,
  ActionType,
  Action,
  DisclosureLayer,
  DisclosureConfig,
  ConsoleState,
  ConsoleMessage,
  LensPluginInput,
  LensPluginOutput,
  LensOverlay,
  LensSuggestion,
  LensSoftAction,
  LensPlugin,
  Revision,
  RunRecord,
  Comment,
} from '../../types/primitives';

export {
  DEFAULT_SIGNALS,
  DRIFT_WEIGHTS,
  DEFAULT_STALE_THRESHOLD_MS,
  ACTION_SHORTCUTS,
  DEFAULT_DISCLOSURE_CONFIG,
} from '../../types/primitives';

// Action executors
export {
  executeAction,
  canUndoAction,
  undoAction,
  createAction,
  actionExecutor,
  type ActionContext,
  type ActionPayload,
  type ActionResult,
  type ActionExecutor,
} from './actions';

// Signal sources (BFF data -> signals)
export {
  createSignalSource,
  computeNodeSignalState,
  aggregateSignals,
  filterSignalsByThreshold,
  computeUrgency,
  computeConfidence,
  computeDrift as computeDriftFromRuns,
  computeEffort,
  computeCost,
  computeStatus,
  DEFAULT_BUDGET_THRESHOLD_USD,
  type SignalSource,
  type NodeData,
  type NodeSignalState,
} from './sources';

// Plugin runtime (sandboxed Web Worker execution)
export {
  createPluginRuntime,
  type PluginRuntime,
  type PluginRuntimeOptions,
} from './pluginRuntime';

// Plugin registry (discovery and management)
export {
  createPluginRegistry,
  type PluginMetadata,
  type PluginRegistry,
  type PluginRegistryOptions,
} from './pluginRegistry';

// Built-in plugins
export { BUILT_IN_PLUGINS } from './plugins';

// Plugin validation (schema validation for plugin outputs)
export {
  validatePluginOutput,
  isValidCSSColor,
  isEmptyOutput,
  type ValidationResult,
} from './pluginValidation';

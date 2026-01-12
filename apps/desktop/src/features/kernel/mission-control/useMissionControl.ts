/**
 * useMissionControl - State management for Mission Control
 *
 * Manages:
 * - Current lens selection
 * - Cockpit state (run mode, parallelism, etc.)
 * - Widget visibility
 * - Selection state
 */

import { useReducer, useCallback, useMemo } from "react";
import type {
  MissionControlState,
  MissionControlAction,
  CockpitState,
  CockpitActions,
  LensId,
  Parallelism,
} from "./types";

// =============================================================================
// Initial State
// =============================================================================

const initialCockpitState: CockpitState = {
  runMode: "idle",
  isRunning: false,
  parallelism: 3,
  qualityBias: 0.5,
  focusFilter: null,
  toolchainOverride: null,
  speculateEnabled: false,
  autoRetry: true,
  aggressiveMode: false,
};

const initialState: MissionControlState = {
  currentLens: "operations",
  cockpit: initialCockpitState,
  activeWidgets: [],
  selectedIssueId: null,
  selectedWorkcellId: null,
  hoveredNodeId: null,
  inspectorOpen: false,
  inspectorTab: "issue",
};

// =============================================================================
// Reducer
// =============================================================================

function missionControlReducer(
  state: MissionControlState,
  action: MissionControlAction
): MissionControlState {
  switch (action.type) {
    case "SET_LENS":
      return {
        ...state,
        currentLens: action.lens,
      };

    case "SET_COCKPIT":
      return {
        ...state,
        cockpit: {
          ...state.cockpit,
          ...action.cockpit,
        },
      };

    case "SELECT_ISSUE":
      return {
        ...state,
        selectedIssueId: action.issueId,
        selectedWorkcellId: null,
        inspectorOpen: action.issueId !== null,
        inspectorTab: "issue",
      };

    case "SELECT_WORKCELL":
      return {
        ...state,
        selectedIssueId: null,
        selectedWorkcellId: action.workcellId,
        inspectorOpen: action.workcellId !== null,
        inspectorTab: "workcell",
      };

    case "HOVER_NODE":
      return {
        ...state,
        hoveredNodeId: action.nodeId,
      };

    case "TOGGLE_INSPECTOR":
      return {
        ...state,
        inspectorOpen: !state.inspectorOpen,
      };

    case "SET_INSPECTOR_TAB":
      return {
        ...state,
        inspectorTab: action.tab,
      };

    case "ADD_WIDGET": {
      const instanceId = `${action.widget.id}-${Date.now()}`;
      return {
        ...state,
        activeWidgets: [
          ...state.activeWidgets,
          { ...action.widget, instanceId, visible: true },
        ],
      };
    }

    case "REMOVE_WIDGET":
      return {
        ...state,
        activeWidgets: state.activeWidgets.filter((w) => w.instanceId !== action.widgetId),
      };

    case "RESET":
      return initialState;

    default:
      return state;
  }
}

// =============================================================================
// Hook
// =============================================================================

export interface UseMissionControlOptions {
  /** Callback when run once is triggered */
  onRunOnce?: () => void;
  /** Callback when watch mode is toggled */
  onRunWatch?: () => void;
  /** Callback when stop is triggered */
  onStop?: () => void;
  /** Callback when an issue is run */
  onRunIssue?: (issueId: string) => void;
  /** Initial lens (from session) */
  initialLens?: LensId;
  /** Initial cockpit state (from session) */
  initialCockpit?: Partial<CockpitState>;
  /** Callback when lens changes */
  onLensChange?: (lens: LensId) => void;
  /** Callback when cockpit changes */
  onCockpitChange?: (cockpit: Partial<CockpitState>) => void;
}

export function useMissionControl(options: UseMissionControlOptions = {}) {
  // Build initial state from options
  const computedInitialState: MissionControlState = {
    ...initialState,
    currentLens: options.initialLens ?? initialState.currentLens,
    cockpit: {
      ...initialCockpitState,
      ...options.initialCockpit,
    },
  };

  const [state, dispatch] = useReducer(missionControlReducer, computedInitialState);

  // ==========================================================================
  // Lens Actions
  // ==========================================================================

  const setLens = useCallback((lens: LensId) => {
    dispatch({ type: "SET_LENS", lens });
    options.onLensChange?.(lens);
  }, [options]);

  // ==========================================================================
  // Cockpit Actions
  // ==========================================================================

  const cockpitActions: CockpitActions = useMemo(
    () => ({
      setRunMode: (mode) => {
        dispatch({
          type: "SET_COCKPIT",
          cockpit: {
            runMode: mode,
            isRunning: mode !== "idle",
          },
        });
      },

      runOnce: () => {
        dispatch({
          type: "SET_COCKPIT",
          cockpit: {
            runMode: "once",
            isRunning: true,
          },
        });
        options.onRunOnce?.();
      },

      runWatch: () => {
        dispatch({
          type: "SET_COCKPIT",
          cockpit: {
            runMode: "watch",
            isRunning: true,
          },
        });
        options.onRunWatch?.();
      },

      stop: () => {
        dispatch({
          type: "SET_COCKPIT",
          cockpit: {
            runMode: "idle",
            isRunning: false,
          },
        });
        options.onStop?.();
      },

      setParallelism: (p: Parallelism) => {
        dispatch({
          type: "SET_COCKPIT",
          cockpit: { parallelism: p },
        });
        options.onCockpitChange?.({ parallelism: p });
      },

      setQualityBias: (bias: number) => {
        dispatch({
          type: "SET_COCKPIT",
          cockpit: { qualityBias: Math.max(0, Math.min(1, bias)) },
        });
      },

      setFocusFilter: (filter: string | null) => {
        dispatch({
          type: "SET_COCKPIT",
          cockpit: { focusFilter: filter },
        });
      },

      setToolchainOverride: (toolchain: string | null) => {
        dispatch({
          type: "SET_COCKPIT",
          cockpit: { toolchainOverride: toolchain },
        });
      },

      toggleSpeculate: () => {
        const newValue = !state.cockpit.speculateEnabled;
        dispatch({
          type: "SET_COCKPIT",
          cockpit: { speculateEnabled: newValue },
        });
        options.onCockpitChange?.({ speculateEnabled: newValue });
      },

      toggleAutoRetry: () => {
        const newValue = !state.cockpit.autoRetry;
        dispatch({
          type: "SET_COCKPIT",
          cockpit: { autoRetry: newValue },
        });
        options.onCockpitChange?.({ autoRetry: newValue });
      },

      toggleAggressiveMode: () => {
        dispatch({
          type: "SET_COCKPIT",
          cockpit: { aggressiveMode: !state.cockpit.aggressiveMode },
        });
      },
    }),
    [options, state.cockpit.speculateEnabled, state.cockpit.autoRetry, state.cockpit.aggressiveMode]
  );

  // ==========================================================================
  // Selection Actions
  // ==========================================================================

  const selectIssue = useCallback((issueId: string | null) => {
    dispatch({ type: "SELECT_ISSUE", issueId });
  }, []);

  const selectWorkcell = useCallback((workcellId: string | null) => {
    dispatch({ type: "SELECT_WORKCELL", workcellId });
  }, []);

  const hoverNode = useCallback((nodeId: string | null) => {
    dispatch({ type: "HOVER_NODE", nodeId });
  }, []);

  const clearSelection = useCallback(() => {
    dispatch({ type: "SELECT_ISSUE", issueId: null });
  }, []);

  // ==========================================================================
  // Inspector Actions
  // ==========================================================================

  const toggleInspector = useCallback(() => {
    dispatch({ type: "TOGGLE_INSPECTOR" });
  }, []);

  const setInspectorTab = useCallback((tab: "issue" | "workcell" | "output") => {
    dispatch({ type: "SET_INSPECTOR_TAB", tab });
  }, []);

  // ==========================================================================
  // Return
  // ==========================================================================

  return {
    // State
    state,
    currentLens: state.currentLens,
    cockpit: state.cockpit,
    selectedIssueId: state.selectedIssueId,
    selectedWorkcellId: state.selectedWorkcellId,
    hoveredNodeId: state.hoveredNodeId,
    inspectorOpen: state.inspectorOpen,
    inspectorTab: state.inspectorTab,

    // Lens actions
    setLens,

    // Cockpit actions
    cockpitActions,

    // Selection actions
    selectIssue,
    selectWorkcell,
    hoverNode,
    clearSelection,

    // Inspector actions
    toggleInspector,
    setInspectorTab,
  };
}

export default useMissionControl;

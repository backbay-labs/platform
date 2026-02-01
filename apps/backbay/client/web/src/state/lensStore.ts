/**
 * Lens Store
 *
 * State management for Lens + Console progressive disclosure.
 * See: docs/specs/backbay/lens-console-primitives.md
 */

import { create } from 'zustand';
import type {
  DisclosureLayer,
  DisclosureConfig,
  ConsoleState,
  ConsoleMessage,
  ActionType,
  Action,
  SignalMap,
} from '@/types/primitives';
import { DEFAULT_DISCLOSURE_CONFIG, DEFAULT_SIGNALS } from '@/types/primitives';
import { computeSignalMap } from '@/lib/signals';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface FocusState {
  /** Currently selected node (L2+) */
  selectedNodeId: string | null;
  /** Currently hovered node (L1+) */
  hoveredNodeId: string | null;
  /** Active cluster if any */
  activeClusterId: string | null;
  /** Timestamp of last hover start (for dwell detection) */
  hoverStartTime: number | null;
}

export interface LensState {
  // Disclosure
  disclosureLayer: DisclosureLayer;
  disclosureConfig: DisclosureConfig;

  // Focus
  focus: FocusState;

  // Console
  consoleState: ConsoleState;
  consoleMessage: ConsoleMessage | null;

  // Action history (recent actions for undo/audit)
  actionHistory: Action[];

  // Pending action (for L3 confirmation)
  pendingAction: Action | null;

  // Node signals cache
  nodeSignals: Record<string, SignalMap>;

  // Edge signals cache
  edgeSignals: Record<string, Partial<SignalMap>>;

  // Actions
  setDisclosureLayer: (layer: DisclosureLayer) => void;
  setDisclosureConfig: (config: Partial<DisclosureConfig>) => void;

  // Focus actions
  hoverNode: (nodeId: string | null) => void;
  selectNode: (nodeId: string | null) => void;
  setActiveCluster: (clusterId: string | null) => void;
  clearFocus: () => void;

  // Console actions
  setConsoleMessage: (message: ConsoleMessage | null) => void;
  showPassive: (summary: string) => void;
  showAssist: (summary: string, suggestion: ConsoleMessage['suggestion']) => void;
  showCommand: (action: Action, explanation: string) => void;

  // Action execution
  proposeAction: (type: ActionType, targetId: string, targetId2?: string) => void;
  confirmAction: () => void;
  cancelAction: () => void;
  recordAction: (action: Action) => void;

  // Signal management
  setNodeSignals: (nodeId: string, signals: Partial<SignalMap>) => void;
  setEdgeSignals: (edgeId: string, signals: Partial<SignalMap>) => void;
  clearSignals: () => void;

  // Computed helpers
  getNodeSignals: (nodeId: string) => SignalMap;
  getDisclosureForNode: (nodeId: string) => DisclosureLayer;
}

// -----------------------------------------------------------------------------
// Initial State
// -----------------------------------------------------------------------------

const initialFocusState: FocusState = {
  selectedNodeId: null,
  hoveredNodeId: null,
  activeClusterId: null,
  hoverStartTime: null,
};

const defaultSignalMap = computeSignalMap(DEFAULT_SIGNALS);

// -----------------------------------------------------------------------------
// Store
// -----------------------------------------------------------------------------

export const useLensStore = create<LensState>()((set, get) => ({
  // Initial state
  disclosureLayer: 'L0',
  disclosureConfig: DEFAULT_DISCLOSURE_CONFIG,
  focus: initialFocusState,
  consoleState: 'passive',
  consoleMessage: null,
  actionHistory: [],
  pendingAction: null,
  nodeSignals: {},
  edgeSignals: {},

  // Disclosure actions
  setDisclosureLayer: (layer) => set({ disclosureLayer: layer }),
  setDisclosureConfig: (config) =>
    set((state) => ({
      disclosureConfig: { ...state.disclosureConfig, ...config },
    })),

  // Focus actions
  hoverNode: (nodeId) => {
    const now = Date.now();
    set((state) => {
      const newFocus = {
        ...state.focus,
        hoveredNodeId: nodeId,
        hoverStartTime: nodeId ? now : null,
      };

      // Transition to L1 if hovering (actual L1 transition happens after dwell)
      // L0 -> L1 transition is handled by useEffect in components
      return { focus: newFocus };
    });
  },

  selectNode: (nodeId) =>
    set((state) => {
      const newFocus = {
        ...state.focus,
        selectedNodeId: nodeId,
      };

      // Transition to L2 on selection, back to L0/L1 on deselection
      const newLayer: DisclosureLayer = nodeId
        ? 'L2'
        : state.focus.hoveredNodeId
          ? 'L1'
          : 'L0';

      return {
        focus: newFocus,
        disclosureLayer: newLayer,
        consoleState: nodeId ? 'assist' : 'passive',
      };
    }),

  setActiveCluster: (clusterId) =>
    set((state) => ({
      focus: { ...state.focus, activeClusterId: clusterId },
    })),

  clearFocus: () =>
    set({
      focus: initialFocusState,
      disclosureLayer: 'L0',
      consoleState: 'passive',
      consoleMessage: null,
      pendingAction: null,
    }),

  // Console actions
  setConsoleMessage: (message) =>
    set({
      consoleMessage: message,
      consoleState: message?.state ?? 'passive',
    }),

  showPassive: (summary) =>
    set({
      consoleState: 'passive',
      consoleMessage: { state: 'passive', summary },
    }),

  showAssist: (summary, suggestion) =>
    set({
      consoleState: 'assist',
      consoleMessage: { state: 'assist', summary, suggestion },
    }),

  showCommand: (action, explanation) =>
    set({
      consoleState: 'command',
      consoleMessage: {
        state: 'command',
        summary: explanation,
        pendingAction: action,
      },
      pendingAction: action,
      disclosureLayer: 'L3',
    }),

  // Action execution
  proposeAction: (type, targetId, targetId2) => {
    const action: Action = {
      type,
      targetId,
      targetId2,
      timestamp: Date.now(),
    };
    get().showCommand(action, `${type} on ${targetId}`);
  },

  confirmAction: () => {
    const { pendingAction, actionHistory } = get();
    if (!pendingAction) return;

    set({
      actionHistory: [...actionHistory, pendingAction].slice(-50), // Keep last 50
      pendingAction: null,
      disclosureLayer: 'L2',
      consoleState: 'assist',
    });
  },

  cancelAction: () =>
    set({
      pendingAction: null,
      disclosureLayer: 'L2',
      consoleState: 'assist',
    }),

  recordAction: (action) =>
    set((state) => ({
      actionHistory: [...state.actionHistory, action].slice(-50),
    })),

  // Signal management
  setNodeSignals: (nodeId, signals) =>
    set((state) => ({
      nodeSignals: {
        ...state.nodeSignals,
        [nodeId]: computeSignalMap({
          ...DEFAULT_SIGNALS,
          ...(state.nodeSignals[nodeId] ?? {}),
          ...signals,
        }),
      },
    })),

  setEdgeSignals: (edgeId, signals) =>
    set((state) => ({
      edgeSignals: {
        ...state.edgeSignals,
        [edgeId]: { ...state.edgeSignals[edgeId], ...signals },
      },
    })),

  clearSignals: () => set({ nodeSignals: {}, edgeSignals: {} }),

  // Computed helpers
  getNodeSignals: (nodeId) => {
    const { nodeSignals } = get();
    return nodeSignals[nodeId] ?? defaultSignalMap;
  },

  getDisclosureForNode: (nodeId) => {
    const { focus, disclosureLayer } = get();

    // Selected node gets L2+
    if (focus.selectedNodeId === nodeId) {
      return disclosureLayer;
    }

    // Hovered node gets L1
    if (focus.hoveredNodeId === nodeId) {
      return disclosureLayer === 'L0' ? 'L0' : 'L1';
    }

    // All other nodes get L0
    return 'L0';
  },
}));

// -----------------------------------------------------------------------------
// Selectors (for performance-sensitive components)
// -----------------------------------------------------------------------------

export const selectDisclosureLayer = (state: LensState) => state.disclosureLayer;
export const selectFocus = (state: LensState) => state.focus;
export const selectConsoleState = (state: LensState) => state.consoleState;
export const selectConsoleMessage = (state: LensState) => state.consoleMessage;
export const selectPendingAction = (state: LensState) => state.pendingAction;
export const selectActionHistory = (state: LensState) => state.actionHistory;

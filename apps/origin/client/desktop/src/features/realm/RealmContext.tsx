/**
 * RealmContext - State management for personal Realm
 *
 * Manages:
 * - Full realm data: terrain, structures, companions, atmosphere
 * - Avatar and presence state
 * - Camera and UI interactions
 * - Real-time updates and events
 */

import {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useMemo,
  useEffect,
  useRef,
  type ReactNode,
} from "react";
import type {
  Realm,
  RealmPresence,
  RealmMode,
  RealmSnapshot,
  Structure,
  AgentCompanion,
  RealmUIState,
  RealmTheme,
  RealmEvent,
  CameraMode,
  TimeOfDay,
  TerrainStyle,
  Vec3,
  Color,
  UserAvatar,
  TerrainConfig,
  AtmosphereConfig,
  ParticleSystem,
  RealmPortal,
  StructureState,
  CompanionBehavior,
  Sentinel,
  Monument,
  MonumentType,
  MonumentState,
  ActiveDispatch,
  DispatchStatus,
} from "./types";
import {
  inferStructureType as inferManifestStructureType,
  calculateComplexity as calculateManifestComplexity,
  generateStructureName as generateManifestName,
} from "./components/dispatch/manifestation-utils";
import { RealmRealtimeClient } from "./realmRealtime";

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Create a companion from an active dispatch.
 * Spawns a mechanical "construct" form companion near the monument.
 */
function createDispatchCompanion(dispatch: ActiveDispatch, monument: Monument): AgentCompanion {
  return {
    id: `companion-${dispatch.runId}`,
    agentId: dispatch.runId,
    name: `${monument.type.charAt(0).toUpperCase() + monument.type.slice(1)} Agent`,
    agentType: monument.type as AgentCompanion["agentType"],
    behavior: "working",
    position: {
      x: monument.position.x + (Math.random() - 0.5) * 2,
      y: monument.position.y + 0.5,
      z: monument.position.z + (Math.random() - 0.5) * 2,
    },
    rotation: { x: 0, y: 0, z: 0 },
    personality: "diligent",
    mood: 0.7,
    currentTask: {
      id: dispatch.runId,
      description: dispatch.task,
      progress: 0,
    },
    config: {
      form: "construct", // mechanical form for agents
      scale: 0.8,
      color: { h: 45, s: 0.8, l: 0.5 }, // gold-ish default
      trailEnabled: true,
    },
  };
}

// =============================================================================
// STATE
// =============================================================================

/** Queued manifestation - structure to spawn after dispatch completes */
export interface ManifestationQueue {
  id: string;
  /** Run ID that generated this manifestation */
  runId: string;
  /** Position to spawn the structure */
  position: Vec3;
  /** Type of structure to manifest (using ManifestStructureType strings) */
  structureType: string;
  /** Name for the structure */
  name: string;
  /** Monument type that completed the work */
  monumentType: MonumentType;
  /** When the manifestation was queued */
  queuedAt: number;
  /** Complexity score 0-1 based on output */
  complexity?: number;
}

interface RealmState {
  realm: Realm | null;
  ui: RealmUIState;
  loading: boolean;
  error: string | null;
  connected: boolean;
  /** Queue of realm events for effects */
  eventQueue: RealmEvent[];
  /** Glyph Sentinel dispatch system */
  sentinels: Sentinel[];
  monuments: Monument[];
  activeDispatches: ActiveDispatch[];
  selectedSentinelIndex: number | null;
  commandBarOpen: boolean;
  /** Queue of structures waiting to manifest after dispatch completion */
  pendingManifestations: ManifestationQueue[];
}

const DEFAULT_CAMERA = {
  mode: "orbit" as CameraMode,
  position: { x: 0, y: 8, z: 15 },
  target: { x: 0, y: 0, z: 0 },
  fov: 60,
  transitionProgress: 1,
};

// Default sentinels - 4 slots, all idle
const DEFAULT_SENTINELS: Sentinel[] = [
  { id: "sentinel-0", slotIndex: 0, state: "idle" },
  { id: "sentinel-1", slotIndex: 1, state: "idle" },
  { id: "sentinel-2", slotIndex: 2, state: "idle" },
  { id: "sentinel-3", slotIndex: 3, state: "idle" },
];

// Default monuments - positioned around platform at radius ~12
const DEFAULT_MONUMENTS: Monument[] = [
  { type: "claude", state: "idle", queue: [], position: { x: 0, y: 0.5, z: -10 } },    // north
  { type: "codex", state: "idle", queue: [], position: { x: 10, y: 0.5, z: 0 } },     // east
  { type: "opencode", state: "idle", queue: [], position: { x: 0, y: 0.5, z: 10 } },  // south
  { type: "crush", state: "idle", queue: [], position: { x: -10, y: 0.5, z: 0 } },    // west
];

const DEFAULT_UI: RealmUIState = {
  camera: DEFAULT_CAMERA,
  selectedStructureId: null,
  focusedCompanionId: null,
  highlightedCompanionId: null,
  showLabels: true,
  showPresences: true,
  showCompanionThoughts: true,
  interactionMode: "view",
  panel: {
    open: false,
    type: "structure",
  },
};

const initialState: RealmState = {
  realm: null,
  ui: DEFAULT_UI,
  loading: true,
  error: null,
  connected: false,
  eventQueue: [],
  // Glyph Sentinel dispatch system
  sentinels: DEFAULT_SENTINELS,
  monuments: DEFAULT_MONUMENTS,
  activeDispatches: [],
  selectedSentinelIndex: null,
  commandBarOpen: false,
  pendingManifestations: [],
};

// =============================================================================
// ACTIONS
// =============================================================================

type RealmAction =
  // Core
  | { type: "SET_REALM"; realm: Realm }
  | { type: "UPDATE_REALM"; updates: Partial<Realm> }
  | { type: "SET_LOADING"; loading: boolean }
  | { type: "SET_ERROR"; error: string | null }
  | { type: "SET_CONNECTED"; connected: boolean }
  // Structures
  | { type: "ADD_STRUCTURE"; structure: Structure }
  | { type: "UPDATE_STRUCTURE"; id: string; updates: Partial<Structure> }
  | { type: "REMOVE_STRUCTURE"; id: string }
  | { type: "SET_STRUCTURE_STATE"; id: string; state: StructureState }
  // Companions
  | { type: "ADD_COMPANION"; companion: AgentCompanion }
  | { type: "UPDATE_COMPANION"; id: string; updates: Partial<AgentCompanion> }
  | { type: "REMOVE_COMPANION"; id: string }
  | { type: "SET_COMPANION_BEHAVIOR"; id: string; behavior: CompanionBehavior }
  | { type: "MOVE_COMPANION"; id: string; position: Vec3 }
  // Presences
  | { type: "ADD_PRESENCE"; presence: RealmPresence }
  | { type: "UPSERT_PRESENCE"; presence: RealmPresence }
  | { type: "UPDATE_PRESENCE"; id: string; updates: Partial<RealmPresence> }
  | { type: "REMOVE_PRESENCE"; id: string }
  // Realm mode + snapshots
  | { type: "SET_REALM_MODE"; mode: RealmMode }
  | { type: "ADD_SNAPSHOT"; snapshot: RealmSnapshot }
  // Atmosphere
  | { type: "SET_TIME_OF_DAY"; timeOfDay: TimeOfDay }
  | { type: "UPDATE_ATMOSPHERE"; updates: Partial<AtmosphereConfig> }
  // UI
  | { type: "SET_UI"; ui: Partial<RealmUIState> }
  | { type: "SELECT_STRUCTURE"; id: string | null }
  | { type: "FOCUS_COMPANION"; id: string | null }
  | { type: "HIGHLIGHT_COMPANION"; id: string | null }
  | { type: "SET_CAMERA_MODE"; mode: CameraMode }
  | { type: "SET_CAMERA"; camera: Partial<RealmUIState["camera"]> }
  | { type: "TOGGLE_PANEL"; panelType?: RealmUIState["panel"]["type"] }
  | { type: "SET_INTERACTION_MODE"; mode: RealmUIState["interactionMode"] }
  | { type: "TOGGLE_LABELS" }
  | { type: "TOGGLE_PRESENCES" }
  | { type: "TOGGLE_COMPANION_THOUGHTS" }
  // Events
  | { type: "QUEUE_EVENT"; event: RealmEvent }
  | { type: "DEQUEUE_EVENT" }
  // Glyph Sentinel dispatch system
  | { type: "SELECT_SENTINEL"; index: number | null }
  | { type: "CHARGE_SENTINEL"; idea: string }
  | { type: "DEPLOY_SENTINEL"; monumentType: MonumentType; runId: string }
  | { type: "RETURN_SENTINEL"; sentinelId: string }
  | { type: "UPDATE_MONUMENT_STATE"; monumentType: MonumentType; state: MonumentState }
  | { type: "UPDATE_DISPATCH"; runId: string; updates: Partial<ActiveDispatch> }
  | { type: "TOGGLE_COMMAND_BAR" }
  // Dispatch completion flow
  | { type: "COMPLETE_DISPATCH"; runId: string; success: boolean; output: string }
  | { type: "ADD_MANIFESTATION"; manifestation: ManifestationQueue }
  | { type: "REMOVE_MANIFESTATION"; id: string };

function realmReducer(state: RealmState, action: RealmAction): RealmState {
  switch (action.type) {
    // Core
    case "SET_REALM":
      return { ...state, realm: action.realm, loading: false };

    case "UPDATE_REALM":
      if (!state.realm) return state;
      return { ...state, realm: { ...state.realm, ...action.updates } };

    case "SET_LOADING":
      return { ...state, loading: action.loading };

    case "SET_ERROR":
      return { ...state, error: action.error, loading: false };

    case "SET_CONNECTED":
      return { ...state, connected: action.connected };

    // Structures
    case "ADD_STRUCTURE":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          structures: [...state.realm.structures, action.structure],
        },
        eventQueue: [
          ...state.eventQueue,
          { type: "structure_emerging", structureId: action.structure.id },
        ],
      };

    case "UPDATE_STRUCTURE":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          structures: state.realm.structures.map((s) =>
            s.id === action.id ? { ...s, ...action.updates } : s
          ),
        },
      };

    case "REMOVE_STRUCTURE":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          structures: state.realm.structures.filter((s) => s.id !== action.id),
        },
        ui: {
          ...state.ui,
          selectedStructureId:
            state.ui.selectedStructureId === action.id
              ? null
              : state.ui.selectedStructureId,
        },
      };

    case "SET_STRUCTURE_STATE":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          structures: state.realm.structures.map((s) =>
            s.id === action.id ? { ...s, state: action.state } : s
          ),
        },
      };

    // Companions
    case "ADD_COMPANION":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          companions: [...state.realm.companions, action.companion],
        },
      };

    case "UPDATE_COMPANION":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          companions: state.realm.companions.map((c) =>
            c.id === action.id ? { ...c, ...action.updates } : c
          ),
        },
      };

    case "REMOVE_COMPANION":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          companions: state.realm.companions.filter((c) => c.id !== action.id),
        },
      };

    case "SET_COMPANION_BEHAVIOR":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          companions: state.realm.companions.map((c) =>
            c.id === action.id ? { ...c, behavior: action.behavior } : c
          ),
        },
      };

    case "MOVE_COMPANION":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          companions: state.realm.companions.map((c) =>
            c.id === action.id
              ? { ...c, targetPosition: action.position, behavior: "exploring" }
              : c
          ),
        },
      };

    // Presences
    case "ADD_PRESENCE":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          presences: [...state.realm.presences, action.presence],
        },
        eventQueue: [
          ...state.eventQueue,
          { type: "visitor_entered", presence: action.presence },
        ],
      };

    case "UPSERT_PRESENCE":
      if (!state.realm) return state;
      if (state.realm.presences.some((p) => p.id === action.presence.id)) {
        return {
          ...state,
          realm: {
            ...state.realm,
            presences: state.realm.presences.map((p) =>
              p.id === action.presence.id ? { ...p, ...action.presence } : p
            ),
          },
        };
      }
      return {
        ...state,
        realm: {
          ...state.realm,
          presences: [...state.realm.presences, action.presence],
        },
        eventQueue: [
          ...state.eventQueue,
          { type: "visitor_entered", presence: action.presence },
        ],
      };

    case "UPDATE_PRESENCE":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          presences: state.realm.presences.map((p) =>
            p.id === action.id ? { ...p, ...action.updates } : p
          ),
        },
      };

    case "REMOVE_PRESENCE":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          presences: state.realm.presences.filter((p) => p.id !== action.id),
        },
        eventQueue: [
          ...state.eventQueue,
          { type: "visitor_left", visitorId: action.id },
        ],
      };

    case "SET_REALM_MODE":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          mode: action.mode,
        },
        eventQueue: [
          ...state.eventQueue,
          { type: "realm_mode_changed", mode: action.mode },
        ],
      };

    case "ADD_SNAPSHOT":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          snapshots: [...state.realm.snapshots, action.snapshot],
        },
        eventQueue: [
          ...state.eventQueue,
          { type: "snapshot_created", snapshot: action.snapshot },
        ],
      };

    // Atmosphere
    case "SET_TIME_OF_DAY":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          atmosphere: { ...state.realm.atmosphere, timeOfDay: action.timeOfDay },
        },
        eventQueue: [
          ...state.eventQueue,
          { type: "atmosphere_changed", timeOfDay: action.timeOfDay },
        ],
      };

    case "UPDATE_ATMOSPHERE":
      if (!state.realm) return state;
      return {
        ...state,
        realm: {
          ...state.realm,
          atmosphere: { ...state.realm.atmosphere, ...action.updates },
        },
      };

    // UI
    case "SET_UI":
      return { ...state, ui: { ...state.ui, ...action.ui } };

    case "SELECT_STRUCTURE":
      return {
        ...state,
        ui: {
          ...state.ui,
          selectedStructureId: action.id,
          focusedCompanionId: null,
        },
        eventQueue: [
          ...state.eventQueue,
          { type: "structure_selected", structureId: action.id },
        ],
      };

    case "FOCUS_COMPANION":
      return {
        ...state,
        ui: {
          ...state.ui,
          focusedCompanionId: action.id,
          selectedStructureId: null,
        },
      };

    case "HIGHLIGHT_COMPANION":
      return {
        ...state,
        ui: {
          ...state.ui,
          highlightedCompanionId: action.id,
        },
      };

    case "SET_CAMERA_MODE":
      return {
        ...state,
        ui: {
          ...state.ui,
          camera: { ...state.ui.camera, mode: action.mode },
        },
      };

    case "SET_CAMERA":
      return {
        ...state,
        ui: {
          ...state.ui,
          camera: { ...state.ui.camera, ...action.camera },
        },
      };

    case "TOGGLE_PANEL":
      const newPanelType = action.panelType || state.ui.panel.type;
      const shouldClose =
        state.ui.panel.open && state.ui.panel.type === newPanelType;
      return {
        ...state,
        ui: {
          ...state.ui,
          panel: {
            open: !shouldClose,
            type: newPanelType,
          },
        },
      };

    case "SET_INTERACTION_MODE":
      return {
        ...state,
        ui: { ...state.ui, interactionMode: action.mode },
      };

    case "TOGGLE_LABELS":
      return {
        ...state,
        ui: { ...state.ui, showLabels: !state.ui.showLabels },
      };

    case "TOGGLE_PRESENCES":
      return {
        ...state,
        ui: { ...state.ui, showPresences: !state.ui.showPresences },
      };

    case "TOGGLE_COMPANION_THOUGHTS":
      return {
        ...state,
        ui: { ...state.ui, showCompanionThoughts: !state.ui.showCompanionThoughts },
      };

    // Events
    case "QUEUE_EVENT":
      return { ...state, eventQueue: [...state.eventQueue, action.event] };

    case "DEQUEUE_EVENT":
      return { ...state, eventQueue: state.eventQueue.slice(1) };

    // Glyph Sentinel dispatch system
    case "SELECT_SENTINEL":
      return { ...state, selectedSentinelIndex: action.index };

    case "CHARGE_SENTINEL": {
      if (state.selectedSentinelIndex === null) return state;
      return {
        ...state,
        sentinels: state.sentinels.map((s) =>
          s.slotIndex === state.selectedSentinelIndex
            ? { ...s, state: "charging" as const, chargedIdea: action.idea }
            : s
        ),
      };
    }

    case "DEPLOY_SENTINEL": {
      if (state.selectedSentinelIndex === null) return state;
      const sentinel = state.sentinels.find(
        (s) => s.slotIndex === state.selectedSentinelIndex
      );
      if (!sentinel || sentinel.state !== "charging" || !sentinel.chargedIdea) {
        return state;
      }

      const monument = state.monuments.find((m) => m.type === action.monumentType);
      if (!monument) return state;

      const newDispatch: ActiveDispatch = {
        runId: action.runId,
        sentinelId: sentinel.id,
        monumentType: action.monumentType,
        task: sentinel.chargedIdea,
        status: "running",
        startedAt: Date.now(),
      };

      // Create a companion to represent the working agent
      const newCompanion = createDispatchCompanion(newDispatch, monument);

      // Add companion to realm if it exists
      const updatedRealm = state.realm
        ? {
            ...state.realm,
            companions: [...state.realm.companions, newCompanion],
          }
        : state.realm;

      return {
        ...state,
        realm: updatedRealm,
        sentinels: state.sentinels.map((s) =>
          s.id === sentinel.id
            ? {
                ...s,
                state: "deployed" as const,
                deployedTo: action.monumentType,
                runId: action.runId,
              }
            : s
        ),
        monuments: state.monuments.map((m) =>
          m.type === action.monumentType
            ? { ...m, state: "active" as const, queue: [...m.queue, action.runId] }
            : m
        ),
        activeDispatches: [...state.activeDispatches, newDispatch],
        selectedSentinelIndex: null,
      };
    }

    case "RETURN_SENTINEL": {
      const sentinel = state.sentinels.find((s) => s.id === action.sentinelId);
      if (!sentinel) return state;

      // Find the associated dispatch to get the monument type
      const dispatch = state.activeDispatches.find(
        (d) => d.sentinelId === action.sentinelId && d.status === "running"
      );

      // Update companion behavior to "returning" if dispatch exists
      const companionId = dispatch ? `companion-${dispatch.runId}` : null;
      const updatedRealm = state.realm && companionId
        ? {
            ...state.realm,
            companions: state.realm.companions.map((c) =>
              c.id === companionId
                ? {
                    ...c,
                    behavior: "returning" as const,
                    // Set target position to avatar location for return animation
                    targetPosition: state.realm?.avatar.position,
                    currentTask: undefined,
                  }
                : c
            ),
          }
        : state.realm;

      return {
        ...state,
        realm: updatedRealm,
        sentinels: state.sentinels.map((s) =>
          s.id === action.sentinelId
            ? {
                ...s,
                state: "idle" as const,
                chargedIdea: undefined,
                deployedTo: undefined,
                runId: undefined,
              }
            : s
        ),
        monuments: dispatch
          ? state.monuments.map((m) =>
              m.type === dispatch.monumentType
                ? {
                    ...m,
                    queue: m.queue.filter((id) => id !== dispatch.runId),
                    state:
                      m.queue.length <= 1
                        ? ("idle" as const)
                        : m.state,
                  }
                : m
            )
          : state.monuments,
      };
    }

    case "UPDATE_MONUMENT_STATE":
      return {
        ...state,
        monuments: state.monuments.map((m) =>
          m.type === action.monumentType ? { ...m, state: action.state } : m
        ),
      };

    case "UPDATE_DISPATCH":
      return {
        ...state,
        activeDispatches: state.activeDispatches.map((d) =>
          d.runId === action.runId ? { ...d, ...action.updates } : d
        ),
      };

    case "TOGGLE_COMMAND_BAR":
      return { ...state, commandBarOpen: !state.commandBarOpen };

    // Dispatch completion flow
    case "COMPLETE_DISPATCH": {
      const dispatch = state.activeDispatches.find((d) => d.runId === action.runId);
      if (!dispatch) return state;

      const newStatus: DispatchStatus = action.success ? "completed" : "failed";
      const monument = state.monuments.find((m) => m.type === dispatch.monumentType);

      // Update companion to returning behavior
      const companionId = `companion-${dispatch.runId}`;
      const updatedRealm = state.realm
        ? {
            ...state.realm,
            companions: state.realm.companions.map((c) =>
              c.id === companionId
                ? {
                    ...c,
                    behavior: "returning" as const,
                    targetPosition: state.realm?.avatar.position,
                    currentTask: undefined,
                  }
                : c
            ),
          }
        : state.realm;

      // Update sentinel to returning state
      const updatedSentinels = state.sentinels.map((s) =>
        s.id === dispatch.sentinelId
          ? { ...s, state: "returning" as const }
          : s
      );

      // Queue a manifestation - infer structure type from task and output
      const structureType = action.success
        ? inferManifestStructureType(dispatch.task)
        : "failed";
      const complexity = calculateManifestComplexity(action.output);
      const structureName = generateManifestName(dispatch.task);

      const newManifestation: ManifestationQueue | null = monument
        ? {
            id: `manifest-${action.runId}`,
            runId: action.runId,
            position: {
              x: monument.position.x + (Math.random() - 0.5) * 4,
              y: 0,
              z: monument.position.z + (Math.random() - 0.5) * 4,
            },
            structureType,
            name: structureName,
            monumentType: dispatch.monumentType as MonumentType,
            queuedAt: Date.now(),
            complexity,
          }
        : null;

      return {
        ...state,
        realm: updatedRealm,
        sentinels: updatedSentinels,
        activeDispatches: state.activeDispatches.map((d) =>
          d.runId === action.runId
            ? { ...d, status: newStatus, output: action.output }
            : d
        ),
        pendingManifestations: newManifestation
          ? [...state.pendingManifestations, newManifestation]
          : state.pendingManifestations,
        eventQueue: [
          ...state.eventQueue,
          {
            type: action.success ? "companion_task_completed" : "companion_task_completed",
            companionId,
          },
        ],
      };
    }

    case "ADD_MANIFESTATION":
      return {
        ...state,
        pendingManifestations: [...state.pendingManifestations, action.manifestation],
      };

    case "REMOVE_MANIFESTATION":
      return {
        ...state,
        pendingManifestations: state.pendingManifestations.filter(
          (m) => m.id !== action.id
        ),
      };

    default:
      return state;
  }
}

// =============================================================================
// CONTEXT
// =============================================================================

interface RealmContextValue {
  state: RealmState;

  // Realm
  loadRealm: (userId?: string) => Promise<void>;
  renameRealm: (name: string) => void;
  updateTheme: (theme: Partial<RealmTheme>) => void;
  setPublic: (isPublic: boolean) => void;

  // Structures
  addStructure: (structure: Structure) => void;
  selectStructure: (id: string | null) => void;
  focusStructure: (id: string) => void;
  setStructureState: (id: string, state: StructureState) => void;
  getSelectedStructure: () => Structure | null;

  // Companions
  focusCompanion: (id: string | null) => void;
  highlightCompanion: (id: string | null) => void;
  summonCompanion: (id: string) => void;
  setCompanionTask: (id: string, task: string) => void;
  getFocusedCompanion: () => AgentCompanion | null;

  // Atmosphere
  setTimeOfDay: (time: TimeOfDay) => void;

  // Presences
  getPresenceCount: () => number;
  getActivePresences: () => RealmPresence[];
  setRealmMode: (mode: RealmMode) => void;
  crystallizeSnapshot: (name: string) => RealmSnapshot | null;
  simulateGate: (gateName?: string) => void;

  // Camera & UI
  setCameraMode: (mode: CameraMode) => void;
  setCameraTarget: (target: Vec3) => void;
  reportCameraPose: (pose: { position: Vec3; target: Vec3 }) => void;
  togglePanel: (panel?: RealmUIState["panel"]["type"]) => void;
  setInteractionMode: (mode: RealmUIState["interactionMode"]) => void;
  toggleLabels: () => void;
  togglePresences: () => void;
  toggleCompanionThoughts: () => void;

  // Events
  consumeEvent: () => RealmEvent | null;

  // Navigation
  visitRealm: (realmId: string) => Promise<void>;
  returnHome: () => void;

  // Glyph Sentinel dispatch system
  selectSentinel: (index: number | null) => void;
  chargeSentinel: (idea: string) => void;
  deploySentinel: (monumentType: MonumentType) => Promise<string>;
  returnSentinel: (sentinelId: string) => void;
  setMonumentTargeted: (type: MonumentType, targeted: boolean) => void;
  toggleCommandBar: () => void;
  // Dispatch completion
  completeDispatch: (runId: string, success: boolean, output: string) => void;
  removeManifestation: (id: string) => void;
}

const RealmContext = createContext<RealmContextValue | null>(null);

// =============================================================================
// MOCK DATA GENERATION
// =============================================================================

function generateColor(hue: number, s = 0.7, l = 0.5): Color {
  return { h: hue, s, l };
}

function createPresence({
  userId,
  username,
  avatar,
  position,
  isOwner,
  sessionId,
}: {
  userId: string;
  username: string;
  avatar: UserAvatar;
  position: Vec3;
  isOwner: boolean;
  sessionId: string;
}): RealmPresence {
  const now = new Date().toISOString();
  return {
    id: `presence-${userId}-${sessionId}`,
    visitorId: userId,
    userId,
    username,
    avatar: {
      style: avatar.config.style,
      color: avatar.config.primaryColor,
    },
    position,
    status: "active",
    activity: "Exploring",
    joinedAt: now,
    isOwner,
  };
}

function createSnapshot({
  realm,
  name,
  authorId,
  authorName,
}: {
  realm: Realm;
  name: string;
  authorId: string;
  authorName: string;
}): RealmSnapshot {
  const now = new Date().toISOString();
  return {
    id: `snapshot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    createdAt: now,
    mode: realm.mode,
    author: { userId: authorId, username: authorName },
    layout: {
      structures: realm.structures.map((structure) => ({
        id: structure.id,
        type: structure.type,
        name: structure.name,
        position: structure.position,
        rotation: structure.rotation,
        visual: structure.visual,
      })),
    },
  };
}

function generateMockRealm(userId: string): Realm {
  const now = new Date().toISOString();
  const baseHue = Math.random() * 360;

  // Generate avatar
  const avatar: UserAvatar = {
    id: `avatar-${userId}`,
    userId,
    config: {
      style: ["abstract", "elemental", "geometric", "organic"][
        Math.floor(Math.random() * 4)
      ] as UserAvatar["config"]["style"],
      complexity: 0.7,
      primaryColor: generateColor(baseHue),
      accentColor: generateColor((baseHue + 30) % 360, 0.8, 0.6),
      auraIntensity: 0.6,
    },
    position: { x: 0, y: 0.5, z: 0 },
    rotation: { x: 0, y: 0, z: 0 },
    state: "idle",
  };

  // Generate terrain config
  const terrain: TerrainConfig = {
    style: "floating_islands",
    seed: Math.floor(Math.random() * 10000),
    radius: 30,
    elevation: 5,
    features: [],
    fogDensity: 0.3,
    particleCount: 200,
  };

  // Generate atmosphere
  const atmosphere: AtmosphereConfig = {
    timeOfDay: "ethereal",
    skyColors: [
      generateColor(240, 0.3, 0.1),
      generateColor(260, 0.4, 0.2),
      generateColor(280, 0.5, 0.3),
    ],
    fogColor: generateColor(baseHue, 0.2, 0.15),
    ambientIntensity: 0.4,
    sunPosition: { x: 100, y: 100, z: 50 },
    starVisibility: 0.7,
    auroraEnabled: true,
    nebulaVisible: true,
    primaryColor: generateColor(baseHue),
    particles: [
      {
        type: "sparkle",
        density: 0.5,
        color: generateColor(baseHue, 0.8, 0.7),
        size: 2,
        speed: 0.5,
      },
      {
        type: "energy",
        density: 0.3,
        color: generateColor((baseHue + 180) % 360, 0.7, 0.6),
        size: 1,
        speed: 0.3,
      },
    ],
  } as AtmosphereConfig & { primaryColor: Color; particles: Array<{ type: string; density: number; color: Color; size: number; speed: number }> };

  // Generate structures
  const structures: Structure[] = [
    {
      id: "nexus-1",
      type: "nexus",
      name: "Core Nexus",
      description: "The heart of your realm",
      source: { type: "system", createdAt: now },
      semantics: {
        tags: ["core", "central"],
        mood: "mystical",
        complexity: 0.8,
        quality: 1,
      },
      visual: {
        variant: { index: 0, name: "Radiant Core", meshType: "procedural" },
        scale: 1.5,
        glowIntensity: 0.8,
        color: generateColor(baseHue),
        emissiveColor: generateColor(baseHue, 0.9, 0.7),
      },
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      state: "active",
      emergenceProgress: 1,
      addedAt: now,
    },
    {
      id: "spire-1",
      type: "spire",
      name: "Dark Dungeon",
      description: "A tower born from your first world",
      source: { type: "build", id: "build-123", createdAt: now },
      semantics: {
        tags: ["dark", "dungeon", "gothic"],
        mood: "dark",
        complexity: 0.7,
        quality: 0.85,
      },
      visual: {
        variant: { index: 1, name: "Gothic Tower", meshType: "procedural" },
        scale: 1.2,
        glowIntensity: 0.5,
        color: generateColor(270, 0.6, 0.3),
        emissiveColor: generateColor(280, 0.8, 0.5),
      },
      position: { x: -4, y: 0, z: -3 },
      rotation: { x: 0, y: 0.3, z: 0 },
      state: "active",
      emergenceProgress: 1,
      addedAt: now,
    },
    {
      id: "garden-1",
      type: "garden",
      name: "Evolution Chamber",
      description: "Where prompts evolve and grow",
      source: { type: "experiment", id: "exp-789", createdAt: now },
      semantics: {
        tags: ["growth", "organic", "evolution"],
        mood: "organic",
        complexity: 0.9,
        quality: 0.9,
      },
      visual: {
        variant: { index: 0, name: "Living Garden", meshType: "procedural" },
        scale: 1.1,
        glowIntensity: 0.6,
        color: generateColor(120, 0.7, 0.4),
        emissiveColor: generateColor(100, 0.8, 0.5),
      },
      position: { x: 5, y: 0, z: -2 },
      rotation: { x: 0, y: -0.5, z: 0 },
      state: "active",
      emergenceProgress: 1,
      addedAt: now,
    },
    {
      id: "crystal-1",
      type: "crystal",
      name: "Prismatic Asset",
      description: "A crystallized creation",
      source: { type: "artifact", id: "art-abc", createdAt: now },
      semantics: {
        tags: ["crystal", "prismatic", "light"],
        mood: "light",
        complexity: 0.6,
        quality: 1,
      },
      visual: {
        variant: { index: 1, name: "Prism Cluster", meshType: "procedural" },
        scale: 0.9,
        glowIntensity: 0.9,
        color: generateColor(180, 0.8, 0.6),
        emissiveColor: generateColor(200, 0.9, 0.7),
      },
      position: { x: 3, y: 0, z: 4 },
      rotation: { x: 0, y: 1.2, z: 0 },
      state: "active",
      emergenceProgress: 1,
      addedAt: now,
    },
    {
      id: "beacon-1",
      type: "beacon",
      name: "Live Gallery",
      description: "Signals your deployed work",
      source: { type: "deployment", id: "deploy-xyz", createdAt: now },
      semantics: {
        tags: ["beacon", "signal", "broadcast"],
        mood: "technical",
        complexity: 0.5,
        quality: 0.95,
      },
      visual: {
        variant: { index: 0, name: "Signal Tower", meshType: "procedural" },
        scale: 0.8,
        glowIntensity: 1,
        color: generateColor(45, 0.9, 0.5),
        emissiveColor: generateColor(50, 1, 0.6),
      },
      position: { x: -3, y: 0, z: 5 },
      rotation: { x: 0, y: 0.8, z: 0 },
      state: "resonating",
      emergenceProgress: 1,
      addedAt: now,
    },
  ];

  // Generate companions
  const companions: AgentCompanion[] = [
    {
      id: "companion-opus",
      agentId: "opus-1",
      name: "Opus",
      agentType: "opus",
      config: {
        form: "elemental",
        scale: 1.2,
        color: generateColor(45, 0.8, 0.5),
        trailEnabled: true,
      },
      personality: "diligent",
      position: { x: 2, y: 0.5, z: 2 },
      rotation: { x: 0, y: 0, z: 0 },
      behavior: "working",
      currentTask: {
        id: "task-1",
        description: "Optimizing world generation",
        progress: 0.6,
      },
      mood: 0.8,
    },
    {
      id: "companion-codex",
      agentId: "codex-1",
      name: "Codex",
      agentType: "codex",
      config: {
        form: "construct",
        scale: 1,
        color: generateColor(120, 0.7, 0.5),
        trailEnabled: false,
      },
      personality: "curious",
      position: { x: -2, y: 0.5, z: 3 },
      rotation: { x: 0, y: 0, z: 0 },
      behavior: "exploring",
      mood: 0.5,
    },
    {
      id: "companion-claude",
      agentId: "claude-1",
      name: "Claude",
      agentType: "claude",
      config: {
        form: "sprite",
        scale: 0.9,
        color: generateColor(25, 0.9, 0.5),
        trailEnabled: true,
      },
      personality: "playful",
      position: { x: 0, y: 0.5, z: -3 },
      rotation: { x: 0, y: 0, z: 0 },
      behavior: "idle",
      mood: 0.9,
    },
  ];

  // Generate particle systems
  const particleSystems: ParticleSystem[] = [
    {
      id: "particles-ambient",
      type: "stardust",
      bounds: { min: { x: -20, y: 0, z: -20 }, max: { x: 20, y: 15, z: 20 } },
      count: 200,
      color: generateColor(baseHue, 0.5, 0.7),
      speed: 0.2,
      sizeRange: [0.02, 0.08],
    },
    {
      id: "particles-energy",
      type: "energy_flow",
      bounds: { min: { x: -5, y: 0, z: -5 }, max: { x: 5, y: 5, z: 5 } },
      count: 50,
      color: generateColor((baseHue + 180) % 360, 0.8, 0.6),
      speed: 0.5,
      sizeRange: [0.05, 0.15],
    },
  ];

  const presences: RealmPresence[] = [];

  return {
    id: `realm-${userId}`,
    ownerId: userId,
    ownerUsername: "You",
    mode: "play",
    name: "My Realm",
    description: "A space where creations come to life",
    theme: {
      hue: baseHue,
      saturation: 0.7,
      terrainStyle: "floating_islands",
      preferredTime: "ethereal",
    },
    terrain,
    atmosphere,
    avatar,
    structures,
    companions,
    particleSystems,
    presences,
    portals: [],
    snapshots: [],
    stats: {
      totalBuilds: 12,
      totalExperiments: 5,
      totalArtifacts: 34,
      totalDeployments: 3,
      totalAchievements: 7,
      totalVisitors: 156,
      creationHours: 48,
      realmAge: 30,
      createdAt: now,
    },
    isPublic: true,
    lastActivityAt: now,
  };
}

// =============================================================================
// PROVIDER
// =============================================================================

interface RealmProviderProps {
  children: ReactNode;
  userId?: string;
}

export function RealmProvider({ children, userId = "current-user" }: RealmProviderProps) {
  const [state, dispatch] = useReducer(realmReducer, initialState);
  const sessionIdRef = useRef(
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `session-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const realtimeRef = useRef<RealmRealtimeClient | null>(null);
  const localPresenceRef = useRef<RealmPresence | null>(null);
  const realmRef = useRef<Realm | null>(null);
  const uiRef = useRef<RealmUIState>(DEFAULT_UI);
  const connectedRef = useRef(false);
  const cameraPoseRef = useRef<{ position: Vec3; target: Vec3 } | null>(null);

  useEffect(() => {
    realmRef.current = state.realm;
    uiRef.current = state.ui;
    connectedRef.current = state.connected;
  }, [state.realm, state.ui, state.connected]);

  // Load realm on mount
  useEffect(() => {
    loadRealm();
  }, [userId]);

  useEffect(() => {
    if (!state.realm) return;

    const selfPresence = createPresence({
      userId,
      username: state.realm.ownerUsername || "You",
      avatar: state.realm.avatar,
      position: state.realm.avatar.position,
      isOwner: true,
      sessionId: sessionIdRef.current,
    });
    localPresenceRef.current = selfPresence;

    const client = new RealmRealtimeClient({
      realmId: state.realm.id,
      senderId: selfPresence.id,
      selfPresence,
      wsUrl: import.meta.env.VITE_REALM_WS_URL,
      livekitUrl: import.meta.env.VITE_REALM_LIVEKIT_URL,
      livekitToken: import.meta.env.VITE_REALM_LIVEKIT_TOKEN,
    });

    realtimeRef.current = client;
    dispatch({ type: "UPSERT_PRESENCE", presence: selfPresence });

    const offJoin = client.on("presence:join", (event) => {
      dispatch({ type: "UPSERT_PRESENCE", presence: event.presence });
    });
    const offUpdate = client.on("presence:update", (event) => {
      dispatch({ type: "UPSERT_PRESENCE", presence: event.presence });
    });
    const offLeave = client.on("presence:leave", (event) => {
      dispatch({ type: "REMOVE_PRESENCE", id: event.id });
    });
    const offSnapshot = client.on("snapshot:create", (event) => {
      dispatch({ type: "ADD_SNAPSHOT", snapshot: event.snapshot });
    });
    const offMode = client.on("realm:mode", (event) => {
      dispatch({ type: "SET_REALM_MODE", mode: event.mode });
    });

    client.connect((connected) => dispatch({ type: "SET_CONNECTED", connected }));

    return () => {
      offJoin();
      offUpdate();
      offLeave();
      offSnapshot();
      offMode();
      client.disconnect();
      realtimeRef.current = null;
      dispatch({ type: "SET_CONNECTED", connected: false });
    };
    // Intentional: only reconnect when realm changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.realm?.id, userId]);

  useEffect(() => {
    if (!state.realm) return;

    const interval = window.setInterval(() => {
      if (!connectedRef.current) return;
      const realm = realmRef.current;
      const presence = localPresenceRef.current;
      const realtime = realtimeRef.current;
      if (!realm || !presence || !realtime) return;

      const cameraPose = cameraPoseRef.current;
      const position = cameraPose?.position ?? realm.avatar.position;
      const activity = uiRef.current.selectedStructureId ? "Inspecting" : "Exploring";
      const updates: Partial<RealmPresence> = {
        position,
        activity,
        status: "active",
      };

      const updatedPresence = { ...presence, ...updates };
      localPresenceRef.current = updatedPresence;
      dispatch({ type: "UPDATE_PRESENCE", id: presence.id, updates });
      realtime.send({ type: "presence:update", presence: updatedPresence });
    }, 1500);

    return () => window.clearInterval(interval);
  }, [state.realm?.id]);

  // ---------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------

  const loadRealm = useCallback(async (targetUserId?: string) => {
    dispatch({ type: "SET_LOADING", loading: true });
    try {
      // TODO: Fetch from API
      await new Promise((r) => setTimeout(r, 500));
      const realm = generateMockRealm(targetUserId || userId);
      dispatch({ type: "SET_REALM", realm });
      dispatch({ type: "SET_CONNECTED", connected: true });
    } catch (err) {
      dispatch({ type: "SET_ERROR", error: String(err) });
    }
  }, [userId]);

  const renameRealm = useCallback((name: string) => {
    dispatch({ type: "UPDATE_REALM", updates: { name } });
  }, []);

  const updateTheme = useCallback((theme: Partial<RealmTheme>) => {
    if (!state.realm) return;
    dispatch({
      type: "UPDATE_REALM",
      updates: { theme: { ...state.realm.theme, ...theme } },
    });
  }, [state.realm]);

  const setPublic = useCallback((isPublic: boolean) => {
    dispatch({ type: "UPDATE_REALM", updates: { isPublic } });
  }, []);

  // Structures
  const addStructure = useCallback((structure: Structure) => {
    dispatch({ type: "ADD_STRUCTURE", structure });
  }, []);

  const selectStructure = useCallback((id: string | null) => {
    dispatch({ type: "SELECT_STRUCTURE", id });
  }, []);

  const focusStructure = useCallback((id: string) => {
    const structure = state.realm?.structures.find((s) => s.id === id);
    if (structure) {
      dispatch({ type: "SELECT_STRUCTURE", id });
      dispatch({
        type: "SET_CAMERA",
        camera: {
          mode: "focus",
          target: structure.position,
          transitionProgress: 0,
        },
      });
    }
  }, [state.realm]);

  const setStructureState = useCallback((id: string, structureState: StructureState) => {
    dispatch({ type: "SET_STRUCTURE_STATE", id, state: structureState });
  }, []);

  const getSelectedStructure = useCallback(() => {
    if (!state.realm || !state.ui.selectedStructureId) return null;
    return state.realm.structures.find((s) => s.id === state.ui.selectedStructureId) || null;
  }, [state.realm, state.ui.selectedStructureId]);

  // Companions
  const focusCompanion = useCallback((id: string | null) => {
    dispatch({ type: "FOCUS_COMPANION", id });
    if (id) {
      const companion = state.realm?.companions.find((c) => c.id === id);
      if (companion) {
        dispatch({
          type: "SET_CAMERA",
          camera: {
            mode: "focus",
            target: companion.position,
            transitionProgress: 0,
          },
        });
      }
    }
  }, [state.realm]);

  const highlightCompanion = useCallback((id: string | null) => {
    dispatch({ type: "HIGHLIGHT_COMPANION", id });
  }, []);

  const summonCompanion = useCallback((id: string) => {
    if (!state.realm) return;
    dispatch({
      type: "SET_COMPANION_BEHAVIOR",
      id,
      behavior: "summoned",
    });
    dispatch({
      type: "MOVE_COMPANION",
      id,
      position: state.realm.avatar.position,
    });
    dispatch({
      type: "QUEUE_EVENT",
      event: { type: "companion_summoned", companionId: id },
    });
  }, [state.realm]);

  const setCompanionTask = useCallback((id: string, description: string) => {
    dispatch({
      type: "UPDATE_COMPANION",
      id,
      updates: {
        behavior: "working",
        currentTask: { id: `task-${Date.now()}`, description, progress: 0 },
      },
    });
    dispatch({
      type: "QUEUE_EVENT",
      event: { type: "companion_task_started", companionId: id, task: description },
    });
  }, []);

  const getFocusedCompanion = useCallback(() => {
    if (!state.realm || !state.ui.focusedCompanionId) return null;
    return state.realm.companions.find((c) => c.id === state.ui.focusedCompanionId) || null;
  }, [state.realm, state.ui.focusedCompanionId]);

  // Atmosphere
  const setTimeOfDay = useCallback((time: TimeOfDay) => {
    dispatch({ type: "SET_TIME_OF_DAY", timeOfDay: time });
  }, []);

  // Presences
  const getPresenceCount = useCallback(() => {
    return state.realm?.presences.length ?? 0;
  }, [state.realm]);

  const getActivePresences = useCallback(() => {
    return state.realm?.presences.filter((p) => p.status !== "away") ?? [];
  }, [state.realm]);

  const setRealmMode = useCallback((mode: RealmMode) => {
    dispatch({ type: "SET_REALM_MODE", mode });
    realtimeRef.current?.send({ type: "realm:mode", mode, by: userId });
  }, [userId]);

  const crystallizeSnapshot = useCallback((name: string) => {
    if (!state.realm) return null;
    const snapshot = createSnapshot({
      realm: state.realm,
      name,
      authorId: userId,
      authorName: state.realm.ownerUsername || "You",
    });
    dispatch({ type: "ADD_SNAPSHOT", snapshot });
    realtimeRef.current?.send({ type: "snapshot:create", snapshot });
    return snapshot;
  }, [state.realm, userId]);

  const simulateGate = useCallback((gateName?: string) => {
    const gate = gateName || "realtime";
    dispatch({
      type: "QUEUE_EVENT",
      event: { type: "gate_simulated", gate, status: "pass" },
    });
  }, []);

  // Camera & UI
  const setCameraMode = useCallback((mode: CameraMode) => {
    dispatch({ type: "SET_CAMERA_MODE", mode });
  }, []);

  const setCameraTarget = useCallback((target: Vec3) => {
    dispatch({
      type: "SET_CAMERA",
      camera: { target, transitionProgress: 0 },
    });
  }, []);

  const reportCameraPose = useCallback((pose: { position: Vec3; target: Vec3 }) => {
    cameraPoseRef.current = pose;
  }, []);

  const togglePanel = useCallback((panel?: RealmUIState["panel"]["type"]) => {
    dispatch({ type: "TOGGLE_PANEL", panelType: panel });
  }, []);

  const setInteractionMode = useCallback((mode: RealmUIState["interactionMode"]) => {
    dispatch({ type: "SET_INTERACTION_MODE", mode });
  }, []);

  const toggleLabels = useCallback(() => {
    dispatch({ type: "TOGGLE_LABELS" });
  }, []);

  const togglePresences = useCallback(() => {
    dispatch({ type: "TOGGLE_PRESENCES" });
  }, []);

  const toggleCompanionThoughts = useCallback(() => {
    dispatch({ type: "TOGGLE_COMPANION_THOUGHTS" });
  }, []);

  // Events
  const consumeEvent = useCallback(() => {
    if (state.eventQueue.length === 0) return null;
    const event = state.eventQueue[0];
    dispatch({ type: "DEQUEUE_EVENT" });
    return event;
  }, [state.eventQueue]);

  // Navigation
  const visitRealm = useCallback(async (realmId: string) => {
    const targetUserId = realmId.replace("realm-", "");
    await loadRealm(targetUserId);
  }, [loadRealm]);

  const returnHome = useCallback(() => {
    loadRealm(userId);
  }, [loadRealm, userId]);

  // ---------------------------------------------------------------------------
  // Glyph Sentinel dispatch system
  // ---------------------------------------------------------------------------

  const selectSentinel = useCallback((index: number | null) => {
    dispatch({ type: "SELECT_SENTINEL", index });
  }, []);

  const chargeSentinel = useCallback((idea: string) => {
    dispatch({ type: "CHARGE_SENTINEL", idea });
  }, []);

  const deploySentinel = useCallback(async (monumentType: MonumentType): Promise<string> => {
    // Generate a run ID (in production this would come from kernel API)
    const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    dispatch({ type: "DEPLOY_SENTINEL", monumentType, runId });
    dispatch({
      type: "QUEUE_EVENT",
      event: { type: "companion_task_started", companionId: monumentType, task: "Sentinel deployed" },
    });
    return runId;
  }, []);

  const returnSentinel = useCallback((sentinelId: string) => {
    dispatch({ type: "RETURN_SENTINEL", sentinelId });
  }, []);

  const setMonumentTargeted = useCallback((type: MonumentType, targeted: boolean) => {
    dispatch({
      type: "UPDATE_MONUMENT_STATE",
      monumentType: type,
      state: targeted ? "targeted" : "idle",
    });
  }, []);

  const toggleCommandBar = useCallback(() => {
    dispatch({ type: "TOGGLE_COMMAND_BAR" });
  }, []);

  // ---------------------------------------------------------------------------
  // Dispatch completion
  // ---------------------------------------------------------------------------

  const completeDispatch = useCallback((runId: string, success: boolean, output: string) => {
    dispatch({ type: "COMPLETE_DISPATCH", runId, success, output });

    // After a delay, return the sentinel to idle (simulating companion reaching avatar)
    const dispatchData = state.activeDispatches.find((d) => d.runId === runId);
    if (dispatchData) {
      setTimeout(() => {
        dispatch({
          type: "RETURN_SENTINEL",
          sentinelId: dispatchData.sentinelId,
        });
      }, 3000); // 3 second delay for return animation
    }
  }, [state.activeDispatches]);

  const removeManifestation = useCallback((id: string) => {
    dispatch({ type: "REMOVE_MANIFESTATION", id });
  }, []);

  // ---------------------------------------------------------------------------
  // Context Value
  // ---------------------------------------------------------------------------

  const value = useMemo(
    (): RealmContextValue => ({
      state,
      loadRealm,
      renameRealm,
      updateTheme,
      setPublic,
      addStructure,
      selectStructure,
      focusStructure,
      setStructureState,
      getSelectedStructure,
      focusCompanion,
      highlightCompanion,
      summonCompanion,
      setCompanionTask,
      getFocusedCompanion,
      setTimeOfDay,
      getPresenceCount,
      getActivePresences,
      setRealmMode,
      crystallizeSnapshot,
      simulateGate,
      setCameraMode,
      setCameraTarget,
      reportCameraPose,
      togglePanel,
      setInteractionMode,
      toggleLabels,
      togglePresences,
      toggleCompanionThoughts,
      consumeEvent,
      visitRealm,
      returnHome,
      // Glyph Sentinel dispatch system
      selectSentinel,
      chargeSentinel,
      deploySentinel,
      returnSentinel,
      setMonumentTargeted,
      toggleCommandBar,
      // Dispatch completion
      completeDispatch,
      removeManifestation,
    }),
    [
      state,
      loadRealm,
      renameRealm,
      updateTheme,
      setPublic,
      addStructure,
      selectStructure,
      focusStructure,
      setStructureState,
      getSelectedStructure,
      focusCompanion,
      highlightCompanion,
      summonCompanion,
      setCompanionTask,
      getFocusedCompanion,
      setTimeOfDay,
      getPresenceCount,
      getActivePresences,
      setRealmMode,
      crystallizeSnapshot,
      simulateGate,
      setCameraMode,
      setCameraTarget,
      reportCameraPose,
      togglePanel,
      setInteractionMode,
      toggleLabels,
      togglePresences,
      toggleCompanionThoughts,
      consumeEvent,
      visitRealm,
      returnHome,
      // Glyph Sentinel dispatch system
      selectSentinel,
      chargeSentinel,
      deploySentinel,
      returnSentinel,
      setMonumentTargeted,
      toggleCommandBar,
      // Dispatch completion
      completeDispatch,
      removeManifestation,
    ]
  );

  return (
    <RealmContext.Provider value={value}>{children}</RealmContext.Provider>
  );
}

// =============================================================================
// HOOK
// =============================================================================

export function useRealm(): RealmContextValue {
  const context = useContext(RealmContext);
  if (!context) {
    throw new Error("useRealm must be used within a RealmProvider");
  }
  return context;
}

/** Safe version that returns null when outside provider */
export function useRealmSafe(): RealmContextValue | null {
  return useContext(RealmContext);
}

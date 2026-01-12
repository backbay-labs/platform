/**
 * ForgeContext - Unified state management for Forge primitives
 *
 * Provides:
 * - Normalized entity storage (builds, experiments, artifacts, deployments, storage)
 * - View state (mode, filters, selection)
 * - Actions for CRUD operations
 * - Derived/computed state via selectors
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
import { useSession, useSessionActions } from "@/shell/sessions";
import type {
  Build,
  Experiment,
  Artifact,
  Deployment,
  Storage,
  ForgeViewMode,
  ForgeFilters,
  ForgeSelection,
  ForgeEntity,
  EntityType,
  ContentType,
  ProcessStatus,
  DeployTarget,
  NewBuildPayload,
  NewExperimentPayload,
  NewDeploymentPayload,
  ArtifactRef,
  ForgeSessionData,
} from "./types";

const FORGE_DEPLOY_EVENT = "cyntra:forge:deploy";
const DEPLOY_TARGETS: DeployTarget[] = ["gallery", "godot", "web", "export", "cdn"];

interface ForgeDeployRequest {
  name?: string;
  blueprint?: string;
  target?: string;
  artifactId?: string;
}

// =============================================================================
// STATE
// =============================================================================

interface ForgeState {
  // View mode
  viewMode: ForgeViewMode;

  // Filters
  filters: ForgeFilters;

  // Selection
  selection: ForgeSelection | null;

  // Inspector UI
  inspectorOpen: boolean;
  inspectorPinned: boolean;

  // Deploy picker
  deployPickerOpen: boolean;
  deployPickerRequest: ForgeDeployRequest | null;

  // Normalized data stores
  builds: Record<string, Build>;
  experiments: Record<string, Experiment>;
  artifacts: Record<string, Artifact>;
  deployments: Record<string, Deployment>;
  storages: Record<string, Storage>;

  // Loading states
  loading: {
    builds: boolean;
    experiments: boolean;
    artifacts: boolean;
    deployments: boolean;
    storages: boolean;
  };

  // Errors
  error: string | null;
}

const DEFAULT_FILTERS: ForgeFilters = {
  entityTypes: [],
  contentTypes: [],
  statuses: [],
  formats: [],
  timeRange: null,
  searchQuery: "",
};

const initialState: ForgeState = {
  viewMode: "artifacts",
  filters: DEFAULT_FILTERS,
  selection: null,
  inspectorOpen: false,
  inspectorPinned: false,
  deployPickerOpen: false,
  deployPickerRequest: null,
  builds: {},
  experiments: {},
  artifacts: {},
  deployments: {},
  storages: {},
  loading: {
    builds: false,
    experiments: false,
    artifacts: false,
    deployments: false,
    storages: false,
  },
  error: null,
};

// =============================================================================
// ACTIONS
// =============================================================================

type ForgeAction =
  // View
  | { type: "SET_VIEW_MODE"; mode: ForgeViewMode }
  | { type: "SET_FILTERS"; filters: Partial<ForgeFilters> }
  | { type: "CLEAR_FILTERS" }
  | { type: "SET_SEARCH"; query: string }

  // Selection
  | { type: "SELECT"; selection: ForgeSelection | null }
  | { type: "TOGGLE_INSPECTOR"; open?: boolean }
  | { type: "PIN_INSPECTOR"; pinned: boolean }
  // Deploy picker
  | { type: "OPEN_DEPLOY_PICKER"; request: ForgeDeployRequest }
  | { type: "CLOSE_DEPLOY_PICKER" }

  // Builds
  | { type: "SET_BUILDS"; builds: Build[] }
  | { type: "ADD_BUILD"; build: Build }
  | { type: "UPDATE_BUILD"; id: string; updates: Partial<Build> }
  | { type: "REMOVE_BUILD"; id: string }

  // Experiments
  | { type: "SET_EXPERIMENTS"; experiments: Experiment[] }
  | { type: "ADD_EXPERIMENT"; experiment: Experiment }
  | { type: "UPDATE_EXPERIMENT"; id: string; updates: Partial<Experiment> }
  | { type: "REMOVE_EXPERIMENT"; id: string }

  // Artifacts
  | { type: "SET_ARTIFACTS"; artifacts: Artifact[] }
  | { type: "ADD_ARTIFACT"; artifact: Artifact }
  | { type: "UPDATE_ARTIFACT"; id: string; updates: Partial<Artifact> }
  | { type: "REMOVE_ARTIFACT"; id: string }

  // Deployments
  | { type: "SET_DEPLOYMENTS"; deployments: Deployment[] }
  | { type: "ADD_DEPLOYMENT"; deployment: Deployment }
  | { type: "UPDATE_DEPLOYMENT"; id: string; updates: Partial<Deployment> }
  | { type: "REMOVE_DEPLOYMENT"; id: string }

  // Storage
  | { type: "SET_STORAGES"; storages: Storage[] }
  | { type: "UPDATE_STORAGE"; id: string; updates: Partial<Storage> }

  // Loading & Errors
  | { type: "SET_LOADING"; key: keyof ForgeState["loading"]; loading: boolean }
  | { type: "SET_ERROR"; error: string | null }

  // Bulk
  | { type: "HYDRATE"; state: Partial<ForgeState> };

// =============================================================================
// REDUCER
// =============================================================================

function forgeReducer(state: ForgeState, action: ForgeAction): ForgeState {
  switch (action.type) {
    // View
    case "SET_VIEW_MODE":
      return { ...state, viewMode: action.mode };

    case "SET_FILTERS":
      return { ...state, filters: { ...state.filters, ...action.filters } };

    case "CLEAR_FILTERS":
      return { ...state, filters: DEFAULT_FILTERS };

    case "SET_SEARCH":
      return { ...state, filters: { ...state.filters, searchQuery: action.query } };

    // Selection
    case "SELECT":
      return {
        ...state,
        selection: action.selection,
        inspectorOpen: action.selection !== null || state.inspectorPinned,
      };

    case "TOGGLE_INSPECTOR":
      return {
        ...state,
        inspectorOpen: action.open ?? !state.inspectorOpen,
      };

    case "PIN_INSPECTOR":
      return { ...state, inspectorPinned: action.pinned };

    case "OPEN_DEPLOY_PICKER":
      return {
        ...state,
        deployPickerOpen: true,
        deployPickerRequest: action.request,
      };

    case "CLOSE_DEPLOY_PICKER":
      return {
        ...state,
        deployPickerOpen: false,
        deployPickerRequest: null,
      };

    // Builds
    case "SET_BUILDS":
      return {
        ...state,
        builds: Object.fromEntries(action.builds.map((b) => [b.id, b])),
      };

    case "ADD_BUILD":
      return {
        ...state,
        builds: { ...state.builds, [action.build.id]: action.build },
      };

    case "UPDATE_BUILD":
      if (!state.builds[action.id]) return state;
      return {
        ...state,
        builds: {
          ...state.builds,
          [action.id]: { ...state.builds[action.id], ...action.updates },
        },
      };

    case "REMOVE_BUILD": {
      const { [action.id]: _, ...rest } = state.builds;
      return { ...state, builds: rest };
    }

    // Experiments
    case "SET_EXPERIMENTS":
      return {
        ...state,
        experiments: Object.fromEntries(action.experiments.map((e) => [e.id, e])),
      };

    case "ADD_EXPERIMENT":
      return {
        ...state,
        experiments: { ...state.experiments, [action.experiment.id]: action.experiment },
      };

    case "UPDATE_EXPERIMENT":
      if (!state.experiments[action.id]) return state;
      return {
        ...state,
        experiments: {
          ...state.experiments,
          [action.id]: { ...state.experiments[action.id], ...action.updates },
        },
      };

    case "REMOVE_EXPERIMENT": {
      const { [action.id]: _, ...rest } = state.experiments;
      return { ...state, experiments: rest };
    }

    // Artifacts
    case "SET_ARTIFACTS":
      return {
        ...state,
        artifacts: Object.fromEntries(action.artifacts.map((a) => [a.id, a])),
      };

    case "ADD_ARTIFACT":
      return {
        ...state,
        artifacts: { ...state.artifacts, [action.artifact.id]: action.artifact },
      };

    case "UPDATE_ARTIFACT":
      if (!state.artifacts[action.id]) return state;
      return {
        ...state,
        artifacts: {
          ...state.artifacts,
          [action.id]: { ...state.artifacts[action.id], ...action.updates },
        },
      };

    case "REMOVE_ARTIFACT": {
      const { [action.id]: _, ...rest } = state.artifacts;
      return { ...state, artifacts: rest };
    }

    // Deployments
    case "SET_DEPLOYMENTS":
      return {
        ...state,
        deployments: Object.fromEntries(action.deployments.map((d) => [d.id, d])),
      };

    case "ADD_DEPLOYMENT":
      return {
        ...state,
        deployments: { ...state.deployments, [action.deployment.id]: action.deployment },
      };

    case "UPDATE_DEPLOYMENT":
      if (!state.deployments[action.id]) return state;
      return {
        ...state,
        deployments: {
          ...state.deployments,
          [action.id]: { ...state.deployments[action.id], ...action.updates },
        },
      };

    case "REMOVE_DEPLOYMENT": {
      const { [action.id]: _, ...rest } = state.deployments;
      return { ...state, deployments: rest };
    }

    // Storage
    case "SET_STORAGES":
      return {
        ...state,
        storages: Object.fromEntries(action.storages.map((s) => [s.id, s])),
      };

    case "UPDATE_STORAGE":
      if (!state.storages[action.id]) return state;
      return {
        ...state,
        storages: {
          ...state.storages,
          [action.id]: { ...state.storages[action.id], ...action.updates },
        },
      };

    // Loading & Errors
    case "SET_LOADING":
      return {
        ...state,
        loading: { ...state.loading, [action.key]: action.loading },
      };

    case "SET_ERROR":
      return { ...state, error: action.error };

    // Bulk
    case "HYDRATE":
      return { ...state, ...action.state };

    default:
      return state;
  }
}

// =============================================================================
// CONTEXT
// =============================================================================

interface ForgeContextValue {
  state: ForgeState;

  // View actions
  setViewMode: (mode: ForgeViewMode) => void;
  setFilters: (filters: Partial<ForgeFilters>) => void;
  clearFilters: () => void;
  setSearch: (query: string) => void;

  // Selection actions
  select: (entityType: EntityType, id: string) => void;
  deselect: () => void;
  toggleInspector: (open?: boolean) => void;
  pinInspector: (pinned: boolean) => void;

  // Build actions
  createBuild: (payload: NewBuildPayload) => Promise<Build>;
  cancelBuild: (id: string) => Promise<void>;
  retryBuild: (id: string) => Promise<Build>;

  // Experiment actions
  createExperiment: (payload: NewExperimentPayload) => Promise<Experiment>;
  pauseExperiment: (id: string) => Promise<void>;
  resumeExperiment: (id: string) => Promise<void>;
  stopExperiment: (id: string) => Promise<void>;

  // Artifact actions
  deleteArtifact: (id: string) => Promise<void>;
  evolveArtifact: (id: string) => Promise<Experiment>;
  promoteArtifact: (id: string) => Promise<Artifact>;

  // Deployment actions
  createDeployment: (payload: NewDeploymentPayload) => Promise<Deployment>;
  cancelDeployment: (id: string) => Promise<void>;
  takeDown: (id: string) => Promise<void>;
  openDeployPicker: (request: ForgeDeployRequest) => void;
  closeDeployPicker: () => void;
  deployFromArtifact: (artifact: Artifact) => Promise<void>;

  // Selectors (derived state)
  selectedEntity: ForgeEntity | null;
  filteredBuilds: Build[];
  filteredExperiments: Experiment[];
  filteredArtifacts: Artifact[];
  filteredDeployments: Deployment[];
  filteredStorages: Storage[];
  activeBuilds: Build[];
  activeExperiments: Experiment[];
  liveDeployments: Deployment[];
  totalStorageUsed: number;

  // Lookups
  getBuild: (id: string) => Build | undefined;
  getExperiment: (id: string) => Experiment | undefined;
  getArtifact: (id: string) => Artifact | undefined;
  getDeployment: (id: string) => Deployment | undefined;
  getStorage: (id: string) => Storage | undefined;
  getArtifactsForBuild: (buildId: string) => Artifact[];
  getBuildsForExperiment: (experimentId: string) => Build[];
}

const ForgeContext = createContext<ForgeContextValue | null>(null);

// =============================================================================
// SESSION HELPERS
// =============================================================================

/**
 * Extract session-persistable data from state
 */
function extractSessionData(state: ForgeState): ForgeSessionData {
  return {
    viewMode: state.viewMode,
    filters: state.filters,
    selectedEntityId: state.selection?.id,
    selectedEntityType: state.selection?.type,
    inspectorOpen: state.inspectorOpen,
    inspectorPinned: state.inspectorPinned,
  };
}

/**
 * Create initial state from session data
 */
function createInitialState(sessionData?: ForgeSessionData | null): ForgeState {
  if (!sessionData) return initialState;

  return {
    ...initialState,
    viewMode: sessionData.viewMode ?? initialState.viewMode,
    filters: { ...DEFAULT_FILTERS, ...sessionData.filters },
    selection: sessionData.selectedEntityId && sessionData.selectedEntityType
      ? { id: sessionData.selectedEntityId, type: sessionData.selectedEntityType }
      : null,
    inspectorOpen: sessionData.inspectorOpen ?? false,
    inspectorPinned: sessionData.inspectorPinned ?? false,
  };
}

/**
 * Generate a smart session title based on current state
 */
function generateSessionTitle(state: ForgeState): string {
  const mode = state.viewMode.charAt(0).toUpperCase() + state.viewMode.slice(1);
  const filters = state.filters;

  // Check for active filters that describe the view
  if (filters.statuses?.length === 1) {
    const status = filters.statuses[0];
    if (status === "running") return `${mode} - Running`;
    if (status === "failed") return `${mode} - Failed`;
    if (status === "complete") return `${mode} - Complete`;
  }

  if (filters.contentTypes?.length === 1) {
    const type = filters.contentTypes[0];
    return `${mode} - ${type.charAt(0).toUpperCase() + type.slice(1)}`;
  }

  if (filters.searchQuery) {
    return `${mode}: "${filters.searchQuery}"`;
  }

  return `All ${mode}`;
}

// =============================================================================
// PROVIDER
// =============================================================================

interface ForgeProviderProps {
  children: ReactNode;
  sessionId?: string;
}

export function ForgeProvider({ children, sessionId }: ForgeProviderProps) {
  // Session hooks
  const session = useSession(sessionId);
  const { updateSession } = useSessionActions();

  // Initialize state from session data if available
  const sessionData = session?.data as ForgeSessionData | null;
  const initializedRef = useRef(false);
  const sessionIdRef = useRef(sessionId);

  // Compute initial state (only on first render or session change)
  const computedInitialState = useMemo(() => {
    if (sessionIdRef.current !== sessionId) {
      sessionIdRef.current = sessionId;
      initializedRef.current = false;
    }
    return createInitialState(sessionData);
  }, [sessionId, sessionData]);

  const [state, dispatch] = useReducer(forgeReducer, computedInitialState);

  // Re-initialize when session changes
  useEffect(() => {
    if (sessionId && sessionData && !initializedRef.current) {
      dispatch({ type: "HYDRATE", state: createInitialState(sessionData) });
      initializedRef.current = true;
    }
  }, [sessionId, sessionData]);

  // Debounced save to session on state changes
  useEffect(() => {
    if (!sessionId) return;

    const timeout = setTimeout(() => {
      updateSession(sessionId, {
        data: extractSessionData(state),
        title: generateSessionTitle(state),
      });
    }, 500);

    return () => clearTimeout(timeout);
  }, [
    sessionId,
    updateSession,
    state.viewMode,
    state.filters,
    state.selection,
    state.inspectorOpen,
    state.inspectorPinned,
  ]);

  // ---------------------------------------------------------------------------
  // View Actions
  // ---------------------------------------------------------------------------

  const setViewMode = useCallback((mode: ForgeViewMode) => {
    dispatch({ type: "SET_VIEW_MODE", mode });
  }, []);

  const setFilters = useCallback((filters: Partial<ForgeFilters>) => {
    dispatch({ type: "SET_FILTERS", filters });
  }, []);

  const clearFilters = useCallback(() => {
    dispatch({ type: "CLEAR_FILTERS" });
  }, []);

  const setSearch = useCallback((query: string) => {
    dispatch({ type: "SET_SEARCH", query });
  }, []);

  // ---------------------------------------------------------------------------
  // Selection Actions
  // ---------------------------------------------------------------------------

  const select = useCallback((entityType: EntityType, id: string) => {
    dispatch({ type: "SELECT", selection: { type: entityType, id } });
  }, []);

  const deselect = useCallback(() => {
    dispatch({ type: "SELECT", selection: null });
  }, []);

  const toggleInspector = useCallback((open?: boolean) => {
    dispatch({ type: "TOGGLE_INSPECTOR", open });
  }, []);

  const pinInspector = useCallback((pinned: boolean) => {
    dispatch({ type: "PIN_INSPECTOR", pinned });
  }, []);

  // ---------------------------------------------------------------------------
  // Build Actions (stubbed - will connect to service)
  // ---------------------------------------------------------------------------

  const createBuild = useCallback(async (payload: NewBuildPayload): Promise<Build> => {
    const build: Build = {
      id: `build-${Date.now()}`,
      type: payload.type,
      name: payload.name,
      status: "queued",
      inputs: payload.inputs,
      outputs: [],
      logs: [],
      metrics: { duration: 0 },
      experiment: payload.experimentId ? { id: payload.experimentId } : undefined,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    dispatch({ type: "ADD_BUILD", build });
    // TODO: Call forgeService.createBuild(payload)
    return build;
  }, []);

  const cancelBuild = useCallback(async (id: string): Promise<void> => {
    dispatch({ type: "UPDATE_BUILD", id, updates: { status: "cancelled" } });
    // TODO: Call forgeService.cancelBuild(id)
  }, []);

  const retryBuild = useCallback(async (id: string): Promise<Build> => {
    const original = state.builds[id];
    if (!original) throw new Error(`Build ${id} not found`);
    return createBuild({
      type: original.type,
      name: `${original.name} (retry)`,
      inputs: original.inputs,
      experimentId: original.experiment?.id,
    });
  }, [state.builds, createBuild]);

  // ---------------------------------------------------------------------------
  // Experiment Actions (stubbed)
  // ---------------------------------------------------------------------------

  const createExperiment = useCallback(async (payload: NewExperimentPayload): Promise<Experiment> => {
    const experiment: Experiment = {
      id: `exp-${Date.now()}`,
      name: payload.name,
      strategy: payload.strategy,
      status: "running",
      searchSpace: payload.searchSpace,
      objectives: payload.objectives,
      builds: [],
      frontier: [],
      generation: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    dispatch({ type: "ADD_EXPERIMENT", experiment });
    return experiment;
  }, []);

  const pauseExperiment = useCallback(async (id: string): Promise<void> => {
    dispatch({ type: "UPDATE_EXPERIMENT", id, updates: { status: "paused" } });
  }, []);

  const resumeExperiment = useCallback(async (id: string): Promise<void> => {
    dispatch({ type: "UPDATE_EXPERIMENT", id, updates: { status: "running" } });
  }, []);

  const stopExperiment = useCallback(async (id: string): Promise<void> => {
    dispatch({ type: "UPDATE_EXPERIMENT", id, updates: { status: "complete" } });
  }, []);

  // ---------------------------------------------------------------------------
  // Artifact Actions (stubbed)
  // ---------------------------------------------------------------------------

  const deleteArtifact = useCallback(async (id: string): Promise<void> => {
    dispatch({ type: "REMOVE_ARTIFACT", id });
  }, []);

  const evolveArtifact = useCallback(async (id: string): Promise<Experiment> => {
    const artifact = state.artifacts[id];
    if (!artifact) throw new Error(`Artifact ${id} not found`);
    return createExperiment({
      name: `Evolve ${artifact.name}`,
      strategy: "evolution",
      searchSpace: [],
      objectives: [{ name: "fitness", direction: "maximize" }],
      parentArtifact: { id },
    });
  }, [state.artifacts, createExperiment]);

  const promoteArtifact = useCallback(async (id: string): Promise<Artifact> => {
    const artifact = state.artifacts[id];
    if (!artifact) throw new Error(`Artifact ${id} not found`);
    const promoted: Artifact = {
      ...artifact,
      id: `${artifact.id}-promoted`,
      version: artifact.version + 1,
      createdAt: new Date().toISOString(),
    };
    dispatch({ type: "ADD_ARTIFACT", artifact: promoted });
    return promoted;
  }, [state.artifacts]);

  // ---------------------------------------------------------------------------
  // Deployment Actions (stubbed)
  // ---------------------------------------------------------------------------

  const createDeployment = useCallback(async (payload: NewDeploymentPayload): Promise<Deployment> => {
    const deployment: Deployment = {
      id: `deploy-${Date.now()}`,
      name: payload.name,
      artifacts: payload.artifacts,
      target: payload.target,
      status: "queued",
      config: payload.config ?? {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    dispatch({ type: "ADD_DEPLOYMENT", deployment });
    return deployment;
  }, []);

  const openDeployPicker = useCallback((request: ForgeDeployRequest) => {
    dispatch({ type: "OPEN_DEPLOY_PICKER", request });
  }, []);

  const closeDeployPicker = useCallback(() => {
    dispatch({ type: "CLOSE_DEPLOY_PICKER" });
  }, []);

  const deployFromArtifact = useCallback(
    async (artifact: Artifact, requestOverride?: ForgeDeployRequest) => {
      const request = requestOverride ?? state.deployPickerRequest ?? {};
      const normalizedTarget = DEPLOY_TARGETS.includes(request.target as DeployTarget)
        ? (request.target as DeployTarget)
        : "gallery";
      const deploymentName =
        request.name?.trim() ||
        request.blueprint?.trim() ||
        artifact.name ||
        `Deployment ${new Date().toLocaleString()}`;
      const deployment = await createDeployment({
        name: deploymentName,
        artifacts: [{ id: artifact.id, version: artifact.version }],
        target: normalizedTarget,
        config: {
          blueprint: request.blueprint,
          artifact: {
            id: artifact.id,
            name: artifact.name,
            format: artifact.format,
            contentType: artifact.contentType,
            version: artifact.version,
            size: artifact.size,
            path: artifact.path,
            metadata: artifact.metadata,
            quality: artifact.quality,
          },
        },
      });
      dispatch({ type: "CLOSE_DEPLOY_PICKER" });
      setViewMode("deployments");
      select("deployment", deployment.id);
      toggleInspector(true);
    },
    [createDeployment, select, setViewMode, state.deployPickerRequest, toggleInspector]
  );

  const handleForgeDeploy = useCallback(
    async (request: ForgeDeployRequest) => {
      const artifactId = request.artifactId?.trim();
      if (artifactId && state.artifacts[artifactId]) {
        await deployFromArtifact(state.artifacts[artifactId], request);
        return;
      }
      openDeployPicker(request);
      setViewMode("artifacts");
    },
    [deployFromArtifact, openDeployPicker, setViewMode, state.artifacts]
  );

  useEffect(() => {
    const handleEvent = (event: Event) => {
      const detail = (event as CustomEvent<ForgeDeployRequest>).detail;
      if (!detail) return;
      handleForgeDeploy(detail);
    };

    window.addEventListener(FORGE_DEPLOY_EVENT, handleEvent);

    try {
      const stored = sessionStorage.getItem(FORGE_DEPLOY_EVENT);
      if (stored) {
        sessionStorage.removeItem(FORGE_DEPLOY_EVENT);
        const parsed = JSON.parse(stored) as ForgeDeployRequest;
        handleForgeDeploy(parsed);
      }
    } catch {
      // Ignore persistence errors
    }

    return () => {
      window.removeEventListener(FORGE_DEPLOY_EVENT, handleEvent);
    };
  }, [handleForgeDeploy]);

  const cancelDeployment = useCallback(async (id: string): Promise<void> => {
    dispatch({ type: "UPDATE_DEPLOYMENT", id, updates: { status: "cancelled" } });
  }, []);

  const takeDown = useCallback(async (id: string): Promise<void> => {
    dispatch({ type: "REMOVE_DEPLOYMENT", id });
  }, []);

  // ---------------------------------------------------------------------------
  // Selectors (Derived State)
  // ---------------------------------------------------------------------------

  const selectedEntity = useMemo((): ForgeContextValue["selectedEntity"] => {
    if (!state.selection) return null;
    const { type, id } = state.selection;
    switch (type) {
      case "build":
        return state.builds[id] ? { type: "build", data: state.builds[id] } : null;
      case "experiment":
        return state.experiments[id] ? { type: "experiment", data: state.experiments[id] } : null;
      case "artifact":
        return state.artifacts[id] ? { type: "artifact", data: state.artifacts[id] } : null;
      case "deployment":
        return state.deployments[id] ? { type: "deployment", data: state.deployments[id] } : null;
      case "storage":
        return state.storages[id] ? { type: "storage", data: state.storages[id] } : null;
      default:
        return null;
    }
  }, [state.selection, state.builds, state.experiments, state.artifacts, state.deployments, state.storages]);

  const filteredBuilds = useMemo(() => {
    let builds = Object.values(state.builds);
    const { contentTypes, statuses, searchQuery } = state.filters;

    if (contentTypes.length > 0) {
      builds = builds.filter((b) => contentTypes.includes(b.type));
    }
    if (statuses.length > 0) {
      builds = builds.filter((b) => statuses.includes(b.status));
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      builds = builds.filter((b) => b.name.toLowerCase().includes(q));
    }

    return builds.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.builds, state.filters]);

  const filteredExperiments = useMemo(() => {
    let experiments = Object.values(state.experiments);
    const { searchQuery } = state.filters;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      experiments = experiments.filter((e) => e.name.toLowerCase().includes(q));
    }

    return experiments.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.experiments, state.filters]);

  const filteredArtifacts = useMemo(() => {
    let artifacts = Object.values(state.artifacts);
    const { contentTypes, formats, searchQuery } = state.filters;

    if (contentTypes.length > 0) {
      artifacts = artifacts.filter((a) => contentTypes.includes(a.contentType));
    }
    if (formats.length > 0) {
      artifacts = artifacts.filter((a) => formats.includes(a.format));
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      artifacts = artifacts.filter((a) => a.name.toLowerCase().includes(q));
    }

    return artifacts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.artifacts, state.filters]);

  const filteredDeployments = useMemo(() => {
    let deployments = Object.values(state.deployments);
    const { statuses, searchQuery } = state.filters;

    if (statuses.length > 0) {
      deployments = deployments.filter((d) => statuses.includes(d.status));
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      deployments = deployments.filter((d) => d.name.toLowerCase().includes(q));
    }

    return deployments.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [state.deployments, state.filters]);

  const filteredStorages = useMemo(() => {
    let storages = Object.values(state.storages);
    const { searchQuery } = state.filters;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      storages = storages.filter((s) => s.name.toLowerCase().includes(q));
    }

    return storages;
  }, [state.storages, state.filters]);

  const activeBuilds = useMemo(
    () => Object.values(state.builds).filter((b) => b.status === "running" || b.status === "queued"),
    [state.builds]
  );

  const activeExperiments = useMemo(
    () => Object.values(state.experiments).filter((e) => e.status === "running"),
    [state.experiments]
  );

  const liveDeployments = useMemo(
    () => Object.values(state.deployments).filter((d) => d.status === "complete" && d.endpoint),
    [state.deployments]
  );

  const totalStorageUsed = useMemo(
    () => Object.values(state.storages).reduce((sum, s) => sum + s.usage.used, 0),
    [state.storages]
  );

  // ---------------------------------------------------------------------------
  // Lookups
  // ---------------------------------------------------------------------------

  const getBuild = useCallback((id: string) => state.builds[id], [state.builds]);
  const getExperiment = useCallback((id: string) => state.experiments[id], [state.experiments]);
  const getArtifact = useCallback((id: string) => state.artifacts[id], [state.artifacts]);
  const getDeployment = useCallback((id: string) => state.deployments[id], [state.deployments]);
  const getStorage = useCallback((id: string) => state.storages[id], [state.storages]);

  const getArtifactsForBuild = useCallback(
    (buildId: string) => Object.values(state.artifacts).filter((a) => a.build.id === buildId),
    [state.artifacts]
  );

  const getBuildsForExperiment = useCallback(
    (experimentId: string) =>
      Object.values(state.builds).filter((b) => b.experiment?.id === experimentId),
    [state.builds]
  );

  // ---------------------------------------------------------------------------
  // Context Value
  // ---------------------------------------------------------------------------

  const value: ForgeContextValue = {
    state,

    // View
    setViewMode,
    setFilters,
    clearFilters,
    setSearch,

    // Selection
    select,
    deselect,
    toggleInspector,
    pinInspector,

    // Builds
    createBuild,
    cancelBuild,
    retryBuild,

    // Experiments
    createExperiment,
    pauseExperiment,
    resumeExperiment,
    stopExperiment,

    // Artifacts
    deleteArtifact,
    evolveArtifact,
    promoteArtifact,

    // Deployments
    createDeployment,
    cancelDeployment,
    takeDown,
    openDeployPicker,
    closeDeployPicker,
    deployFromArtifact,

    // Selectors
    selectedEntity,
    filteredBuilds,
    filteredExperiments,
    filteredArtifacts,
    filteredDeployments,
    filteredStorages,
    activeBuilds,
    activeExperiments,
    liveDeployments,
    totalStorageUsed,

    // Lookups
    getBuild,
    getExperiment,
    getArtifact,
    getDeployment,
    getStorage,
    getArtifactsForBuild,
    getBuildsForExperiment,
  };

  return <ForgeContext.Provider value={value}>{children}</ForgeContext.Provider>;
}

// =============================================================================
// HOOK
// =============================================================================

export function useForge(): ForgeContextValue {
  const context = useContext(ForgeContext);
  if (!context) {
    throw new Error("useForge must be used within a ForgeProvider");
  }
  return context;
}

export default ForgeContext;

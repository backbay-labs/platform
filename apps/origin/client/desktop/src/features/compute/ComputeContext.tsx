/**
 * ComputeContext - State management for compute routing feature
 */

import React, {
  createContext,
  useContext,
  useReducer,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";

import type {
  ComputeState,
  ComputeAction,
  ComputeJob,
  JobFormData,
  JobFilters,
  ComputeUIState,
  CostEstimate,
  GPUType,
  ComputeTier,
  RoutingDecision,
  PricingMatrix,
  BackendStatus,
} from "./types";
import { computeService } from "./computeService";

// ============================================================================
// Initial State
// ============================================================================

const initialUIState: ComputeUIState = {
  activeView: "dashboard",
  selectedJobId: null,
  filters: {},
  configModalOpen: false,
};

const initialState: ComputeState = {
  jobs: [],
  pricing: null,
  backends: [],
  loading: {
    jobs: false,
    pricing: false,
    submitting: false,
  },
  error: null,
  ui: initialUIState,
};

// ============================================================================
// Reducer
// ============================================================================

function computeReducer(state: ComputeState, action: ComputeAction): ComputeState {
  switch (action.type) {
    case "SET_LOADING":
      return {
        ...state,
        loading: { ...state.loading, [action.payload.key]: action.payload.value },
      };

    case "SET_ERROR":
      return { ...state, error: action.payload };

    case "SET_JOBS":
      return { ...state, jobs: action.payload };

    case "ADD_JOB":
      return { ...state, jobs: [action.payload, ...state.jobs] };

    case "UPDATE_JOB": {
      const { jobId, updates } = action.payload;
      return {
        ...state,
        jobs: state.jobs.map((job) =>
          job.id === jobId ? { ...job, ...updates } : job
        ),
      };
    }

    case "SET_PRICING":
      return { ...state, pricing: action.payload };

    case "SET_BACKENDS":
      return { ...state, backends: action.payload };

    case "SET_UI":
      return { ...state, ui: { ...state.ui, ...action.payload } };

    case "OPEN_CONFIG_MODAL":
      return {
        ...state,
        ui: {
          ...state.ui,
          configModalOpen: true,
          prefilledConfig: action.payload,
        },
      };

    case "CLOSE_CONFIG_MODAL":
      return {
        ...state,
        ui: {
          ...state.ui,
          configModalOpen: false,
          prefilledConfig: undefined,
        },
      };

    default:
      return state;
  }
}

// ============================================================================
// Context
// ============================================================================

interface ComputeContextValue {
  state: ComputeState;

  // Data fetching
  loadJobs: (filters?: JobFilters) => Promise<void>;
  loadPricing: () => Promise<void>;
  loadBackends: () => Promise<void>;

  // Job operations
  submitJob: (formData: JobFormData, spireId?: string) => Promise<ComputeJob>;
  cancelJob: (jobId: string) => Promise<void>;
  refreshJob: (jobId: string) => Promise<void>;

  // Estimation
  estimateCost: (
    gpuType: GPUType,
    gpuCount: number,
    hours: number,
    tier: ComputeTier
  ) => Promise<CostEstimate>;
  selectBackend: (gpuType: GPUType, tier: ComputeTier) => Promise<RoutingDecision>;

  // UI actions
  setActiveView: (view: ComputeUIState["activeView"]) => void;
  selectJob: (jobId: string | null) => void;
  setFilters: (filters: JobFilters) => void;
  openConfigModal: (prefill?: Partial<JobFormData>) => void;
  closeConfigModal: () => void;

  // Helpers
  formatPrice: (cents: number) => string;
  formatDuration: (hours: number) => string;
}

const ComputeContext = createContext<ComputeContextValue | null>(null);

// ============================================================================
// Provider
// ============================================================================

interface ComputeProviderProps {
  children: ReactNode;
}

export function ComputeProvider({ children }: ComputeProviderProps) {
  const [state, dispatch] = useReducer(computeReducer, initialState);

  // Mock user ID for development
  const userId = "user_dev_001";

  // ---------------------------------------------------------------------------
  // Data Fetching
  // ---------------------------------------------------------------------------

  const loadJobs = useCallback(async (filters?: JobFilters) => {
    dispatch({ type: "SET_LOADING", payload: { key: "jobs", value: true } });
    dispatch({ type: "SET_ERROR", payload: null });

    try {
      const jobs = await computeService.getJobs(filters);
      dispatch({ type: "SET_JOBS", payload: jobs });
    } catch (err) {
      dispatch({
        type: "SET_ERROR",
        payload: err instanceof Error ? err.message : "Failed to load jobs",
      });
    } finally {
      dispatch({ type: "SET_LOADING", payload: { key: "jobs", value: false } });
    }
  }, []);

  const loadPricing = useCallback(async () => {
    dispatch({ type: "SET_LOADING", payload: { key: "pricing", value: true } });

    try {
      const pricing = await computeService.getPricing();
      dispatch({ type: "SET_PRICING", payload: pricing });
    } catch (err) {
      console.error("Failed to load pricing:", err);
    } finally {
      dispatch({ type: "SET_LOADING", payload: { key: "pricing", value: false } });
    }
  }, []);

  const loadBackends = useCallback(async () => {
    try {
      const backends = await computeService.getBackends();
      dispatch({ type: "SET_BACKENDS", payload: backends });
    } catch (err) {
      console.error("Failed to load backends:", err);
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Job Operations
  // ---------------------------------------------------------------------------

  const submitJob = useCallback(
    async (formData: JobFormData, spireId?: string): Promise<ComputeJob> => {
      dispatch({ type: "SET_LOADING", payload: { key: "submitting", value: true } });
      dispatch({ type: "SET_ERROR", payload: null });

      try {
        const job = await computeService.submitJob(formData, userId, spireId);
        dispatch({ type: "ADD_JOB", payload: job });

        // Subscribe to job updates
        computeService.subscribeToJob(job.id, (updatedJob) => {
          dispatch({ type: "UPDATE_JOB", payload: { jobId: job.id, updates: updatedJob } });
        });

        return job;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to submit job";
        dispatch({ type: "SET_ERROR", payload: message });
        throw err;
      } finally {
        dispatch({ type: "SET_LOADING", payload: { key: "submitting", value: false } });
      }
    },
    [userId]
  );

  const cancelJob = useCallback(async (jobId: string) => {
    try {
      const job = await computeService.cancelJob(jobId);
      dispatch({ type: "UPDATE_JOB", payload: { jobId, updates: job } });
    } catch (err) {
      dispatch({
        type: "SET_ERROR",
        payload: err instanceof Error ? err.message : "Failed to cancel job",
      });
      throw err;
    }
  }, []);

  const refreshJob = useCallback(async (jobId: string) => {
    try {
      const job = await computeService.getJob(jobId);
      if (job) {
        dispatch({ type: "UPDATE_JOB", payload: { jobId, updates: job } });
      }
    } catch (err) {
      console.error("Failed to refresh job:", err);
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Estimation
  // ---------------------------------------------------------------------------

  const estimateCost = useCallback(
    async (
      gpuType: GPUType,
      gpuCount: number,
      hours: number,
      tier: ComputeTier
    ): Promise<CostEstimate> => {
      return computeService.estimateCost(gpuType, gpuCount, hours, tier);
    },
    []
  );

  const selectBackend = useCallback(
    async (gpuType: GPUType, tier: ComputeTier): Promise<RoutingDecision> => {
      return computeService.selectBackend(gpuType, tier);
    },
    []
  );

  // ---------------------------------------------------------------------------
  // UI Actions
  // ---------------------------------------------------------------------------

  const setActiveView = useCallback((view: ComputeUIState["activeView"]) => {
    dispatch({ type: "SET_UI", payload: { activeView: view } });
  }, []);

  const selectJob = useCallback((jobId: string | null) => {
    dispatch({ type: "SET_UI", payload: { selectedJobId: jobId } });
  }, []);

  const setFilters = useCallback((filters: JobFilters) => {
    dispatch({ type: "SET_UI", payload: { filters } });
  }, []);

  const openConfigModal = useCallback((prefill?: Partial<JobFormData>) => {
    dispatch({ type: "OPEN_CONFIG_MODAL", payload: prefill });
  }, []);

  const closeConfigModal = useCallback(() => {
    dispatch({ type: "CLOSE_CONFIG_MODAL" });
  }, []);

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  const formatPrice = useCallback((cents: number): string => {
    return `$${(cents / 100).toFixed(2)}`;
  }, []);

  const formatDuration = useCallback((hours: number): string => {
    if (hours < 1) {
      return `${Math.round(hours * 60)} min`;
    }
    if (hours === 1) {
      return "1 hour";
    }
    return `${hours} hours`;
  }, []);

  // ---------------------------------------------------------------------------
  // Initial Load
  // ---------------------------------------------------------------------------

  useEffect(() => {
    loadJobs();
    loadPricing();
    loadBackends();
  }, [loadJobs, loadPricing, loadBackends]);

  // ---------------------------------------------------------------------------
  // Context Value
  // ---------------------------------------------------------------------------

  const value: ComputeContextValue = {
    state,
    loadJobs,
    loadPricing,
    loadBackends,
    submitJob,
    cancelJob,
    refreshJob,
    estimateCost,
    selectBackend,
    setActiveView,
    selectJob,
    setFilters,
    openConfigModal,
    closeConfigModal,
    formatPrice,
    formatDuration,
  };

  return (
    <ComputeContext.Provider value={value}>{children}</ComputeContext.Provider>
  );
}

// ============================================================================
// Hook
// ============================================================================

export function useCompute(): ComputeContextValue {
  const context = useContext(ComputeContext);
  if (!context) {
    throw new Error("useCompute must be used within a ComputeProvider");
  }
  return context;
}

/** Safe version that returns null when outside provider */
export function useComputeSafe(): ComputeContextValue | null {
  return useContext(ComputeContext);
}

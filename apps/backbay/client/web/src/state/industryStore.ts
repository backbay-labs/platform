/**
 * Industry Store
 *
 * Zustand store for managing industry state.
 */

import { create } from "zustand";
import { devtools } from "zustand/middleware";
import {
  industryApi,
  type Industry,
  type IndustryTemplate,
  type CreateIndustryInput,
  type UpdateIndustryInput,
  type IndustryAction,
  type IndustryLog,
} from "@/lib/api/industry";

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

interface IndustryState {
  // Data
  industries: Industry[];
  templates: IndustryTemplate[];
  selectedIndustryId: string | null;
  industryLogs: Record<string, IndustryLog[]>;

  // Loading states
  isLoadingIndustries: boolean;
  isLoadingTemplates: boolean;
  isCreating: boolean;
  isExecutingAction: Record<string, boolean>;

  // Error state
  error: string | null;
}

interface IndustryActions {
  // Fetch operations
  fetchIndustries: () => Promise<void>;
  fetchTemplates: () => Promise<void>;
  fetchIndustry: (id: string) => Promise<Industry | null>;
  fetchIndustryLogs: (id: string, limit?: number) => Promise<void>;

  // CRUD operations
  createIndustry: (input: CreateIndustryInput) => Promise<Industry | null>;
  updateIndustry: (id: string, input: UpdateIndustryInput) => Promise<Industry | null>;
  deleteIndustry: (id: string) => Promise<boolean>;

  // Actions
  executeAction: (id: string, action: IndustryAction) => Promise<Industry | null>;

  // Selection
  setSelectedIndustry: (id: string | null) => void;

  // Clear
  clearError: () => void;
}

// -----------------------------------------------------------------------------
// Store
// -----------------------------------------------------------------------------

const initialState: IndustryState = {
  industries: [],
  templates: [],
  selectedIndustryId: null,
  industryLogs: {},
  isLoadingIndustries: false,
  isLoadingTemplates: false,
  isCreating: false,
  isExecutingAction: {},
  error: null,
};

export const useIndustryStore = create<IndustryState & IndustryActions>()(
  devtools(
    (set, get) => ({
      ...initialState,

      // -----------------------------------------------------------------------
      // Fetch Operations
      // -----------------------------------------------------------------------

      fetchIndustries: async () => {
        set({ isLoadingIndustries: true, error: null });
        try {
          const industries = await industryApi.listIndustries();
          set({ industries, isLoadingIndustries: false });
        } catch (err) {
          set({
            isLoadingIndustries: false,
            error: err instanceof Error ? err.message : "Failed to fetch industries",
          });
        }
      },

      fetchTemplates: async () => {
        set({ isLoadingTemplates: true, error: null });
        try {
          const templates = await industryApi.listTemplates();
          set({ templates, isLoadingTemplates: false });
        } catch (err) {
          set({
            isLoadingTemplates: false,
            error: err instanceof Error ? err.message : "Failed to fetch templates",
          });
        }
      },

      fetchIndustry: async (id) => {
        try {
          const industry = await industryApi.getIndustry(id);
          const industries = get().industries;
          const index = industries.findIndex((i) => i.id === id);
          if (index >= 0) {
            industries[index] = industry;
            set({ industries: [...industries] });
          } else {
            set({ industries: [...industries, industry] });
          }
          return industry;
        } catch (err) {
          set({
            error: err instanceof Error ? err.message : "Failed to fetch industry",
          });
          return null;
        }
      },

      fetchIndustryLogs: async (id, limit = 100) => {
        try {
          const result = await industryApi.getLogs(id, limit);
          set({
            industryLogs: { ...get().industryLogs, [id]: result.logs },
          });
        } catch (err) {
          set({
            error: err instanceof Error ? err.message : "Failed to fetch logs",
          });
        }
      },

      // -----------------------------------------------------------------------
      // CRUD Operations
      // -----------------------------------------------------------------------

      createIndustry: async (input) => {
        set({ isCreating: true, error: null });
        try {
          const industry = await industryApi.createIndustry(input);
          const industries = get().industries;
          set({
            industries: [industry, ...industries],
            isCreating: false,
          });
          return industry;
        } catch (err) {
          set({
            isCreating: false,
            error: err instanceof Error ? err.message : "Failed to create industry",
          });
          return null;
        }
      },

      updateIndustry: async (id, input) => {
        try {
          const industry = await industryApi.updateIndustry(id, input);
          const industries = get().industries;
          const index = industries.findIndex((i) => i.id === id);
          if (index >= 0) {
            industries[index] = industry;
            set({ industries: [...industries] });
          }
          return industry;
        } catch (err) {
          set({
            error: err instanceof Error ? err.message : "Failed to update industry",
          });
          return null;
        }
      },

      deleteIndustry: async (id) => {
        try {
          await industryApi.deleteIndustry(id);
          const industries = get().industries.filter((i) => i.id !== id);
          const selectedIndustryId =
            get().selectedIndustryId === id ? null : get().selectedIndustryId;
          const { [id]: _removed, ...industryLogs } = get().industryLogs;
          set({ industries, selectedIndustryId, industryLogs });
          return true;
        } catch (err) {
          set({
            error: err instanceof Error ? err.message : "Failed to delete industry",
          });
          return false;
        }
      },

      // -----------------------------------------------------------------------
      // Actions
      // -----------------------------------------------------------------------

      executeAction: async (id, action) => {
        set({
          isExecutingAction: { ...get().isExecutingAction, [id]: true },
          error: null,
        });

        try {
          const industry = await industryApi.executeAction(id, action);
          const industries = get().industries;
          const index = industries.findIndex((i) => i.id === id);
          if (index >= 0) {
            industries[index] = industry;
            set({ industries: [...industries] });
          }

          set({
            isExecutingAction: { ...get().isExecutingAction, [id]: false },
          });

          return industry;
        } catch (err) {
          set({
            isExecutingAction: { ...get().isExecutingAction, [id]: false },
            error: err instanceof Error ? err.message : "Failed to execute action",
          });
          return null;
        }
      },

      // -----------------------------------------------------------------------
      // Selection
      // -----------------------------------------------------------------------

      setSelectedIndustry: (id) => {
        set({ selectedIndustryId: id });
      },

      // -----------------------------------------------------------------------
      // Clear
      // -----------------------------------------------------------------------

      clearError: () => {
        set({ error: null });
      },
    }),
    { name: "industry-store" }
  )
);

// -----------------------------------------------------------------------------
// Selector Hooks
// -----------------------------------------------------------------------------

export const useIndustries = () => useIndustryStore((s) => s.industries);
export const useTemplates = () => useIndustryStore((s) => s.templates);
export const useSelectedIndustry = () => {
  const id = useIndustryStore((s) => s.selectedIndustryId);
  const industries = useIndustryStore((s) => s.industries);
  return id ? industries.find((i) => i.id === id) || null : null;
};
export const useIndustryLogs = (id: string) =>
  useIndustryStore((s) => s.industryLogs[id] || []);
export const useIsExecutingAction = (id: string) =>
  useIndustryStore((s) => s.isExecutingAction[id] || false);

// -----------------------------------------------------------------------------
// Actions (for use outside React)
// -----------------------------------------------------------------------------

export const industryActions = {
  fetchIndustries: () => useIndustryStore.getState().fetchIndustries(),
  fetchTemplates: () => useIndustryStore.getState().fetchTemplates(),
  createIndustry: (input: CreateIndustryInput) =>
    useIndustryStore.getState().createIndustry(input),
  executeAction: (id: string, action: IndustryAction) =>
    useIndustryStore.getState().executeAction(id, action),
};

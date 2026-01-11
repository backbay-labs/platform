import { create } from "zustand";
import type {
  Bead,
  BeadStatus,
  BeadPriority,
  ToolchainId,
} from "../lib/kernelTypes";
import { kernelApi, BeadCreateInput } from "../lib/kernelApi";

type SortField = "priority" | "createdAt" | "updatedAt";
type SortDirection = "asc" | "desc";

interface BeadFilters {
  status: BeadStatus | "all";
  priority: BeadPriority | "all";
  toolchain: ToolchainId | "all";
  search: string;
}

interface BeadStore {
  // State
  beads: Bead[];
  filters: BeadFilters;
  sortField: SortField;
  sortDirection: SortDirection;
  isLoading: boolean;
  error: string | null;
  selectedBeadId: string | null;
  isOffline: boolean;

  // Computed
  filteredBeads: () => Bead[];
  getBeadById: (id: string) => Bead | undefined;

  // Actions
  setBeads: (beads: Bead[]) => void;
  setFilter: <K extends keyof BeadFilters>(key: K, value: BeadFilters[K]) => void;
  clearFilters: () => void;
  setSort: (field: SortField, direction?: SortDirection) => void;
  setSelectedBead: (id: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;

  // API-backed mutations
  updateBeadPriority: (id: string, priority: BeadPriority) => Promise<void>;
  updateBeadToolchain: (id: string, toolchain: ToolchainId | undefined) => Promise<void>;
  updateBeadStatus: (id: string, status: BeadStatus) => Promise<void>;
  createBead: (input: BeadCreateInput) => Promise<Bead | null>;
  archiveBead: (id: string) => Promise<void>;
  boostBeadPriority: (id: string) => Promise<void>;

  // API
  refresh: () => Promise<void>;
  fetchBeadDetail: (id: string) => Promise<Bead | null>;
}

// Mock data for development/offline mode
const mockBeads: Bead[] = [
  {
    id: "bead-001",
    title: "Fix authentication token refresh loop",
    body: "Users are getting logged out repeatedly due to token refresh failing silently.\n\n## Steps to Reproduce\n1. Login to the app\n2. Wait 15 minutes\n3. Observe automatic logout\n\n## Expected Behavior\nToken should refresh automatically without user intervention.",
    status: "open",
    priority: "critical",
    size: "m",
    risk: "medium",
    toolchainHint: "claude",
    tags: ["auth", "bug"],
    labels: ["dk_risk:medium", "dk_size:m"],
    createdAt: new Date(Date.now() - 3600000).toISOString(),
    updatedAt: new Date(Date.now() - 1800000).toISOString(),
    runCount: 2,
    lastRunStatus: "failed",
  },
  {
    id: "bead-002",
    title: "Add dark mode toggle to settings",
    body: "Users want to switch between light and dark themes.\n\n## Requirements\n- Toggle in settings page\n- Persist preference\n- System default option",
    status: "open",
    priority: "medium",
    size: "s",
    risk: "low",
    tags: ["ui", "feature"],
    labels: ["dk_risk:low", "dk_size:s"],
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    updatedAt: new Date(Date.now() - 86400000).toISOString(),
    runCount: 0,
  },
  {
    id: "bead-003",
    title: "Optimize database queries for dashboard",
    body: "Dashboard is loading slowly due to N+1 queries.\n\n## Analysis\n- 47 queries on page load\n- 3.2s average response time\n- Should be <500ms",
    status: "in_progress",
    priority: "high",
    size: "l",
    risk: "medium",
    toolchainHint: "codex",
    tags: ["performance", "database"],
    labels: ["dk_risk:medium", "dk_size:l"],
    createdAt: new Date(Date.now() - 172800000).toISOString(),
    updatedAt: new Date(Date.now() - 7200000).toISOString(),
    assignedWorkcell: "wc-003",
    runCount: 1,
    lastRunStatus: "success",
  },
  {
    id: "bead-004",
    title: "Update API rate limiting middleware",
    body: "Current rate limiter doesn't handle distributed deployments.\n\n## Problem\nEach instance has its own rate limit counter, allowing 3x the intended limit across 3 instances.\n\n## Solution\nUse Redis for centralized rate tracking.",
    status: "blocked",
    priority: "high",
    size: "m",
    risk: "high",
    tags: ["api", "infrastructure"],
    labels: ["dk_risk:high", "dk_size:m"],
    createdAt: new Date(Date.now() - 259200000).toISOString(),
    updatedAt: new Date(Date.now() - 3600000).toISOString(),
    runCount: 3,
    lastRunStatus: "failed",
  },
  {
    id: "bead-005",
    title: "Add unit tests for config loader",
    body: "Config loader has no test coverage.",
    status: "open",
    priority: "low",
    size: "s",
    risk: "low",
    toolchainHint: "opencode",
    tags: ["testing"],
    labels: ["dk_risk:low", "dk_size:s"],
    createdAt: new Date(Date.now() - 432000000).toISOString(),
    updatedAt: new Date(Date.now() - 432000000).toISOString(),
    runCount: 0,
  },
  {
    id: "bead-006",
    title: "Implement WebSocket reconnection logic",
    body: "WebSocket drops connection and doesn't reconnect automatically.",
    status: "open",
    priority: "high",
    size: "m",
    risk: "medium",
    tags: ["networking", "bug"],
    labels: ["dk_risk:medium", "dk_size:m"],
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    updatedAt: new Date(Date.now() - 7200000).toISOString(),
    runCount: 0,
  },
  {
    id: "bead-007",
    title: "Refactor fab pipeline stage executor",
    body: "Stage executor is getting too complex, needs cleanup.\n\n## Current Issues\n- 800+ line file\n- Deep nesting\n- Poor error handling\n\n## Proposed Structure\nSplit into separate stage handlers with shared interface.",
    status: "open",
    priority: "medium",
    size: "xl",
    risk: "high",
    toolchainHint: "crush",
    tags: ["fab", "refactor"],
    labels: ["dk_risk:high", "dk_size:xl"],
    createdAt: new Date(Date.now() - 518400000).toISOString(),
    updatedAt: new Date(Date.now() - 86400000).toISOString(),
    runCount: 0,
  },
];

const defaultFilters: BeadFilters = {
  status: "all",
  priority: "all",
  toolchain: "all",
  search: "",
};

const priorityOrder: Record<BeadPriority, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const PRIORITY_BOOST_MAP: Record<BeadPriority, BeadPriority> = {
  low: "medium",
  medium: "high",
  high: "critical",
  critical: "critical",
};

export const useBeadStore = create<BeadStore>((set, get) => ({
  // Initial state
  beads: [],
  filters: { ...defaultFilters },
  sortField: "priority",
  sortDirection: "asc",
  isLoading: false,
  error: null,
  selectedBeadId: null,
  isOffline: false,

  filteredBeads: () => {
    const { beads, filters, sortField, sortDirection } = get();

    let result = beads.filter((bead) => {
      if (filters.status !== "all" && bead.status !== filters.status) return false;
      if (filters.priority !== "all" && bead.priority !== filters.priority) return false;
      if (filters.toolchain !== "all" && bead.toolchainHint !== filters.toolchain) return false;
      if (filters.search) {
        const search = filters.search.toLowerCase();
        const matchesTitle = bead.title.toLowerCase().includes(search);
        const matchesTags = bead.tags.some((t) => t.toLowerCase().includes(search));
        const matchesBody = bead.body?.toLowerCase().includes(search) ?? false;
        if (!matchesTitle && !matchesTags && !matchesBody) return false;
      }
      return true;
    });

    result.sort((a, b) => {
      let cmp = 0;
      if (sortField === "priority") {
        cmp = priorityOrder[a.priority] - priorityOrder[b.priority];
      } else if (sortField === "createdAt") {
        cmp = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      } else if (sortField === "updatedAt") {
        cmp = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
      }
      return sortDirection === "desc" ? -cmp : cmp;
    });

    return result;
  },

  getBeadById: (id: string) => {
    return get().beads.find((b) => b.id === id);
  },

  setBeads: (beads) => set({ beads }),

  setFilter: (key, value) =>
    set((state) => ({
      filters: { ...state.filters, [key]: value },
    })),

  clearFilters: () => set({ filters: { ...defaultFilters } }),

  setSort: (field, direction) =>
    set((state) => ({
      sortField: field,
      sortDirection: direction ?? (state.sortField === field && state.sortDirection === "asc" ? "desc" : "asc"),
    })),

  setSelectedBead: (id) => set({ selectedBeadId: id }),

  setLoading: (loading) => set({ isLoading: loading }),

  setError: (error) => set({ error }),

  // API-backed mutations with optimistic updates
  updateBeadPriority: async (id, priority) => {
    // Optimistic update
    set((state) => ({
      beads: state.beads.map((b) =>
        b.id === id ? { ...b, priority, updatedAt: new Date().toISOString() } : b
      ),
    }));

    // API call
    const { error } = await kernelApi.updateBead(id, { priority });
    if (error) {
      // Revert on failure - refresh from server
      get().refresh();
    }
  },

  updateBeadToolchain: async (id, toolchain) => {
    set((state) => ({
      beads: state.beads.map((b) =>
        b.id === id ? { ...b, toolchainHint: toolchain, updatedAt: new Date().toISOString() } : b
      ),
    }));

    const { error } = await kernelApi.updateBead(id, { toolchainHint: toolchain ?? null });
    if (error) {
      get().refresh();
    }
  },

  updateBeadStatus: async (id, status) => {
    set((state) => ({
      beads: state.beads.map((b) =>
        b.id === id ? { ...b, status, updatedAt: new Date().toISOString() } : b
      ),
    }));

    const { error } = await kernelApi.updateBead(id, { status });
    if (error) {
      get().refresh();
    }
  },

  createBead: async (input) => {
    set({ isLoading: true, error: null });

    const { data, error } = await kernelApi.createBead(input);

    if (error || !data) {
      // Fallback: create locally for offline mode
      const newBead: Bead = {
        id: `bead-${Date.now()}`,
        title: input.title,
        body: input.body,
        status: "open",
        priority: input.priority ?? "medium",
        toolchainHint: input.toolchainHint,
        tags: input.tags ?? [],
        labels: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        runCount: 0,
      };

      set((state) => ({
        beads: [newBead, ...state.beads],
        isLoading: false,
        isOffline: true,
      }));

      return newBead;
    }

    set((state) => ({
      beads: [data, ...state.beads],
      isLoading: false,
    }));

    return data;
  },

  archiveBead: async (id) => {
    // Optimistic removal
    const bead = get().beads.find((b) => b.id === id);
    set((state) => ({
      beads: state.beads.filter((b) => b.id !== id),
    }));

    const { error } = await kernelApi.archiveBead(id);
    if (error && bead) {
      // Revert on failure
      set((state) => ({
        beads: [...state.beads, bead],
      }));
    }
  },

  boostBeadPriority: async (id) => {
    const bead = get().beads.find((b) => b.id === id);
    if (!bead) return;

    const newPriority = PRIORITY_BOOST_MAP[bead.priority];
    if (newPriority === bead.priority) return; // Already at max

    // Optimistic update
    set((state) => ({
      beads: state.beads.map((b) =>
        b.id === id ? { ...b, priority: newPriority, updatedAt: new Date().toISOString() } : b
      ),
    }));

    const { error } = await kernelApi.boostBeadPriority(id);
    if (error) {
      get().refresh();
    }
  },

  refresh: async () => {
    const { setLoading, setError, setBeads } = get();
    setLoading(true);
    setError(null);

    const { data, error } = await kernelApi.listBeads();

    if (error || !data) {
      // Fallback to mock data in offline mode
      await new Promise((resolve) => setTimeout(resolve, 300));
      setBeads(mockBeads);
      set({ isLoading: false, isOffline: true });
      return;
    }

    setBeads(data);
    set({ isLoading: false, isOffline: false });
  },

  fetchBeadDetail: async (id: string) => {
    const { data, error } = await kernelApi.getBead(id);

    if (error || !data) {
      // Return from cache if available
      return get().beads.find((b) => b.id === id) ?? null;
    }

    // Update cache with fresh data
    set((state) => ({
      beads: state.beads.map((b) => (b.id === id ? data : b)),
    }));

    return data;
  },
}));

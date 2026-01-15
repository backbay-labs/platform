import { create } from "zustand";
import type {
  KernelState,
  KernelStatus,
  Workcell,
  KernelRun,
} from "../lib/kernelTypes";
import { kernelApi } from "../lib/kernelApi";
import { notificationService } from "../lib/notifications";
import { useSettingsStore } from "./settingsStore";

interface KernelStore {
  // State
  status: KernelStatus;
  lastPingAt: string | null;
  activeWorkcells: Workcell[];
  pendingBeadsCount: number;
  recentRuns: KernelRun[];
  version: string | null;
  isLoading: boolean;
  error: string | null;
  isOffline: boolean;
  isConnected: boolean;

  // Actions
  setKernelState: (state: Partial<KernelState>) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
  refresh: () => Promise<void>;

  // Workcell actions
  killWorkcell: (workcellId: string) => Promise<void>;

  // Kernel actions
  triggerRun: () => Promise<string | null>;

  // WebSocket
  connect: () => void;
  disconnect: () => void;
}

// Mock data for development/offline mode
const mockWorkcells: Workcell[] = [
  {
    id: "wc-001",
    beadId: "bead-123",
    beadTitle: "Fix auth token refresh",
    toolchain: "claude",
    status: "running",
    branch: "fix/auth-refresh",
    startedAt: new Date(Date.now() - 120000).toISOString(),
    elapsedSeconds: 120,
    currentStep: "Running pytest...",
  },
  {
    id: "wc-002",
    beadId: "bead-456",
    beadTitle: "Add dark mode toggle",
    toolchain: "codex",
    status: "running",
    branch: "feat/dark-mode",
    startedAt: new Date(Date.now() - 45000).toISOString(),
    elapsedSeconds: 45,
    currentStep: "Generating patch...",
  },
];

const mockRecentRuns: KernelRun[] = [
  {
    id: "run-001",
    beadId: "bead-100",
    beadTitle: "Update dependencies",
    toolchain: "opencode",
    status: "success",
    startedAt: new Date(Date.now() - 3600000).toISOString(),
    endedAt: new Date(Date.now() - 3540000).toISOString(),
    gates: [
      { name: "pytest", status: "passed" },
      { name: "mypy", status: "passed" },
      { name: "ruff", status: "passed" },
    ],
  },
  {
    id: "run-002",
    beadId: "bead-101",
    beadTitle: "Refactor config loader",
    toolchain: "claude",
    status: "failed",
    startedAt: new Date(Date.now() - 7200000).toISOString(),
    endedAt: new Date(Date.now() - 7080000).toISOString(),
    gates: [
      { name: "pytest", status: "failed", message: "2 tests failed" },
      { name: "mypy", status: "skipped" },
      { name: "ruff", status: "skipped" },
    ],
  },
  {
    id: "run-003",
    beadId: "bead-102",
    beadTitle: "Add API rate limiting",
    toolchain: "crush",
    status: "success",
    startedAt: new Date(Date.now() - 10800000).toISOString(),
    endedAt: new Date(Date.now() - 10500000).toISOString(),
    gates: [
      { name: "pytest", status: "passed" },
      { name: "mypy", status: "passed" },
      { name: "ruff", status: "passed" },
    ],
  },
];

// WebSocket event handlers storage
let wsUnsubscribers: Array<() => void> = [];

export const useKernelStore = create<KernelStore>((set, get) => ({
  // Initial state
  status: "offline",
  lastPingAt: null,
  activeWorkcells: [],
  pendingBeadsCount: 0,
  recentRuns: [],
  version: null,
  isLoading: false,
  error: null,
  isOffline: false,
  isConnected: false,

  setKernelState: (state) => set(state),

  setLoading: (loading) => set({ isLoading: loading }),

  setError: (error) => set({ error }),

  refresh: async () => {
    const { setLoading, setError, setKernelState } = get();
    setLoading(true);
    setError(null);

    // Fetch status, workcells, and runs in parallel
    const [statusResult, workcellsResult, runsResult] = await Promise.all([
      kernelApi.getStatus(),
      kernelApi.getWorkcells(),
      kernelApi.getRecentRuns(10),
    ]);

    // Check if all requests failed (offline mode)
    if (statusResult.error && workcellsResult.error && runsResult.error) {
      // Fallback to mock data
      await new Promise((resolve) => setTimeout(resolve, 300));
      setKernelState({
        status: "running",
        lastPingAt: new Date().toISOString(),
        activeWorkcells: mockWorkcells,
        pendingBeadsCount: 7,
        recentRuns: mockRecentRuns,
        version: "0.1.0",
      });
      set({ isLoading: false, isOffline: true });
      return;
    }

    // Apply successful results
    if (statusResult.data) {
      setKernelState({
        status: statusResult.data.status,
        lastPingAt: statusResult.data.lastPingAt,
        pendingBeadsCount: statusResult.data.pendingBeadsCount,
        version: statusResult.data.version,
      });
    }

    if (workcellsResult.data) {
      setKernelState({ activeWorkcells: workcellsResult.data });
    }

    if (runsResult.data) {
      setKernelState({ recentRuns: runsResult.data });
    }

    // Set error only if status fetch failed
    if (statusResult.error) {
      setError(statusResult.error);
    }

    set({ isLoading: false, isOffline: false });
  },

  killWorkcell: async (workcellId: string) => {
    const { activeWorkcells } = get();

    // Optimistic update - mark as killed
    set({
      activeWorkcells: activeWorkcells.map((wc) =>
        wc.id === workcellId ? { ...wc, status: "killed" as const } : wc
      ),
    });

    const { error } = await kernelApi.killWorkcell(workcellId);

    if (error) {
      // Revert on failure
      get().refresh();
    } else {
      // Remove from list after short delay
      setTimeout(() => {
        set({
          activeWorkcells: get().activeWorkcells.filter((wc) => wc.id !== workcellId),
        });
      }, 1000);
    }
  },

  triggerRun: async () => {
    set({ isLoading: true });

    const { data, error } = await kernelApi.triggerRun();

    set({ isLoading: false });

    if (error || !data) {
      set({ error: error || "Failed to trigger run" });
      return null;
    }

    // Refresh to get updated state
    get().refresh();

    return data.runId;
  },

  connect: () => {
    // Clean up previous subscriptions
    wsUnsubscribers.forEach((unsub) => unsub());
    wsUnsubscribers = [];

    // Connect WebSocket
    kernelApi.connect();
    set({ isConnected: true });

    // Subscribe to kernel events
    wsUnsubscribers.push(
      kernelApi.on<KernelState>("kernel:status", (data) => {
        set({
          status: data.status,
          lastPingAt: data.lastPingAt,
          pendingBeadsCount: data.pendingBeadsCount,
          version: data.version,
        });
      })
    );

    wsUnsubscribers.push(
      kernelApi.on<Workcell[]>("kernel:workcells", (workcells) => {
        set({ activeWorkcells: workcells });
      })
    );

    wsUnsubscribers.push(
      kernelApi.on<Workcell>("workcell:started", (workcell) => {
        set((state) => ({
          activeWorkcells: [...state.activeWorkcells, workcell],
        }));

        // Send notification if enabled
        const { notifications } = useSettingsStore.getState().settings;
        if (notifications.enabled && notifications.workcellStarted) {
          notificationService.notifyWorkcellStarted(workcell);
        }
      })
    );

    wsUnsubscribers.push(
      kernelApi.on<{ workcellId: string; status: Workcell["status"]; currentStep?: string }>(
        "workcell:updated",
        (update) => {
          set((state) => ({
            activeWorkcells: state.activeWorkcells.map((wc) =>
              wc.id === update.workcellId
                ? { ...wc, status: update.status, currentStep: update.currentStep }
                : wc
            ),
          }));
        }
      )
    );

    wsUnsubscribers.push(
      kernelApi.on<{ workcellId: string }>("workcell:completed", ({ workcellId }) => {
        set((state) => ({
          activeWorkcells: state.activeWorkcells.filter((wc) => wc.id !== workcellId),
        }));
        // Refresh runs to get the new completed run
        kernelApi.getRecentRuns(10).then(({ data }) => {
          if (data) set({ recentRuns: data });
        });
      })
    );

    wsUnsubscribers.push(
      kernelApi.on<KernelRun>("run:completed", (run) => {
        set((state) => ({
          recentRuns: [run, ...state.recentRuns.slice(0, 9)],
        }));

        // Send notification if enabled
        const { notifications } = useSettingsStore.getState().settings;
        if (notifications.enabled) {
          const isSuccess = run.status === "success";
          if ((isSuccess && notifications.runCompleted) || (!isSuccess && notifications.runFailed)) {
            notificationService.notifyRunCompleted(run);
          }
        }
      })
    );
  },

  disconnect: () => {
    wsUnsubscribers.forEach((unsub) => unsub());
    wsUnsubscribers = [];
    kernelApi.disconnect();
    set({ isConnected: false });
  },
}));

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { useSwarmState } from "./useSwarmState";
import type { SwarmUpdatePayload } from "./useSwarmState";
import { mockTauriEvent, mockTauriInvoke, clearTauriMocks } from "@/test/mockTauri";
import type {
  SwarmWaypointState,
  SwarmEpisode,
  FunnelGroup,
  OutlierBeacon,
  ExemplarTraceRef,
} from "@/types";

// Helper to create a mock SwarmWaypointState
function createMockState(overrides: Partial<SwarmWaypointState> = {}): SwarmWaypointState {
  return {
    episodes: [],
    funnelGroups: [],
    outlierBeacons: [],
    exemplars: [],
    currentTime: 1000,
    isLive: false,
    ...overrides,
  };
}

// Helper to create mock episodes
function createMockEpisode(id: string, overrides: Partial<SwarmEpisode> = {}): SwarmEpisode {
  return {
    id,
    kind: "workcell",
    startMs: 0,
    endMs: 100,
    concurrency: 1,
    riskFlags: [],
    ...overrides,
  };
}

// Helper to create mock funnel groups
function createMockFunnelGroup(id: string, overrides: Partial<FunnelGroup> = {}): FunnelGroup {
  return {
    id,
    groupKey: `group-${id}`,
    groupType: "speculation",
    memberRunIds: ["run-1"],
    memberCount: 1,
    exemplarIds: [],
    startMs: 0,
    ...overrides,
  };
}

// Helper to create mock outlier beacons
function createMockBeacon(id: string, overrides: Partial<OutlierBeacon> = {}): OutlierBeacon {
  return {
    id,
    type: "slow_p95",
    severity: "warning",
    message: `Beacon ${id}`,
    ...overrides,
  };
}

// Helper to create mock exemplars
function createMockExemplar(
  id: string,
  overrides: Partial<ExemplarTraceRef> = {}
): ExemplarTraceRef {
  return {
    id,
    runId: `run-${id}`,
    workcellId: `wc-${id}`,
    toolchain: "claude",
    issueId: `issue-${id}`,
    label: "fastest",
    ...overrides,
  };
}

describe("useSwarmState", () => {
  beforeEach(() => {
    clearTauriMocks();
    // Use fake timers with shouldAdvanceTime to work with waitFor
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("initial fetch and refresh", () => {
    it("should fetch swarm data on mount", async () => {
      const mockState = createMockState({
        episodes: [createMockEpisode("ep-1")],
      });

      mockTauriInvoke({
        swarm_summary: mockState,
      });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      // Initially loading
      expect(result.current.isLoading).toBe(true);
      expect(result.current.state).toBeNull();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.state).toEqual(mockState);
      expect(result.current.error).toBeNull();
    });

    it("should handle empty projectRoot", async () => {
      const invokeMock = mockTauriInvoke({});

      const { result } = renderHook(() => useSwarmState(""));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.state).toBeNull();
      expect(result.current.error).toBeNull();
      expect(invokeMock).not.toHaveBeenCalled();
    });

    it("should handle network failures in refresh", async () => {
      mockTauriInvoke({
        swarm_summary: () => Promise.reject(new Error("Network timeout")),
      });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.state).toBeNull();
      expect(result.current.error).toContain("Network timeout");
    });

    it("should handle non-Error failures gracefully", async () => {
      mockTauriInvoke({
        swarm_summary: () => Promise.reject("String error"),
      });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.error).toContain("fetch swarm");
    });

    it("should allow manual refresh", async () => {
      const mockState1 = createMockState({ currentTime: 1000 });
      const mockState2 = createMockState({ currentTime: 2000 });
      let callCount = 0;

      mockTauriInvoke({
        swarm_summary: () => {
          callCount++;
          return Promise.resolve(callCount === 1 ? mockState1 : mockState2);
        },
      });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      await waitFor(() => {
        expect(result.current.state?.currentTime).toBe(1000);
      });

      await act(async () => {
        await result.current.refresh();
      });

      expect(result.current.state?.currentTime).toBe(2000);
    });
  });

  describe("subscription lifecycle", () => {
    it("should subscribe to kernel:swarm:update when state.isLive is true", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();
      mockTauriInvoke({ swarm_summary: mockState });

      renderHook(() => useSwarmState("/test/project"));

      // Wait for initial fetch
      await waitFor(() => {
        expect(listenMock).not.toHaveBeenCalled();
      });

      // Advance past debounce timeout (SUBSCRIPTION_DEBOUNCE_MS = 100ms)
      await act(async () => {
        vi.advanceTimersByTime(150);
      });

      await waitFor(() => {
        expect(listenMock).toHaveBeenCalledWith("kernel:swarm:update", expect.any(Function));
      });
    });

    it("should not subscribe when state.isLive is false", async () => {
      const mockState = createMockState({ isLive: false });
      const { listenMock } = mockTauriEvent();
      mockTauriInvoke({ swarm_summary: mockState });

      renderHook(() => useSwarmState("/test/project"));

      await waitFor(() => {
        expect(listenMock).not.toHaveBeenCalled();
      });

      // Advance time to ensure subscription doesn't happen
      await act(async () => {
        vi.advanceTimersByTime(500);
      });

      expect(listenMock).not.toHaveBeenCalled();
    });

    it("should unsubscribe when isLive becomes false", async () => {
      let isLive = true;
      const unlisten = vi.fn();
      const { listenMock } = mockTauriEvent();
      listenMock.mockResolvedValue(unlisten);

      mockTauriInvoke({
        swarm_summary: () => createMockState({ isLive }),
      });

      const { result, rerender } = renderHook(() => useSwarmState("/test/project"));

      // Wait for initial fetch and subscription
      await waitFor(() => {
        expect(result.current.state?.isLive).toBe(true);
      });

      await act(async () => {
        vi.advanceTimersByTime(150);
      });

      await waitFor(() => {
        expect(listenMock).toHaveBeenCalled();
      });

      // Change isLive to false
      isLive = false;

      await act(async () => {
        await result.current.refresh();
      });

      rerender();

      await waitFor(() => {
        expect(unlisten).toHaveBeenCalled();
      });

      expect(result.current.isSubscribed).toBe(false);
    });

    it("should clean up subscription on unmount", async () => {
      const mockState = createMockState({ isLive: true });
      const unlisten = vi.fn();
      const { listenMock } = mockTauriEvent();
      listenMock.mockResolvedValue(unlisten);
      mockTauriInvoke({ swarm_summary: mockState });

      const { unmount } = renderHook(() => useSwarmState("/test/project"));

      // Advance past debounce
      await act(async () => {
        vi.advanceTimersByTime(150);
      });

      await waitFor(() => {
        expect(listenMock).toHaveBeenCalled();
      });

      unmount();

      expect(unlisten).toHaveBeenCalled();
    });

    it("should debounce subscription setup (SUBSCRIPTION_DEBOUNCE_MS = 100ms)", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();
      mockTauriInvoke({ swarm_summary: mockState });

      renderHook(() => useSwarmState("/test/project"));

      // Before debounce completes
      await act(async () => {
        vi.advanceTimersByTime(50);
      });

      expect(listenMock).not.toHaveBeenCalled();

      // After debounce completes
      await act(async () => {
        vi.advanceTimersByTime(60);
      });

      await waitFor(() => {
        expect(listenMock).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe("retry logic with exponential backoff", () => {
    it("should retry up to MAX_RETRY_ATTEMPTS (3) on subscription failure", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();
      listenMock.mockRejectedValue(new Error("Connection failed"));
      mockTauriInvoke({ swarm_summary: mockState });

      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      const { result } = renderHook(() => useSwarmState("/test/project"));

      // Wait for initial state to be loaded
      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      // Run all timers to process initial + all retries (1 + 3 = 4 attempts)
      await act(async () => {
        await vi.runAllTimersAsync();
      });

      // Should have attempted 1 initial + 3 retries = 4 total
      expect(listenMock).toHaveBeenCalledTimes(4);

      consoleSpy.mockRestore();
      consoleLogSpy.mockRestore();
    });

    it("should use exponential backoff (1000ms, 2000ms, 4000ms)", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();
      listenMock.mockRejectedValue(new Error("Connection failed"));
      mockTauriInvoke({ swarm_summary: mockState });

      const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});
      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});

      const { result } = renderHook(() => useSwarmState("/test/project"));

      // Wait for initial state to be loaded
      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      // Initial attempt after debounce (100ms)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });
      expect(listenMock).toHaveBeenCalledTimes(1);

      // First retry at 1000ms
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
      expect(listenMock).toHaveBeenCalledTimes(2);

      // Second retry at 2000ms
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000);
      });
      expect(listenMock).toHaveBeenCalledTimes(3);

      // Third retry at 4000ms
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4000);
      });
      expect(listenMock).toHaveBeenCalledTimes(4);

      consoleLogSpy.mockRestore();
      consoleSpy.mockRestore();
    });

    it("should surface error after all retries exhausted", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();
      listenMock.mockRejectedValue(new Error("Persistent failure"));
      mockTauriInvoke({ swarm_summary: mockState });

      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      const { result } = renderHook(() => useSwarmState("/test/project"));

      // Wait for initial state to be loaded
      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      // Run through all retries
      await act(async () => {
        await vi.runAllTimersAsync();
      });

      // After exhausting all retries, isSubscribed should be false
      expect(result.current.isSubscribed).toBe(false);
      expect(listenMock).toHaveBeenCalledTimes(4); // 1 initial + 3 retries

      consoleSpy.mockRestore();
      consoleLogSpy.mockRestore();
    });

    it("should reset retry count on successful subscription", async () => {
      const mockState = createMockState({ isLive: true });
      let failCount = 0;
      const unlisten = vi.fn();
      const { listenMock } = mockTauriEvent();

      listenMock.mockImplementation(() => {
        failCount++;
        if (failCount <= 2) {
          return Promise.reject(new Error("Temporary failure"));
        }
        return Promise.resolve(unlisten);
      });

      mockTauriInvoke({ swarm_summary: mockState });

      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      const { result } = renderHook(() => useSwarmState("/test/project"));

      // Wait for initial state to be loaded
      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      // Run all timers - should eventually succeed on third attempt
      await act(async () => {
        await vi.runAllTimersAsync();
      });

      await waitFor(() => {
        expect(result.current.isSubscribed).toBe(true);
      });

      consoleSpy.mockRestore();
      consoleLogSpy.mockRestore();
    });
  });

  describe("event merging and deduplication", () => {
    describe("mergeFunnelGroups", () => {
      it("should replace existing funnel groups by ID", async () => {
        const existingGroup = createMockFunnelGroup("group-1", { memberCount: 1 });
        const mockState = createMockState({
          isLive: true,
          funnelGroups: [existingGroup],
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state).not.toBeNull();
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        // Emit update with replacement group
        const updatedGroup = createMockFunnelGroup("group-1", { memberCount: 5 });
        emit("kernel:swarm:update", {
          funnelGroups: [updatedGroup],
        } as SwarmUpdatePayload);

        await waitFor(() => {
          expect(result.current.state?.funnelGroups).toHaveLength(1);
          expect(result.current.state?.funnelGroups[0].memberCount).toBe(5);
        });
      });

      it("should add new funnel groups", async () => {
        const existingGroup = createMockFunnelGroup("group-1");
        const mockState = createMockState({
          isLive: true,
          funnelGroups: [existingGroup],
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state).not.toBeNull();
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        // Emit update with new group
        const newGroup = createMockFunnelGroup("group-2");
        emit("kernel:swarm:update", {
          funnelGroups: [newGroup],
        } as SwarmUpdatePayload);

        await waitFor(() => {
          expect(result.current.state?.funnelGroups).toHaveLength(2);
        });
      });

      it("should handle empty incoming funnel groups", async () => {
        const existingGroup = createMockFunnelGroup("group-1");
        const mockState = createMockState({
          isLive: true,
          funnelGroups: [existingGroup],
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state).not.toBeNull();
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        emit("kernel:swarm:update", {
          funnelGroups: [],
        } as SwarmUpdatePayload);

        // Should retain existing groups
        expect(result.current.state?.funnelGroups).toHaveLength(1);
      });
    });

    describe("deduplicateAndLimitEpisodes", () => {
      it("should deduplicate episodes by ID", async () => {
        const existingEpisode = createMockEpisode("ep-1");
        const mockState = createMockState({
          isLive: true,
          episodes: [existingEpisode],
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state).not.toBeNull();
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        // Emit update with duplicate ID
        emit("kernel:swarm:update", {
          episodes: [createMockEpisode("ep-1")],
        } as SwarmUpdatePayload);

        // Should still have only 1 episode
        expect(result.current.state?.episodes).toHaveLength(1);
      });

      it("should add new unique episodes", async () => {
        const existingEpisode = createMockEpisode("ep-1");
        const mockState = createMockState({
          isLive: true,
          episodes: [existingEpisode],
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state).not.toBeNull();
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        // Emit update with new episode
        emit("kernel:swarm:update", {
          episodes: [createMockEpisode("ep-2")],
        } as SwarmUpdatePayload);

        await waitFor(() => {
          expect(result.current.state?.episodes).toHaveLength(2);
        });
      });

      it("should enforce MAX_EPISODES_LIMIT (10,000)", async () => {
        // Create 9999 existing episodes
        const existingEpisodes = Array.from({ length: 9999 }, (_, i) =>
          createMockEpisode(`existing-${i}`)
        );
        const mockState = createMockState({
          isLive: true,
          episodes: existingEpisodes,
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state?.episodes).toHaveLength(9999);
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        // Add 10 more episodes (should trigger limit)
        const newEpisodes = Array.from({ length: 10 }, (_, i) => createMockEpisode(`new-${i}`));
        emit("kernel:swarm:update", {
          episodes: newEpisodes,
        } as SwarmUpdatePayload);

        await waitFor(() => {
          // Should be capped at 10000
          expect(result.current.state?.episodes).toHaveLength(10000);
          // Oldest should be removed
          expect(result.current.state?.episodes[0].id).not.toBe("existing-0");
        });
      });
    });

    describe("deduplicateBeacons", () => {
      it("should deduplicate outlier beacons by ID", async () => {
        const existingBeacon = createMockBeacon("beacon-1");
        const mockState = createMockState({
          isLive: true,
          outlierBeacons: [existingBeacon],
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state).not.toBeNull();
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        // Emit update with duplicate beacon
        emit("kernel:swarm:update", {
          outlierBeacons: [createMockBeacon("beacon-1")],
        } as SwarmUpdatePayload);

        expect(result.current.state?.outlierBeacons).toHaveLength(1);
      });

      it("should add new unique beacons", async () => {
        const existingBeacon = createMockBeacon("beacon-1");
        const mockState = createMockState({
          isLive: true,
          outlierBeacons: [existingBeacon],
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state).not.toBeNull();
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        emit("kernel:swarm:update", {
          outlierBeacons: [createMockBeacon("beacon-2")],
        } as SwarmUpdatePayload);

        await waitFor(() => {
          expect(result.current.state?.outlierBeacons).toHaveLength(2);
        });
      });
    });

    describe("deduplicateExemplars", () => {
      it("should deduplicate exemplars by ID", async () => {
        const existingExemplar = createMockExemplar("ex-1");
        const mockState = createMockState({
          isLive: true,
          exemplars: [existingExemplar],
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state).not.toBeNull();
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        emit("kernel:swarm:update", {
          exemplars: [createMockExemplar("ex-1")],
        } as SwarmUpdatePayload);

        expect(result.current.state?.exemplars).toHaveLength(1);
      });

      it("should add new unique exemplars", async () => {
        const existingExemplar = createMockExemplar("ex-1");
        const mockState = createMockState({
          isLive: true,
          exemplars: [existingExemplar],
        });

        const { listenMock, emit } = mockTauriEvent();
        mockTauriInvoke({ swarm_summary: mockState });

        const { result } = renderHook(() => useSwarmState("/test/project"));

        await waitFor(() => {
          expect(result.current.state).not.toBeNull();
        });

        await act(async () => {
          vi.advanceTimersByTime(150);
        });

        await waitFor(() => {
          expect(listenMock).toHaveBeenCalled();
        });

        emit("kernel:swarm:update", {
          exemplars: [createMockExemplar("ex-2")],
        } as SwarmUpdatePayload);

        await waitFor(() => {
          expect(result.current.state?.exemplars).toHaveLength(2);
        });
      });
    });
  });

  describe("state updates", () => {
    it("should handle partial payload updates (only episodes)", async () => {
      const mockState = createMockState({
        isLive: true,
        episodes: [createMockEpisode("ep-1")],
        currentTime: 1000,
      });

      const { listenMock, emit } = mockTauriEvent();
      mockTauriInvoke({ swarm_summary: mockState });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      await act(async () => {
        vi.advanceTimersByTime(150);
      });

      await waitFor(() => {
        expect(listenMock).toHaveBeenCalled();
      });

      // Emit update with only episodes
      emit("kernel:swarm:update", {
        episodes: [createMockEpisode("ep-2")],
      } as SwarmUpdatePayload);

      await waitFor(() => {
        expect(result.current.state?.episodes).toHaveLength(2);
        // Other fields should remain unchanged
        expect(result.current.state?.currentTime).toBe(1000);
      });
    });

    it("should handle partial payload updates (only currentTime)", async () => {
      const mockState = createMockState({
        isLive: true,
        episodes: [createMockEpisode("ep-1")],
        currentTime: 1000,
      });

      const { listenMock, emit } = mockTauriEvent();
      mockTauriInvoke({ swarm_summary: mockState });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      await act(async () => {
        vi.advanceTimersByTime(150);
      });

      await waitFor(() => {
        expect(listenMock).toHaveBeenCalled();
      });

      // Emit update with only currentTime
      emit("kernel:swarm:update", {
        currentTime: 2000,
      } as SwarmUpdatePayload);

      await waitFor(() => {
        expect(result.current.state?.currentTime).toBe(2000);
        expect(result.current.state?.episodes).toHaveLength(1);
      });
    });

    it("should update lastUpdateTime on each event", async () => {
      vi.useRealTimers();

      const mockState = createMockState({ isLive: true });
      const { listenMock, emit } = mockTauriEvent();
      mockTauriInvoke({ swarm_summary: mockState });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      // Initial state should have null lastUpdateTime
      expect(result.current.lastUpdateTime).toBeNull();

      await waitFor(() => {
        expect(listenMock).toHaveBeenCalled();
      });

      const timeBefore = Date.now();

      emit("kernel:swarm:update", {
        currentTime: 2000,
      } as SwarmUpdatePayload);

      await waitFor(() => {
        expect(result.current.lastUpdateTime).not.toBeNull();
        expect(result.current.lastUpdateTime).toBeGreaterThanOrEqual(timeBefore);
      });

      vi.useFakeTimers();
    });

    it("should not update state if state is null", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock, emit } = mockTauriEvent();
      mockTauriInvoke({ swarm_summary: mockState });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      // Before state is loaded, emit an update
      // This simulates a race condition where event arrives before initial fetch
      emit("kernel:swarm:update", {
        currentTime: 9999,
      } as SwarmUpdatePayload);

      await waitFor(() => {
        expect(listenMock).toHaveBeenCalled();
      });

      // State should be from initial fetch, not the premature event
      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });
    });
  });

  describe("race condition prevention", () => {
    it("should prevent concurrent subscription attempts via isSubscribingRef", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();

      // Create a delayed listen that takes time
      let resolveFirst: () => void;
      const firstListenPromise = new Promise<() => void>((resolve) => {
        resolveFirst = () => resolve(() => {});
      });

      listenMock.mockReturnValueOnce(firstListenPromise);

      mockTauriInvoke({ swarm_summary: mockState });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      // Wait for initial state to be loaded
      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      // Start subscription after debounce
      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });

      // First call started
      expect(listenMock).toHaveBeenCalledTimes(1);

      // Try to trigger another subscription (should be blocked)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });

      // Should still be 1 because isSubscribingRef blocks concurrent attempts
      expect(listenMock).toHaveBeenCalledTimes(1);

      // Resolve the first listen
      await act(async () => {
        resolveFirst!();
      });
    });

    it("should handle unmount during subscription setup", async () => {
      const mockState = createMockState({ isLive: true });
      const unlisten = vi.fn();

      let resolveListenPromise: (fn: () => void) => void;
      const listenPromise = new Promise<() => void>((resolve) => {
        resolveListenPromise = resolve;
      });

      const { listenMock } = mockTauriEvent();
      listenMock.mockReturnValueOnce(listenPromise);
      mockTauriInvoke({ swarm_summary: mockState });

      const { result, unmount } = renderHook(() => useSwarmState("/test/project"));

      // Wait for initial state to be loaded
      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      // Start subscription after debounce
      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });

      // Unmount before subscription completes
      unmount();

      // Now resolve the listen promise
      await act(async () => {
        resolveListenPromise!(unlisten);
      });

      // The unlisten should be called because cancelled flag is set
      expect(unlisten).toHaveBeenCalled();
    });

    it("should cancel pending debounce on unmount", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();
      mockTauriInvoke({ swarm_summary: mockState });

      const { unmount } = renderHook(() => useSwarmState("/test/project"));

      // Advance partially through debounce
      await act(async () => {
        vi.advanceTimersByTime(50);
      });

      expect(listenMock).not.toHaveBeenCalled();

      // Unmount
      unmount();

      // Complete the debounce time
      await act(async () => {
        vi.advanceTimersByTime(100);
      });

      // Listen should never have been called
      expect(listenMock).not.toHaveBeenCalled();
    });

    it("should cancel pending retry on unmount", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();
      listenMock.mockRejectedValue(new Error("Connection failed"));
      mockTauriInvoke({ swarm_summary: mockState });

      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      const { result, unmount } = renderHook(() => useSwarmState("/test/project"));

      // Wait for initial state to be loaded
      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      // Initial subscription attempt (fails) after debounce
      await act(async () => {
        await vi.advanceTimersByTimeAsync(150);
      });

      expect(listenMock).toHaveBeenCalledTimes(1);

      // Unmount before retry
      unmount();

      // Advance through retry delay
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });

      // Should still be 1 - retry was cancelled
      expect(listenMock).toHaveBeenCalledTimes(1);

      consoleSpy.mockRestore();
      consoleLogSpy.mockRestore();
    });
  });

  describe("isSubscribed state", () => {
    it("should set isSubscribed to true on successful subscription", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();
      mockTauriInvoke({ swarm_summary: mockState });

      const { result } = renderHook(() => useSwarmState("/test/project"));

      expect(result.current.isSubscribed).toBe(false);

      await waitFor(() => {
        expect(result.current.state).not.toBeNull();
      });

      await act(async () => {
        vi.advanceTimersByTime(150);
      });

      await waitFor(() => {
        expect(listenMock).toHaveBeenCalled();
      });

      await waitFor(() => {
        expect(result.current.isSubscribed).toBe(true);
      });
    });

    it("should set isSubscribed to false when subscription fails", async () => {
      const mockState = createMockState({ isLive: true });
      const { listenMock } = mockTauriEvent();
      listenMock.mockRejectedValue(new Error("Failed"));
      mockTauriInvoke({ swarm_summary: mockState });

      const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
      const consoleLogSpy = vi.spyOn(console, "log").mockImplementation(() => {});

      const { result } = renderHook(() => useSwarmState("/test/project"));

      await act(async () => {
        vi.advanceTimersByTime(150);
      });

      expect(result.current.isSubscribed).toBe(false);

      consoleSpy.mockRestore();
      consoleLogSpy.mockRestore();
    });
  });
});

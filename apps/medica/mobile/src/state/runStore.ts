import { create } from "zustand";
import {
  AUTH_TOKEN_KEY,
  REFLECTIONS_KEY,
  RUNS_KEY,
  RUN_EVENTS_KEY,
  getItem,
  removeItem,
  setItem
} from "../lib/storage";
import { Reflection, Run, RunEvent, RunId } from "../lib/types";

interface RunStoreState {
  currentRun: Run | null;
  runs: Run[];
  events: RunEvent[];
  reflections: Reflection[];
  isHydrated: boolean;

  hydrateFromStorage: () => Promise<void>;
  createRun: (payload: { title: string; durationMinutes: number; realmId?: string | null }) => Run;
  setCurrentRun: (runId: RunId | null) => void;
  updateRunStatus: (runId: RunId, status: Run["status"]) => void;
  endRun: (runId: RunId) => Run | null;
  logEvent: (
    event: Omit<RunEvent, "id" | "timestamp"> & { timestamp?: string }
  ) => RunEvent;
  addReflection: (reflection: Omit<Reflection, "id" | "createdAt">) => Reflection;
  reset: () => Promise<void>;
}

const nowIso = () => new Date().toISOString();
const generateId = () => `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

async function persistState(
  runs: Run[],
  events: RunEvent[],
  reflections: Reflection[]
): Promise<void> {
  await Promise.all([
    setItem(RUNS_KEY, runs),
    setItem(RUN_EVENTS_KEY, events),
    setItem(REFLECTIONS_KEY, reflections)
  ]);
}

export const useRunStore = create<RunStoreState>((set, get) => ({
  currentRun: null,
  runs: [],
  events: [],
  reflections: [],
  isHydrated: false,

  async hydrateFromStorage() {
    const [storedRuns, storedEvents, storedReflections] = await Promise.all([
      getItem<Run[]>(RUNS_KEY),
      getItem<RunEvent[]>(RUN_EVENTS_KEY),
      getItem<Reflection[]>(REFLECTIONS_KEY)
    ]);

    const runs = storedRuns ?? [];
    const events = storedEvents ?? [];
    const reflections = storedReflections ?? [];
    const activeRun = runs.find(
      (run) => run.status === "active" || run.status === "paused"
    );

    set({
      runs,
      events,
      reflections,
      currentRun: activeRun ?? null,
      isHydrated: true
    });
  },

  createRun({ title, durationMinutes, realmId }) {
    const start = nowIso();
    const run: Run = {
      id: generateId(),
      title,
      createdAt: start,
      startedAt: start,
      durationMinutes,
      missionId: null,
      realmId: realmId ?? null,
      status: "active",
      origin: "mobile"
    };

    const events = [...get().events];
    const runStartedEvent: RunEvent = {
      id: generateId(),
      runId: run.id,
      type: "run_started",
      timestamp: run.startedAt,
      payload: { origin: run.origin }
    };

    events.push(runStartedEvent);
    const runs = [...get().runs, run];

    set({ runs, currentRun: run, events });
    void persistState(runs, events, get().reflections);

    return run;
  },

  setCurrentRun(runId) {
    if (!runId) {
      set({ currentRun: null });
      return;
    }

    const run = get().runs.find((item) => item.id === runId) ?? null;
    set({ currentRun: run });
  },

  updateRunStatus(runId, status) {
    const runs = get().runs.map((run) =>
      run.id === runId ? { ...run, status } : run
    );
    const currentRun = runs.find((run) => run.id === runId) ?? get().currentRun;

    set({ runs, currentRun });
    void persistState(runs, get().events, get().reflections);
  },

  endRun(runId) {
    const now = nowIso();
    let endedRun: Run | null = null;

    const runs = get().runs.map((run) => {
      if (run.id !== runId) return run;
      endedRun = { ...run, status: "completed", endedAt: now };
      return endedRun;
    });

    if (!endedRun) return null;

    const runEndedEvent: RunEvent = {
      id: generateId(),
      runId,
      type: "run_ended",
      timestamp: now,
      payload: { origin: "mobile" }
    };

    const events = [...get().events, runEndedEvent];

    set({ runs, currentRun: null, events });
    void persistState(runs, events, get().reflections);

    return endedRun;
  },

  logEvent(event) {
    const timestamp = event.timestamp ?? nowIso();
    const fullEvent: RunEvent = {
      ...event,
      id: generateId(),
      timestamp
    };

    const events = [...get().events, fullEvent];
    set({ events });
    void persistState(get().runs, events, get().reflections);

    return fullEvent;
  },

  addReflection(reflection) {
    const newReflection: Reflection = {
      ...reflection,
      id: generateId(),
      createdAt: nowIso()
    };

    const reflections = [...get().reflections, newReflection];
    set({ reflections });
    void persistState(get().runs, get().events, reflections);

    return newReflection;
  },

  async reset() {
    await Promise.all([
      removeItem(RUNS_KEY),
      removeItem(RUN_EVENTS_KEY),
      removeItem(REFLECTIONS_KEY),
      removeItem(AUTH_TOKEN_KEY)
    ]);

    set({ runs: [], events: [], reflections: [], currentRun: null });
  }
}));

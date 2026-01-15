"use client";

import { useEffect, useMemo, useState } from "react";

import type {
    AgentMode,
    DriftType,
    MinimapEvent,
    Mission,
    MissionCompletionInput,
    MissionDraftInput,
    MissionMicroStep,
    MissionOffload,
    MissionStatus,
    Realm,
    VibePreset
} from "@/types/missions";

const STORAGE_KEY = "oos-missions-v2";
const DEFAULT_AGENT_MODE: AgentMode = "COPILOT";

export const REALMS: Realm[] = [
  {
    id: "outora",
    name: "Outora Library",
    description: "Ink-blue stacks, quiet synth pads, and slow-moving holo glyphs.",
    themeKey: "library",
    accent: "from-cyan-400 to-blue-700",
    gradient: "linear-gradient(135deg, rgba(34,211,238,0.3), rgba(59,130,246,0.35))",
  },
  {
    id: "astren",
    name: "Astren Garden",
    description: "Bioluminescent koi, moss neon, calm rain-on-glass loops.",
    themeKey: "garden",
    accent: "from-emerald-400 to-teal-600",
    gradient: "linear-gradient(135deg, rgba(16,185,129,0.32), rgba(15,118,110,0.32))",
  },
  {
    id: "lunara",
    name: "Lunara Rooftop",
    description: "City glow, satellite trails, and wind-swept rooftop signage.",
    themeKey: "rooftop",
    accent: "from-indigo-400 to-fuchsia-600",
    gradient: "linear-gradient(135deg, rgba(129,140,248,0.3), rgba(232,121,249,0.32))",
  },
];

export const DEFAULT_TAGS = [
  "Study",
  "Writing",
  "Planning",
  "Code",
  "Admin",
  "Health",
];

export const VIBE_PRESETS: VibePreset[] = [
  {
    id: "library_zen",
    label: "Library / Zen",
    realmId: "outora",
    hudProfile: "ZEN",
    sensory: "soft",
    description: "Outora stacks, soft glow, minimal HUD.",
  },
  {
    id: "garden_ops",
    label: "Garden / Ops",
    realmId: "astren",
    hudProfile: "OPS",
    sensory: "soft",
    description: "Astren Garden with ops strip and cues.",
  },
  {
    id: "rooftop_analyst",
    label: "Rooftop / Analyst",
    realmId: "lunara",
    hudProfile: "ANALYST",
    sensory: "lush",
    description: "Lunara rooftop lights with a tiny extra stat readout.",
  },
];

type MissionStore = {
  missions: Mission[];
};

const seedMissions = (): Mission[] => {
  const now = new Date();
  const iso = (d: Date) => d.toISOString();
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 60 * 60 * 1000);
  const minutesAgo = (minutes: number) =>
    new Date(now.getTime() - minutes * 60 * 1000);

  const activeStartedAt = minutesAgo(12);
  const activeDuration = 50;
  const activeTargetEnd = new Date(
    activeStartedAt.getTime() + activeDuration * 60 * 1000,
  );

  const pausedStartedAt = hoursAgo(3);
  const pausedDuration = 25;
  const pausedTargetEnd = new Date(
    pausedStartedAt.getTime() + pausedDuration * 60 * 1000,
  );
  const pausedRemainingSeconds = Math.max(
    60,
    Math.round((pausedTargetEnd.getTime() - now.getTime()) / 1000),
  );

  return [
    {
      id: "mission-active-demo",
      userId: "solo-user",
      title: "Containment spec outline",
      mode: "SOLO",
      realmId: "outora",
      vibePresetId: "library_zen",
      hudProfile: "ZEN",
      agentMode: DEFAULT_AGENT_MODE,
      phase: "LAUNCH",
      tags: ["Writing", "Planning"],
      durationMinutes: activeDuration,
      status: "ACTIVE",
      microSteps: [
        {
          id: "ms1",
          index: 1,
          text: "Outline the containment draft",
          status: "PENDING",
          createdAt: iso(activeStartedAt),
        },
        {
          id: "ms2",
          index: 2,
          text: "Draft the mitigation section",
          status: "PENDING",
          createdAt: iso(activeStartedAt),
        },
      ],
      microStepCount: 2,
      offloadCount: 0,
      driftCount: 0,
      startedAt: iso(activeStartedAt),
      targetEndAt: iso(activeTargetEnd),
      createdAt: iso(activeStartedAt),
      updatedAt: iso(activeStartedAt),
    },
    {
      id: "mission-paused-demo",
      userId: "solo-user",
      title: "Review Outora Library PRs",
      mode: "SOLO",
      realmId: "lunara",
      vibePresetId: "rooftop_analyst",
      hudProfile: "ANALYST",
      agentMode: "COPILOT",
      phase: "CRUISE",
      tags: ["Code"],
      durationMinutes: pausedDuration,
      status: "PAUSED",
      startedAt: iso(pausedStartedAt),
      targetEndAt: iso(pausedTargetEnd),
      remainingSeconds: pausedRemainingSeconds,
      microSteps: [
        {
          id: "ms3",
          index: 1,
          text: "Scan diff for infra changes",
          status: "DONE",
          createdAt: iso(pausedStartedAt),
          completedAt: iso(minutesAgo(120)),
        },
        {
          id: "ms4",
          index: 2,
          text: "QA paths: auth + queue",
          status: "PENDING",
          createdAt: iso(pausedStartedAt),
        },
      ],
      microStepCount: 2,
      offloadCount: 1,
      driftCount: 1,
      offloads: [
        {
          id: "off1",
          kind: "IDEA",
          text: "Add cold-start test for agent prompts",
          createdAt: iso(minutesAgo(140)),
        },
      ],
      drifts: [
        {
          id: "drift1",
          type: "RABBIT_HOLE",
          occurredAt: iso(minutesAgo(150)),
          progressPercent: 18,
        },
      ],
      createdAt: iso(pausedStartedAt),
      updatedAt: iso(minutesAgo(30)),
    },
    {
      id: "mission-completed-demo",
      userId: "solo-user",
      title: "Deep dive: Astren heuristics",
      mode: "SOLO",
      realmId: "astren",
      vibePresetId: "garden_ops",
      hudProfile: "OPS",
      agentMode: "HANDS_OFF",
      phase: "LANDING",
      tags: ["Study", "Writing"],
      durationMinutes: 50,
      status: "COMPLETED",
      startedAt: iso(hoursAgo(28)),
      targetEndAt: iso(hoursAgo(27)),
      endedAt: iso(hoursAgo(27)),
      happyPathRating: 4,
      outcomeNotes: "Mapped out risk cases and surfaced two OOD probes.",
      futureNote: "Next: prototype the detection HUD and narrate decisions.",
      microSteps: [
        {
          id: "ms5",
          index: 1,
          text: "Collect heuristics",
          status: "DONE",
          createdAt: iso(hoursAgo(28)),
          completedAt: iso(hoursAgo(27.5)),
        },
      ],
      microStepCount: 1,
      offloadCount: 2,
      driftCount: 0,
      offloads: [
        {
          id: "off2",
          kind: "TODO",
          text: "Record Loom on heuristics before EOD",
          createdAt: iso(hoursAgo(27.8)),
        },
        {
          id: "off3",
          kind: "OTHER",
          text: "Hydrate + short walk",
          createdAt: iso(hoursAgo(27.7)),
        },
      ],
      drifts: [],
      createdAt: iso(hoursAgo(30)),
      updatedAt: iso(hoursAgo(27)),
    },
  ];
};

const randomId = () => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `mission-${Math.random().toString(16).slice(2)}`;
};

const getRealm = (realmId: string) =>
  REALMS.find((realm) => realm.id === realmId) ?? REALMS[0];

const readStore = (): MissionStore => {
  if (typeof window === "undefined") {
    return { missions: seedMissions() };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = seedMissions();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ missions: seeded }));
      return { missions: seeded };
    }
    const parsed = JSON.parse(raw) as MissionStore;
    return parsed.missions ? parsed : { missions: seedMissions() };
  } catch {
    return { missions: seedMissions() };
  }
};

const persist = (store: MissionStore) => {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
};

const toIso = (date: Date) => date.toISOString();

const computeRemainingSeconds = (mission: Mission, now = new Date()) => {
  if (mission.status === "PAUSED" && typeof mission.remainingSeconds === "number") {
    return mission.remainingSeconds;
  }

  if (mission.targetEndAt) {
    return Math.max(
      0,
      Math.round((new Date(mission.targetEndAt).getTime() - now.getTime()) / 1000),
    );
  }

  if (mission.startedAt) {
    const target = new Date(mission.startedAt).getTime() +
      mission.durationMinutes * 60 * 1000;
    return Math.max(0, Math.round((target - now.getTime()) / 1000));
  }

  return mission.durationMinutes * 60;
};

const computeProgressPercent = (mission: Mission, now = new Date()) => {
  const totalSeconds = mission.durationMinutes * 60;
  if (totalSeconds <= 0) return 0;
  const remaining = computeRemainingSeconds(mission, now);
  const elapsed = Math.max(0, totalSeconds - remaining);
  return Math.min(100, Math.max(0, (elapsed / totalSeconds) * 100));
};

const setStatus = (
  mission: Mission,
  status: MissionStatus,
  extra?: Partial<Mission>,
): Mission => ({
  ...mission,
  status,
  updatedAt: toIso(new Date()),
  ...extra,
});

const appendMinimapEvent = (
  mission: Mission,
  event: Omit<MinimapEvent, "id" | "at">,
): Mission => {
  const normalized = ensureArrays(mission);
  const entry: MinimapEvent = {
    id: randomId(),
    at: Date.now(),
    ...event,
  };
  return {
    ...normalized,
    minimapEvents: [...(normalized.minimapEvents ?? []), entry],
    updatedAt: toIso(new Date()),
  };
};

export const formatDuration = (minutes: number) => {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins === 0 ? `${hrs} hr` : `${hrs} hr ${mins} min`;
};

export const formatTimestamp = (timestamp?: string) => {
  if (!timestamp) return "";
  return new Date(timestamp).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
};

const ensureArrays = (mission: Mission): Mission => ({
  ...mission,
  microSteps: mission.microSteps ?? [],
  offloads: mission.offloads ?? [],
  drifts: mission.drifts ?? [],
  notes: mission.notes ?? [],
  minimapEvents: mission.minimapEvents ?? [],
});

export function useMissionManager() {
  const [store, setStore] = useState<MissionStore>({ missions: [] });
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setStore(readStore());
    setHydrated(true);
  }, []);

  const updateStore = (missions: Mission[]) => {
    setStore({ missions });
    persist({ missions });
  };

  const createDraftMission = (input: MissionDraftInput): Mission => {
    const now = new Date();
    const preset = input.vibePresetId
      ? VIBE_PRESETS.find((p) => p.id === input.vibePresetId)
      : VIBE_PRESETS[0];
    const mission: Mission = {
      id: randomId(),
      userId: "solo-user",
      title: input.title.trim(),
      mode: "SOLO",
      realmId: input.realmId,
      tags: Array.from(new Set(input.tags || [])),
      durationMinutes: input.durationMinutes,
      status: "DRAFT",
      vibePresetId: preset?.id,
      hudProfile: input.hudProfile ?? preset?.hudProfile ?? "ZEN",
      agentMode: input.agentMode ?? DEFAULT_AGENT_MODE,
      phase: "LAUNCH",
      microStepCount: 0,
      offloadCount: 0,
      driftCount: 0,
      minimapEvents: [],
      createdAt: toIso(now),
      updatedAt: toIso(now),
    };
    updateStore([...store.missions, mission]);
    return mission;
  };

  const activateMission = (id: string) => {
    const now = new Date();

    let activated: Mission | undefined;
    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      if (mission.status === "ACTIVE") {
        activated = mission;
        return mission;
      }

      const startAt = mission.startedAt ? new Date(mission.startedAt) : now;
      const target = new Date(
        startAt.getTime() + mission.durationMinutes * 60 * 1000,
      );

      activated = setStatus(mission, "ACTIVE", {
        startedAt: toIso(startAt),
        targetEndAt: toIso(target),
      });
      return activated;
    });

    if (activated) updateStore(nextMissions);
    return activated;
  };

  const pauseMission = (id: string) => {
    const now = new Date();
    let paused: Mission | undefined;

    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      const remainingSeconds = computeRemainingSeconds(mission, now);
      const progressPercent = computeProgressPercent(mission, now);
      paused = appendMinimapEvent(setStatus(mission, "PAUSED", {
        remainingSeconds,
      }), { type: "PAUSE", progressPercent });
      return paused;
    });

    if (paused) updateStore(nextMissions);
    return paused;
  };

  const resumeMission = (id: string) => {
    const now = new Date();
    let resumed: Mission | undefined;

    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      const remainingSeconds = computeRemainingSeconds(mission, now);
      const target = new Date(now.getTime() + remainingSeconds * 1000);
      const progressPercent = computeProgressPercent(mission, now);
      resumed = appendMinimapEvent(setStatus(mission, "ACTIVE", {
        remainingSeconds,
        targetEndAt: toIso(target),
      }), { type: "RESUME", progressPercent });
      return resumed;
    });

    if (resumed) updateStore(nextMissions);
    return resumed;
  };

  const completeMission = (id: string, input?: MissionCompletionInput) => {
    const now = new Date();
    let completed: Mission | undefined;

    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      completed = setStatus(mission, "COMPLETED", {
        endedAt: toIso(now),
        targetEndAt: mission.targetEndAt ?? toIso(now),
        remainingSeconds: 0,
        happyPathRating: input?.happyPathRating,
        outcomeNotes: input?.outcomeNotes,
        futureNote: input?.futureNote,
        tags: input?.tags ? Array.from(new Set(input.tags)) : mission.tags,
      });
      return completed;
    });

    if (completed) updateStore(nextMissions);
    return completed;
  };

  const saveMicroSteps = (id: string, steps: { index: number; text: string }[]) => {
    const now = new Date();
    let updated: Mission | undefined;

    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      const normalized = ensureArrays(mission);
      const newSteps: MissionMicroStep[] = steps
        .filter((step) => step.text.trim())
        .slice(0, 3)
        .map((step) => ({
          id: randomId(),
          index: step.index,
          text: step.text.trim(),
          status: "PENDING",
          createdAt: toIso(now),
        }));
      updated = {
        ...normalized,
        microSteps: newSteps,
        microStepCount: newSteps.length,
        updatedAt: toIso(now),
      };
      return updated;
    });

    if (updated) updateStore(nextMissions);
    return updated;
  };

  const toggleMicroStepStatus = (id: string, stepId: string, status: "DONE" | "PENDING") => {
    const now = new Date();
    let updated: Mission | undefined;

    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      const normalized = ensureArrays(mission);
      updated = {
        ...normalized,
        microSteps: normalized.microSteps?.map((step) =>
          step.id === stepId
            ? {
                ...step,
                status,
                completedAt: status === "DONE" ? toIso(now) : undefined,
              }
            : step,
        ),
        updatedAt: toIso(now),
      };
      return updated;
    });

    if (updated) updateStore(nextMissions);
    return updated;
  };

  const addOffload = (id: string, payload: { kind: MissionOffload["kind"]; text: string }) => {
    const now = new Date();
    let updated: Mission | undefined;

    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      const normalized = ensureArrays(mission);
      const progressPercent = computeProgressPercent(mission, now);
      const offload: MissionOffload = {
        id: randomId(),
        kind: payload.kind,
        text: payload.text.trim(),
        createdAt: toIso(now),
      };
      updated = appendMinimapEvent({
        ...normalized,
        offloads: [...(normalized.offloads ?? []), offload],
        offloadCount: (normalized.offloadCount ?? 0) + 1,
      }, { type: "OFFLOAD", progressPercent, meta: { kind: payload.kind, text: payload.text.trim() } });
      return updated;
    });

    if (updated) updateStore(nextMissions);
    return updated;
  };

  const addDrift = (
    id: string,
    payload: { type: DriftType; note?: string; progressPercent?: number },
  ) => {
    const now = new Date();
    let updated: Mission | undefined;

    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      const normalized = ensureArrays(mission);
      const progressPercent = payload.progressPercent ?? computeProgressPercent(mission, now);
      const drift = {
        id: randomId(),
        type: payload.type,
        note: payload.note?.trim() || undefined,
        occurredAt: toIso(now),
        progressPercent,
      };
      updated = appendMinimapEvent({
        ...normalized,
        drifts: [...(normalized.drifts ?? []), drift],
        driftCount: (normalized.driftCount ?? 0) + 1,
      }, { type: "DRIFT", progressPercent, meta: { type: payload.type, note: payload.note } });
      return updated;
    });

    if (updated) updateStore(nextMissions);
    return updated;
  };

  const appendNote = (id: string, text: string) => {
    const now = new Date();
    let updated: Mission | undefined;
    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      const normalized = ensureArrays(mission);
      updated = {
        ...normalized,
        notes: [...(normalized.notes ?? []), text.trim()],
        updatedAt: toIso(now),
      };
      return updated;
    });

    if (updated) updateStore(nextMissions);
    return updated;
  };

  const setAgentMode = (id: string, mode: AgentMode) => {
    let updated: Mission | undefined;
    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      updated = {
        ...mission,
        agentMode: mode,
        updatedAt: toIso(new Date()),
      };
      return updated;
    });
    if (updated) updateStore(nextMissions);
    return updated;
  };

  const extendMissionDuration = (id: string, deltaMinutes: number) => {
    let updated: Mission | undefined;
    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      const newDuration = Math.max(1, mission.durationMinutes + deltaMinutes);
      let newTarget = mission.targetEndAt
        ? new Date(mission.targetEndAt)
        : mission.startedAt
          ? new Date(mission.startedAt)
          : new Date();
      newTarget = new Date(newTarget.getTime() + deltaMinutes * 60 * 1000);

      updated = {
        ...mission,
        durationMinutes: newDuration,
        targetEndAt: toIso(newTarget),
        updatedAt: toIso(new Date()),
      };
      return updated;
    });
    if (updated) updateStore(nextMissions);
    return updated;
  };

  const abortMission = (id: string) => {
    let aborted: Mission | undefined;
    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      aborted = setStatus(mission, "ABORTED", { endedAt: toIso(new Date()) });
      return aborted;
    });

    if (aborted) updateStore(nextMissions);
    return aborted;
  };

  const upsertMissionNotes = (id: string, note: string) => {
    let updated: Mission | undefined;
    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      updated = {
        ...mission,
        outcomeNotes: note,
        updatedAt: toIso(new Date()),
      };
      return updated;
    });
    if (updated) updateStore(nextMissions);
    return updated;
  };

  const recordTags = (id: string, tags: string[]) => {
    let updated: Mission | undefined;
    const nextMissions = store.missions.map((mission) => {
      if (mission.id !== id) return mission;
      updated = {
        ...mission,
        tags: Array.from(new Set(tags)),
        updatedAt: toIso(new Date()),
      };
      return updated;
    });
    if (updated) updateStore(nextMissions);
    return updated;
  };

  const getMissionById = (id: string) =>
    store.missions.find((mission) => mission.id === id);

  const lastActiveMission = useMemo(
    () =>
      [...store.missions]
        .filter((mission) => mission.status === "ACTIVE" || mission.status === "PAUSED")
        .sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        )[0],
    [store.missions],
  );

  return {
    hydrated,
    missions: store.missions,
    realms: REALMS,
    defaultTags: DEFAULT_TAGS,
    createDraftMission,
    activateMission,
    pauseMission,
    resumeMission,
    completeMission,
    abortMission,
    upsertMissionNotes,
    recordTags,
    saveMicroSteps,
    toggleMicroStepStatus,
    addOffload,
    addDrift,
    appendNote,
    getMissionById,
    lastActiveMission,
    getRealm,
    computeRemainingSeconds,
    vibes: VIBE_PRESETS,
    setAgentMode,
    extendMissionDuration,
  };
}

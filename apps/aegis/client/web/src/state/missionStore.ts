import { create } from "zustand";

import type { AgentMode, MissionPhase, PortalState } from "@/types/missions";

export type AgentPrompt = {
  title: string;
  message: string;
  actions: { label: string; onClick: () => void }[];
  phase?: MissionPhase;
};

export type MissionViewMode = "HUD_FOCUS" | "CONSOLE" | "REALM_VIEW";

export type MissionMediaPane = "mission" | "lobby";

export interface MissionUiState {
  viewMode: MissionViewMode;
  activeMediaPane: MissionMediaPane;
  portalState: PortalState;
  lastPortalToggleAt?: number;
  lockOpen: boolean;
  lockTab: "micro" | "offload";
  debriefOpen: boolean;
  driftOpen: boolean;
  focusToast?: string | null;
  milestoneMessage?: string | null;
  agentPrompt: AgentPrompt | null;
  agentModeUi?: AgentMode;
  consoleLastAction: number | null;
  consoleOpenedAt: number | null;
}

export interface MissionState {
  activeMissionId: string | null;
  byMissionId: Record<string, MissionUiState>;
}

export interface MissionActions {
  setActiveMission: (missionId: string | null) => void;
  setViewMode: (missionId: string, mode: MissionViewMode) => void;
  setActiveMediaPane: (missionId: string, pane: MissionMediaPane) => void;
  setPortalState: (missionId: string, state: PortalState) => void;
  setLockOpen: (missionId: string, open: boolean) => void;
  setLockTab: (missionId: string, tab: "micro" | "offload") => void;
  setDebriefOpen: (missionId: string, open: boolean) => void;
  setDriftOpen: (missionId: string, open: boolean) => void;
  setFocusToast: (missionId: string, message: string | null) => void;
  setMilestoneMessage: (missionId: string, message: string | null) => void;
  setAgentPrompt: (missionId: string, prompt: AgentPrompt | null) => void;
  setAgentModeUi: (missionId: string, mode: AgentMode) => void;
  touchConsole: (missionId: string) => void;
  markConsoleOpened: (missionId: string) => void;
  resetConsoleTimers: (missionId: string) => void;
}

export type MissionStore = MissionState & MissionActions;

const createDefaultMissionState = (): MissionUiState => ({
  viewMode: "HUD_FOCUS",
  activeMediaPane: "mission",
  portalState: "UNLOCKED",
  lockOpen: false,
  lockTab: "micro",
  debriefOpen: false,
  driftOpen: false,
  focusToast: null,
  milestoneMessage: null,
  agentPrompt: null,
  agentModeUi: "COPILOT",
  consoleLastAction: null,
  consoleOpenedAt: null,
});

const ensureMissionState = (state: MissionState, missionId: string): MissionState => {
  if (state.byMissionId[missionId]) {
    return state;
  }

  return {
    ...state,
    byMissionId: {
      ...state.byMissionId,
      [missionId]: createDefaultMissionState(),
    },
  };
};

export const selectMissionState = (
  state: MissionStore,
  missionId: string
): MissionUiState => state.byMissionId[missionId] ?? createDefaultMissionState();

export const useMissionStore = create<MissionStore>((set) => ({
  activeMissionId: null,
  byMissionId: {},
  setActiveMission: (missionId) => set({ activeMissionId: missionId }),
  setViewMode: (missionId, mode) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            viewMode: mode,
          },
        },
      };
    }),
  setActiveMediaPane: (missionId, pane) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            activeMediaPane: pane,
          },
        },
      };
    }),
  setPortalState: (missionId, portalState) =>
    set((state) => {
      const now = Date.now();
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            portalState,
            lastPortalToggleAt: now,
          },
        },
      };
    }),
  setLockOpen: (missionId, open) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            lockOpen: open,
          },
        },
      };
    }),
  setLockTab: (missionId, tab) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            lockTab: tab,
          },
        },
      };
    }),
  setDebriefOpen: (missionId, open) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            debriefOpen: open,
          },
        },
      };
    }),
  setDriftOpen: (missionId, open) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            driftOpen: open,
          },
        },
      };
    }),
  setFocusToast: (missionId, message) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            focusToast: message,
          },
        },
      };
    }),
  setMilestoneMessage: (missionId, message) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            milestoneMessage: message,
          },
        },
      };
    }),
  setAgentPrompt: (missionId, prompt) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            agentPrompt: prompt,
          },
        },
      };
    }),
  setAgentModeUi: (missionId, mode) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            agentModeUi: mode,
          },
        },
      };
    }),
  touchConsole: (missionId) =>
    set((state) => {
      const now = Date.now();
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            consoleLastAction: now,
          },
        },
      };
    }),
  markConsoleOpened: (missionId) =>
    set((state) => {
      const now = Date.now();
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            consoleOpenedAt: now,
          },
        },
      };
    }),
  resetConsoleTimers: (missionId) =>
    set((state) => {
      const next = ensureMissionState(state, missionId);
      return {
        ...next,
        byMissionId: {
          ...next.byMissionId,
          [missionId]: {
            ...next.byMissionId[missionId],
            consoleLastAction: null,
            consoleOpenedAt: null,
          },
        },
      };
    }),
}));

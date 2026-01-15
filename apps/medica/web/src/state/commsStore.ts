import { create } from "zustand";

export type ShieldWho = "all" | "inner" | "syndicates";

export interface ShieldSettings {
  who: ShieldWho;
  events: boolean;
  mentions: boolean;
  emergency: boolean;
}

export type CommsTab = "chat" | "call" | "board";

export interface CommsState {
  selectedCircleId: string | null;
  selectedPodId: string | null;
  shieldSettings: ShieldSettings;
  activeTabByPodId: Record<string, CommsTab>;
  mediaExpandedByPodId: Record<string, boolean>;
}

export interface CommsActions {
  setSelectedCircle: (id: string | null) => void;
  setSelectedPod: (id: string | null) => void;
  setShieldSettings: (settings: Partial<ShieldSettings>) => void;
  setActiveTab: (podId: string, tab: CommsTab) => void;
  toggleMediaExpanded: (podId: string) => void;
  setMediaExpanded: (podId: string, expanded: boolean) => void;
}

export type CommsStore = CommsState & CommsActions;

const defaultShieldSettings: ShieldSettings = {
  who: "all",
  events: true,
  mentions: true,
  emergency: true,
};

export const useCommsStore = create<CommsStore>((set) => ({
  selectedCircleId: null,
  selectedPodId: null,
  shieldSettings: defaultShieldSettings,
  activeTabByPodId: {},
  mediaExpandedByPodId: {},
  setSelectedCircle: (id) => set({ selectedCircleId: id }),
  setSelectedPod: (id) => set({ selectedPodId: id }),
  setShieldSettings: (settings) =>
    set((state) => ({
      shieldSettings: {
        ...state.shieldSettings,
        ...settings,
      },
    })),
  setActiveTab: (podId, tab) =>
    set((state) => ({
      activeTabByPodId: {
        ...state.activeTabByPodId,
        [podId]: tab,
      },
    })),
  toggleMediaExpanded: (podId) =>
    set((state) => ({
      mediaExpandedByPodId: {
        ...state.mediaExpandedByPodId,
        [podId]: !state.mediaExpandedByPodId[podId],
      },
    })),
  setMediaExpanded: (podId, expanded) =>
    set((state) => ({
      mediaExpandedByPodId: {
        ...state.mediaExpandedByPodId,
        [podId]: expanded,
      },
    })),
}));


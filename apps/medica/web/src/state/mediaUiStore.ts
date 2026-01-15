import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { MediaRoomKind } from "@/types/media";

export interface MediaContextRef {
  kind: MediaRoomKind;
  podId?: string;
  missionId?: string;
  lobbyId?: string;
  joinedAt: number;
}

export interface MediaDevices {
  audioInputId?: string;
  audioOutputId?: string;
  videoInputId?: string;
}

export interface MediaUiState {
  defaultMicOn: boolean;
  defaultCameraOn: boolean;
  defaultScreenShareOn: boolean;
  autoJoinPreferred: boolean;
  rememberDefaults: boolean;
  lastMediaContext?: MediaContextRef;
  lastDevices?: MediaDevices;
}

export interface MediaUiActions {
  setDefaultMicOn: (value: boolean) => void;
  setDefaultCameraOn: (value: boolean) => void;
  setDefaultScreenShareOn: (value: boolean) => void;
  setAutoJoinPreferred: (value: boolean) => void;
  setRememberDefaults: (value: boolean) => void;
  setLastMediaContext: (context: MediaContextRef) => void;
  setLastDevices: (devices: MediaDevices) => void;
}

export type MediaUiStore = MediaUiState & MediaUiActions;

const createInMemoryStorage = () => {
  const storage = new Map<string, string>();
  return {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeItem: (key: string) => {
      storage.delete(key);
    },
  };
};

const storage = createJSONStorage(() => {
  const hasBrowserStorage =
    typeof window !== "undefined" &&
    typeof localStorage !== "undefined" &&
    typeof localStorage.setItem === "function";
  return hasBrowserStorage ? localStorage : createInMemoryStorage();
});

export const useMediaUiStore = create<MediaUiStore>()(
  persist(
    (set) => ({
      defaultMicOn: true,
      defaultCameraOn: false,
      defaultScreenShareOn: false,
      autoJoinPreferred: false,
      rememberDefaults: false,
      lastMediaContext: undefined,
      lastDevices: undefined,
      setDefaultMicOn: (value) => set({ defaultMicOn: value }),
      setDefaultCameraOn: (value) => set({ defaultCameraOn: value }),
      setDefaultScreenShareOn: (value) => set({ defaultScreenShareOn: value }),
      setAutoJoinPreferred: (value) => set({ autoJoinPreferred: value }),
      setRememberDefaults: (value) => set({ rememberDefaults: value }),
      setLastMediaContext: (context) => set({ lastMediaContext: context }),
      setLastDevices: (devices) => set({ lastDevices: devices }),
    }),
    {
      name: "media-ui-store",
      storage,
      partialize: (state) => ({
        defaultMicOn: state.defaultMicOn,
        defaultCameraOn: state.defaultCameraOn,
        defaultScreenShareOn: state.defaultScreenShareOn,
        autoJoinPreferred: state.autoJoinPreferred,
        rememberDefaults: state.rememberDefaults,
        lastMediaContext: state.lastMediaContext,
        lastDevices: state.lastDevices,
      }),
    }
  )
);

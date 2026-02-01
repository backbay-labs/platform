import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type AtlasMode = 'canvas' | 'execute' | 'watchlist' | 'settings';

interface ModeState {
  currentMode: AtlasMode;
  // Per-mode state preservation
  canvasState: Record<string, unknown>;
  executeState: Record<string, unknown>;
  watchlistState: Record<string, unknown>;
  settingsState: Record<string, unknown>;
}

interface ModeActions {
  setMode: (mode: AtlasMode) => void;
  updateModeState: (mode: AtlasMode, state: Record<string, unknown>) => void;
  getModeState: (mode: AtlasMode) => Record<string, unknown>;
}

export const useAtlasModeStore = create<ModeState & ModeActions>()(
  persist(
    (set, get) => ({
      currentMode: 'canvas',
      canvasState: {},
      executeState: {},
      watchlistState: {},
      settingsState: {},

      setMode: (mode) => set({ currentMode: mode }),

      updateModeState: (mode, state) => {
        const key = `${mode}State` as keyof ModeState;
        const currentState = get()[key] as Record<string, unknown>;
        set({ [key]: { ...currentState, ...state } });
      },

      getModeState: (mode) => {
        const key = `${mode}State` as keyof ModeState;
        return get()[key] as Record<string, unknown>;
      },
    }),
    {
      name: 'atlas-mode-storage',
    }
  )
);

// Selectors
export const useCurrentMode = () => useAtlasModeStore((s) => s.currentMode);
export const useSetMode = () => useAtlasModeStore((s) => s.setMode);

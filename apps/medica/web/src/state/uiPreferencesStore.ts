import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type ThemeVariant = "default" | "neon" | "low_contrast";

/** UI Theme Skin (Nebula vs Solarpunk) */
export type ThemeSkin = "nebula" | "solarpunk";

/** Theme selection mode */
export type ThemeMode = "automatic" | "manual";

export interface MediaPreferences {
  showAdvancedControls: boolean;
}

export interface UiPreferencesState {
  themeVariant: ThemeVariant;
  /** Theme mode: automatic (season-based) or manual (user choice) */
  themeMode: ThemeMode;
  /** Selected theme skin (used when themeMode is "manual") */
  themeSkin: ThemeSkin;
  reducedMotion: boolean;
  showHints: boolean;
  media: MediaPreferences;
  focusMode: boolean;
  doNotDisturb: boolean;
}

export interface UiPreferencesActions {
  setThemeVariant: (theme: ThemeVariant) => void;
  setThemeMode: (mode: ThemeMode) => void;
  setThemeSkin: (skin: ThemeSkin) => void;
  setReducedMotion: (value: boolean) => void;
  setShowHints: (value: boolean) => void;
  setMediaPreferences: (preferences: Partial<MediaPreferences>) => void;
  setFocusMode: (value: boolean) => void;
  setDoNotDisturb: (value: boolean) => void;
}

export type UiPreferencesStore = UiPreferencesState & UiPreferencesActions;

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

export const useUiPreferencesStore = create<UiPreferencesStore>()(
  persist(
    (set) => ({
      themeVariant: "default",
      themeMode: "automatic",
      themeSkin: "nebula",
      reducedMotion: false,
      showHints: true,
      media: {
        showAdvancedControls: false,
      },
      focusMode: false,
      doNotDisturb: false,
      setThemeVariant: (theme) => set({ themeVariant: theme }),
      setThemeMode: (mode) => set({ themeMode: mode }),
      setThemeSkin: (skin) => set({ themeSkin: skin }),
      setReducedMotion: (value) => set({ reducedMotion: value }),
      setShowHints: (value) => set({ showHints: value }),
      setMediaPreferences: (preferences) =>
        set((state) => ({
          media: {
            ...state.media,
            ...preferences,
          },
        })),
      setFocusMode: (value) => set({ focusMode: value }),
      setDoNotDisturb: (value) => set({ doNotDisturb: value }),
    }),
    {
      name: "ui-preferences-store",
      storage,
      partialize: (state) => ({
        themeVariant: state.themeVariant,
        themeMode: state.themeMode,
        themeSkin: state.themeSkin,
        reducedMotion: state.reducedMotion,
        showHints: state.showHints,
        media: state.media,
        focusMode: state.focusMode,
        doNotDisturb: state.doNotDisturb,
      }),
    }
  )
);

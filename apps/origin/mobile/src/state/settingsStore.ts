import { create } from "zustand";
import { getItem, setItem } from "../lib/storage";

const SETTINGS_KEY = "cyntra_settings";

const DEFAULT_API_URL = "http://localhost:8420";

export interface NotificationSettings {
  enabled: boolean;
  runCompleted: boolean;
  runFailed: boolean;
  workcellStarted: boolean;
  soundEnabled: boolean;
}

export interface Settings {
  apiEndpoint: string;
  wsEnabled: boolean;
  autoRefreshInterval: number; // seconds, 0 = disabled
  theme: "dark" | "system";
  hapticFeedback: boolean;
  notifications: NotificationSettings;
}

interface SettingsStore {
  // State
  settings: Settings;
  isLoaded: boolean;

  // Actions
  loadSettings: () => Promise<void>;
  updateSettings: (updates: Partial<Settings>) => Promise<void>;
  resetSettings: () => Promise<void>;
  testConnection: (endpoint: string) => Promise<{ success: boolean; error?: string; latencyMs?: number }>;
}

const defaultSettings: Settings = {
  apiEndpoint: DEFAULT_API_URL,
  wsEnabled: true,
  autoRefreshInterval: 10,
  theme: "dark",
  hapticFeedback: true,
  notifications: {
    enabled: true,
    runCompleted: true,
    runFailed: true,
    workcellStarted: false,
    soundEnabled: true,
  },
};

export const useSettingsStore = create<SettingsStore>((set, get) => ({
  settings: defaultSettings,
  isLoaded: false,

  loadSettings: async () => {
    try {
      const stored = await getItem<Settings>(SETTINGS_KEY);
      if (stored) {
        set({ settings: { ...defaultSettings, ...stored }, isLoaded: true });
      } else {
        set({ isLoaded: true });
      }
    } catch {
      set({ isLoaded: true });
    }
  },

  updateSettings: async (updates) => {
    const newSettings = { ...get().settings, ...updates };
    set({ settings: newSettings });
    await setItem(SETTINGS_KEY, newSettings);
  },

  resetSettings: async () => {
    set({ settings: defaultSettings });
    await setItem(SETTINGS_KEY, defaultSettings);
  },

  testConnection: async (endpoint) => {
    const startTime = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    try {
      const response = await fetch(`${endpoint}/api/kernel/status`, {
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
      });

      clearTimeout(timeout);
      const latencyMs = Date.now() - startTime;

      if (response.ok) {
        return { success: true, latencyMs };
      } else {
        return { success: false, error: `HTTP ${response.status}`, latencyMs };
      }
    } catch (err) {
      clearTimeout(timeout);
      if (err instanceof Error && err.name === "AbortError") {
        return { success: false, error: "Connection timeout (5s)" };
      }
      return { success: false, error: err instanceof Error ? err.message : "Connection failed" };
    }
  },
}));

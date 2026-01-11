import { create } from "zustand";
import {
  AUTH_TOKEN_KEY,
  getSecureItem,
  removeSecureItem,
  setSecureItem,
} from "../lib/storage";

interface AuthState {
  token: string | null;
  isHydrated: boolean;
  hydrateFromStorage: () => Promise<void>;
  setToken: (token: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: null,
  isHydrated: false,

  async hydrateFromStorage() {
    try {
      const token = await getSecureItem(AUTH_TOKEN_KEY);
      set({ token: token ?? null, isHydrated: true });
    } catch (error) {
      console.warn("Failed to hydrate auth token:", error);
      set({ token: null, isHydrated: true });
    }
  },

  async setToken(token) {
    set({ token });
    await setSecureItem(AUTH_TOKEN_KEY, token);
  },

  async logout() {
    await removeSecureItem(AUTH_TOKEN_KEY);
    set({ token: null });
  },
}));

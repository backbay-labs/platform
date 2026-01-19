import { create } from "zustand";

interface UIState {
  hasAskedForNotifications: boolean;
  toastMessage: string | null;
  setHasAskedForNotifications: (asked: boolean) => void;
  setToast: (message: string | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  hasAskedForNotifications: false,
  toastMessage: null,
  setHasAskedForNotifications(asked) {
    set({ hasAskedForNotifications: asked });
  },
  setToast(message) {
    set({ toastMessage: message });
  }
}));

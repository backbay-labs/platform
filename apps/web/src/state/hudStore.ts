import { create } from "zustand";

import type { DockCapsuleState, ShelfMode, ShelfState } from "@/components/dock/types";

export type ToastKind = "info" | "mission" | "error";

export interface HudToast {
  id: string;
  message: string;
  kind?: ToastKind;
  expiresAt?: number;
}

export interface HudState {
  sidebarOpen: boolean;
  activeRealmId: string | null;
  activeSection: number;
  dockShelf: ShelfState;
  dockCapsules: DockCapsuleState[];
  hudHoverActive: boolean;
  toast: HudToast | null;
}

export interface HudActions {
  setSidebarOpen: (open: boolean) => void;
  setActiveRealm: (realmId: string | null) => void;
  setActiveSection: (index: number) => void;
  openShelf: (mode: ShelfMode) => void;
  closeShelf: () => void;
  setDockCapsules: (capsules: DockCapsuleState[]) => void;
  openCapsule: (capsule: DockCapsuleState) => void;
  closeCapsule: (id: string) => void;
  minimizeCapsule: (id: string) => void;
  setCapsuleViewMode: (id: string, mode: DockCapsuleState["viewMode"]) => void;
  openCapsuleFullView: (id: string) => void;
  setHudHoverActive: (value: boolean) => void;
  showToast: (toast: HudToast) => void;
  clearToast: () => void;
  restoreCapsule: (id: string) => void;
}

export type HudStore = HudState & HudActions;

export const useHudStore = create<HudStore>((set) => ({
  sidebarOpen: false,
  activeRealmId: "outora",
  activeSection: 0,
  dockShelf: {
    isOpen: false,
    mode: null,
  },
  dockCapsules: [],
  hudHoverActive: false,
  toast: null,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setActiveRealm: (realmId) => set({ activeRealmId: realmId }),
  setActiveSection: (index) => set({ activeSection: index }),
  openShelf: (mode) =>
    set({
      dockShelf: {
        isOpen: true,
        mode,
      },
    }),
  closeShelf: () =>
    set({
      dockShelf: {
        isOpen: false,
        mode: null,
      },
    }),
  setDockCapsules: (capsules) => set({ dockCapsules: capsules }),
  openCapsule: (capsule) =>
    set((state) => ({
      dockCapsules: [...state.dockCapsules.filter((c) => c.id !== capsule.id), capsule],
    })),
  closeCapsule: (id) =>
    set((state) => ({
      dockCapsules: state.dockCapsules.filter((capsule) => capsule.id !== id),
    })),
  minimizeCapsule: (id) =>
    set((state) => ({
      dockCapsules: state.dockCapsules.map((capsule) =>
        capsule.id === id ? { ...capsule, isMinimized: true } : capsule,
      ),
    })),
  setCapsuleViewMode: (id, mode) =>
    set((state) => ({
      dockCapsules: state.dockCapsules.map((capsule) =>
        capsule.id === id ? { ...capsule, viewMode: mode } : capsule,
      ),
    })),
  openCapsuleFullView: (id) =>
    set((state) => ({
      dockCapsules: state.dockCapsules.map((capsule) =>
        capsule.id === id ? { ...capsule, viewMode: "fullView", isMinimized: false } : capsule,
      ),
    })),
  setHudHoverActive: (value) => set({ hudHoverActive: value }),
  showToast: (toast) => set({ toast }),
  clearToast: () => set({ toast: null }),
  restoreCapsule: (id) =>
    set((state) => ({
      dockCapsules: state.dockCapsules.map((capsule) =>
        capsule.id === id ? { ...capsule, isMinimized: false, viewMode: "expanded" } : capsule,
      ),
    })),
}));

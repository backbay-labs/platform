import { create } from 'zustand';
import { useWindowStore, type WindowId } from './windowStore';

// Stored window positions for restoring after show desktop
interface StoredWindowState {
  id: WindowId;
  wasMinimized: boolean;
}

interface DesktopState {
  // Overview mode (exposé-style window grid)
  isOverviewMode: boolean;

  // Show desktop mode (all windows minimized)
  isShowingDesktop: boolean;

  // Windows that were visible before show desktop (for restore)
  storedWindowStates: StoredWindowState[];

  // Actions
  enterOverview: () => void;
  exitOverview: (focusWindowId?: WindowId) => void;
  toggleOverview: () => void;

  showDesktop: () => void;
  restoreFromDesktop: () => void;
  toggleShowDesktop: () => void;
}

export const useDesktopStore = create<DesktopState>((set, get) => ({
  isOverviewMode: false,
  isShowingDesktop: false,
  storedWindowStates: [],

  enterOverview: () => {
    const { isShowingDesktop } = get();
    // Can't enter overview if showing desktop
    if (isShowingDesktop) return;

    set({ isOverviewMode: true });
  },

  exitOverview: (focusWindowId?: WindowId) => {
    set({ isOverviewMode: false });

    // Focus the clicked window if provided
    if (focusWindowId) {
      const { focusWindow } = useWindowStore.getState();
      focusWindow(focusWindowId);
    }
  },

  toggleOverview: () => {
    const { isOverviewMode, isShowingDesktop, enterOverview, exitOverview } = get();

    // If showing desktop, restore first then enter overview
    if (isShowingDesktop) {
      get().restoreFromDesktop();
      enterOverview();
      return;
    }

    if (isOverviewMode) {
      exitOverview();
    } else {
      enterOverview();
    }
  },

  showDesktop: () => {
    const { isOverviewMode } = get();

    // Exit overview first if active
    if (isOverviewMode) {
      set({ isOverviewMode: false });
    }

    const { windows, minimizeWindow } = useWindowStore.getState();

    // Store current window states
    const storedStates: StoredWindowState[] = [];
    windows.forEach((w) => {
      storedStates.push({
        id: w.id,
        wasMinimized: w.isMinimized,
      });
    });

    set({
      isShowingDesktop: true,
      storedWindowStates: storedStates,
    });

    // Minimize all non-minimized windows with staggered timing
    let delay = 0;
    windows.forEach((w) => {
      if (!w.isMinimized) {
        setTimeout(() => {
          minimizeWindow(w.id);
        }, delay);
        delay += 30; // Stagger by 30ms
      }
    });
  },

  restoreFromDesktop: () => {
    const { storedWindowStates } = get();
    const { restoreWindow } = useWindowStore.getState();

    // Restore windows that weren't minimized before
    let delay = 0;
    storedWindowStates.forEach((stored) => {
      if (!stored.wasMinimized) {
        setTimeout(() => {
          restoreWindow(stored.id);
        }, delay);
        delay += 30;
      }
    });

    set({
      isShowingDesktop: false,
      storedWindowStates: [],
    });
  },

  toggleShowDesktop: () => {
    const { isShowingDesktop, showDesktop, restoreFromDesktop } = get();

    if (isShowingDesktop) {
      restoreFromDesktop();
    } else {
      showDesktop();
    }
  },
}));

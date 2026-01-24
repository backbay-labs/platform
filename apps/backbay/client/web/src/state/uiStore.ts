import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AppIconName } from '@/types/iconography';

export type ShellTargetType = 'desktop' | 'icon' | 'window' | 'taskbar' | 'purse';

// Sidebar app config for quick access in StartMenu
export interface SidebarAppConfig {
  id: string;
  processId: string;
  icon: AppIconName;
  label: string;
}

export type ContextMenuState =
  | { open: false }
  | { open: true; x: number; y: number; target: ShellTargetType; id?: string };

export interface SelectionRect {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
}

export interface SentinelCardBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WhisperBriefingState {
  x: number;
  y: number;
}

export interface PointerState {
  x: number;
  y: number;
  /** Normalized -0.5 to 0.5 */
  nx: number;
  /** Normalized -0.5 to 0.5 */
  ny: number;
}

interface UiState {
  // Context menu
  contextMenu: ContextMenuState;
  openContextMenu: (state: Omit<Extract<ContextMenuState, { open: true }>, 'open'>) => void;
  closeContextMenu: () => void;

  // Pointer tracking for reactive wallpaper
  pointer: PointerState;
  setPointer: (p: PointerState) => void;

  // Marquee selection
  selectionRect: SelectionRect | null;
  startSelection: (x: number, y: number) => void;
  updateSelection: (x: number, y: number) => void;
  endSelection: () => void;

  // Selected desktop icons (supports multi-select via marquee)
  selectedIconIds: Set<string>;
  selectIcon: (id: string, additive?: boolean) => void;
  selectIcons: (ids: string[]) => void;
  clearSelection: () => void;
  toggleIconSelection: (id: string) => void;

  // Customizable sidebar apps (persisted)
  sidebarApps: SidebarAppConfig[];
  setSidebarApps: (apps: SidebarAppConfig[]) => void;
  addSidebarApp: (app: SidebarAppConfig) => void;
  removeSidebarApp: (id: string) => void;
  reorderSidebarApps: (fromIndex: number, toIndex: number) => void;

  // Sentinel Card (contextual interaction surface)
  sentinelCard: SentinelCardBounds | null;
  showSentinelCard: (bounds: SentinelCardBounds) => void;
  hideSentinelCard: () => void;

  // Whisper Briefing (living intelligence document on wallpaper)
  whisperBriefing: WhisperBriefingState | null;
  showWhisperBriefing: (position: WhisperBriefingState) => void;
  hideWhisperBriefing: () => void;
}

// Default sidebar apps (core apps for quick access)
const defaultSidebarApps: SidebarAppConfig[] = [
  { id: 'exchange', processId: 'exchange', icon: 'exchange', label: 'Exchange' },
  { id: 'portfolio', processId: 'portfolio', icon: 'portfolio', label: 'Portfolio' },
  { id: 'atlas', processId: 'atlas', icon: 'atlas', label: 'Atlas' },
  { id: 'ops', processId: 'ops', icon: 'ops', label: 'Ops' },
];

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      // Context menu
      contextMenu: { open: false },
      openContextMenu: (state) => set({ contextMenu: { open: true, ...state } }),
      closeContextMenu: () => set({ contextMenu: { open: false } }),

      // Pointer
      pointer: { x: 0, y: 0, nx: 0, ny: 0 },
      setPointer: (p) => set({ pointer: p }),

      // Selection rect
      selectionRect: null,
      startSelection: (x, y) =>
        set({
          selectionRect: { startX: x, startY: y, endX: x, endY: y },
          selectedIconIds: new Set(),
        }),
      updateSelection: (x, y) => {
        const rect = get().selectionRect;
        if (rect) {
          set({ selectionRect: { ...rect, endX: x, endY: y } });
        }
      },
      endSelection: () => set({ selectionRect: null }),

      // Icon selection
      selectedIconIds: new Set(),
      selectIcon: (id, additive = false) =>
        set((state) => {
          if (additive) {
            const newSet = new Set(state.selectedIconIds);
            newSet.add(id);
            return { selectedIconIds: newSet };
          }
          return { selectedIconIds: new Set([id]) };
        }),
      selectIcons: (ids) => set({ selectedIconIds: new Set(ids) }),
      clearSelection: () => set({ selectedIconIds: new Set() }),
      toggleIconSelection: (id) =>
        set((state) => {
          const newSet = new Set(state.selectedIconIds);
          if (newSet.has(id)) {
            newSet.delete(id);
          } else {
            newSet.add(id);
          }
          return { selectedIconIds: newSet };
        }),

      // Sidebar apps (persisted)
      sidebarApps: defaultSidebarApps,
      setSidebarApps: (apps) => set({ sidebarApps: apps }),
      addSidebarApp: (app) =>
        set((state) => {
          // Don't add duplicates
          if (state.sidebarApps.some((a) => a.id === app.id)) {
            return state;
          }
          // Max 6 sidebar apps
          if (state.sidebarApps.length >= 6) {
            return state;
          }
          return { sidebarApps: [...state.sidebarApps, app] };
        }),
      removeSidebarApp: (id) =>
        set((state) => ({
          sidebarApps: state.sidebarApps.filter((a) => a.id !== id),
        })),
      reorderSidebarApps: (fromIndex, toIndex) =>
        set((state) => {
          const apps = [...state.sidebarApps];
          const [removed] = apps.splice(fromIndex, 1);
          apps.splice(toIndex, 0, removed);
          return { sidebarApps: apps };
        }),

      // Sentinel Card
      sentinelCard: null,
      showSentinelCard: (bounds) => set({ sentinelCard: bounds }),
      hideSentinelCard: () => set({ sentinelCard: null }),

      // Whisper Briefing
      whisperBriefing: null,
      showWhisperBriefing: (position) => set({ whisperBriefing: position }),
      hideWhisperBriefing: () => set({ whisperBriefing: null }),
    }),
    {
      name: 'backbay-ui-settings',
      partialize: (state) => ({
        sidebarApps: state.sidebarApps,
      }),
    }
  )
);

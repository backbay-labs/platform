/**
 * Atlas Layout Store
 *
 * Persists panel layouts to localStorage.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface PanelLayout {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  props?: Record<string, unknown>;
}

interface SavedLayout {
  id: string;
  name: string;
  panels: PanelLayout[];
  createdAt: number;
  updatedAt: number;
}

interface LayoutState {
  currentPanels: PanelLayout[];
  savedLayouts: SavedLayout[];
  activeLayoutId: string | null;

  // Actions
  setPanels: (panels: PanelLayout[]) => void;
  updatePanel: (id: string, updates: Partial<PanelLayout>) => void;
  addPanel: (panel: PanelLayout) => void;
  removePanel: (id: string) => void;

  saveLayout: (name: string) => string;
  loadLayout: (id: string) => void;
  deleteLayout: (id: string) => void;
  renameLayout: (id: string, name: string) => void;

  resetToDefault: () => void;
}

const DEFAULT_PANELS: PanelLayout[] = [
  { id: 'quote-1', type: 'quote', x: 0, y: 0, width: 300, height: 200 },
  { id: 'chart-1', type: 'chart', x: 300, y: 0, width: 500, height: 400 },
  { id: 'watch-1', type: 'watch', x: 0, y: 200, width: 300, height: 300 },
];

export const useAtlasLayoutStore = create<LayoutState>()(
  persist(
    (set, get) => ({
      currentPanels: DEFAULT_PANELS,
      savedLayouts: [],
      activeLayoutId: null,

      setPanels(panels) {
        set({ currentPanels: panels });
      },

      updatePanel(id, updates) {
        set(state => ({
          currentPanels: state.currentPanels.map(p =>
            p.id === id ? { ...p, ...updates } : p
          ),
        }));
      },

      addPanel(panel) {
        set(state => ({
          currentPanels: [...state.currentPanels, panel],
        }));
      },

      removePanel(id) {
        set(state => ({
          currentPanels: state.currentPanels.filter(p => p.id !== id),
        }));
      },

      saveLayout(name) {
        const id = `layout-${Date.now()}`;
        const now = Date.now();
        const layout: SavedLayout = {
          id,
          name,
          panels: get().currentPanels,
          createdAt: now,
          updatedAt: now,
        };
        set(state => ({
          savedLayouts: [...state.savedLayouts, layout],
          activeLayoutId: id,
        }));
        return id;
      },

      loadLayout(id) {
        const layout = get().savedLayouts.find(l => l.id === id);
        if (layout) {
          set({
            currentPanels: layout.panels,
            activeLayoutId: id,
          });
        }
      },

      deleteLayout(id) {
        set(state => ({
          savedLayouts: state.savedLayouts.filter(l => l.id !== id),
          activeLayoutId: state.activeLayoutId === id ? null : state.activeLayoutId,
        }));
      },

      renameLayout(id, name) {
        set(state => ({
          savedLayouts: state.savedLayouts.map(l =>
            l.id === id ? { ...l, name, updatedAt: Date.now() } : l
          ),
        }));
      },

      resetToDefault() {
        set({
          currentPanels: DEFAULT_PANELS,
          activeLayoutId: null,
        });
      },
    }),
    {
      name: 'atlas-layout',
    }
  )
);

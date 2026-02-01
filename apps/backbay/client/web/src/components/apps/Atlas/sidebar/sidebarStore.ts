import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type SidebarState = 'expanded' | 'collapsed' | 'hidden';

interface SidebarStore {
  state: SidebarState;
  expandedSections: string[];
  searchQuery: string;

  setState: (state: SidebarState) => void;
  toggle: () => void;
  toggleSection: (sectionId: string) => void;
  setSearchQuery: (query: string) => void;
}

export const useSidebarStore = create<SidebarStore>()(
  persist(
    (set, get) => ({
      state: 'expanded',
      expandedSections: ['ai', 'market'],
      searchQuery: '',

      setState: (state) => set({ state }),

      toggle: () => {
        const current = get().state;
        const next: SidebarState =
          current === 'expanded'
            ? 'collapsed'
            : current === 'collapsed'
              ? 'hidden'
              : 'expanded';
        set({ state: next });
      },

      toggleSection: (sectionId) => {
        const expanded = get().expandedSections;
        if (expanded.includes(sectionId)) {
          set({ expandedSections: expanded.filter((id) => id !== sectionId) });
        } else {
          set({ expandedSections: [...expanded, sectionId] });
        }
      },

      setSearchQuery: (query) => set({ searchQuery: query }),
    }),
    {
      name: 'atlas-sidebar-storage',
    }
  )
);

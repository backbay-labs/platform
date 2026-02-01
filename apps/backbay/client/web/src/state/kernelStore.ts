/**
 * Kernel Store
 *
 * Zustand store for managing Atlas kernel state with localStorage persistence.
 * Provides current kernel selection and pack access utilities.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  KERNEL_DEFINITIONS,
  DEFAULT_KERNEL,
  type Kernel,
  type Pack,
} from '@/types/intelligence';

interface KernelState {
  currentKernelId: string;

  // Computed getters
  getCurrentKernel: () => Kernel;
  getAvailablePacks: () => Pack[];
  getPackByGlyph: (glyph: string) => Pack | undefined;
  getPackById: (id: string) => Pack | undefined;

  // Actions
  setKernel: (kernelId: string) => void;
  resetKernel: () => void;
}

export const useKernelStore = create<KernelState>()(
  persist(
    (set, get) => ({
      currentKernelId: DEFAULT_KERNEL,

      getCurrentKernel() {
        const kernelId = get().currentKernelId;
        return (
          KERNEL_DEFINITIONS[kernelId] ?? KERNEL_DEFINITIONS[DEFAULT_KERNEL]
        );
      },

      getAvailablePacks() {
        return get().getCurrentKernel().packs;
      },

      getPackByGlyph(glyph: string) {
        return get()
          .getAvailablePacks()
          .find((p) => p.glyph === glyph);
      },

      getPackById(id: string) {
        return get()
          .getAvailablePacks()
          .find((p) => p.id === id);
      },

      setKernel(kernelId: string) {
        if (KERNEL_DEFINITIONS[kernelId]) {
          set({ currentKernelId: kernelId });
        }
      },

      resetKernel() {
        set({ currentKernelId: DEFAULT_KERNEL });
      },
    }),
    {
      name: 'atlas-kernel',
    }
  )
);

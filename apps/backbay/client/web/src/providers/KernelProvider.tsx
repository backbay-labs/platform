'use client';

/**
 * KernelProvider
 *
 * React context provider for Atlas kernel state.
 * Wraps Zustand store with convenient hooks for component access.
 */

import { createContext, useContext, type ReactNode } from 'react';
import { useKernelStore } from '@/state/kernelStore';
import type { Kernel, Pack } from '@/types/intelligence';

interface KernelContextValue {
  kernel: Kernel;
  packs: Pack[];
  kernelId: string;
  setKernel: (id: string) => void;
  getPackByGlyph: (glyph: string) => Pack | undefined;
  getPackById: (id: string) => Pack | undefined;
}

const KernelContext = createContext<KernelContextValue | null>(null);

export function KernelProvider({ children }: { children: ReactNode }) {
  const currentKernelId = useKernelStore((s) => s.currentKernelId);
  const getCurrentKernel = useKernelStore((s) => s.getCurrentKernel);
  const getAvailablePacks = useKernelStore((s) => s.getAvailablePacks);
  const getPackByGlyph = useKernelStore((s) => s.getPackByGlyph);
  const getPackById = useKernelStore((s) => s.getPackById);
  const setKernel = useKernelStore((s) => s.setKernel);

  const value: KernelContextValue = {
    kernel: getCurrentKernel(),
    packs: getAvailablePacks(),
    kernelId: currentKernelId,
    setKernel,
    getPackByGlyph,
    getPackById,
  };

  return (
    <KernelContext.Provider value={value}>{children}</KernelContext.Provider>
  );
}

/**
 * Hook to access full kernel context
 * @throws Error if used outside KernelProvider
 */
export function useKernel(): KernelContextValue {
  const ctx = useContext(KernelContext);
  if (!ctx) {
    throw new Error('useKernel must be used within KernelProvider');
  }
  return ctx;
}

/**
 * Hook to access current kernel only
 */
export function useCurrentKernel(): Kernel {
  return useKernel().kernel;
}

/**
 * Hook to access available packs for current kernel
 */
export function useAvailablePacks(): Pack[] {
  return useKernel().packs;
}

/**
 * Hook to switch kernels
 */
export function useSetKernel(): (id: string) => void {
  return useKernel().setKernel;
}

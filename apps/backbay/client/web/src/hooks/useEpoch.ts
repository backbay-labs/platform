/**
 * useEpoch Hook
 * React hook for accessing and subscribing to epoch state
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import type { EpochState, EpochCssVariables } from '../lib/epoch';
import {
  getCurrentEpoch,
  refreshEpoch,
  interpolateEpochProgress,
  epochToCssVariables,
} from '../lib/epoch';

/**
 * Options for useEpoch hook
 */
export interface UseEpochOptions {
  /**
   * Auto-refresh interval in milliseconds
   * Set to 0 to disable auto-refresh
   * @default 60000 (1 minute)
   */
  autoRefreshMs?: number;
}

/**
 * Return type for useEpoch hook
 */
export interface UseEpochReturn {
  /** Current epoch state */
  epoch: EpochState;
  /** Epoch progress 0-1 */
  progress: number;
  /** Whether epoch is being fetched/refreshed */
  isLoading: boolean;
  /** Manually refresh epoch state */
  refresh: () => void;
  /** CSS custom properties for theming */
  cssVariables: EpochCssVariables;
}

/**
 * Hook for accessing BAIA epoch state
 *
 * @example
 * ```tsx
 * function EpochDisplay() {
 *   const { epoch, progress, cssVariables } = useEpoch();
 *
 *   return (
 *     <div style={{ color: epoch.palette.primary }}>
 *       {epoch.epoch_name} - Day {epoch.epoch_day}
 *       <progress value={progress} max={1} />
 *     </div>
 *   );
 * }
 * ```
 */
export function useEpoch(options: UseEpochOptions = {}): UseEpochReturn {
  const { autoRefreshMs = 60000 } = options;

  // State
  const [epoch, setEpoch] = useState<EpochState>(() => getCurrentEpoch());
  const [isLoading, setIsLoading] = useState(false);

  // Refresh function
  const refresh = useCallback(() => {
    setIsLoading(true);
    try {
      const newEpoch = refreshEpoch();
      setEpoch(newEpoch);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Calculate progress
  const progress = useMemo(() => interpolateEpochProgress(epoch), [epoch]);

  // Generate CSS variables
  const cssVariables = useMemo(() => epochToCssVariables(epoch), [epoch]);

  // Auto-refresh effect
  useEffect(() => {
    if (autoRefreshMs <= 0) return;

    const intervalId = setInterval(() => {
      const newEpoch = getCurrentEpoch();
      setEpoch(newEpoch);
    }, autoRefreshMs);

    return () => clearInterval(intervalId);
  }, [autoRefreshMs]);

  return {
    epoch,
    progress,
    isLoading,
    refresh,
    cssVariables,
  };
}

export default useEpoch;

'use client';

/**
 * EpochThemeProvider
 * React context provider for epoch-based theming with smooth transitions
 */

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import type { EpochState, EpochCssVariables } from './index';
import {
  getCurrentEpoch,
  epochToCssVariables,
  applyEpochTheme,
  clearEpochTheme,
} from './index';
import {
  generateEpochTheme,
  epochThemeToCssVariables,
  applyEpochExtendedTheme,
  clearEpochExtendedTheme,
  type EpochTheme,
} from './theme';

/**
 * Epoch context value
 */
export interface EpochContextValue {
  /** Current epoch state */
  epoch: EpochState;
  /** Previous epoch for transitions */
  previousEpoch: EpochState | null;
  /** Extended theme derived from epoch */
  theme: EpochTheme;
  /** Base CSS variables */
  cssVariables: EpochCssVariables;
  /** Extended CSS variables (typography, motion, effects) */
  extendedVariables: Record<string, string>;
  /** Transition progress (0-1) during epoch changes */
  transitionProgress: number;
  /** Whether currently transitioning */
  isTransitioning: boolean;
  /** Manually refresh epoch state */
  refresh: () => void;
  /** Connect to WebSocket for real-time updates */
  connectLive: (wsUrl: string) => void;
  /** Disconnect from WebSocket */
  disconnectLive: () => void;
  /** Whether connected to live updates */
  isLiveConnected: boolean;
  /** Time travel to a specific epoch (read-only) */
  travelTo: (targetEpoch: EpochState) => void;
  /** Return to current time */
  returnToNow: () => void;
  /** Whether in time travel mode */
  isTimeTraveling: boolean;
}

const EpochContext = createContext<EpochContextValue | null>(null);

/**
 * Provider props
 */
export interface EpochThemeProviderProps {
  children: ReactNode;
  /** Auto-apply theme to document root */
  autoApply?: boolean;
  /** Transition duration in ms */
  transitionDuration?: number;
  /** Auto-refresh interval in ms (0 to disable) */
  refreshInterval?: number;
  /** WebSocket URL for live updates */
  liveUrl?: string;
  /** Initial epoch state */
  initialEpoch?: EpochState;
}

/**
 * Interpolate between two epoch states for smooth transitions
 */
function interpolateEpoch(from: EpochState, to: EpochState, t: number): EpochState {
  const lerp = (a: number, b: number) => a + (b - a) * t;

  return {
    ...to,
    palette: {
      primary: to.palette.primary, // Colors transition via CSS
      secondary: to.palette.secondary,
      accent: to.palette.accent,
      void: to.palette.void,
      glow: to.palette.glow,
    },
    mood: {
      light_dark: lerp(from.mood.light_dark, to.mood.light_dark),
      energy: lerp(from.mood.energy, to.mood.energy),
      tempo_bpm: lerp(from.mood.tempo_bpm, to.mood.tempo_bpm),
    },
    geometry_bias: {
      curves_vs_angles: lerp(from.geometry_bias.curves_vs_angles, to.geometry_bias.curves_vs_angles),
      density: lerp(from.geometry_bias.density, to.geometry_bias.density),
      symmetry_preference: lerp(from.geometry_bias.symmetry_preference, to.geometry_bias.symmetry_preference),
      style_weights: {
        gothic: lerp(from.geometry_bias.style_weights.gothic, to.geometry_bias.style_weights.gothic),
        circuit: lerp(from.geometry_bias.style_weights.circuit, to.geometry_bias.style_weights.circuit),
        runic: lerp(from.geometry_bias.style_weights.runic, to.geometry_bias.style_weights.runic),
        organic: lerp(from.geometry_bias.style_weights.organic, to.geometry_bias.style_weights.organic),
      },
    },
    signals: to.signals,
    epoch_day: to.epoch_day,
    epoch_total_days: to.epoch_total_days,
    epoch_id: to.epoch_id,
    epoch_name: to.epoch_name,
    updated_at: to.updated_at,
    next_major_shift: to.next_major_shift,
  };
}

export function EpochThemeProvider({
  children,
  autoApply = true,
  transitionDuration = 1000,
  refreshInterval = 60000,
  liveUrl,
  initialEpoch,
}: EpochThemeProviderProps) {
  // State
  const [currentEpoch, setCurrentEpoch] = useState<EpochState>(
    () => initialEpoch ?? getCurrentEpoch()
  );
  const [previousEpoch, setPreviousEpoch] = useState<EpochState | null>(null);
  const [transitionProgress, setTransitionProgress] = useState(1);
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isTimeTraveling, setIsTimeTraveling] = useState(false);
  const [realTimeEpoch, setRealTimeEpoch] = useState<EpochState | null>(null);

  // Refs
  const wsRef = useRef<WebSocket | null>(null);
  const transitionFrameRef = useRef<number | null>(null);

  // The displayed epoch (interpolated during transitions)
  const displayedEpoch = useMemo(() => {
    if (transitionProgress >= 1 || !previousEpoch) {
      return currentEpoch;
    }
    return interpolateEpoch(previousEpoch, currentEpoch, transitionProgress);
  }, [currentEpoch, previousEpoch, transitionProgress]);

  // Derived values
  const theme = useMemo(() => generateEpochTheme(displayedEpoch), [displayedEpoch]);
  const cssVariables = useMemo(() => epochToCssVariables(displayedEpoch), [displayedEpoch]);
  const extendedVariables = useMemo(() => epochThemeToCssVariables(theme), [theme]);

  // Apply theme to DOM
  useEffect(() => {
    if (!autoApply || typeof document === 'undefined') return;

    applyEpochTheme(displayedEpoch);
    applyEpochExtendedTheme(displayedEpoch);

    return () => {
      clearEpochTheme();
      clearEpochExtendedTheme();
    };
  }, [autoApply, displayedEpoch]);

  // Transition animation
  const startTransition = useCallback((fromEpoch: EpochState, toEpoch: EpochState) => {
    setPreviousEpoch(fromEpoch);
    setCurrentEpoch(toEpoch);
    setTransitionProgress(0);

    const startTime = performance.now();

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / transitionDuration, 1);

      // Ease out cubic
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      setTransitionProgress(easedProgress);

      if (progress < 1) {
        transitionFrameRef.current = requestAnimationFrame(animate);
      } else {
        setPreviousEpoch(null);
      }
    };

    if (transitionFrameRef.current) {
      cancelAnimationFrame(transitionFrameRef.current);
    }
    transitionFrameRef.current = requestAnimationFrame(animate);
  }, [transitionDuration]);

  // Update epoch with transition
  const updateEpoch = useCallback((newEpoch: EpochState) => {
    if (isTimeTraveling) {
      // Store real-time epoch but don't display it
      setRealTimeEpoch(newEpoch);
      return;
    }

    // Check if epoch actually changed significantly
    const isDifferent = newEpoch.epoch_id !== currentEpoch.epoch_id ||
      Math.abs(newEpoch.mood.energy - currentEpoch.mood.energy) > 0.05 ||
      newEpoch.epoch_day !== currentEpoch.epoch_day;

    if (isDifferent) {
      startTransition(currentEpoch, newEpoch);
    } else {
      setCurrentEpoch(newEpoch);
    }
  }, [currentEpoch, isTimeTraveling, startTransition]);

  // Refresh epoch
  const refresh = useCallback(() => {
    const newEpoch = getCurrentEpoch();
    updateEpoch(newEpoch);
  }, [updateEpoch]);

  // Auto-refresh
  useEffect(() => {
    if (refreshInterval <= 0 || isLiveConnected) return;

    const interval = setInterval(refresh, refreshInterval);
    return () => clearInterval(interval);
  }, [refreshInterval, refresh, isLiveConnected]);

  // WebSocket connection
  const connectLive = useCallback((wsUrl: string) => {
    if (wsRef.current) {
      wsRef.current.close();
    }

    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      setIsLiveConnected(true);
      console.log('[Epoch] WebSocket connected');
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'epoch_init' || data.type === 'epoch_update') {
          updateEpoch(data.epoch);
        }
      } catch (error) {
        console.error('[Epoch] WebSocket message error:', error);
      }
    };

    ws.onclose = () => {
      setIsLiveConnected(false);
      console.log('[Epoch] WebSocket disconnected');
    };

    ws.onerror = (error) => {
      console.error('[Epoch] WebSocket error:', error);
    };

    wsRef.current = ws;

    // Keepalive ping
    const pingInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send('ping');
      }
    }, 30000);

    return () => {
      clearInterval(pingInterval);
      ws.close();
    };
  }, [updateEpoch]);

  const disconnectLive = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsLiveConnected(false);
  }, []);

  // Auto-connect to live URL
  useEffect(() => {
    if (liveUrl) {
      connectLive(liveUrl);
      return () => disconnectLive();
    }
  }, [liveUrl, connectLive, disconnectLive]);

  // Time travel
  const travelTo = useCallback((targetEpoch: EpochState) => {
    if (!isTimeTraveling) {
      setRealTimeEpoch(currentEpoch);
    }
    setIsTimeTraveling(true);
    startTransition(currentEpoch, targetEpoch);
  }, [currentEpoch, isTimeTraveling, startTransition]);

  const returnToNow = useCallback(() => {
    setIsTimeTraveling(false);
    if (realTimeEpoch) {
      startTransition(currentEpoch, realTimeEpoch);
    }
    setRealTimeEpoch(null);
  }, [currentEpoch, realTimeEpoch, startTransition]);

  // Cleanup
  useEffect(() => {
    return () => {
      if (transitionFrameRef.current) {
        cancelAnimationFrame(transitionFrameRef.current);
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const value: EpochContextValue = {
    epoch: displayedEpoch,
    previousEpoch,
    theme,
    cssVariables,
    extendedVariables,
    transitionProgress,
    isTransitioning: transitionProgress < 1,
    refresh,
    connectLive,
    disconnectLive,
    isLiveConnected,
    travelTo,
    returnToNow,
    isTimeTraveling,
  };

  return (
    <EpochContext.Provider value={value}>
      {children}
    </EpochContext.Provider>
  );
}

/**
 * Hook to access epoch context
 */
export function useEpochContext(): EpochContextValue {
  const context = useContext(EpochContext);
  if (!context) {
    throw new Error('useEpochContext must be used within EpochThemeProvider');
  }
  return context;
}

/**
 * Hook for epoch theme only
 */
export function useEpochTheme(): EpochTheme {
  const { theme } = useEpochContext();
  return theme;
}

/**
 * Hook for transition state
 */
export function useEpochTransition(): {
  progress: number;
  isTransitioning: boolean;
} {
  const { transitionProgress, isTransitioning } = useEpochContext();
  return { progress: transitionProgress, isTransitioning };
}

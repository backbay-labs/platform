/**
 * Ledger Relic - React Hook
 *
 * Hook for consuming ledger provider data with automatic subscription management.
 */

'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import type {
  LedgerMetrics,
  LedgerState,
  ConnectionStatus,
  StallConfig,
  LedgerProvider,
  RotatingMetricType,
} from './types';
import { getMockLedgerProvider } from './mockProvider';
import {
  formatRotatingMetric,
  getNextMetricType,
  ROTATING_METRIC_TYPES,
  type RotatingMetric,
} from './format';

// =============================================================================
// Provider Context (future: swap mock for real)
// =============================================================================

let currentProvider: LedgerProvider | null = null;

/**
 * Get the current ledger provider.
 * Defaults to mock provider; can be swapped for real implementation.
 */
export function getLedgerProvider(): LedgerProvider {
  if (!currentProvider) {
    currentProvider = getMockLedgerProvider();
  }
  return currentProvider;
}

/**
 * Swap the ledger provider (for wiring real data sources).
 */
export function setLedgerProvider(provider: LedgerProvider): void {
  if (currentProvider) {
    currentProvider.stop();
  }
  currentProvider = provider;
  provider.start();
}

// =============================================================================
// useLedgerMetrics Hook
// =============================================================================

/**
 * Subscribe to ledger metrics updates.
 */
export function useLedgerMetrics(): LedgerMetrics {
  const provider = getLedgerProvider();
  const [metrics, setMetrics] = useState<LedgerMetrics>(() => provider.getMetrics());

  useEffect(() => {
    // Get initial state
    setMetrics(provider.getMetrics());

    // Subscribe to updates
    const unsubscribe = provider.subscribeMetrics((newMetrics) => {
      setMetrics(newMetrics);
    });

    return unsubscribe;
  }, [provider]);

  return metrics;
}

// =============================================================================
// useLedgerState Hook
// =============================================================================

/**
 * Subscribe to ledger state changes.
 */
export function useLedgerState(): LedgerState {
  const provider = getLedgerProvider();
  const [state, setState] = useState<LedgerState>(() => provider.getState());

  useEffect(() => {
    // Get initial state
    setState(provider.getState());

    // Subscribe to updates
    const unsubscribe = provider.subscribeState((newState) => {
      setState(newState);
    });

    return unsubscribe;
  }, [provider]);

  return state;
}

// =============================================================================
// useLedgerConnection Hook
// =============================================================================

/**
 * Subscribe to connection status changes.
 */
export function useLedgerConnection(): ConnectionStatus {
  const provider = getLedgerProvider();
  const [connection, setConnection] = useState<ConnectionStatus>(() =>
    provider.getConnectionStatus()
  );

  useEffect(() => {
    // Get initial state
    setConnection(provider.getConnectionStatus());

    // Subscribe to updates
    const unsubscribe = provider.subscribeConnection((newStatus) => {
      setConnection(newStatus);
    });

    return unsubscribe;
  }, [provider]);

  return connection;
}

// =============================================================================
// useRotatingMetric Hook
// =============================================================================

export interface UseRotatingMetricOptions {
  /** Rotation interval in milliseconds (default: 30000) */
  intervalMs?: number;
  /** Whether rotation is paused */
  paused?: boolean;
}

export interface UseRotatingMetricResult {
  /** Current formatted metric */
  metric: RotatingMetric;
  /** Current metric type */
  metricType: RotatingMetricType;
  /** Manually advance to next metric */
  next: () => void;
  /** Set a specific metric type */
  setType: (type: RotatingMetricType) => void;
}

/**
 * Rotating metric display with configurable interval.
 */
export function useRotatingMetric(
  options: UseRotatingMetricOptions = {}
): UseRotatingMetricResult {
  const { intervalMs = 30000, paused = false } = options;
  const metrics = useLedgerMetrics();
  const [metricType, setMetricType] = useState<RotatingMetricType>(ROTATING_METRIC_TYPES[0]);

  const next = useCallback(() => {
    setMetricType((current) => getNextMetricType(current));
  }, []);

  useEffect(() => {
    if (paused) return;

    const interval = setInterval(() => {
      setMetricType((current) => getNextMetricType(current));
    }, intervalMs);

    return () => clearInterval(interval);
  }, [intervalMs, paused]);

  const metric = useMemo(
    () => formatRotatingMetric(metricType, metrics),
    [metricType, metrics]
  );

  return { metric, metricType, next, setType: setMetricType };
}

// =============================================================================
// useLedgerActions Hook
// =============================================================================

export interface LedgerActions {
  /** Set the ledger state */
  setState: (state: LedgerState) => void;
  /** Save stall configuration */
  saveStallConfig: (config: StallConfig) => void;
  /** Get current stall config */
  getStallConfig: () => StallConfig | null;
  /** Complete onboarding (sets state to active) */
  completeOnboarding: (config: StallConfig) => void;
  /** Reset to dormant state */
  reset: () => void;
}

/**
 * Ledger action methods.
 */
export function useLedgerActions(): LedgerActions {
  const provider = getLedgerProvider();

  return useMemo(
    () => ({
      setState: (state: LedgerState) => provider.setState(state),
      saveStallConfig: (config: StallConfig) => provider.saveStallConfig(config),
      getStallConfig: () => provider.getStallConfig(),
      completeOnboarding: (config: StallConfig) => {
        provider.saveStallConfig(config);
        provider.setState('active');
      },
      reset: () => {
        // Access mock provider's reset method if available
        const mock = provider as { reset?: () => void };
        if (mock.reset) {
          mock.reset();
        }
      },
    }),
    [provider]
  );
}

// =============================================================================
// useLedger Combined Hook
// =============================================================================

export interface UseLedgerResult {
  /** Current metrics */
  metrics: LedgerMetrics;
  /** Current state */
  state: LedgerState;
  /** Connection status */
  connection: ConnectionStatus;
  /** Actions */
  actions: LedgerActions;
}

/**
 * Combined ledger hook for all data.
 */
export function useLedger(): UseLedgerResult {
  const metrics = useLedgerMetrics();
  const state = useLedgerState();
  const connection = useLedgerConnection();
  const actions = useLedgerActions();

  return { metrics, state, connection, actions };
}

// =============================================================================
// Provider Lifecycle Hook
// =============================================================================

/**
 * Initialize the ledger provider on mount.
 * Call this once at the app root level.
 */
export function useLedgerProvider(): void {
  useEffect(() => {
    const provider = getLedgerProvider();
    provider.start();

    return () => {
      provider.stop();
    };
  }, []);
}

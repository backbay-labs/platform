'use client';

/**
 * Atlas Data Provider
 *
 * Context provider that initializes the Atlas WebSocket connection
 * and exposes connection status to child components.
 *
 * Usage:
 * 1. Wrap your Atlas UI components with <AtlasDataProvider>
 * 2. Use useAtlasConnection() to access connection status
 * 3. Use useMarketSubscription() to subscribe to market data
 */

import {
  createContext,
  useContext,
  useMemo,
  useCallback,
  type ReactNode,
} from 'react';
import {
  useAtlasWebSocket,
  type ConnectionStatus,
  type UseAtlasWebSocketOptions,
} from '@/hooks/useAtlasWebSocket';
import { useMarketStore, type Channel } from '@/state/marketStore';

// =============================================================================
// Context Types
// =============================================================================

export interface AtlasConnectionContextValue {
  /** Current WebSocket connection status */
  status: ConnectionStatus;
  /** Last error message (null if no error) */
  lastError: string | null;
  /** Whether currently connected */
  isConnected: boolean;
  /** Whether currently connecting or reconnecting */
  isConnecting: boolean;
  /** Whether in error state */
  hasError: boolean;
  /** Manually trigger reconnection */
  reconnect: () => void;
  /** Manually disconnect */
  disconnect: () => void;
  /** Subscribe to market data (prefer useMarketSubscription hook instead) */
  subscribe: (channel: Channel, symbols: string[]) => void;
  /** Unsubscribe from market data (prefer useMarketSubscription hook instead) */
  unsubscribe: (channel: Channel, symbols: string[]) => void;
  /** Clear all market data from store */
  clearMarketData: () => void;
}

const AtlasConnectionContext = createContext<AtlasConnectionContextValue | null>(null);

// =============================================================================
// Provider Component
// =============================================================================

export interface AtlasDataProviderProps {
  children: ReactNode;
  /** WebSocket URL override */
  wsUrl?: string;
  /** Whether to auto-connect on mount (default: true) */
  autoConnect?: boolean;
  /** Enable debug logging (default: false) */
  debug?: boolean;
}

export function AtlasDataProvider({
  children,
  wsUrl,
  autoConnect = true,
  debug = false,
}: AtlasDataProviderProps) {
  const options: UseAtlasWebSocketOptions = useMemo(
    () => ({
      url: wsUrl,
      autoConnect,
      debug,
    }),
    [wsUrl, autoConnect, debug]
  );

  const {
    status,
    lastError,
    subscribe,
    unsubscribe,
    reconnect,
    disconnect,
  } = useAtlasWebSocket(options);

  const clearAll = useMarketStore((state) => state.clearAll);

  const clearMarketData = useCallback(() => {
    clearAll();
  }, [clearAll]);

  const value = useMemo<AtlasConnectionContextValue>(
    () => ({
      status,
      lastError,
      isConnected: status === 'connected',
      isConnecting: status === 'connecting',
      hasError: status === 'error',
      reconnect,
      disconnect,
      subscribe,
      unsubscribe,
      clearMarketData,
    }),
    [status, lastError, reconnect, disconnect, subscribe, unsubscribe, clearMarketData]
  );

  return (
    <AtlasConnectionContext.Provider value={value}>
      {children}
    </AtlasConnectionContext.Provider>
  );
}

// =============================================================================
// Hooks
// =============================================================================

/**
 * Access Atlas WebSocket connection context.
 * Must be used within an AtlasDataProvider.
 */
export function useAtlasConnection(): AtlasConnectionContextValue {
  const context = useContext(AtlasConnectionContext);
  if (!context) {
    throw new Error('useAtlasConnection must be used within an AtlasDataProvider');
  }
  return context;
}

/**
 * Safe version that returns default values when outside provider.
 * Use this in components that may be rendered without AtlasDataProvider.
 */
export function useAtlasConnectionSafe(): AtlasConnectionContextValue {
  const context = useContext(AtlasConnectionContext);

  // Return default/noop values when outside provider
  if (!context) {
    return {
      status: 'disconnected',
      lastError: null,
      isConnected: false,
      isConnecting: false,
      hasError: false,
      reconnect: () => {},
      disconnect: () => {},
      subscribe: () => {},
      unsubscribe: () => {},
      clearMarketData: () => {},
    };
  }

  return context;
}

/**
 * Get just the connection status (for lightweight status checks).
 */
export function useAtlasConnectionStatus(): ConnectionStatus {
  const context = useContext(AtlasConnectionContext);
  return context?.status ?? 'disconnected';
}

// =============================================================================
// Connection Status Indicator Component
// =============================================================================

export interface ConnectionStatusIndicatorProps {
  /** Show label text (default: true) */
  showLabel?: boolean;
  /** Custom class name */
  className?: string;
}

/**
 * Ready-to-use connection status indicator component.
 * Shows a colored dot and optional label for the current connection state.
 */
export function ConnectionStatusIndicator({
  showLabel = true,
  className = '',
}: ConnectionStatusIndicatorProps) {
  const { status, lastError, reconnect } = useAtlasConnectionSafe();

  const statusConfig = {
    connected: {
      color: 'bg-green-500',
      pulse: false,
      label: 'Connected',
    },
    connecting: {
      color: 'bg-yellow-500',
      pulse: true,
      label: 'Connecting...',
    },
    disconnected: {
      color: 'bg-gray-500',
      pulse: false,
      label: 'Disconnected',
    },
    error: {
      color: 'bg-red-500',
      pulse: false,
      label: lastError || 'Connection Error',
    },
  };

  const config = statusConfig[status];

  return (
    <div
      className={`flex items-center gap-2 ${className}`}
      title={config.label}
    >
      <span
        className={`
          inline-block w-2 h-2 rounded-full
          ${config.color}
          ${config.pulse ? 'animate-pulse' : ''}
        `}
      />
      {showLabel && (
        <span className="text-xs text-gray-400">
          {config.label}
        </span>
      )}
      {status === 'error' && (
        <button
          onClick={reconnect}
          className="text-xs text-blue-400 hover:text-blue-300 underline"
        >
          Retry
        </button>
      )}
    </div>
  );
}

// =============================================================================
// Re-exports for convenience
// =============================================================================

export type { ConnectionStatus } from '@/hooks/useAtlasWebSocket';
export type { Channel, MarketTick, OrderBook, Trade } from '@/state/marketStore';

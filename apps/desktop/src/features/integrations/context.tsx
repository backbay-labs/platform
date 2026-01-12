/**
 * Integrations Context Provider
 *
 * Global state management for all integrations.
 */

import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useCallback,
  useMemo,
  type ReactNode,
} from 'react';
import type {
  IntegrationsState,
  IntegrationsAction,
  IntegrationConnection,
  ConnectionStatus,
  UsageStats,
  ConnectionTestResult,
} from './types';
import {
  secureStorage,
  loadConnections,
  updateConnection as persistConnection,
  removeConnection as persistRemoveConnection,
} from './secureStorage';
import { getIntegration, allIntegrations } from './definitions';
import { testIntegrationConnection } from './connectionTesters';

// =============================================================================
// Initial State
// =============================================================================

const initialState: IntegrationsState = {
  connections: {},
  loading: true,
  error: null,
  lastSync: null,
};

// =============================================================================
// Reducer
// =============================================================================

function integrationsReducer(
  state: IntegrationsState,
  action: IntegrationsAction
): IntegrationsState {
  switch (action.type) {
    case 'SET_LOADING':
      return { ...state, loading: action.payload };

    case 'SET_ERROR':
      return { ...state, error: action.payload };

    case 'SET_CONNECTION':
      return {
        ...state,
        connections: {
          ...state.connections,
          [action.payload.integrationId]: action.payload,
        },
      };

    case 'REMOVE_CONNECTION':
      {
        const { [action.payload]: _, ...remaining } = state.connections;
        return { ...state, connections: remaining };
      }

    case 'SET_ALL_CONNECTIONS':
      return { ...state, connections: action.payload };

    case 'UPDATE_STATUS':
      {
        const existing = state.connections[action.payload.id];
        if (!existing) return state;
        return {
          ...state,
          connections: {
            ...state.connections,
            [action.payload.id]: {
              ...existing,
              status: action.payload.status,
              error: action.payload.error,
              lastChecked: new Date().toISOString(),
            },
          },
        };
      }

    case 'UPDATE_USAGE':
      {
        const conn = state.connections[action.payload.id];
        if (!conn) return state;
        return {
          ...state,
          connections: {
            ...state.connections,
            [action.payload.id]: {
              ...conn,
              usage: action.payload.usage,
            },
          },
        };
      }

    case 'SET_LAST_SYNC':
      return { ...state, lastSync: action.payload };

    default:
      return state;
  }
}

// =============================================================================
// Context Types
// =============================================================================

interface IntegrationsContextValue {
  state: IntegrationsState;

  // Connection management
  connect: (integrationId: string, config: Record<string, unknown>) => Promise<boolean>;
  disconnect: (integrationId: string) => Promise<void>;
  updateConfig: (integrationId: string, config: Record<string, unknown>) => Promise<void>;

  // Status
  testConnection: (integrationId: string) => Promise<ConnectionTestResult>;
  refreshStatus: (integrationId: string) => Promise<void>;
  refreshAllStatuses: () => Promise<void>;

  // Credentials
  getCredential: (integrationId: string, key: string) => Promise<string | null>;
  setCredential: (integrationId: string, key: string, value: string) => Promise<void>;

  // Queries
  getConnection: (integrationId: string) => IntegrationConnection | undefined;
  isConnected: (integrationId: string) => boolean;
  getConnectedIntegrations: () => IntegrationConnection[];
  getConnectionsByCategory: (category: string) => IntegrationConnection[];
}

const IntegrationsContext = createContext<IntegrationsContextValue | null>(null);

// =============================================================================
// Provider
// =============================================================================

interface IntegrationsProviderProps {
  children: ReactNode;
}

export function IntegrationsProvider({ children }: IntegrationsProviderProps) {
  const [state, dispatch] = useReducer(integrationsReducer, initialState);
  const storage = secureStorage();

  // Load connections on mount
  useEffect(() => {
    async function loadInitialState() {
      try {
        const stored = loadConnections();
        const connections: Record<string, IntegrationConnection> = {};

        for (const [id, data] of Object.entries(stored.connections)) {
          connections[id] = {
            integrationId: id,
            status: (data.status as ConnectionStatus) || 'disconnected',
            statusMessage: data.statusMessage,
            connectedAt: data.connectedAt,
            lastChecked: data.lastChecked,
            config: data.config,
            usage: data.usage as UsageStats | undefined,
          };
        }

        dispatch({ type: 'SET_ALL_CONNECTIONS', payload: connections });
        dispatch({ type: 'SET_LAST_SYNC', payload: new Date().toISOString() });
      } catch (error) {
        console.error('Failed to load integrations:', error);
        dispatch({ type: 'SET_ERROR', payload: 'Failed to load integrations' });
      } finally {
        dispatch({ type: 'SET_LOADING', payload: false });
      }
    }

    loadInitialState();
  }, []);

  // Connect to an integration
  const connect = useCallback(
    async (integrationId: string, config: Record<string, unknown>): Promise<boolean> => {
      const definition = getIntegration(integrationId);
      if (!definition) {
        console.error(`Unknown integration: ${integrationId}`);
        return false;
      }

      try {
        // Store credentials securely
        for (const field of definition.configFields) {
          if (field.type === 'password' && config[field.key]) {
            await storage.setCredential(integrationId, field.key, String(config[field.key]));
            // Remove from config object (don't store in localStorage)
            delete config[field.key];
          }
        }

        const connection: IntegrationConnection = {
          integrationId,
          status: 'connected',
          connectedAt: new Date().toISOString(),
          lastChecked: new Date().toISOString(),
          config,
        };

        dispatch({ type: 'SET_CONNECTION', payload: connection });
        persistConnection(integrationId, {
          ...connection,
          status: connection.status,
        });

        return true;
      } catch (error) {
        console.error(`Failed to connect ${integrationId}:`, error);
        dispatch({
          type: 'UPDATE_STATUS',
          payload: { id: integrationId, status: 'error', error: String(error) },
        });
        return false;
      }
    },
    [storage]
  );

  // Disconnect from an integration
  const disconnect = useCallback(
    async (integrationId: string): Promise<void> => {
      try {
        // Clear all credentials
        await storage.deleteAllForIntegration(integrationId);

        dispatch({ type: 'REMOVE_CONNECTION', payload: integrationId });
        persistRemoveConnection(integrationId);
      } catch (error) {
        console.error(`Failed to disconnect ${integrationId}:`, error);
      }
    },
    [storage]
  );

  // Update configuration
  const updateConfig = useCallback(
    async (integrationId: string, config: Record<string, unknown>): Promise<void> => {
      const definition = getIntegration(integrationId);
      if (!definition) return;

      const existing = state.connections[integrationId];
      if (!existing) return;

      // Handle credentials
      for (const field of definition.configFields) {
        if (field.type === 'password' && config[field.key]) {
          await storage.setCredential(integrationId, field.key, String(config[field.key]));
          delete config[field.key];
        }
      }

      const updated: IntegrationConnection = {
        ...existing,
        config: { ...existing.config, ...config },
      };

      dispatch({ type: 'SET_CONNECTION', payload: updated });
      persistConnection(integrationId, {
        ...updated,
        status: updated.status,
      });
    },
    [state.connections, storage]
  );

  // Test connection using real API testers
  const testConnection = useCallback(
    async (integrationId: string): Promise<ConnectionTestResult> => {
      dispatch({ type: 'UPDATE_STATUS', payload: { id: integrationId, status: 'checking' } });

      const definition = getIntegration(integrationId);
      if (!definition) {
        return { success: false, message: 'Unknown integration' };
      }

      try {
        // Use real connection tester
        const result = await testIntegrationConnection(integrationId);

        if (result.success) {
          dispatch({
            type: 'UPDATE_STATUS',
            payload: { id: integrationId, status: 'connected' },
          });

          // Update usage if provided
          if (result.usage) {
            dispatch({
              type: 'UPDATE_USAGE',
              payload: { id: integrationId, usage: result.usage },
            });
          }
        } else {
          dispatch({
            type: 'UPDATE_STATUS',
            payload: { id: integrationId, status: 'error', error: result.message },
          });
        }

        return result;
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Connection test failed';
        dispatch({
          type: 'UPDATE_STATUS',
          payload: { id: integrationId, status: 'error', error: message },
        });
        return { success: false, message };
      }
    },
    []
  );

  // Refresh status for one integration
  const refreshStatus = useCallback(
    async (integrationId: string): Promise<void> => {
      await testConnection(integrationId);
    },
    [testConnection]
  );

  // Refresh all statuses
  const refreshAllStatuses = useCallback(async (): Promise<void> => {
    const connectedIds = Object.keys(state.connections);
    await Promise.all(connectedIds.map((id) => testConnection(id)));
    dispatch({ type: 'SET_LAST_SYNC', payload: new Date().toISOString() });
  }, [state.connections, testConnection]);

  // Credential access
  const getCredential = useCallback(
    async (integrationId: string, key: string): Promise<string | null> => {
      return storage.getCredential(integrationId, key);
    },
    [storage]
  );

  const setCredential = useCallback(
    async (integrationId: string, key: string, value: string): Promise<void> => {
      await storage.setCredential(integrationId, key, value);
    },
    [storage]
  );

  // Query helpers
  const getConnection = useCallback(
    (integrationId: string): IntegrationConnection | undefined => {
      return state.connections[integrationId];
    },
    [state.connections]
  );

  const isConnected = useCallback(
    (integrationId: string): boolean => {
      const conn = state.connections[integrationId];
      return conn?.status === 'connected';
    },
    [state.connections]
  );

  const getConnectedIntegrations = useCallback((): IntegrationConnection[] => {
    return Object.values(state.connections).filter((c) => c.status === 'connected');
  }, [state.connections]);

  const getConnectionsByCategory = useCallback(
    (category: string): IntegrationConnection[] => {
      return Object.values(state.connections).filter((conn) => {
        const def = getIntegration(conn.integrationId);
        return def?.category === category;
      });
    },
    [state.connections]
  );

  const value = useMemo(
    () => ({
      state,
      connect,
      disconnect,
      updateConfig,
      testConnection,
      refreshStatus,
      refreshAllStatuses,
      getCredential,
      setCredential,
      getConnection,
      isConnected,
      getConnectedIntegrations,
      getConnectionsByCategory,
    }),
    [
      state,
      connect,
      disconnect,
      updateConfig,
      testConnection,
      refreshStatus,
      refreshAllStatuses,
      getCredential,
      setCredential,
      getConnection,
      isConnected,
      getConnectedIntegrations,
      getConnectionsByCategory,
    ]
  );

  return (
    <IntegrationsContext.Provider value={value}>{children}</IntegrationsContext.Provider>
  );
}

// =============================================================================
// Hooks
// =============================================================================

export function useIntegrations(): IntegrationsContextValue {
  const context = useContext(IntegrationsContext);
  if (!context) {
    throw new Error('useIntegrations must be used within IntegrationsProvider');
  }
  return context;
}

export function useIntegration(integrationId: string) {
  const { state, connect, disconnect, testConnection, getCredential } = useIntegrations();

  const connection = state.connections[integrationId];
  const definition = getIntegration(integrationId);

  return {
    definition,
    connection,
    isConnected: connection?.status === 'connected',
    status: connection?.status || 'disconnected',
    error: connection?.error,
    usage: connection?.usage,
    connect: (config: Record<string, unknown>) => connect(integrationId, config),
    disconnect: () => disconnect(integrationId),
    testConnection: () => testConnection(integrationId),
    getCredential: (key: string) => getCredential(integrationId, key),
  };
}

export function useIntegrationStatus(integrationId: string): ConnectionStatus {
  const { state } = useIntegrations();
  return state.connections[integrationId]?.status || 'disconnected';
}

export function useConnectedCount(): number {
  const { getConnectedIntegrations } = useIntegrations();
  return getConnectedIntegrations().length;
}

export function useIntegrationsByCategory(category: string) {
  const { state } = useIntegrations();

  return useMemo(() => {
    const categoryIntegrations = allIntegrations.filter((def) => def.category === category);
    return categoryIntegrations.map((def) => ({
      definition: def,
      connection: state.connections[def.id],
      isConnected: state.connections[def.id]?.status === 'connected',
    }));
  }, [category, state.connections]);
}

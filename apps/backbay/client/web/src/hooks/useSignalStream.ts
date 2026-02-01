'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { SignalMap, NodeStatus } from '@/types/primitives';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface UseSignalStreamOptions {
  /** Project ID for scoping the signal stream */
  projectId: string;
  /** Node IDs to subscribe to for signal updates */
  nodeIds: string[];
  /** Fallback polling interval in ms (default: 5000) */
  pollInterval?: number;
  /** Whether the stream is enabled (default: true) */
  enabled?: boolean;
}

export interface UseSignalStreamResult {
  /** Signal map for each subscribed node */
  signals: Record<string, SignalMap>;
  /** Status for each subscribed node */
  statuses: Record<string, NodeStatus>;
  /** Whether SSE connection is established */
  isConnected: boolean;
  /** Current error if any */
  error: Error | null;
  /** Force reconnect to the stream */
  reconnect: () => void;
}

/** SSE event payload from the BFF live stream */
interface SignalEvent {
  type: 'signal_update' | 'status_update' | 'heartbeat';
  ref: {
    entity_id: string;
    entity_type: 'node' | 'edge';
  };
  payload: {
    signals?: Partial<SignalMap>;
    status?: NodeStatus;
    timestamp: number;
  };
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
const DEFAULT_POLL_INTERVAL = 5000;
const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;
const RECONNECT_BACKOFF_MULTIPLIER = 2;

/** Default signal values (calm state) - mirrors primitives.ts */
const createDefaultSignals = (): SignalMap => ({
  urgency: 0,
  confidence: 1,
  drift: 0,
  effort: 0,
  focus: 0,
  cost: 0,
  risk: 0, // derived: urgency * (1 - confidence)
});

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useSignalStream(options: UseSignalStreamOptions): UseSignalStreamResult {
  const {
    projectId,
    nodeIds,
    pollInterval = DEFAULT_POLL_INTERVAL,
    enabled = true,
  } = options;

  // State
  const [signals, setSignals] = useState<Record<string, SignalMap>>({});
  const [statuses, setStatuses] = useState<Record<string, NodeStatus>>({});
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  // Refs for cleanup and reconnection logic
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const pollIntervalRef = useRef<number | null>(null);
  const reconnectDelayRef = useRef(INITIAL_RECONNECT_DELAY);
  const isMountedRef = useRef(true);
  const nodeIdSetRef = useRef<Set<string>>(new Set());

  // Keep nodeIdSet in sync
  useEffect(() => {
    nodeIdSetRef.current = new Set(nodeIds);
  }, [nodeIds]);

  // Initialize signals for new node IDs
  useEffect(() => {
    setSignals((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const nodeId of nodeIds) {
        if (!(nodeId in next)) {
          next[nodeId] = createDefaultSignals();
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    setStatuses((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const nodeId of nodeIds) {
        if (!(nodeId in next)) {
          next[nodeId] = 'ok';
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [nodeIds]);

  // Compute derived signals (risk = urgency * (1 - confidence))
  const computeDerivedSignals = useCallback((base: Partial<SignalMap>): SignalMap => {
    const urgency = base.urgency ?? 0;
    const confidence = base.confidence ?? 1;
    return {
      urgency: base.urgency ?? 0,
      confidence: base.confidence ?? 1,
      drift: base.drift ?? 0,
      effort: base.effort ?? 0,
      focus: base.focus ?? 0,
      cost: base.cost ?? 0,
      risk: urgency * (1 - confidence),
    };
  }, []);

  // Handle incoming SSE event
  const handleEvent = useCallback(
    (event: SignalEvent) => {
      const { ref, payload, type } = event;

      // Filter events by subscribed node IDs
      if (ref.entity_type !== 'node' || !nodeIdSetRef.current.has(ref.entity_id)) {
        return;
      }

      const nodeId = ref.entity_id;

      if (type === 'signal_update' && payload.signals) {
        setSignals((prev) => {
          const current = prev[nodeId] ?? createDefaultSignals();
          const merged = { ...current, ...payload.signals };
          return {
            ...prev,
            [nodeId]: computeDerivedSignals(merged),
          };
        });
      }

      if (type === 'status_update' && payload.status) {
        setStatuses((prev) => ({
          ...prev,
          [nodeId]: payload.status!,
        }));
      }
    },
    [computeDerivedSignals]
  );

  // Connect to SSE stream
  const connect = useCallback(() => {
    if (!isMountedRef.current || !enabled || !projectId) {
      return;
    }

    // Close existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    // Clear any pending reconnect
    if (reconnectTimeoutRef.current) {
      window.clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    const url = `${API_BASE}/api/v1/live/stream?projectId=${encodeURIComponent(projectId)}`;

    try {
      const eventSource = new EventSource(url, { withCredentials: true });
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => {
        if (!isMountedRef.current) return;
        setIsConnected(true);
        setError(null);
        reconnectDelayRef.current = INITIAL_RECONNECT_DELAY;

        // Stop polling when SSE is connected
        if (pollIntervalRef.current) {
          window.clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }
      };

      eventSource.onmessage = (event) => {
        if (!isMountedRef.current) return;
        try {
          const data = JSON.parse(event.data) as SignalEvent;
          handleEvent(data);
        } catch (parseError) {
          console.warn('[useSignalStream] Failed to parse SSE event:', parseError);
        }
      };

      eventSource.onerror = () => {
        if (!isMountedRef.current) return;

        setIsConnected(false);
        eventSource.close();
        eventSourceRef.current = null;

        // Schedule reconnection with exponential backoff
        const delay = reconnectDelayRef.current;
        reconnectDelayRef.current = Math.min(
          delay * RECONNECT_BACKOFF_MULTIPLIER,
          MAX_RECONNECT_DELAY
        );

        setError(new Error(`SSE connection failed. Reconnecting in ${delay}ms...`));

        // Start polling as fallback
        startPolling();

        reconnectTimeoutRef.current = window.setTimeout(() => {
          connect();
        }, delay);
      };
    } catch (connectionError) {
      if (!isMountedRef.current) return;

      setIsConnected(false);
      setError(
        connectionError instanceof Error
          ? connectionError
          : new Error('Failed to establish SSE connection')
      );

      // Fallback to polling
      startPolling();
    }
  }, [enabled, projectId, handleEvent]);

  // Polling fallback
  const poll = useCallback(async () => {
    if (!isMountedRef.current || !projectId || nodeIds.length === 0) {
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE}/api/v1/projects/${encodeURIComponent(projectId)}/signals`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ nodeIds }),
        }
      );

      if (!response.ok) {
        throw new Error(`Poll failed: ${response.status}`);
      }

      const result = await response.json();
      const data = result.data as {
        signals: Record<string, Partial<SignalMap>>;
        statuses: Record<string, NodeStatus>;
      };

      if (!isMountedRef.current) return;

      if (data.signals) {
        setSignals((prev) => {
          const next = { ...prev };
          for (const [nodeId, signalData] of Object.entries(data.signals)) {
            if (nodeIdSetRef.current.has(nodeId)) {
              next[nodeId] = computeDerivedSignals(signalData);
            }
          }
          return next;
        });
      }

      if (data.statuses) {
        setStatuses((prev) => {
          const next = { ...prev };
          for (const [nodeId, status] of Object.entries(data.statuses)) {
            if (nodeIdSetRef.current.has(nodeId)) {
              next[nodeId] = status;
            }
          }
          return next;
        });
      }
    } catch (pollError) {
      console.warn('[useSignalStream] Poll failed:', pollError);
    }
  }, [projectId, nodeIds, computeDerivedSignals]);

  const startPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      return; // Already polling
    }

    // Immediate poll
    poll();

    // Schedule recurring polls
    pollIntervalRef.current = window.setInterval(poll, pollInterval);
  }, [poll, pollInterval]);

  // Manual reconnect
  const reconnect = useCallback(() => {
    reconnectDelayRef.current = INITIAL_RECONNECT_DELAY;
    setError(null);
    connect();
  }, [connect]);

  // Effect: manage connection lifecycle
  useEffect(() => {
    isMountedRef.current = true;

    if (enabled && projectId) {
      connect();
    }

    return () => {
      isMountedRef.current = false;

      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }

      if (reconnectTimeoutRef.current) {
        window.clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }

      if (pollIntervalRef.current) {
        window.clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [enabled, projectId, connect]);

  return {
    signals,
    statuses,
    isConnected,
    error,
    reconnect,
  };
}

'use client';

/**
 * useLiveTicker - SSE hook for live ticker updates
 *
 * Connects to /api/v1/live/stream SSE endpoint
 * Maintains a rolling buffer of the last 20 ticker items
 * Falls back to polling if SSE connection fails
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { createLiveStream, fetchLiveEvents } from '../api/client';
import type { LiveTickerItem } from '../api/types';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface UseLiveTickerOptions {
  /** Maximum items to keep in buffer (default: 20) */
  bufferSize?: number;
  /** Whether streaming is enabled (default: true) */
  enabled?: boolean;
  /** Fallback polling interval in ms (default: 10000) */
  pollInterval?: number;
}

export interface UseLiveTickerResult {
  /** Array of formatted ticker messages */
  items: string[];
  /** Raw ticker item data */
  rawItems: LiveTickerItem[];
  /** Whether SSE connection is established */
  isConnected: boolean;
  /** Current error if any */
  error: Error | null;
  /** Force reconnect to the stream */
  reconnect: () => void;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const DEFAULT_BUFFER_SIZE = 20;
const DEFAULT_POLL_INTERVAL = 10000;
const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;
const RECONNECT_BACKOFF_MULTIPLIER = 2;

// -----------------------------------------------------------------------------
// Event Formatting
// -----------------------------------------------------------------------------

function formatTickerMessage(item: LiveTickerItem): string {
  const prefix = getCategoryPrefix(item.category);
  return `${prefix} ${item.message}`;
}

function getCategoryPrefix(category: string): string {
  switch (category.toLowerCase()) {
    case 'alert':
      return 'ALERT:';
    case 'breaking':
      return 'BREAKING:';
    case 'milestone':
      return 'MILESTONE:';
    case 'new':
      return 'NEW:';
    case 'trend':
      return 'TREND:';
    default:
      return '';
  }
}

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useLiveTicker(
  options: UseLiveTickerOptions = {}
): UseLiveTickerResult {
  const {
    bufferSize = DEFAULT_BUFFER_SIZE,
    enabled = true,
    pollInterval = DEFAULT_POLL_INTERVAL,
  } = options;

  const [rawItems, setRawItems] = useState<LiveTickerItem[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const pollIntervalRef = useRef<number | null>(null);
  const reconnectDelayRef = useRef(INITIAL_RECONNECT_DELAY);
  const isMountedRef = useRef(true);
  const seenIdsRef = useRef<Set<string>>(new Set());

  // Compute formatted items from raw items
  const items = rawItems.map(formatTickerMessage);

  // Add item to buffer (with deduplication)
  const addItem = useCallback(
    (item: LiveTickerItem) => {
      if (seenIdsRef.current.has(item.id)) {
        return;
      }
      seenIdsRef.current.add(item.id);

      setRawItems((prev) => {
        const next = [item, ...prev];
        // Keep only last N items
        if (next.length > bufferSize) {
          // Remove oldest items from seen set
          const removed = next.slice(bufferSize);
          removed.forEach((r) => seenIdsRef.current.delete(r.id));
          return next.slice(0, bufferSize);
        }
        return next;
      });
    },
    [bufferSize]
  );

  // Poll for events (fallback)
  const poll = useCallback(async () => {
    if (!isMountedRef.current || !enabled) {
      return;
    }

    try {
      const events = await fetchLiveEvents(bufferSize);

      if (!isMountedRef.current) return;

      // Add new events (they come sorted by timestamp desc)
      events.reverse().forEach((event) => {
        addItem(event);
      });
    } catch (pollError) {
      console.warn('[useLiveTicker] Poll failed:', pollError);
    }
  }, [enabled, bufferSize, addItem]);

  // Start polling fallback
  const startPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      return; // Already polling
    }

    // Immediate poll
    poll();

    // Schedule recurring polls
    pollIntervalRef.current = window.setInterval(poll, pollInterval);
  }, [poll, pollInterval]);

  // Stop polling
  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  // Connect to SSE stream
  const connect = useCallback(() => {
    if (!isMountedRef.current || !enabled) {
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

    try {
      const eventSource = createLiveStream();
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => {
        if (!isMountedRef.current) return;
        setIsConnected(true);
        setError(null);
        reconnectDelayRef.current = INITIAL_RECONNECT_DELAY;

        // Stop polling when SSE is connected
        stopPolling();
      };

      eventSource.onmessage = (event) => {
        if (!isMountedRef.current) return;

        try {
          const data = JSON.parse(event.data) as LiveTickerItem;
          if (data.id && data.message) {
            addItem(data);
          }
        } catch (parseError) {
          console.warn('[useLiveTicker] Failed to parse SSE event:', parseError);
        }
      };

      // Handle live_event type
      eventSource.addEventListener('live_event', (event) => {
        if (!isMountedRef.current) return;

        try {
          const data = JSON.parse((event as MessageEvent).data) as LiveTickerItem;
          if (data.id && data.message) {
            addItem(data);
          }
        } catch (parseError) {
          console.warn('[useLiveTicker] Failed to parse live_event:', parseError);
        }
      });

      // Handle initial batch of events
      eventSource.addEventListener('connected', (event) => {
        if (!isMountedRef.current) return;

        try {
          const data = JSON.parse((event as MessageEvent).data) as {
            events?: LiveTickerItem[];
          };
          if (data.events) {
            // Add events in reverse order (oldest first)
            data.events.reverse().forEach((item) => {
              addItem(item);
            });
          }
        } catch (parseError) {
          console.warn('[useLiveTicker] Failed to parse connected event:', parseError);
        }
      });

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
  }, [enabled, addItem, startPolling, stopPolling]);

  // Manual reconnect
  const reconnect = useCallback(() => {
    reconnectDelayRef.current = INITIAL_RECONNECT_DELAY;
    setError(null);
    connect();
  }, [connect]);

  // Effect: manage connection lifecycle
  useEffect(() => {
    isMountedRef.current = true;

    if (enabled) {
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

      stopPolling();
    };
  }, [enabled, connect, stopPolling]);

  return {
    items,
    rawItems,
    isConnected,
    error,
    reconnect,
  };
}

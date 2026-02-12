'use client';

/**
 * useChannelStream - SSE hook for streaming channel events
 *
 * Connects to the appropriate SSE endpoint based on channel type:
 * - Run streams: /runs/{id}/stream
 * - Job streams: /ops/jobs/{id}/stream
 * - Workcell streams: /terminal/workcells/{id}/stream
 *
 * Handles reconnection with exponential backoff.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  createRunStream,
  createJobStream,
  createWorkcellStream,
  createExternalChannelStream,
} from '../api/client';
import type { StreamEvent, RunStreamEvent } from '../api/types';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export type ChannelType = 'run' | 'job' | 'workcell' | 'external';

export interface UseChannelStreamOptions {
  /** Type of channel to connect to */
  channelType?: ChannelType;
  /** Maximum events to keep in buffer (default: 100) */
  bufferSize?: number;
  /** Whether streaming is enabled (default: true when channelId is provided) */
  enabled?: boolean;
}

export interface UseChannelStreamResult {
  /** Buffer of stream events */
  events: StreamEvent[];
  /** Whether SSE connection is established */
  isConnected: boolean;
  /** Current error if any */
  error: Error | null;
  /** Clear the event buffer */
  clearEvents: () => void;
  /** Force reconnect to the stream */
  reconnect: () => void;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const DEFAULT_BUFFER_SIZE = 100;
const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;
const RECONNECT_BACKOFF_MULTIPLIER = 2;

// -----------------------------------------------------------------------------
// Event ID Generator
// -----------------------------------------------------------------------------

let eventIdCounter = 0;
function generateEventId(): string {
  return `evt-${++eventIdCounter}-${Date.now()}`;
}

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useChannelStream(
  channelId: string | null,
  options: UseChannelStreamOptions = {}
): UseChannelStreamResult {
  const {
    channelType = 'run',
    bufferSize = DEFAULT_BUFFER_SIZE,
    enabled = true,
  } = options;

  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectDelayRef = useRef(INITIAL_RECONNECT_DELAY);
  const isMountedRef = useRef(true);

  // Parse SSE event data into StreamEvent
  const parseEvent = useCallback((data: RunStreamEvent): StreamEvent | null => {
    const timestamp = Date.now();

    switch (data.type) {
      case 'log':
        if (data.data.log) {
          // Determine event type based on log content
          let type: StreamEvent['type'] = 'output';
          const log = data.data.log;

          if (log.startsWith('$') || log.startsWith('>')) {
            type = 'command';
          } else if (
            log.toLowerCase().includes('error') ||
            log.toLowerCase().includes('failed')
          ) {
            type = 'error';
          } else if (
            log.toLowerCase().includes('success') ||
            log.toLowerCase().includes('passed') ||
            log.toLowerCase().includes('complete')
          ) {
            type = 'success';
          } else if (
            log.startsWith('[') ||
            log.toLowerCase().includes('info')
          ) {
            type = 'info';
          }

          return {
            id: generateEventId(),
            timestamp,
            type,
            content: data.data.log,
          };
        }
        break;

      case 'status':
        return {
          id: generateEventId(),
          timestamp,
          type: 'info',
          content: `Status: ${data.data.status || 'unknown'}`,
        };

      case 'progress':
        if (data.data.progress !== undefined) {
          return {
            id: generateEventId(),
            timestamp,
            type: 'info',
            content: `Progress: ${Math.round(data.data.progress)}%`,
          };
        }
        break;

      case 'complete':
        return {
          id: generateEventId(),
          timestamp,
          type: 'success',
          content: data.data.message || 'Task completed',
        };

      case 'error':
        return {
          id: generateEventId(),
          timestamp,
          type: 'error',
          content: data.data.message || 'An error occurred',
        };
    }

    return null;
  }, []);

  // Add event to buffer
  const addEvent = useCallback(
    (event: StreamEvent) => {
      setEvents((prev) => {
        const next = [...prev, event];
        // Keep only last N events
        if (next.length > bufferSize) {
          return next.slice(-bufferSize);
        }
        return next;
      });
    },
    [bufferSize]
  );

  // Clear event buffer
  const clearEvents = useCallback(() => {
    setEvents([]);
  }, []);

  // Create EventSource based on channel type
  const createEventSource = useCallback(
    (id: string): EventSource => {
      switch (channelType) {
        case 'job':
          return createJobStream(id);
        case 'workcell':
          return createWorkcellStream(id);
        case 'external':
          return createExternalChannelStream(id);
        case 'run':
        default:
          return createRunStream(id);
      }
    },
    [channelType]
  );

  // Connect to SSE stream
  const connect = useCallback(() => {
    if (!isMountedRef.current || !enabled || !channelId) {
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
      const eventSource = createEventSource(channelId);
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => {
        if (!isMountedRef.current) return;
        setIsConnected(true);
        setError(null);
        reconnectDelayRef.current = INITIAL_RECONNECT_DELAY;

        // Add connection event
        addEvent({
          id: generateEventId(),
          timestamp: Date.now(),
          type: 'info',
          content: 'Connected to stream',
        });
      };

      eventSource.onmessage = (event) => {
        if (!isMountedRef.current) return;

        try {
          const data = JSON.parse(event.data) as RunStreamEvent;
          const streamEvent = parseEvent(data);
          if (streamEvent) {
            addEvent(streamEvent);
          }
        } catch (parseError) {
          console.warn('[useChannelStream] Failed to parse SSE event:', parseError);
        }
      };

      // Handle specific event types
      eventSource.addEventListener('log', (event) => {
        if (!isMountedRef.current) return;
        try {
          const data = JSON.parse((event as MessageEvent).data) as RunStreamEvent;
          const streamEvent = parseEvent(data);
          if (streamEvent) {
            addEvent(streamEvent);
          }
        } catch (parseError) {
          console.warn('[useChannelStream] Failed to parse log event:', parseError);
        }
      });

      eventSource.addEventListener('status', (event) => {
        if (!isMountedRef.current) return;
        try {
          const data = JSON.parse((event as MessageEvent).data) as RunStreamEvent;
          const streamEvent = parseEvent(data);
          if (streamEvent) {
            addEvent(streamEvent);
          }
        } catch (parseError) {
          console.warn('[useChannelStream] Failed to parse status event:', parseError);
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

        addEvent({
          id: generateEventId(),
          timestamp: Date.now(),
          type: 'error',
          content: `Connection lost. Reconnecting in ${Math.round(delay / 1000)}s...`,
        });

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
    }
  }, [enabled, channelId, createEventSource, parseEvent, addEvent]);

  // Store connect in a ref to avoid dependency issues
  const connectRef = useRef(connect);
  connectRef.current = connect;

  // Manual reconnect
  const reconnect = useCallback(() => {
    reconnectDelayRef.current = INITIAL_RECONNECT_DELAY;
    setError(null);
    connectRef.current();
  }, []);

  // Effect: manage connection lifecycle
  useEffect(() => {
    isMountedRef.current = true;

    if (enabled && channelId) {
      // Clear events when switching channels
      setEvents([]);
      connectRef.current();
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
    };
  }, [enabled, channelId]);

  return {
    events,
    isConnected,
    error,
    clearEvents,
    reconnect,
  };
}

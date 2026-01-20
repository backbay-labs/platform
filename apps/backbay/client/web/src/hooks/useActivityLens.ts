'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActivityLensPayload } from '@/types/activityLens';

export interface UseActivityLensOptions {
  enabled?: boolean;
  pollIntervalMs?: number;
  fallbackPayload?: ActivityLensPayload;
}

export interface UseActivityLensResult {
  payload: ActivityLensPayload | null;
  isLoading: boolean;
  error: Error | null;
  isLive: boolean;
  refresh: () => void;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? '';
const DEFAULT_POLL_INTERVAL_MS = 12000;
const DEFAULT_STREAM_PATH = '/api/lens/activity/stream?window=now';
const INITIAL_RECONNECT_DELAY = 1000;
const MAX_RECONNECT_DELAY = 30000;
const RECONNECT_BACKOFF_MULTIPLIER = 2;

export function useActivityLens(options: UseActivityLensOptions = {}): UseActivityLensResult {
  const { enabled = true, pollIntervalMs = DEFAULT_POLL_INTERVAL_MS, fallbackPayload } = options;

  const [payload, setPayload] = useState<ActivityLensPayload | null>(fallbackPayload ?? null);
  const [isLoading, setIsLoading] = useState(fallbackPayload == null);
  const [error, setError] = useState<Error | null>(null);
  const [isLive, setIsLive] = useState(false);

  const pollRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const payloadRef = useRef<ActivityLensPayload | null>(payload);
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<number | null>(null);
  const reconnectDelayRef = useRef(INITIAL_RECONNECT_DELAY);

  useEffect(() => {
    payloadRef.current = payload;
  }, [payload]);

  const fetchPayload = useCallback(async () => {
    if (!enabled) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const response = await fetch(`${API_BASE}/api/lens/activity`, {
        signal: controller.signal,
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error(`Activity lens fetch failed (${response.status})`);
      }

      const data = (await response.json()) as ActivityLensPayload;
      setPayload(data);
      setError(null);
    } catch (fetchError) {
      if ((fetchError as Error).name === 'AbortError') return;
      setError(fetchError as Error);
      if (!payloadRef.current && fallbackPayload) {
        setPayload(fallbackPayload);
      }
    } finally {
      setIsLoading(false);
    }
  }, [enabled, fallbackPayload]);

  const connectStream = useCallback(() => {
    if (!enabled || typeof window === 'undefined' || !window.EventSource) return;

    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    if (reconnectTimeoutRef.current) {
      window.clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    const url = `${API_BASE}${DEFAULT_STREAM_PATH}`;
    const eventSource = new EventSource(url, { withCredentials: true });
    eventSourceRef.current = eventSource;

    eventSource.onopen = () => {
      setIsLive(true);
      setError(null);
      reconnectDelayRef.current = INITIAL_RECONNECT_DELAY;
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };

    eventSource.addEventListener('window', (event) => {
      try {
        const data = JSON.parse((event as MessageEvent).data) as {
          windowId: string;
          window: ActivityLensPayload['windows'][keyof ActivityLensPayload['windows']];
        };
        setPayload((prev) => {
          const basePayload = prev ?? fallbackPayload;
          if (!basePayload) return prev;
          return {
            ...basePayload,
            windows: {
              ...basePayload.windows,
              [data.windowId]: data.window,
            },
          };
        });
      } catch (parseError) {
        console.warn('[useActivityLens] Failed to parse stream event:', parseError);
      }
    });

    eventSource.onerror = () => {
      setIsLive(false);
      eventSource.close();
      eventSourceRef.current = null;

      const nextDelay = Math.min(
        MAX_RECONNECT_DELAY,
        reconnectDelayRef.current * RECONNECT_BACKOFF_MULTIPLIER
      );
      reconnectDelayRef.current = nextDelay;

      reconnectTimeoutRef.current = window.setTimeout(connectStream, reconnectDelayRef.current);
    };
  }, [enabled, fallbackPayload]);

  useEffect(() => {
    if (!enabled) return;
    fetchPayload();
  }, [enabled, fetchPayload]);

  useEffect(() => {
    if (!enabled) return;
    connectStream();

    return () => {
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
      if (reconnectTimeoutRef.current) {
        window.clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, [connectStream, enabled]);

  useEffect(() => {
    if (!enabled || isLive || pollIntervalMs <= 0) return;
    pollRef.current = window.setInterval(fetchPayload, pollIntervalMs);

    return () => {
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [enabled, fetchPayload, isLive, pollIntervalMs]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const refresh = useCallback(() => {
    fetchPayload();
  }, [fetchPayload]);

  return { payload, isLoading, error, isLive, refresh };
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

export type KernelStatus = 'idle' | 'running' | 'error' | 'offline';

export interface KernelEvent {
  type: string;
  timestamp?: string | null;
  issueId?: string | null;
  issue_id?: string | null;
  data?: Record<string, unknown> | null;
}

export interface KernelState {
  healthy: boolean;
  issues?: { total: number; by_status?: Record<string, number> };
  stats?: Record<string, unknown>;
}

export interface KernelStreamOptions {
  issueId?: string;
  taskId?: string;
  eventType?: string;
  enabled?: boolean;
  maxEvents?: number;
}

const DEFAULT_KERNEL_BRIDGE_URL = process.env.NEXT_PUBLIC_KERNEL_BRIDGE_URL ?? '';
const STATUS_PATH = '/api/v1/kernel/status';
const EVENTS_STREAM_PATH = '/api/v1/kernel/events/stream';

function buildKernelUrl(path: string): string {
  if (!DEFAULT_KERNEL_BRIDGE_URL) return path;
  return new URL(path, DEFAULT_KERNEL_BRIDGE_URL).toString();
}

async function fetchJson<T>(path: string, signal?: AbortSignal): Promise<T | null> {
  try {
    const response = await fetch(buildKernelUrl(path), { signal });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function useKernelState(options: KernelStreamOptions = {}) {
  const { issueId, taskId, eventType, enabled = true, maxEvents = 25 } = options;
  const [status, setStatus] = useState<KernelState | null>(null);
  const [events, setEvents] = useState<KernelEvent[]>([]);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    fetchJson<KernelState>(STATUS_PATH, controller.signal).then((next) => {
      if (next) setStatus(next);
    });

    return () => {
      controller.abort();
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const params = new URLSearchParams();
    if (issueId) params.set('issue_id', issueId);
    if (taskId) params.set('task_id', taskId);
    if (eventType) params.set('type', eventType);

    const streamUrl = params.toString()
      ? `${EVENTS_STREAM_PATH}?${params.toString()}`
      : EVENTS_STREAM_PATH;

    const source = new EventSource(buildKernelUrl(streamUrl));
    source.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data) as KernelEvent;
        setEvents((prev) => {
          const next = [parsed, ...prev];
          return next.slice(0, maxEvents);
        });
      } catch {
        // ignore parse errors
      }
    };

    source.onerror = () => {
      // allow browser to retry
    };

    return () => {
      source.close();
    };
  }, [enabled, issueId, taskId, eventType, maxEvents]);

  const derivedStatus = useMemo<KernelStatus>(() => {
    if (!status) return 'offline';
    return status.healthy ? 'running' : 'error';
  }, [status]);

  return {
    status,
    events,
    derivedStatus,
  };
}

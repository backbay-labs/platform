'use client';

/**
 * useNpcChannels - Hook for fetching and combining NPC.TV channels
 *
 * Combines data from multiple BFF endpoints:
 * - /runs (active creator runs)
 * - /ops/jobs (active jobs)
 * - /terminal/workcells (available workcells)
 *
 * Polls every 5 seconds for updates.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  fetchActiveRuns,
  fetchOpsJobs,
  fetchWorkcells,
  fetchExternalChannelsAsNpc,
} from '../api/client';
import type { NpcChannel } from '../api/types';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface UseNpcChannelsOptions {
  /** Polling interval in milliseconds (default: 5000) */
  pollInterval?: number;
  /** Whether polling is enabled (default: true) */
  enabled?: boolean;
  /** Only include channels with these statuses (default: all) */
  statusFilter?: ('queued' | 'running' | 'completed' | 'failed' | 'cancelled')[];
}

export interface UseNpcChannelsResult {
  /** Combined list of channels from all sources */
  channels: NpcChannel[];
  /** Loading state for initial fetch */
  isLoading: boolean;
  /** Current error if any */
  error: Error | null;
  /** Manually trigger a refetch */
  refetch: () => Promise<void>;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const DEFAULT_POLL_INTERVAL = 5000;

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useNpcChannels(
  options: UseNpcChannelsOptions = {}
): UseNpcChannelsResult {
  const {
    pollInterval = DEFAULT_POLL_INTERVAL,
    enabled = true,
    statusFilter,
  } = options;

  const [channels, setChannels] = useState<NpcChannel[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const isMountedRef = useRef(true);
  const pollIntervalRef = useRef<number | null>(null);

  // Fetch and combine all channel sources
  const fetchChannels = useCallback(async () => {
    if (!enabled) return;

    try {
      // Fetch all sources in parallel (including external channels)
      const [runs, jobs, workcells, external] = await Promise.all([
        fetchActiveRuns(),
        fetchOpsJobs(),
        fetchWorkcells(),
        fetchExternalChannelsAsNpc(),
      ]);

      if (!isMountedRef.current) return;

      // Combine all channels
      let combined: NpcChannel[] = [...runs, ...jobs, ...workcells, ...external];

      // Apply status filter if provided
      if (statusFilter && statusFilter.length > 0) {
        combined = combined.filter((channel) =>
          statusFilter.includes(channel.status)
        );
      }

      // Sort: live/running channels first, then by update time (most recent first)
      combined.sort((a, b) => {
        const aLive = a.status === 'running' ? 0 : 1;
        const bLive = b.status === 'running' ? 0 : 1;
        if (aLive !== bLive) return aLive - bLive;
        const dateA = new Date(a.updatedAt).getTime();
        const dateB = new Date(b.updatedAt).getTime();
        return dateB - dateA;
      });

      // Deduplicate by ID (in case a workcell appears as a run too)
      const seen = new Set<string>();
      combined = combined.filter((channel) => {
        if (seen.has(channel.id)) {
          return false;
        }
        seen.add(channel.id);
        return true;
      });

      setChannels(combined);
      setError(null);
    } catch (err) {
      if (!isMountedRef.current) return;

      const fetchError =
        err instanceof Error ? err : new Error('Failed to fetch channels');
      setError(fetchError);
      console.error('[useNpcChannels] Fetch error:', fetchError);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [enabled, statusFilter]);

  // Manual refetch
  const refetch = useCallback(async () => {
    setIsLoading(true);
    await fetchChannels();
  }, [fetchChannels]);

  // Start polling
  const startPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      return; // Already polling
    }

    pollIntervalRef.current = window.setInterval(() => {
      fetchChannels();
    }, pollInterval);
  }, [fetchChannels, pollInterval]);

  // Stop polling
  const stopPolling = useCallback(() => {
    if (pollIntervalRef.current) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
  }, []);

  // Effect: initial fetch and polling
  useEffect(() => {
    isMountedRef.current = true;

    if (enabled) {
      // Initial fetch
      fetchChannels();

      // Start polling
      startPolling();
    }

    return () => {
      isMountedRef.current = false;
      stopPolling();
    };
  }, [enabled, fetchChannels, startPolling, stopPolling]);

  // Effect: restart polling when interval changes
  useEffect(() => {
    if (enabled && pollIntervalRef.current) {
      stopPolling();
      startPolling();
    }
  }, [pollInterval, enabled, startPolling, stopPolling]);

  return {
    channels,
    isLoading,
    error,
    refetch,
  };
}

'use client';

/**
 * useAgentHistory - Hook for fetching paginated stream history for an NPC.tv agent.
 *
 * Supports "load more" pagination via offset-based fetching.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchAgentHistory } from '../api/client';
import type { NpctvStreamHistoryEntry } from '../api/types';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface UseAgentHistoryResult {
  streams: NpctvStreamHistoryEntry[];
  isLoading: boolean;
  error: Error | null;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  retry: () => Promise<void>;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const PAGE_SIZE = 20;

// -----------------------------------------------------------------------------
// Hook
// -----------------------------------------------------------------------------

export function useAgentHistory(
  agentId: string | null,
  limit: number = PAGE_SIZE,
): UseAgentHistoryResult {
  const [streams, setStreams] = useState<NpctvStreamHistoryEntry[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [hasMore, setHasMore] = useState(true);

  const isMountedRef = useRef(true);
  const offsetRef = useRef(0);

  // Reset when agentId changes
  useEffect(() => {
    setStreams([]);
    setHasMore(true);
    setError(null);
    offsetRef.current = 0;
  }, [agentId]);

  const fetchPage = useCallback(
    async (offset: number, append: boolean) => {
      if (!agentId) return;

      try {
        setIsLoading(true);
        const data = await fetchAgentHistory(agentId, limit, offset);
        if (isMountedRef.current) {
          if (append) {
            setStreams((prev) => [...prev, ...data]);
          } else {
            setStreams(data);
          }
          setHasMore(data.length >= limit);
          setError(null);
          offsetRef.current = offset + data.length;
        }
      } catch (err) {
        if (isMountedRef.current) {
          setError(
            err instanceof Error
              ? err
              : new Error('Failed to fetch agent history'),
          );
        }
      } finally {
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      }
    },
    [agentId, limit],
  );

  // Initial fetch
  useEffect(() => {
    isMountedRef.current = true;

    if (agentId) {
      fetchPage(0, false);
    }

    return () => {
      isMountedRef.current = false;
    };
  }, [agentId, fetchPage]);

  const loadMore = useCallback(async () => {
    if (!hasMore || isLoading) return;
    await fetchPage(offsetRef.current, true);
  }, [hasMore, isLoading, fetchPage]);

  const retry = useCallback(async () => {
    offsetRef.current = 0;
    setError(null);
    await fetchPage(0, false);
  }, [fetchPage]);

  return { streams, isLoading, error, hasMore, loadMore, retry };
}

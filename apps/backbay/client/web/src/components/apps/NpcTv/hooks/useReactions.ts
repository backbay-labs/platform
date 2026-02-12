'use client';

/**
 * useReactions - Hook for reaction counts and sending reactions
 *
 * For external channels: fetches real counts from BFF and sends real reactions.
 * For other channel types: keeps local-only counts (existing behavior).
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  fetchReactionCounts,
  sendReaction as apiSendReaction,
} from '../api/client';
import type { NpctvReactionCounts, ChannelSource } from '../api/types';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface ReactionCounts {
  love: number;
  fire: number;
  clip: number;
}

export interface UseReactionsResult {
  /** Current reaction counts */
  counts: ReactionCounts;
  /** Send a reaction (optimistic update + API call for external) */
  react: (type: 'love' | 'fire' | 'clip') => void;
  /** Whether reactions are backed by real API data */
  isExternal: boolean;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const DEFAULT_COUNTS: ReactionCounts = { love: 247, fire: 89, clip: 0 };
const REFETCH_INTERVAL = 15_000; // 15 seconds

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useReactions(
  channelId: string | null,
  source: ChannelSource
): UseReactionsResult {
  const isExternal = source === 'external';

  const [counts, setCounts] = useState<ReactionCounts>(
    isExternal ? { love: 0, fire: 0, clip: 0 } : DEFAULT_COUNTS
  );

  const isMountedRef = useRef(true);
  const refetchIntervalRef = useRef<number | null>(null);

  // Fetch real counts for external channels
  useEffect(() => {
    isMountedRef.current = true;

    if (!channelId || !isExternal) {
      setCounts(DEFAULT_COUNTS);
      return;
    }

    // Reset to zero while loading
    setCounts({ love: 0, fire: 0, clip: 0 });

    async function load() {
      try {
        const data = await fetchReactionCounts(channelId!);
        if (isMountedRef.current) {
          setCounts(data);
        }
      } catch (err) {
        console.warn('[useReactions] Failed to fetch counts:', err);
      }
    }

    load();

    // Periodic refetch
    refetchIntervalRef.current = window.setInterval(load, REFETCH_INTERVAL);

    return () => {
      isMountedRef.current = false;
      if (refetchIntervalRef.current) {
        window.clearInterval(refetchIntervalRef.current);
        refetchIntervalRef.current = null;
      }
    };
  }, [channelId, isExternal]);

  // Send a reaction
  const react = useCallback(
    (type: 'love' | 'fire' | 'clip') => {
      // Optimistic update
      setCounts((prev) => ({
        ...prev,
        [type]: prev[type] + 1,
      }));

      // For external channels, also send to API
      if (channelId && isExternal) {
        apiSendReaction(channelId, type).catch((err) => {
          console.warn('[useReactions] Failed to send reaction:', err);
          // Rollback optimistic update
          setCounts((prev) => ({
            ...prev,
            [type]: Math.max(0, prev[type] - 1),
          }));
        });
      }
    },
    [channelId, isExternal]
  );

  return {
    counts,
    react,
    isExternal,
  };
}

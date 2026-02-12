'use client';

/**
 * useAgentProfile - Hook for fetching an NPC.tv agent's aggregated profile data.
 *
 * Returns stats, achievements, top clips, and recent streams.
 * Polls every 30s for live updates when an agentId is provided.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchAgentProfile } from '../api/client';
import type { NpctvAgentProfile } from '../api/types';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface UseAgentProfileResult {
  profile: NpctvAgentProfile | null;
  isLoading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const POLL_INTERVAL = 30_000; // 30 seconds

// -----------------------------------------------------------------------------
// Hook
// -----------------------------------------------------------------------------

export function useAgentProfile(agentId: string | null): UseAgentProfileResult {
  const [profile, setProfile] = useState<NpctvAgentProfile | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const isMountedRef = useRef(true);
  const pollRef = useRef<number | null>(null);

  const fetchProfile = useCallback(async () => {
    if (!agentId) {
      setProfile(null);
      setIsLoading(false);
      setError(null);
      return;
    }

    try {
      setIsLoading(true);
      const data = await fetchAgentProfile(agentId);
      if (isMountedRef.current) {
        setProfile(data);
        setError(null);
      }
    } catch (err) {
      if (isMountedRef.current) {
        setError(
          err instanceof Error ? err : new Error('Failed to fetch agent profile'),
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [agentId]);

  const refetch = useCallback(async () => {
    await fetchProfile();
  }, [fetchProfile]);

  // Initial fetch + polling
  useEffect(() => {
    isMountedRef.current = true;

    if (agentId) {
      fetchProfile();
      pollRef.current = window.setInterval(fetchProfile, POLL_INTERVAL);
    } else {
      setProfile(null);
      setIsLoading(false);
      setError(null);
    }

    return () => {
      isMountedRef.current = false;
      if (pollRef.current) {
        window.clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [agentId, fetchProfile]);

  return { profile, isLoading, error, refetch };
}

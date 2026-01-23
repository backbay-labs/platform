/**
 * useSwarmState - Hook for fetching and managing Swarm Waypoint state
 *
 * Provides reactive access to swarm episode data with automatic refresh
 * capabilities and live event subscription for real-time updates.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import type {
  SwarmWaypointState,
  SwarmEpisode,
  OutlierBeacon,
  FunnelGroup,
  ExemplarTraceRef,
} from "@/types";
import { getSwarmSummary } from "@/services/swarmService";

/**
 * Payload structure for live swarm update events from the kernel
 */
export interface SwarmUpdatePayload {
  episodes?: SwarmEpisode[];
  outlierBeacons?: OutlierBeacon[];
  funnelGroups?: FunnelGroup[];
  exemplars?: ExemplarTraceRef[];
  currentTime?: number;
}

export interface UseSwarmStateResult {
  state: SwarmWaypointState | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  isSubscribed: boolean;
  lastUpdateTime: number | null;
}

const DEFAULT_LIMIT_EVENTS = 500;
const MAX_EPISODES_LIMIT = 10000;
const SWARM_UPDATE_EVENT = "kernel:swarm:update";

// Retry configuration for subscription failures
const MAX_RETRY_ATTEMPTS = 3;
const INITIAL_RETRY_DELAY_MS = 1000;
const SUBSCRIPTION_DEBOUNCE_MS = 100;

/**
 * Merge funnel groups by id, replacing existing with incoming
 */
function mergeFunnelGroups(
  existing: FunnelGroup[],
  incoming?: FunnelGroup[]
): FunnelGroup[] {
  if (!incoming || incoming.length === 0) return existing;
  const map = new Map(existing.map((g) => [g.id, g]));
  for (const group of incoming) {
    map.set(group.id, group);
  }
  return Array.from(map.values());
}

/**
 * Deduplicate episodes by id and enforce maximum limit
 */
function deduplicateAndLimitEpisodes(
  existing: SwarmEpisode[],
  incoming?: SwarmEpisode[]
): SwarmEpisode[] {
  if (!incoming || incoming.length === 0) return existing;

  const existingIds = new Set(existing.map((e) => e.id));
  const newEpisodes = incoming.filter((e) => !existingIds.has(e.id));
  const combined = [...existing, ...newEpisodes];

  // Enforce maximum limit by removing oldest episodes
  if (combined.length > MAX_EPISODES_LIMIT) {
    return combined.slice(combined.length - MAX_EPISODES_LIMIT);
  }
  return combined;
}

/**
 * Deduplicate outlier beacons by id
 */
function deduplicateBeacons(
  existing: OutlierBeacon[],
  incoming?: OutlierBeacon[]
): OutlierBeacon[] {
  if (!incoming || incoming.length === 0) return existing;

  const existingIds = new Set(existing.map((b) => b.id));
  const newBeacons = incoming.filter((b) => !existingIds.has(b.id));
  return [...existing, ...newBeacons];
}

/**
 * Deduplicate exemplars by id
 */
function deduplicateExemplars(
  existing: ExemplarTraceRef[],
  incoming?: ExemplarTraceRef[]
): ExemplarTraceRef[] {
  if (!incoming || incoming.length === 0) return existing;

  const existingIds = new Set(existing.map((e) => e.id));
  const newExemplars = incoming.filter((e) => !existingIds.has(e.id));
  return [...existing, ...newExemplars];
}

export function useSwarmState(projectRoot: string): UseSwarmStateResult {
  const [state, setState] = useState<SwarmWaypointState | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [lastUpdateTime, setLastUpdateTime] = useState<number | null>(null);

  // Use ref to track subscription error for debugging
  const subscriptionErrorRef = useRef<string | null>(null);
  // Prevent race condition with rapid isLive toggles
  const isSubscribingRef = useRef(false);
  // Track retry attempts for exponential backoff
  const retryAttemptsRef = useRef(0);
  // Store cleanup function reference for proper teardown
  const unlistenRef = useRef<(() => void) | null>(null);

  const refresh = useCallback(async () => {
    if (!projectRoot) {
      setState(null);
      setIsLoading(false);
      setError(null);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const data = await getSwarmSummary({
        projectRoot,
        limitEvents: DEFAULT_LIMIT_EVENTS,
      });
      setState(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to fetch swarm data";
      setError(message);
      setState(null);
    } finally {
      setIsLoading(false);
    }
  }, [projectRoot]);

  // Fetch on mount and when projectRoot changes
  useEffect(() => {
    refresh();
  }, [refresh]);

  // Live subscription effect with debouncing and retry logic
  useEffect(() => {
    // Only subscribe when in live mode
    if (!state?.isLive) {
      // Clean up any existing subscription
      if (unlistenRef.current) {
        unlistenRef.current();
        unlistenRef.current = null;
      }
      setIsSubscribed(false);
      isSubscribingRef.current = false;
      retryAttemptsRef.current = 0;
      return;
    }

    let cancelled = false;
    let retryTimeoutId: ReturnType<typeof setTimeout> | null = null;
    let debounceTimeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanupSubscription = () => {
      if (unlistenRef.current) {
        unlistenRef.current();
        unlistenRef.current = null;
      }
    };

    const subscribe = async () => {
      // Prevent multiple concurrent subscription attempts
      if (isSubscribingRef.current) {
        return;
      }

      isSubscribingRef.current = true;

      try {
        // Clean up any existing subscription before creating a new one
        cleanupSubscription();

        const nextUnlisten = await listen<SwarmUpdatePayload>(
          SWARM_UPDATE_EVENT,
          (event) => {
            const payload = event.payload;

            setState((prev) => {
              if (!prev) return prev;

              return {
                ...prev,
                episodes: deduplicateAndLimitEpisodes(prev.episodes, payload.episodes),
                outlierBeacons: deduplicateBeacons(prev.outlierBeacons, payload.outlierBeacons),
                funnelGroups: mergeFunnelGroups(prev.funnelGroups, payload.funnelGroups),
                exemplars: deduplicateExemplars(prev.exemplars, payload.exemplars),
                currentTime: payload.currentTime ?? prev.currentTime,
              };
            });

            setLastUpdateTime(Date.now());
          }
        );

        if (cancelled) {
          nextUnlisten();
          isSubscribingRef.current = false;
          return;
        }

        unlistenRef.current = nextUnlisten;
        setIsSubscribed(true);
        subscriptionErrorRef.current = null;
        retryAttemptsRef.current = 0; // Reset retry count on success
        isSubscribingRef.current = false;
      } catch (err) {
        isSubscribingRef.current = false;
        const errorMessage =
          err instanceof Error ? err.message : "Failed to subscribe to swarm updates";
        subscriptionErrorRef.current = errorMessage;
        console.error("Swarm subscription error:", errorMessage);
        setIsSubscribed(false);

        // Implement retry with exponential backoff
        if (!cancelled && retryAttemptsRef.current < MAX_RETRY_ATTEMPTS) {
          const delay = INITIAL_RETRY_DELAY_MS * Math.pow(2, retryAttemptsRef.current);
          retryAttemptsRef.current += 1;
          console.log(
            `Retrying swarm subscription (attempt ${retryAttemptsRef.current}/${MAX_RETRY_ATTEMPTS}) in ${delay}ms`
          );
          retryTimeoutId = setTimeout(() => {
            if (!cancelled) {
              subscribe();
            }
          }, delay);
        } else if (retryAttemptsRef.current >= MAX_RETRY_ATTEMPTS) {
          // Surface error to user after all retries exhausted
          setError(`Swarm subscription failed after ${MAX_RETRY_ATTEMPTS} attempts: ${errorMessage}`);
        }
      }
    };

    // Debounce subscription to prevent rapid toggling issues
    debounceTimeoutId = setTimeout(() => {
      if (!cancelled) {
        subscribe();
      }
    }, SUBSCRIPTION_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      if (debounceTimeoutId) {
        clearTimeout(debounceTimeoutId);
      }
      if (retryTimeoutId) {
        clearTimeout(retryTimeoutId);
      }
      cleanupSubscription();
      setIsSubscribed(false);
      isSubscribingRef.current = false;
    };
  }, [state?.isLive]);

  return {
    state,
    isLoading,
    error,
    refresh,
    isSubscribed,
    lastUpdateTime,
  };
}

export default useSwarmState;

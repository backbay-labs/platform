'use client';

/**
 * useNpctvVideo - Hook for fetching LiveKit video tokens for NPC.tv channels
 *
 * When an external channel has video available (indicated by videoConfig in
 * channel metadata), this hook fetches a subscriber-only viewer token from
 * the BFF so the VideoStreamPlayer can connect.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { fetchViewerVideoToken } from '../api/client';
import type { VideoStreamConfig } from '../types';
import type { ChannelSource } from '../api/types';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface UseNpctvVideoOptions {
  /** The channel source type — video is only available on external channels */
  channelSource?: ChannelSource;
  /** Whether the channel has video metadata (from channel listing) */
  hasVideoMetadata?: boolean;
  /** Whether the hook is enabled (default: true) */
  enabled?: boolean;
}

export interface UseNpctvVideoResult {
  /** LiveKit video config (url + token) for the VideoStreamPlayer */
  videoConfig: VideoStreamConfig | null;
  /** Whether the token is currently being fetched */
  isLoading: boolean;
  /** Error from the last fetch attempt */
  error: Error | null;
  /** Manually refetch the video token */
  refetch: () => Promise<void>;
}

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useNpctvVideo(
  channelId: string | null,
  options: UseNpctvVideoOptions = {},
): UseNpctvVideoResult {
  const {
    channelSource = 'run',
    hasVideoMetadata = false,
    enabled = true,
  } = options;

  const [videoConfig, setVideoConfig] = useState<VideoStreamConfig | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const isMountedRef = useRef(true);
  const lastChannelIdRef = useRef<string | null>(null);

  // Determine whether we should attempt to fetch a video token.
  // Video is available when:
  //  1. We have a channel ID
  //  2. The channel is external (registered via NPC.tv module)
  //  3. Channel metadata indicates video is available
  //  4. The hook is enabled
  const shouldFetch =
    enabled &&
    channelId !== null &&
    channelSource === 'external' &&
    hasVideoMetadata;

  const fetchToken = useCallback(async () => {
    if (!channelId) return;

    setIsLoading(true);
    setError(null);

    try {
      const result = await fetchViewerVideoToken(channelId);
      if (!isMountedRef.current) return;

      setVideoConfig({ url: result.url, token: result.token });
    } catch (err) {
      if (!isMountedRef.current) return;

      const fetchError =
        err instanceof Error ? err : new Error('Failed to fetch video token');
      setError(fetchError);
      setVideoConfig(null);
      console.warn('[useNpctvVideo] Token fetch failed:', fetchError);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  }, [channelId]);

  const refetch = useCallback(async () => {
    await fetchToken();
  }, [fetchToken]);

  // Fetch token when channel changes and video is available
  useEffect(() => {
    isMountedRef.current = true;

    // Reset when channel changes
    if (lastChannelIdRef.current !== channelId) {
      setVideoConfig(null);
      setError(null);
      lastChannelIdRef.current = channelId;
    }

    if (shouldFetch) {
      fetchToken();
    } else {
      setVideoConfig(null);
    }

    return () => {
      isMountedRef.current = false;
    };
  }, [channelId, shouldFetch, fetchToken]);

  return {
    videoConfig,
    isLoading,
    error,
    refetch,
  };
}

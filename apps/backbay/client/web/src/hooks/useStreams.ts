// apps/backbay/client/web/src/hooks/useStreams.ts

import { useCallback, useEffect } from "react";
import { useStreamStore } from "../state/streamStore";
import { streamApi } from "../lib/api/stream";
import type { StreamCategory, LiveStream, GoLiveOptions } from "../types/stream";

/**
 * Hook for discovering live streams
 */
export function useLiveStreams(params?: { category?: StreamCategory }) {
  const {
    liveStreams,
    isLoadingStreams,
    streamsError,
    setLiveStreams,
    setStreamsLoading,
    setStreamsError,
    getFilteredStreams,
  } = useStreamStore();

  const fetchStreams = useCallback(async () => {
    setStreamsLoading(true);
    setStreamsError(null);

    try {
      const { streams } = await streamApi.listLive({
        category: params?.category,
        limit: 50,
      });
      setLiveStreams(streams);
    } catch (error) {
      setStreamsError(error instanceof Error ? error.message : "Failed to load streams");
    } finally {
      setStreamsLoading(false);
    }
  }, [params?.category, setLiveStreams, setStreamsLoading, setStreamsError]);

  useEffect(() => {
    fetchStreams();
  }, [fetchStreams]);

  return {
    streams: params?.category ? getFilteredStreams() : liveStreams,
    isLoading: isLoadingStreams,
    error: streamsError,
    refetch: fetchStreams,
  };
}

/**
 * Hook for current stream playback
 */
export function useStreamPlayer() {
  const {
    currentStream,
    playbackState,
    setCurrentStream,
    setPlaybackState,
  } = useStreamStore();

  const watchStream = useCallback(
    async (did: string) => {
      setPlaybackState("loading");
      try {
        const stream = await streamApi.getStream(did);
        setCurrentStream(stream);
        setPlaybackState("playing");
      } catch (error) {
        setPlaybackState("error");
        throw error;
      }
    },
    [setCurrentStream, setPlaybackState]
  );

  const stopWatching = useCallback(() => {
    setCurrentStream(null);
    setPlaybackState("idle");
  }, [setCurrentStream, setPlaybackState]);

  return {
    currentStream,
    playbackState,
    watchStream,
    stopWatching,
  };
}

/**
 * Hook for stream chat
 */
export function useStreamChat(did: string | null) {
  const {
    chatMessages,
    isLoadingChat,
    setChatMessages,
    addChatMessage,
    setChatLoading,
  } = useStreamStore();

  const fetchMessages = useCallback(async () => {
    if (!did) return;

    setChatLoading(true);
    try {
      const { messages } = await streamApi.getChatMessages(did);
      setChatMessages(messages);
    } catch (error) {
      console.error("Failed to fetch chat messages:", error);
    } finally {
      setChatLoading(false);
    }
  }, [did, setChatMessages, setChatLoading]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const sendMessage = useCallback(
    async (text: string, replyTo?: string) => {
      if (!did) return;

      try {
        const message = await streamApi.sendChatMessage(did, text, replyTo);
        addChatMessage(message);
        return message;
      } catch (error) {
        console.error("Failed to send message:", error);
        throw error;
      }
    },
    [did, addChatMessage]
  );

  return {
    messages: chatMessages,
    isLoading: isLoadingChat,
    sendMessage,
    refetch: fetchMessages,
  };
}

/**
 * Hook for following streamers
 */
export function useStreamFollowing() {
  const { following, follow, unfollow, isFollowing, getLiveFollowing } =
    useStreamStore();

  return {
    following,
    liveFollowing: getLiveFollowing(),
    follow,
    unfollow,
    isFollowing,
  };
}

/**
 * Hook for going live (Phase 3)
 */
export function useGoLive() {
  const goLive = useCallback(async (options: GoLiveOptions) => {
    return streamApi.goLive(options);
  }, []);

  const endStream = useCallback(async (streamId: string) => {
    return streamApi.endStream(streamId);
  }, []);

  return {
    goLive,
    endStream,
  };
}

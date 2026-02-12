'use client';

/**
 * useChat - Hook for real-time chat on NPC.TV channels
 *
 * For external channels: connects to the NPC.tv chat SSE stream and
 * fetches/sends real messages via the BFF API.
 * For other channel types: returns empty state (chat not supported yet).
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  fetchChat,
  sendChat as apiSendChat,
  createChatStream,
} from '../api/client';
import type { NpctvChatMessage, ChannelSource } from '../api/types';

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

export interface ChatMessage {
  id: string;
  author: string;
  content: string;
  isAgent: boolean;
  createdAt: string;
}

export interface UseChatResult {
  /** Chat messages (newest last) */
  messages: ChatMessage[];
  /** Whether SSE chat stream is connected */
  isConnected: boolean;
  /** Send a message to the channel */
  sendMessage: (content: string) => Promise<void>;
  /** Whether chat is supported for this channel type */
  isSupported: boolean;
}

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const INITIAL_FETCH_LIMIT = 50;

// -----------------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------------

function mapApiMessage(msg: NpctvChatMessage): ChatMessage {
  return {
    id: msg.id,
    author: msg.author,
    content: msg.content,
    isAgent: msg.isAgent,
    createdAt: msg.createdAt,
  };
}

// -----------------------------------------------------------------------------
// Hook Implementation
// -----------------------------------------------------------------------------

export function useChat(
  channelId: string | null,
  source: ChannelSource
): UseChatResult {
  const isSupported = source === 'external';

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isConnected, setIsConnected] = useState(false);

  const eventSourceRef = useRef<EventSource | null>(null);
  const isMountedRef = useRef(true);

  // Fetch initial messages
  useEffect(() => {
    isMountedRef.current = true;

    if (!channelId || !isSupported) {
      setMessages([]);
      setIsConnected(false);
      return;
    }

    let cancelled = false;

    async function loadInitial() {
      try {
        const apiMessages = await fetchChat(channelId!, INITIAL_FETCH_LIMIT);
        if (!cancelled && isMountedRef.current) {
          setMessages(apiMessages.map(mapApiMessage));
        }
      } catch (err) {
        console.warn('[useChat] Failed to fetch initial messages:', err);
      }
    }

    loadInitial();

    return () => {
      cancelled = true;
    };
  }, [channelId, isSupported]);

  // Connect to chat SSE stream
  useEffect(() => {
    if (!channelId || !isSupported) {
      return;
    }

    // Close any existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }

    try {
      const es = createChatStream(channelId);
      eventSourceRef.current = es;

      es.onopen = () => {
        if (isMountedRef.current) {
          setIsConnected(true);
        }
      };

      es.onmessage = (event) => {
        if (!isMountedRef.current) return;
        try {
          const data = JSON.parse(event.data);

          if (data.type === 'chat' && data.message) {
            const msg = mapApiMessage(data.message as NpctvChatMessage);
            setMessages((prev) => {
              // Deduplicate by ID
              if (prev.some((m) => m.id === msg.id)) return prev;
              const next = [...prev, msg];
              // Keep last 200 messages
              return next.length > 200 ? next.slice(-200) : next;
            });
          }
        } catch (parseErr) {
          console.warn('[useChat] Failed to parse SSE event:', parseErr);
        }
      };

      es.onerror = () => {
        if (isMountedRef.current) {
          setIsConnected(false);
        }
        // EventSource will auto-reconnect
      };
    } catch (err) {
      console.warn('[useChat] Failed to create chat stream:', err);
      setIsConnected(false);
    }

    // H12: Do NOT set isMountedRef.current = false here — that would cause
    // new SSE messages to be ignored after channel change. Only the unmount
    // effect should clear it.
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
    };
  }, [channelId, isSupported]);

  // Reset mounted ref on unmount only
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Send a message
  const sendMessage = useCallback(
    async (content: string) => {
      if (!channelId || !isSupported || !content.trim()) return;

      try {
        const sent = await apiSendChat(channelId, 'viewer', content.trim());
        const msg = mapApiMessage(sent);

        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      } catch (err) {
        console.error('[useChat] Failed to send message:', err);
        throw err;
      }
    },
    [channelId, isSupported]
  );

  return {
    messages,
    isConnected,
    sendMessage,
    isSupported,
  };
}

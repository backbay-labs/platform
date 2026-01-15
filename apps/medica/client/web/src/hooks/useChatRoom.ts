"use client";

import { useEffect, useMemo, useState } from "react";
import { useActor } from "@/lib/rivetClient";
import type {
  ChatMessage,
  ChatMessagePayload,
  ChatParticipant,
  ChatRoomState,
  RoomKind,
  TypingState,
} from "@/types/comms";

interface UseChatRoomOptions {
  roomId: string;
  kind: RoomKind;
  title?: string;
  description?: string;
  currentUserId: string;
  loadOnMount?: boolean;
  enabled?: boolean;
}

export interface UseChatRoomResult {
  roomId: string;
  kind: RoomKind;
  messages: ChatMessage[];
  participants: ChatParticipant[];
  typing: TypingState[];
  isLoading: boolean;
  isConnected: boolean;
  isConnecting: boolean;
  isDisconnected: boolean;
  error?: Error;
  sendMessage: (text: string) => void;
  sendPayload: (payload: ChatMessagePayload) => void;
  setTyping: (isTyping: boolean) => void;
  join: () => void;
  leave: () => void;
  actor: ReturnType<typeof useActor>;
}

export function useChatRoom(options: UseChatRoomOptions): UseChatRoomResult {
  const {
    roomId,
    kind,
    title,
    description,
    currentUserId,
    loadOnMount = true,
    enabled = true,
  } = options;

  const [state, setState] = useState<ChatRoomState>({
    roomId,
    kind,
    title,
    description,
    participants: [],
    messages: [],
    typing: [],
  });
  const [error, setError] = useState<Error | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(true);

  const actor = useActor({
    name: "chatRoom",
    key: [roomId],
  });

  // Room snapshot updates.
  actor.useEvent("roomUpdated", (next: ChatRoomState) => {
    setState((prev) => ({
      ...prev,
      ...next,
      messages: next.messages ?? prev.messages,
    }));
    setIsLoading(false);
    setIsConnecting(false);
  });

  // New message created.
  actor.useEvent("messageCreated", (message: ChatMessage) => {
    setState((prev) => {
      // Reconcile optimistic message by clientId when present.
      if (message.clientId) {
        const optimisticIdx = prev.messages.findIndex(
          (m) => m.clientId && m.clientId === message.clientId
        );
        if (optimisticIdx !== -1) {
          const nextMessages = [...prev.messages];
          nextMessages[optimisticIdx] = { ...message };
          return { ...prev, messages: nextMessages };
        }
      }

      return { ...prev, messages: [...prev.messages, message] };
    });
  });

  actor.useEvent("messageUpdated", (message: ChatMessage) => {
    setState((prev) => {
      const idx = prev.messages.findIndex((m) => m.id === message.id);
      if (idx === -1) return prev;
      const nextMessages = [...prev.messages];
      nextMessages[idx] = message;
      return { ...prev, messages: nextMessages };
    });
  });

  actor.useEvent("historyLoaded", (history: ChatMessage[]) => {
    setState((prev) => ({
      ...prev,
      messages: [...history].sort((a, b) => a.createdAt - b.createdAt),
    }));
    setIsLoading(false);
    setIsConnecting(false);
  });

  actor.useEvent("typingUpdated", (typing: TypingState[]) => {
    setState((prev) => ({ ...prev, typing }));
  });

  useEffect(() => {
    if (!enabled || !roomId) {
      // Clear state when disabled to avoid leaking previous room data.
      setState({
        roomId,
        kind,
        title,
        description,
        participants: [],
        messages: [],
        typing: [],
      });
      setIsLoading(false);
      setIsConnecting(false);
      return;
    }

    const initRoom = async () => {
      try {
        actor.connection?.init({ roomId, kind, title, description });
        actor.connection?.join({ userId: currentUserId });
        if (loadOnMount) {
          actor.connection?.loadHistory({ limit: 50 });
        }
      } catch (err) {
        setError(err as Error);
        setIsLoading(false);
      }
    };

    initRoom();

    return () => {
      actor.connection?.leave({ userId: currentUserId });
    };
  }, [
    actor.connection,
    currentUserId,
    roomId,
    kind,
    title,
    description,
    loadOnMount,
    enabled,
  ]);

  const sendPayload = (payload: ChatMessagePayload) => {
    if (!enabled) return;
    const clientId = `client-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    // Optimistic append.
    const optimistic: ChatMessage = {
      id: clientId,
      clientId,
      roomId,
      senderId: currentUserId,
      payload,
      createdAt: Date.now(),
    };
    setState((prev) => ({ ...prev, messages: [...prev.messages, optimistic] }));
    try {
      actor.connection?.sendMessage({
        userId: currentUserId,
        clientId,
        payload,
      });
    } catch (err) {
      setError(err as Error);
    }
  };

  const sendMessage = (text: string) =>
    sendPayload({
      type: "text",
      text,
    });

  const setTyping = (isTyping: boolean) => {
    actor.connection?.setTyping({ userId: currentUserId, isTyping });
  };

  const join = () => actor.connection?.join({ userId: currentUserId });
  const leave = () => actor.connection?.leave({ userId: currentUserId });

  const isConnected = useMemo(() => Boolean(actor.connection), [actor.connection]);
  const isDisconnected = useMemo(
    () => !isConnecting && !isConnected,
    [isConnecting, isConnected]
  );

  return {
    roomId,
    kind,
    messages: state.messages,
    participants: state.participants,
    typing: state.typing,
    isLoading,
    isConnected,
    isConnecting,
    isDisconnected,
    error,
    sendMessage,
    sendPayload,
    setTyping,
    join,
    leave,
    actor,
  };
}

"use client";

import { useEffect, useState } from "react";
import { useActor } from "@/lib/rivetClient";
import type { Message, RealmParticipant } from "@/rivet/registry";

interface UseCommsChannelProps {
  channelId: string;
  userId: string;
}

export function useCommsChannel({ channelId, userId }: UseCommsChannelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [participants, setParticipants] = useState<RealmParticipant[]>([]);

  const actor = useActor({
    // Legacy actor; prefer useChatRoom + name: "chatRoom" going forward.
    name: "commsChannel",
    key: ["channel", channelId],
  });

  // Listen for new messages
  actor.useEvent("message", (newMessage: Message) => {
    setMessages((prev) => [...prev, newMessage]);
  });

  // Listen for presence updates
  actor.useEvent("presenceUpdated", (updatedParticipants: RealmParticipant[]) => {
    setParticipants(updatedParticipants);
  });

  // Join on mount, leave on unmount
  useEffect(() => {
    actor.connection?.join({ userId });

    return () => {
      actor.connection?.leave({ userId });
    };
  }, [actor.connection, userId]);

  const sendMessage = (text: string) => {
    actor.connection?.sendMessage({ channelId, userId, text });
  };

  return {
    messages,
    participants,
    sendMessage,
    actor,
  };
}

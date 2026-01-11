"use client";

import { useEffect, useMemo, useState } from "react";
import { useActor } from "@/lib/rivetClient";
import type {
  LobbyActorState,
  LobbyMember,
  LobbyState,
  LobbyStatus,
  LobbyType,
} from "@/types/comms";

interface UseLobbyOptions {
  lobbyId: string;
  name?: string;
  type: LobbyType;
  missionId?: string;
  realmId?: string;
  syndicateId?: string;
  currentUserId: string;
  role?: LobbyMember["role"];
}

export interface UseLobbyResult {
  lobby: LobbyActorState | null;
  isLoading: boolean;
  isConnected: boolean;
  isConnecting: boolean;
  isDisconnected: boolean;
  error?: Error;
  roamFocus?: LobbyState["roamFocus"];
  activeMediaRoomId?: string;
  join: () => void;
  leave: () => void;
  setReady: (ready: boolean) => void;
  setStatus: (status: LobbyStatus) => void;
  updateMetadata: (
    input: Partial<Pick<LobbyState, "name" | "missionId" | "realmId" | "syndicateId">>
  ) => void;
  setMediaState: (
    input: { activeMediaRoomId?: string; currentPresenterId?: string }
  ) => void;
  setRoamFocus: (roamFocus: LobbyState["roamFocus"]) => void;
  actor: ReturnType<typeof useActor>;
}

export function useLobby(options: UseLobbyOptions): UseLobbyResult {
  const {
    lobbyId,
    name,
    type,
    missionId,
    realmId,
    syndicateId,
    currentUserId,
    role = "member",
  } = options;

  const [lobby, setLobby] = useState<LobbyActorState | null>(null);
  const [error, setError] = useState<Error | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(true);

  const actor = useActor({
    name: "lobby",
    key: [lobbyId],
  });

  actor.useEvent("lobbyUpdated", (state: LobbyActorState) => {
    setLobby(state);
    setIsLoading(false);
    setIsConnecting(false);
  });
  actor.useEvent("memberJoined", ({ member }: { lobbyId: string; member: LobbyMember }) => {
    setLobby((prev) =>
      prev
        ? {
            ...prev,
            members: prev.members.some((m) => m.userId === member.userId)
              ? prev.members
              : [...prev.members, member],
          }
        : prev
    );
  });
  actor.useEvent("memberLeft", ({ userId }: { lobbyId: string; userId: string }) => {
    setLobby((prev) =>
      prev ? { ...prev, members: prev.members.filter((m) => m.userId !== userId) } : prev
    );
  });
  actor.useEvent(
    "readyStateChanged",
    ({ member }: { lobbyId: string; member: LobbyMember }) => {
      setLobby((prev) => {
        if (!prev) return prev;
        const idx = prev.members.findIndex((m) => m.userId === member.userId);
        if (idx === -1) return prev;
        const nextMembers = [...prev.members];
        nextMembers[idx] = member;
        return { ...prev, members: nextMembers };
      });
    }
  );
  actor.useEvent("statusChanged", ({ status }: { lobbyId: string; status: LobbyStatus }) => {
    setLobby((prev) => (prev ? { ...prev, status } : prev));
  });
  actor.useEvent(
    "mediaStateChanged",
    ({
      activeMediaRoomId,
      currentPresenterId,
    }: {
      lobbyId: string;
      activeMediaRoomId?: string;
      currentPresenterId?: string;
    }) => {
      setLobby((prev) =>
        prev ? { ...prev, activeMediaRoomId, currentPresenterId } : prev
      );
    }
  );
  actor.useEvent(
    "focusChanged",
    ({ roamFocus }: { lobbyId: string; roamFocus?: LobbyState["roamFocus"] }) => {
      setLobby((prev) => (prev ? { ...prev, roamFocus } : prev));
    }
  );

  useEffect(() => {
    const initAndJoin = async () => {
      try {
        actor.connection?.init({
          id: lobbyId,
          name: name ?? lobbyId,
          type,
          hostId: currentUserId,
          missionId,
          realmId,
          syndicateId,
        });
        actor.connection?.join({ userId: currentUserId, role });
      } catch (err) {
        setError(err as Error);
        setIsLoading(false);
      }
    };

    initAndJoin();

    return () => {
      actor.connection?.leave({ userId: currentUserId });
    };
  }, [
    actor.connection,
    lobbyId,
    name,
    type,
    currentUserId,
    missionId,
    realmId,
    syndicateId,
    role,
  ]);

  const join = () => actor.connection?.join({ userId: currentUserId, role });
  const leave = () => actor.connection?.leave({ userId: currentUserId });
  const setReady = (ready: boolean) => {
    try {
      actor.connection?.setReady({ userId: currentUserId, ready });
    } catch (err) {
      setError(err as Error);
    }
  };
  const setStatus = (status: LobbyStatus) => {
    try {
      actor.connection?.setStatus({ status });
    } catch (err) {
      setError(err as Error);
    }
  };
  const updateMetadata = (
    input: Partial<Pick<LobbyState, "name" | "missionId" | "realmId" | "syndicateId">>
  ) => {
    try {
      actor.connection?.updateMetadata(input);
    } catch (err) {
      setError(err as Error);
    }
  };
  const setMediaState = (input: {
    activeMediaRoomId?: string;
    currentPresenterId?: string;
  }) => {
    try {
      actor.connection?.setMediaState(input);
    } catch (err) {
      setError(err as Error);
    }
  };
  const setRoamFocus = (roamFocus: LobbyState["roamFocus"]) => {
    try {
      actor.connection?.setRoamFocus({ roamFocus });
    } catch (err) {
      setError(err as Error);
    }
  };

  const isConnected = useMemo(() => Boolean(actor.connection), [actor.connection]);
  const isDisconnected = useMemo(
    () => !isConnecting && !isConnected,
    [isConnecting, isConnected]
  );

  return {
    lobby,
    isLoading,
    isConnected,
    isConnecting,
    isDisconnected,
    error,
    join,
    leave,
    setReady,
    setStatus,
    updateMetadata,
    setMediaState,
    setRoamFocus,
    actor,
  };
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useActor } from "@/lib/rivetClient";
import type { UserPresence, UserSessionActorState } from "@/types/comms";

interface UseUserSessionOptions {
  userId: string;
}

export interface UseUserSessionResult {
  session: UserSessionActorState | null;
  isConnected: boolean;
  isConnecting: boolean;
  isDisconnected: boolean;
  error?: Error;
  setPresence: (presence: UserPresence) => void;
  joinRoom: (roomId: string) => void;
  leaveRoom: (roomId: string) => void;
  setActiveLobby: (lobbyId?: string) => void;
  setActiveRealm: (realmId?: string) => void;
  actor: ReturnType<typeof useActor>;
}

export function useUserSession({ userId }: UseUserSessionOptions): UseUserSessionResult {
  const [session, setSession] = useState<UserSessionActorState | null>(null);
  const [error, setError] = useState<Error | undefined>();
  const [isConnecting, setIsConnecting] = useState(true);

  const actor = useActor({
    name: "userSession",
    key: [userId],
  });

  actor.useEvent("sessionUpdated", (state: UserSessionActorState) => {
    setSession(state);
    setIsConnecting(false);
  });
  actor.useEvent(
    "presenceChanged",
    ({ presence }: { userId: string; presence: UserPresence }) => {
      setSession((prev) => (prev ? { ...prev, presence } : prev));
      setIsConnecting(false);
    }
  );

  useEffect(() => {
    try {
      actor.connection?.connect({ userId });
      setIsConnecting(true);
    } catch (err) {
      setError(err as Error);
      setIsConnecting(false);
    }

    return () => {
      actor.connection?.disconnect();
    };
  }, [actor.connection, userId]);

  const setPresence = useCallback(
    (presence: UserPresence) => actor.connection?.setPresence({ presence }),
    [actor.connection]
  );
  const joinRoom = useCallback(
    (roomId: string) => actor.connection?.joinRoom({ roomId }),
    [actor.connection]
  );
  const leaveRoom = useCallback(
    (roomId: string) => actor.connection?.leaveRoom({ roomId }),
    [actor.connection]
  );
  const setActiveLobby = useCallback(
    (lobbyId?: string) => actor.connection?.setActiveLobby({ lobbyId }),
    [actor.connection]
  );
  const setActiveRealm = useCallback(
    (realmId?: string) => actor.connection?.setActiveRealm({ realmId }),
    [actor.connection]
  );

  const isConnected = useMemo(() => Boolean(actor.connection), [actor.connection]);
  const isDisconnected = useMemo(
    () => !isConnecting && !isConnected,
    [isConnecting, isConnected]
  );

  return {
    session,
    isConnected,
    isConnecting,
    isDisconnected,
    error,
    setPresence,
    joinRoom,
    leaveRoom,
    setActiveLobby,
    setActiveRealm,
    actor,
  };
}

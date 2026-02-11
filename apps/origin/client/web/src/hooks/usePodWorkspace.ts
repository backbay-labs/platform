"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useActor } from "@/lib/rivetClient";
import type {
  PodMemberPresence,
  PodWorkspaceActorState,
  PodWorkspacePatch,
  PodWorkspaceProposal,
} from "@/types/pods";
import type { GliaWorkspaceState } from "@/compat/oos-stubs";

interface UsePodWorkspaceOptions {
  podId: string;
  currentUserId: string;
  displayName: string;
  enabled?: boolean;
}

export interface UsePodWorkspaceResult {
  pod: PodWorkspaceActorState | null;
  isLoading: boolean;
  isConnected: boolean;
  isConnecting: boolean;
  isDisconnected: boolean;
  error?: Error;
  join: () => void;
  leave: () => void;
  proposePatch: (patch: PodWorkspacePatch) => void;
  applyProposal: (proposalId: string) => void;
  denyProposal: (proposalId: string) => void;
  publishSharedWorkspace: (workspace: GliaWorkspaceState) => void;
  actor: ReturnType<typeof useActor>;
}

export function usePodWorkspace(options: UsePodWorkspaceOptions): UsePodWorkspaceResult {
  const { podId, currentUserId, displayName, enabled = true } = options;

  const [pod, setPod] = useState<PodWorkspaceActorState | null>(null);
  const [error, setError] = useState<Error | undefined>();
  const [isLoading, setIsLoading] = useState(true);
  const [isConnecting, setIsConnecting] = useState(true);

  const actor = useActor({
    name: "podWorkspace",
    key: [podId],
  });

  actor.useEvent("podWorkspaceUpdated", (state: PodWorkspaceActorState) => {
    setPod(state);
    setIsLoading(false);
    setIsConnecting(false);
  });

  actor.useEvent("presenceUpdated", (members: PodMemberPresence[]) => {
    setPod((prev) => (prev ? { ...prev, members } : prev));
  });

  actor.useEvent("proposalCreated", (proposal: PodWorkspaceProposal) => {
    setPod((prev) =>
      prev
        ? prev.proposals.some((p) => p.id === proposal.id)
          ? prev
          : { ...prev, proposals: [...prev.proposals, proposal] }
        : prev
    );
  });

  actor.useEvent("proposalUpdated", (proposal: PodWorkspaceProposal) => {
    setPod((prev) => {
      if (!prev) return prev;
      const idx = prev.proposals.findIndex((p) => p.id === proposal.id);
      if (idx === -1) return prev;
      const next = [...prev.proposals];
      next[idx] = proposal;
      return { ...prev, proposals: next };
    });
  });

  useEffect(() => {
    if (!enabled || !podId) {
      setPod(null);
      setIsLoading(false);
      setIsConnecting(false);
      return;
    }

    const initAndJoin = async () => {
      try {
        actor.connection?.init({ podId });
        actor.connection?.join({ userId: currentUserId, displayName });
      } catch (err) {
        setError(err as Error);
        setIsLoading(false);
        setIsConnecting(false);
      }
    };

    initAndJoin();

    return () => {
      actor.connection?.leave({ userId: currentUserId });
    };
  }, [actor.connection, currentUserId, displayName, enabled, podId]);

  const join = useCallback(() => {
    actor.connection?.join({ userId: currentUserId, displayName });
  }, [actor.connection, currentUserId, displayName]);

  const leave = useCallback(() => {
    actor.connection?.leave({ userId: currentUserId });
  }, [actor.connection, currentUserId]);

  const proposePatch = useCallback(
    (patch: PodWorkspacePatch) => {
      try {
        actor.connection?.proposePatch({ userId: currentUserId, displayName, patch });
      } catch (err) {
        setError(err as Error);
      }
    },
    [actor.connection, currentUserId, displayName]
  );

  const applyProposal = useCallback(
    (proposalId: string) => {
      try {
        actor.connection?.applyProposal({ userId: currentUserId, proposalId });
      } catch (err) {
        setError(err as Error);
      }
    },
    [actor.connection, currentUserId]
  );

  const denyProposal = useCallback(
    (proposalId: string) => {
      try {
        actor.connection?.denyProposal({ userId: currentUserId, proposalId });
      } catch (err) {
        setError(err as Error);
      }
    },
    [actor.connection, currentUserId]
  );

  const publishSharedWorkspace = useCallback(
    (workspace: GliaWorkspaceState) => {
      try {
        actor.connection?.publishSharedWorkspace({ userId: currentUserId, workspace });
      } catch (err) {
        setError(err as Error);
      }
    },
    [actor.connection, currentUserId]
  );

  const isConnected = useMemo(() => Boolean(actor.connection), [actor.connection]);
  const isDisconnected = useMemo(
    () => !isConnecting && !isConnected,
    [isConnecting, isConnected]
  );

  return {
    pod,
    isLoading,
    isConnected,
    isConnecting,
    isDisconnected,
    error,
    join,
    leave,
    proposePatch,
    applyProposal,
    denyProposal,
    publishSharedWorkspace,
    actor,
  };
}

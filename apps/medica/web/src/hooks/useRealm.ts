"use client";

import { useState } from "react";
import { useActor } from "@/lib/rivetClient";
import type { RealmParticipant } from "@/rivet/registry";

interface UseRealmProps {
  realmId: string;
  userId: string;
}

interface RealmState {
  realmId: string | null;
  name: string;
  participants: RealmParticipant[];
  pinnedMissionIds: string[];
}

export function useRealm({ realmId, userId }: UseRealmProps) {
  const [realmState, setRealmState] = useState<RealmState>({
    realmId: null,
    name: "",
    participants: [],
    pinnedMissionIds: [],
  });

  const actor = useActor({
    name: "realm",
    key: [realmId],
  });

  // Listen for realm updates
  actor.useEvent("realmUpdated", (updatedState: RealmState) => {
    setRealmState(updatedState);
  });

  const init = (name: string = "Default Realm") => {
    actor.connection?.init({ realmId, name });
  };

  const join = () => {
    actor.connection?.join({ userId });
  };

  const leave = () => {
    actor.connection?.leave({ userId });
  };

  const pinMission = (missionId: string) => {
    actor.connection?.pinMission({ missionId });
  };

  const unpinMission = (missionId: string) => {
    actor.connection?.unpinMission({ missionId });
  };

  return {
    realmState,
    init,
    join,
    leave,
    pinMission,
    unpinMission,
    actor,
  };
}

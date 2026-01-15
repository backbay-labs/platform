"use client";

/**
 * @deprecated This hook was designed for pod mission sync but is not currently used.
 * The new mission runtime uses @oos/ui MissionRuntimeProvider with local persistence.
 * This hook may be repurposed for pod event relay in v0.2 if needed.
 * See: docs/MISSION_INTEGRATION_SPEC.md Section 6.4 "Mission events syncing"
 */

import { useState } from "react";
import { useActor } from "@/lib/rivetClient";
import type { MissionStep } from "@/rivet/registry";

interface UseMissionSessionProps {
  missionId: string;
  userId: string;
}

interface MissionState {
  missionId: string | null;
  userId: string | null;
  status: "idle" | "running" | "paused" | "completed";
  currentStepId: string | null;
  steps: MissionStep[];
  startedAt: number | null;
  completedAt: number | null;
}

export function useMissionSession({
  missionId,
  userId,
}: UseMissionSessionProps) {
  const [missionState, setMissionState] = useState<MissionState>({
    missionId: null,
    userId: null,
    status: "idle",
    currentStepId: null,
    steps: [],
    startedAt: null,
    completedAt: null,
  });

  const actor = useActor({
    name: "missionSession",
    key: [userId, missionId],
  });

  // Listen for mission updates
  actor.useEvent("missionUpdated", (updatedState: MissionState) => {
    setMissionState(updatedState);
  });

  const start = (steps: MissionStep[]) => {
    actor.connection?.start({ missionId, userId, steps });
  };

  const advanceStep = () => {
    actor.connection?.advanceStep();
  };

  const pause = () => {
    actor.connection?.pause();
  };

  const resume = () => {
    actor.connection?.resume();
  };

  return {
    missionState,
    start,
    advanceStep,
    pause,
    resume,
    actor,
  };
}

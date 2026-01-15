import { describe, expect, it } from "vitest";

import { selectMissionState, useMissionStore } from "@/state/missionStore";

describe("missionStore", () => {
  it("sets active mission id", () => {
    const { setActiveMission } = useMissionStore.getState();
    setActiveMission("mission-1");
    expect(useMissionStore.getState().activeMissionId).toBe("mission-1");
  });

  it("ensures per-mission state and updates view mode", () => {
    const missionId = "mission-2";
    const { setViewMode } = useMissionStore.getState();
    setViewMode(missionId, "CONSOLE");
    const state = useMissionStore.getState().byMissionId[missionId];
    expect(state.viewMode).toBe("CONSOLE");
    expect(state.activeMediaPane).toBe("mission");
  });

  it("touches console timestamps", () => {
    const missionId = "mission-3";
    const { touchConsole, markConsoleOpened } = useMissionStore.getState();
    markConsoleOpened(missionId);
    touchConsole(missionId);
    const state = useMissionStore.getState().byMissionId[missionId];
    expect(state.consoleOpenedAt).toBeTypeOf("number");
    expect(state.consoleLastAction).toBeTypeOf("number");
  });

  it("selects mission state with defaults when mission is missing", () => {
    const state = useMissionStore.getState();
    const missionState = selectMissionState(state, "missing");
    expect(missionState.viewMode).toBe("HUD_FOCUS");
    expect(missionState.portalState).toBe("UNLOCKED");
    expect(missionState.agentModeUi).toBe("COPILOT");
  });

  it("resets console timers", () => {
    const missionId = "mission-4";
    const { touchConsole, markConsoleOpened, resetConsoleTimers } = useMissionStore.getState();
    markConsoleOpened(missionId);
    touchConsole(missionId);
    resetConsoleTimers(missionId);
    const state = useMissionStore.getState().byMissionId[missionId];
    expect(state.consoleOpenedAt).toBeNull();
    expect(state.consoleLastAction).toBeNull();
  });
});

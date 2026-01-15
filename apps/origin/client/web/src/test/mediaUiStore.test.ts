import { afterEach, describe, expect, it } from "vitest";

import { useMediaUiStore } from "@/state/mediaUiStore";

describe("mediaUiStore", () => {
  afterEach(() => {
    useMediaUiStore.setState((state) => ({
      ...state,
      defaultMicOn: true,
      defaultCameraOn: false,
      defaultScreenShareOn: false,
      autoJoinPreferred: false,
      rememberDefaults: false,
      lastMediaContext: undefined,
      lastDevices: undefined,
    }));
  });

  it("initializes with default media preferences", () => {
    const state = useMediaUiStore.getState();
    expect(state.defaultMicOn).toBe(true);
    expect(state.defaultCameraOn).toBe(false);
    expect(state.autoJoinPreferred).toBe(false);
  });

  it("updates default mic preference", () => {
    const { setDefaultMicOn } = useMediaUiStore.getState();
    setDefaultMicOn(false);
    expect(useMediaUiStore.getState().defaultMicOn).toBe(false);
  });
});

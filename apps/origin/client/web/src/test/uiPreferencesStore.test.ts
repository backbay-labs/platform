import { afterEach, describe, expect, it } from "vitest";

import { useUiPreferencesStore } from "@/state/uiPreferencesStore";

describe("uiPreferencesStore", () => {
  afterEach(() => {
    useUiPreferencesStore.setState((state) => ({
      ...state,
      themeVariant: "default",
      reducedMotion: false,
      showHints: true,
      media: { showAdvancedControls: false },
      focusMode: false,
      doNotDisturb: false,
    }));
  });

  it("initializes with default preferences", () => {
    const state = useUiPreferencesStore.getState();
    expect(state.themeVariant).toBe("default");
    expect(state.reducedMotion).toBe(false);
    expect(state.media.showAdvancedControls).toBe(false);
    expect(state.focusMode).toBe(false);
    expect(state.doNotDisturb).toBe(false);
  });

  it("updates theme and media preferences", () => {
    const { setThemeVariant, setMediaPreferences, setFocusMode, setDoNotDisturb } =
      useUiPreferencesStore.getState();
    setThemeVariant("neon");
    setMediaPreferences({ showAdvancedControls: true });
    setFocusMode(true);
    setDoNotDisturb(true);
    const state = useUiPreferencesStore.getState();
    expect(state.themeVariant).toBe("neon");
    expect(state.media.showAdvancedControls).toBe(true);
    expect(state.focusMode).toBe(true);
    expect(state.doNotDisturb).toBe(true);
  });
});

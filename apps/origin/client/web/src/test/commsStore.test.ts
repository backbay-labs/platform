import { describe, expect, it } from "vitest";

import { useCommsStore } from "@/state/commsStore";

describe("commsStore", () => {
  it("initializes with default shield settings", () => {
    const state = useCommsStore.getState();
    expect(state.shieldSettings.who).toBe("all");
    expect(state.shieldSettings.events).toBe(true);
  });

  it("sets selected pod and circle", () => {
    const { setSelectedCircle, setSelectedPod } = useCommsStore.getState();
    setSelectedCircle("circle-1");
    setSelectedPod("pod-1");
    const state = useCommsStore.getState();
    expect(state.selectedCircleId).toBe("circle-1");
    expect(state.selectedPodId).toBe("pod-1");
  });

  it("toggles media expanded per pod", () => {
    const { toggleMediaExpanded } = useCommsStore.getState();
    toggleMediaExpanded("pod-1");
    expect(useCommsStore.getState().mediaExpandedByPodId["pod-1"]).toBe(true);
    toggleMediaExpanded("pod-1");
    expect(useCommsStore.getState().mediaExpandedByPodId["pod-1"]).toBe(false);
  });
});


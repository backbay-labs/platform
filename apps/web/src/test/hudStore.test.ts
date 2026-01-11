import { describe, expect, it } from "vitest";

import { useHudStore, type HudStore } from "@/state/hudStore";

describe("hudStore", () => {
  it("initializes with default state", () => {
    const state = useHudStore.getState();
    expect(state.sidebarOpen).toBe(false);
    expect(state.activeRealmId).toBe("outora");
    expect(state.dockCapsules).toEqual([]);
  });

  it("updates sidebarOpen via setSidebarOpen", () => {
    useHudStore.setState((prev: HudStore) => ({ ...prev, sidebarOpen: false }), true);
    useHudStore.getState().setSidebarOpen(true);
    expect(useHudStore.getState().sidebarOpen).toBe(true);
  });

  it("opens and closes shelf", () => {
    const { openShelf, closeShelf } = useHudStore.getState();
    openShelf("signals");
    expect(useHudStore.getState().dockShelf.isOpen).toBe(true);
    closeShelf();
    expect(useHudStore.getState().dockShelf.isOpen).toBe(false);
  });

  it("minimizes a capsule by setting isMinimized", () => {
    useHudStore.setState(
      (prev: HudStore) => ({
        ...prev,
        dockCapsules: [
          {
            id: "cap-1",
            kind: "thread",
            title: "Thread",
            badgeCount: 0,
            anchor: "right",
            sourceId: "t-1",
            viewMode: "expanded",
            isMinimized: false,
            isPinned: true,
          },
        ],
      }),
      true
    );

    useHudStore.getState().minimizeCapsule("cap-1");
    expect(useHudStore.getState().dockCapsules[0]?.isMinimized).toBe(true);
  });
});

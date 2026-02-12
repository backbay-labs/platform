import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@backbay/glia", () => {
  return {
    PixelCanvas: () => <div data-testid="pixelated-canvas" />,
  };
});

import type { SessionItem } from "@/components/layout/SessionRail";

const { SessionRail } = await import("@/components/layout/SessionRail");

const baseProps = {
  sessions: [] as SessionItem[],
  signals: { notificationCount: 0, unreadMessagesCount: 0 },
  user: { name: "Guest" },
  capsuleTabs: [],
};

describe("SessionRail HUD layout", () => {
  afterEach(() => cleanup());

  it("renders mission dock and status pod capsules", () => {
    render(<SessionRail {...baseProps} sidebarOpen={false} />);
    expect(screen.getByTestId("mission-dock")).toBeTruthy();
    expect(screen.getByTestId("status-pod")).toBeTruthy();
  });

  it("reserves sidebar space when collapsed", () => {
    render(<SessionRail {...baseProps} sidebarOpen={false} />);
    expect(screen.getByTestId("session-rail").style.left).toBe("56px");
  });

  it("reserves sidebar space when expanded", () => {
    render(<SessionRail {...baseProps} sidebarOpen />);
    expect(screen.getByTestId("session-rail").style.left).toBe("280px");
  });

  it("shows docking seam only when expanded", () => {
    const { rerender } = render(<SessionRail {...baseProps} sidebarOpen={false} />);
    expect(screen.queryByTestId("session-rail-seam")).toBeNull();

    rerender(<SessionRail {...baseProps} sidebarOpen />);
    expect(screen.getByTestId("session-rail-seam")).toBeTruthy();
  });

  it("toggles the shelf closed when clicking the active mode", () => {
    const onCloseShelf = vi.fn();
    render(
      <SessionRail
        {...baseProps}
        sidebarOpen
        shelfState={{ isOpen: true, mode: "signals" }}
        onCloseShelf={onCloseShelf}
      />
    );
    fireEvent.click(screen.getByTitle("Notifications"));
    expect(onCloseShelf).toHaveBeenCalledTimes(1);
  });

  it("switches the shelf mode when clicking another icon", () => {
    const onOpenNotifications = vi.fn();
    render(
      <SessionRail
        {...baseProps}
        sidebarOpen
        shelfState={{ isOpen: true, mode: "comms" }}
        onOpenNotifications={onOpenNotifications}
      />
    );
    fireEvent.click(screen.getByTitle("Notifications"));
    expect(onOpenNotifications).toHaveBeenCalledTimes(1);
  });
});

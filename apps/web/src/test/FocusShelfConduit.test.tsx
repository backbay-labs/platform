import { cleanup, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@oos/ui", () => {
  return {
    PixelatedCanvas: () => <div data-testid="pixelated-canvas" />,
  };
});

vi.mock("@/state/uiPreferencesStore", () => {
  return {
    useUiPreferencesStore: (selector: any) =>
      selector({
        focusMode: "balanced",
        doNotDisturb: false,
        setFocusMode: vi.fn(),
        setDoNotDisturb: vi.fn(),
      }),
  };
});

const { FocusShelf } = await import("@/components/dock/DockSystem");

describe("FocusShelf conduit seam", () => {
  afterEach(() => cleanup());

  const baseProps = {
    notifications: [],
    threads: [],
    user: { name: "Tester" },
    onClose: vi.fn(),
    onPopToCapsule: vi.fn(),
  };

  it("renders the conduit seam only when the shelf is open", () => {
    const { rerender } = render(
      <FocusShelf {...baseProps} state={{ isOpen: false, mode: "signals" }} />
    );
    expect(screen.queryByTestId("focus-shelf-conduit")).toBeNull();

    rerender(<FocusShelf {...baseProps} state={{ isOpen: true, mode: "signals" }} />);
    expect(screen.getByTestId("focus-shelf-conduit")).toBeTruthy();
  });
});


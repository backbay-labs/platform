import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@backbay/glia", () => {
  return {
    PixelCanvas: () => <div data-testid="pixelated-canvas" />,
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

  it("pops signals into compact, minimized capsules by default", () => {
    const onPopToCapsule = vi.fn();
    render(
      <FocusShelf
        {...baseProps}
        state={{ isOpen: true, mode: "signals" }}
        notifications={[
          {
            id: "sig-1",
            kind: "system",
            title: "Alert Feed",
            preview: "Heads up",
            createdAt: "now",
            unread: true,
          },
        ]}
        onPopToCapsule={onPopToCapsule}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /pop out/i }));

    expect(onPopToCapsule).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "signal",
        viewMode: "compact",
        isMinimized: true,
      })
    );
  });
});

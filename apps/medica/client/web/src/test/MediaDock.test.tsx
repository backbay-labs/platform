import React from "react";
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { describe, expect, it, vi, afterEach } from "vitest";
import { MediaDock } from "../components/media/MediaDock";
import { useMediaRoom } from "../hooks/useMediaRoom";

vi.mock("../hooks/useMediaRoom");

afterEach(() => {
  cleanup();
});

const useMediaRoomMock = vi.mocked(useMediaRoom);

function mockHookState(state: Partial<ReturnType<typeof useMediaRoom>>) {
  useMediaRoomMock.mockReturnValue({
    status: "idle",
    error: null,
    participants: [],
    videoTracks: [],
    audioTracks: [],
    isMicOn: true,
    isCameraOn: false,
    isScreenSharing: false,
    join: vi.fn(),
    leave: vi.fn(),
    toggleMic: vi.fn(),
    toggleCamera: vi.fn(),
    toggleScreenShare: vi.fn(),
    retry: vi.fn(),
    mediaRoomId: "pod:123",
    ...state,
  });
}

describe("MediaDock", () => {
  it("shows idle state and triggers join", () => {
    const join = vi.fn();
    mockHookState({ status: "idle", join });

    render(<MediaDock kind="pod" podId="123" />);

    expect(screen.getByText(/idle/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /join/i }));
    expect(join).toHaveBeenCalled();
  });

  it("shows connected state and allows leave", () => {
    const leave = vi.fn();
    mockHookState({ status: "connected", leave });

    render(<MediaDock kind="mission" missionId="m1" />);

    expect(screen.getByText(/on frequency/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /leave/i }));
    expect(leave).toHaveBeenCalled();
  });

  it("toggles mic", () => {
    const toggleMic = vi.fn();
    mockHookState({ status: "connected", toggleMic });

    render(<MediaDock kind="lobby" lobbyId="l1" />);

    const micButtons = screen.getAllByRole("button", { name: /mic/i });
    fireEvent.click(micButtons[0]);
    expect(toggleMic).toHaveBeenCalled();
  });

  it("shows retry on error state", () => {
    const retry = vi.fn();
    mockHookState({ status: "error", retry, error: new Error("fail") });

    render(<MediaDock kind="pod" podId="123" />);

    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    expect(retry).toHaveBeenCalled();
  });
});

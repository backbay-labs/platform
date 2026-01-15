import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RoomMediaPane } from "../components/media/RoomMediaPane";
import type { MediaRoomController } from "../hooks/useMediaRoom";

function createController(
  overrides: Partial<MediaRoomController> = {}
): MediaRoomController {
  return {
    status: "connected",
    error: null,
    participants: [],
    videoTracks: [],
    audioTracks: [],
    isMicOn: true,
    isCameraOn: false,
    isScreenSharing: false,
    mediaRoomId: "pod:1",
    join: async () => {},
    leave: async () => {},
    toggleMic: async () => {},
    toggleCamera: async () => {},
    toggleScreenShare: async () => {},
    retry: async () => {},
    ...overrides,
  };
}

describe("RoomMediaPane", () => {
  it("renders screen share info", () => {
    const controller = createController({
      participants: [
        {
          userId: "user-1",
          role: "speaker",
          isInMediaRoom: true,
          isMuted: false,
          isCameraOn: true,
          isScreenSharing: true,
        },
      ],
      videoTracks: [
        {
          id: "track-1",
          participantId: "user-1",
          participantName: "User 1",
          kind: "screen",
          isLocal: false,
          isMuted: false,
          attach: () => {},
          detach: () => {},
        },
      ],
    });
    render(<RoomMediaPane controller={controller} kind="pod" podId="pod-1" />);
    expect(screen.getByText(/is presenting/i)).toBeTruthy();
  });
});

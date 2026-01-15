import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommsDetailPanel } from "../components/comms/CommsDetailPanel";
import { pods, people, messages } from "../components/comms/data";
import type { MediaRoomController } from "../hooks/useMediaRoom";
import { useCommsStore } from "@/state/commsStore";

vi.mock("../components/media/MediaDock", () => ({
  MediaDock: (props: any) => (
    <div data-testid="media-dock">
      dock-{props.kind}-{props.podId ?? props.missionId ?? props.lobbyId}
    </div>
  ),
}));

vi.mock("../components/media/RoomMediaPane", () => ({
  RoomMediaPane: () => <div data-testid="room-media-pane" />,
}));

// Ensure React is available for classic JSX transform in tests
(globalThis as any).React = React;

function createMockMediaController(): MediaRoomController {
  return {
    status: "connected",
    error: null,
    participants: [],
    videoTracks: [],
    audioTracks: [],
    isMicOn: true,
    isCameraOn: false,
    isScreenSharing: false,
    mediaRoomId: "pod:pod1",
    join: vi.fn(),
    leave: vi.fn(),
    toggleMic: vi.fn(),
    toggleCamera: vi.fn(),
    toggleScreenShare: vi.fn(),
    retry: vi.fn(),
  };
}

describe("CommsDetailPanel", () => {
  const pod = pods[0];
  beforeEach(() => {
    useCommsStore.setState((state) => ({
      ...state,
      selectedCircleId: null,
      selectedPodId: null,
      shieldSettings: {
        who: "all",
        events: true,
        mentions: true,
        emergency: true,
      },
      activeTabByPodId: {},
      mediaExpandedByPodId: {},
    }));
  });

  it("renders MediaDock in call tab for selected pod", () => {
    const mockController = createMockMediaController();
    render(
      <CommsDetailPanel
        pod={pod}
        people={people}
        messages={messages}
        participants={[]}
        mediaProps={{ kind: "pod", podId: pod.id }}
        mediaController={mockController}
      />
    );

    fireEvent.click(screen.getAllByRole("button", { name: /call/i })[0]);

    expect(screen.getByTestId("media-dock").textContent).toContain(
      `pod-${pod.id}`
    );
  });

  it("shows expand placeholder button in call tab", () => {
    const mockController = createMockMediaController();
    render(
      <CommsDetailPanel
        pod={pod}
        people={people}
        messages={messages}
        participants={[]}
        mediaProps={{ kind: "pod", podId: pod.id }}
        mediaController={mockController}
      />
    );

    fireEvent.click(screen.getAllByRole("button", { name: /call/i })[0]);

    const [expandButton] = screen.getAllByRole("button", { name: /expand/i });
    expect(expandButton).toBeTruthy();
    fireEvent.click(expandButton);
    const mediaPanes = screen.getAllByTestId("room-media-pane");
    expect(mediaPanes.length).toBeGreaterThan(0);
  });
});

import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { useMediaRoom } from "../hooks/useMediaRoom";
import { joinMediaRoom } from "../lib/media/joinMediaRoom";
import { createLivekitClient } from "../lib/media/livekitClient";
import { logMediaEvent } from "../lib/media/mediaLogger";
import { useMediaUiStore } from "../state/mediaUiStore";

vi.mock("../lib/media/joinMediaRoom");
vi.mock("../lib/media/livekitClient");
vi.mock("../lib/media/mediaLogger", () => ({
  logMediaEvent: vi.fn(),
}));

const joinMediaRoomMock = vi.mocked(joinMediaRoom);
const createLivekitClientMock = vi.mocked(createLivekitClient);
const resetMediaUiStore = () => {
  useMediaUiStore.setState({
    defaultMicOn: true,
    defaultCameraOn: false,
    defaultScreenShareOn: false,
    autoJoinPreferred: false,
    rememberDefaults: false,
    lastMediaContext: undefined,
    lastDevices: undefined,
  });
};

function setupClientMock() {
  let state: any = "connected";
  let micEnabled = true;
  let cameraEnabled = false;
  let screenShareEnabled = false;
  
  const stateListeners = new Set<(state?: string) => void>();
  const participantListeners = new Set<() => void>();
  const errorListeners = new Set<(err: Error) => void>();
  
  const participants: any[] = [];
  const videoTracks: any[] = [];
  const audioTracks: any[] = [];

  const client = {
    __participants: participants,
    connect: vi.fn().mockImplementation(async () => {
      stateListeners.forEach((fn) => fn("connected"));
    }),
    disconnect: vi.fn().mockResolvedValue(undefined),
    toggleMicrophone: vi.fn().mockImplementation(async () => {
      micEnabled = !micEnabled;
      stateListeners.forEach((fn) => fn("connected"));
    }),
    toggleCamera: vi.fn().mockImplementation(async () => {
      cameraEnabled = !cameraEnabled;
      participantListeners.forEach((fn) => fn());
    }),
    toggleScreenShare: vi.fn().mockImplementation(async () => {
      screenShareEnabled = !screenShareEnabled;
      participantListeners.forEach((fn) => fn());
    }),
    on: vi.fn((event, listener) => {
      if (event === "state") {
        stateListeners.add(listener);
      } else {
        participantListeners.add(listener as () => void);
      }
    }),
    off: vi.fn((event, listener) => {
      if (event === "state") {
        stateListeners.delete(listener);
      } else {
        participantListeners.delete(listener as () => void);
      }
    }),
    onStateChange: vi.fn((listener) => stateListeners.add(listener)),
    onError: vi.fn((listener) => errorListeners.add(listener)),
    getParticipants: vi.fn().mockImplementation(() => participants),
    getParticipantViews: vi.fn().mockImplementation(() => participants),
    getTracks: vi.fn().mockImplementation(() => [...videoTracks, ...audioTracks]),
    getVideoTracks: vi.fn().mockImplementation(() => videoTracks),
    getAudioTracks: vi.fn().mockImplementation(() => audioTracks),
    isMicEnabled: vi.fn().mockImplementation(() => micEnabled),
    isCameraEnabled: vi.fn().mockImplementation(() => cameraEnabled),
    isScreenShareEnabled: vi.fn().mockImplementation(() => screenShareEnabled),
    getState: vi.fn().mockReturnValue(state),
    __emitState: (newState: string) => {
      state = newState;
      stateListeners.forEach((fn) => fn(newState));
    },
    __emitError: (err: Error) => errorListeners.forEach((fn) => fn(err)),
    __emitParticipants: () => participantListeners.forEach((fn) => fn()),
  };
  createLivekitClientMock.mockReturnValue(client as any);
  return client;
}

describe("useMediaRoom", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetMediaUiStore();
  });

  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    resetMediaUiStore();
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it("joins and transitions to connected", async () => {
    const client = setupClientMock();
    joinMediaRoomMock.mockResolvedValue({
      token: "t",
      url: "wss://livekit",
      roomName: "pod:1",
      identity: "user",
      role: "speaker",
    });

    const { result } = renderHook(() =>
      useMediaRoom({ kind: "pod", podId: "1" })
    );

    await act(async () => {
      await result.current.join();
      client.__emitState("connected");
    });

    expect(joinMediaRoomMock).toHaveBeenCalledWith({ kind: "pod", podId: "1" });
    expect(client.connect).toHaveBeenCalled();
    expect(result.current.status).not.toBe("error");
  });

  it("uses media UI defaults for initial toggles", () => {
    useMediaUiStore.setState((state) => ({
      ...state,
      defaultMicOn: false,
      defaultCameraOn: true,
      defaultScreenShareOn: true,
    }));

    const { result } = renderHook(() =>
      useMediaRoom({ kind: "pod", podId: "defaults" })
    );

    expect(result.current.isMicOn).toBe(false);
    expect(result.current.isCameraOn).toBe(true);
    expect(result.current.isScreenSharing).toBe(true);
  });

  it("persists last media context into the store on join", async () => {
    const client = setupClientMock();
    joinMediaRoomMock.mockResolvedValue({
      token: "t",
      url: "wss://livekit",
      roomName: "mission:m-7",
      identity: "user",
      role: "speaker",
    });
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2024-03-01T12:00:00Z"));

    const { result } = renderHook(() =>
      useMediaRoom({ kind: "mission", missionId: "m-7" })
    );

    await act(async () => {
      await result.current.join();
      client.__emitState("connected");
    });

    const context = useMediaUiStore.getState().lastMediaContext;
    expect(context).toMatchObject({
      kind: "mission",
      missionId: "m-7",
    });
    expect(context?.joinedAt).toBe(new Date("2024-03-01T12:00:00Z").getTime());
    vi.useRealTimers();
  });

  it("remembers mic/camera defaults when enabled", async () => {
    useMediaUiStore.setState((state) => ({
      ...state,
      rememberDefaults: true,
      defaultMicOn: true,
      defaultCameraOn: false,
    }));

    const { result } = renderHook(() =>
      useMediaRoom({ kind: "pod", podId: "prefs" })
    );

    await act(async () => {
      await result.current.toggleMic();
      await result.current.toggleCamera();
    });

    const store = useMediaUiStore.getState();
    expect(store.defaultMicOn).toBe(false);
    expect(store.defaultCameraOn).toBe(true);
  });

  it("leaves and resets state", async () => {
    const client = setupClientMock();
    joinMediaRoomMock.mockResolvedValue({
      token: "t",
      url: "wss://livekit",
      roomName: "mission:1",
      identity: "user",
      role: "speaker",
    });

    const { result } = renderHook(() =>
      useMediaRoom({ kind: "mission", missionId: "1" })
    );

    await act(async () => {
      await result.current.join();
      client.__emitState("connected");
    });

    await act(async () => {
      await result.current.leave();
    });

    expect(client.disconnect).toHaveBeenCalled();
    expect(result.current.status).toBe("idle");
    expect(result.current.participants).toEqual([]);
  });

  it("toggles mic and updates state", async () => {
    const client = setupClientMock();
    client.isMicEnabled = vi.fn().mockReturnValueOnce(true).mockReturnValue(false);
    joinMediaRoomMock.mockResolvedValue({
      token: "t",
      url: "wss://livekit",
      roomName: "lobby:1",
      identity: "user",
      role: "speaker",
    });

    const { result } = renderHook(() =>
      useMediaRoom({ kind: "lobby", lobbyId: "1" })
    );

    await act(async () => {
      await result.current.join();
      client.__emitState("connected");
    });

    await act(async () => {
      await result.current.toggleMic();
    });

    expect(result.current.isMicOn).toBe(false);
  });

  it("toggles camera and screen share", async () => {
    const client = setupClientMock();
    
    joinMediaRoomMock.mockResolvedValue({
      token: "t",
      url: "wss://livekit",
      roomName: "pod:1",
      identity: "user",
      role: "speaker",
    });

    const { result, unmount } = renderHook(() =>
      useMediaRoom({ kind: "pod", podId: "1" })
    );

    await act(async () => {
      await result.current.join();
      client.__emitState("connected");
    });

    // Toggle camera
    await act(async () => {
      await result.current.toggleCamera();
    });
    expect(result.current.isCameraOn).toBe(true);

    // Toggle screen share
    await act(async () => {
      await result.current.toggleScreenShare();
    });
    expect(result.current.isScreenSharing).toBe(true);
    
    unmount();
  });

  it("exposes error on join failure", async () => {
    setupClientMock();
    joinMediaRoomMock.mockRejectedValue(new Error("boom"));

    const { result } = renderHook(() =>
      useMediaRoom({
        kind: "pod",
        podId: "fail",
        onError: () => undefined,
      })
    );

    await act(async () => {
      await result.current.join();
    });

    expect(result.current.status).toBe("error");
    expect(result.current.error?.message).toMatch(/boom/);
  });

  it("retries after failure", async () => {
    const client = setupClientMock();
    joinMediaRoomMock
      .mockRejectedValueOnce(new Error("fail"))
      .mockResolvedValueOnce({
        token: "t",
        url: "wss://livekit",
        roomName: "pod:1",
        identity: "user",
        role: "speaker",
      });

    const { result } = renderHook(() =>
      useMediaRoom({ kind: "pod", podId: "1" })
    );

    await act(async () => {
      await result.current.join();
    });
    expect(result.current.status).toBe("error");

    await act(async () => {
      await result.current.retry();
      client.__emitState("connected");
    });
    await waitFor(() => {
      expect(result.current.status).not.toBe("error");
    });
    expect(client.connect).toHaveBeenCalled();
  });

  it("emits roam focus changes when screen share toggles", async () => {
    const client = setupClientMock();
    joinMediaRoomMock.mockResolvedValue({
      token: "t",
      url: "wss://livekit",
      roomName: "pod:1",
      identity: "user-123",
      role: "speaker",
    });
    const onRoamFocusChange = vi.fn();

    const { result } = renderHook(() =>
      useMediaRoom({
        kind: "pod",
        podId: "1",
        onRoamFocusChange,
        currentUserId: "user-123",
      })
    );

    await act(async () => {
      await result.current.join();
    });

    await act(async () => {
      await result.current.toggleScreenShare();
    });

    expect(onRoamFocusChange).toHaveBeenCalledWith({
      type: "screen",
      ownerId: "user-123",
      roomId: "pod:1",
    });

    await act(async () => {
      await result.current.toggleScreenShare();
    });

    expect(onRoamFocusChange).toHaveBeenCalledWith({ type: "none" });
    expect(client.toggleScreenShare).toHaveBeenCalledTimes(2);
  });

  it("updates roam focus when a remote participant starts sharing", async () => {
    const client = setupClientMock();
    joinMediaRoomMock.mockResolvedValue({
      token: "t",
      url: "wss://livekit",
      roomName: "pod:1",
      identity: "user-123",
      role: "speaker",
    });
    const onRoamFocusChange = vi.fn();

    const { result } = renderHook(() =>
      useMediaRoom({ kind: "pod", podId: "1", onRoamFocusChange })
    );

    await act(async () => {
      await result.current.join();
    });

    onRoamFocusChange.mockClear();

    act(() => {
      client.__participants.push({
        userId: "remote-1",
        role: "speaker",
        isInMediaRoom: true,
        isMuted: false,
        isCameraOn: false,
        isScreenSharing: true,
      });
      client.__emitParticipants();
    });

    await waitFor(() =>
      expect(onRoamFocusChange).toHaveBeenCalledWith({
        type: "screen",
        ownerId: "remote-1",
        roomId: "pod:1",
      })
    );
  });

  it("sets error state when the client errors after join", async () => {
    const client = setupClientMock();
    createLivekitClientMock.mockReturnValueOnce(client as any);
    joinMediaRoomMock.mockResolvedValue({
      token: "t",
      url: "wss://livekit",
      roomName: "pod:1",
      identity: "user",
      role: "speaker",
    });

    const { result } = renderHook(() =>
      useMediaRoom({ kind: "pod", podId: "1" })
    );

    await act(async () => {
      await result.current.join();
    });

    await act(async () => {
      client.__emitError(new Error("token expired"));
    });

    await waitFor(() => {
      expect(result.current.status).toBe("error");
    });
    expect(logMediaEvent).toHaveBeenCalledWith(
      "error",
      "media_client_error",
      expect.objectContaining({ roomName: "pod:1" })
    );
  });

  it("auto joins when configured and cleans up on unmount", async () => {
    const client = setupClientMock();
    joinMediaRoomMock.mockResolvedValue({
      token: "t",
      url: "wss://livekit",
      roomName: "pod:1",
      identity: "user",
      role: "speaker",
    });

    const { unmount } = renderHook(() =>
      useMediaRoom({ kind: "pod", podId: "1", autoJoin: true })
    );

    await waitFor(() => {
      expect(joinMediaRoomMock).toHaveBeenCalledTimes(1);
    });

    expect(joinMediaRoomMock).toHaveBeenCalledTimes(1);

    unmount();
    expect(client.disconnect).toHaveBeenCalled();
  });
});

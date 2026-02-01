import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { useChatRoom } from "../hooks/useChatRoom";
import { useLobby } from "../hooks/useLobby";
import { useUserSession } from "../hooks/useUserSession";

type EventMap = Map<string, (payload: any) => void>;

// Enable React 19 act() support in this test environment.
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

function createMockActor() {
  const events: EventMap = new Map();
  const connection = {
    init: vi.fn(),
    join: vi.fn(),
    leave: vi.fn(),
    loadHistory: vi.fn(),
    sendMessage: vi.fn(),
    setTyping: vi.fn(),
    setReady: vi.fn(),
    setStatus: vi.fn(),
    updateMetadata: vi.fn(),
    connect: vi.fn(),
    disconnect: vi.fn(),
    setPresence: vi.fn(),
    joinRoom: vi.fn(),
    leaveRoom: vi.fn(),
    setActiveLobby: vi.fn(),
    setActiveRealm: vi.fn(),
  };

  return {
    connection,
    useEvent: vi.fn((name: string, handler: (payload: any) => void) => {
      events.set(name, handler);
    }),
    __trigger: (name: string, payload: any) => {
      const handler = events.get(name);
      if (handler) handler(payload);
    },
  };
}

let lastActor: ReturnType<typeof createMockActor>;

vi.mock("@/lib/rivetClient", () => ({
  useActor: () => {
    lastActor = createMockActor();
    return lastActor;
  },
}));

function renderHook<T>(hook: () => T) {
  const container = document.createElement("div");
  let result: T;
  const root = createRoot(container);

  function Wrapper() {
    result = hook();
    return null;
  }

  act(() => {
    root.render(<Wrapper />);
  });

  return {
    get result() {
      return { current: result! };
    },
    unmount: () => {
      act(() => root.unmount());
    },
  };
}

describe("useChatRoom", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("initializes, joins, and wires message handling", () => {
    const { result } = renderHook(() =>
      useChatRoom({
        roomId: "pod:1",
        kind: "pod",
        currentUserId: "user-1",
      })
    );

    expect(lastActor.connection.init).toHaveBeenCalledWith({
      roomId: "pod:1",
      kind: "pod",
      title: undefined,
      description: undefined,
    });
    expect(lastActor.connection.join).toHaveBeenCalledWith({ userId: "user-1" });
    expect(lastActor.connection.loadHistory).toHaveBeenCalled();

    expect(typeof result.current.sendMessage).toBe("function");
    expect(lastActor.useEvent).toHaveBeenCalled();
  });
});

describe("useLobby", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("initializes lobby, joins member, and exposes mutations", () => {
    const { result } = renderHook(() =>
      useLobby({
        lobbyId: "lobby-1",
        name: "Test Lobby",
        type: "mission",
        currentUserId: "user-1",
        role: "host",
      })
    );

    expect(lastActor.connection.init).toHaveBeenCalled();
    expect(lastActor.connection.join).toHaveBeenCalledWith({
      userId: "user-1",
      role: "host",
    });

    act(() => {
      result.current.setReady(true);
      result.current.setStatus("completed");
    });

    expect(lastActor.connection.setReady).toHaveBeenCalledWith({
      userId: "user-1",
      ready: true,
    });
    expect(lastActor.connection.setStatus).toHaveBeenCalledWith({ status: "completed" });
    expect(lastActor.useEvent).toHaveBeenCalled();
  });
});

describe("useUserSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("connects session and exposes helpers", () => {
    const { result, unmount } = renderHook(() =>
      useUserSession({
        userId: "user-1",
      })
    );

    expect(lastActor.connection.connect).toHaveBeenCalledWith({ userId: "user-1" });

    act(() => {
      result.current.joinRoom("pod:1");
      result.current.leaveRoom("pod:1");
      result.current.setPresence("away");
    });

    expect(lastActor.connection.joinRoom).toHaveBeenCalledWith({ roomId: "pod:1" });
    expect(lastActor.connection.leaveRoom).toHaveBeenCalledWith({ roomId: "pod:1" });
    expect(lastActor.connection.setPresence).toHaveBeenCalledWith({ presence: "away" });
    expect(lastActor.useEvent).toHaveBeenCalled();

    unmount();
    expect(lastActor.connection.disconnect).toHaveBeenCalled();
  });
});

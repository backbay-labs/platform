import { describe, it, expect } from "vitest";
import { chatRoom, lobby, userSession } from "../rivet/registry";
import type {
  ChatMessage,
  ChatRoomState,
  LobbyActorState,
  UserSessionActorState,
} from "../types/comms";

type BroadcastEvent = { name: string; payload: unknown };

function createBroadcastContext() {
  const events: BroadcastEvent[] = [];
  const ctx = {
    broadcast: (name: string, payload: unknown) => {
      events.push({ name, payload });
    },
  };
  return { events, ctx };
}

function createChatRoomState(
  overrides: Partial<ChatRoomState> = {}
): ChatRoomState {
  return {
    roomId: "",
    kind: "group",
    title: undefined,
    description: undefined,
    participants: [],
    messages: [],
    typing: [],
    ...overrides,
  };
}

function createLobbyState(
  overrides: Partial<LobbyActorState> = {}
): LobbyActorState {
  return {
    id: "",
    name: "",
    type: "adhoc",
    status: "open",
    hostId: "",
    missionId: undefined,
    realmId: undefined,
    syndicateId: undefined,
    members: [],
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

function createSessionState(
  overrides: Partial<UserSessionActorState> = {}
): UserSessionActorState {
  return {
    userId: "",
    presence: "offline",
    connectedAt: 0,
    lastSeenAt: 0,
    activeRoomIds: [],
    activeLobbyId: undefined,
    activeRealmId: undefined,
    ...overrides,
  };
}

describe("ChatRoomActor", () => {
  it("initializes and handles join/leave", () => {
    const state = createChatRoomState();
    const { events, ctx } = createBroadcastContext();

    chatRoom.actions.init(
      state,
      { roomId: "pod:1", kind: "pod", title: "Pod 1" },
      ctx
    );

    expect(state.roomId).toBe("pod:1");
    expect(state.kind).toBe("pod");
    expect(
      events.some((e) => e.name === "roomUpdated" && e.payload === state)
    ).toBe(true);

    const participantBefore = state.participants.length;
    chatRoom.actions.join(state, { userId: "user-1" }, ctx);

    expect(state.participants.length).toBe(participantBefore + 1);
    const participant = state.participants.find((p) => p.userId === "user-1");
    expect(participant).toBeDefined();
    expect(participant?.presence).toBe("online");

    chatRoom.actions.leave(state, { userId: "user-1" }, ctx);
    const afterLeave = state.participants.find((p) => p.userId === "user-1");
    expect(afterLeave).toBeDefined();
    expect(afterLeave?.presence).toBe("offline");
  });

  it("appends messages and emits messageCreated", () => {
    const state = createChatRoomState({ roomId: "pod:2", kind: "pod" });
    const { events, ctx } = createBroadcastContext();

    chatRoom.actions.join(state, { userId: "user-1" }, ctx);
    chatRoom.actions.sendMessage(
      state,
      { userId: "user-1", payload: { type: "text", text: "hello" } },
      ctx
    );

    expect(state.messages.length).toBe(1);
    const [msg] = state.messages;
    expect(msg.roomId).toBe("pod:2");
    expect(msg.senderId).toBe("user-1");
    expect(msg.payload).toMatchObject({ type: "text", text: "hello" });

    const messageCreatedEvents = events.filter(
      (e) => e.name === "messageCreated"
    );
    expect(messageCreatedEvents.length).toBe(1);
    expect(messageCreatedEvents[0]?.payload).toEqual(msg);
  });

  it("returns ordered history with loadHistory pagination", () => {
    const state = createChatRoomState({ roomId: "pod:3", kind: "pod" });
    const { events, ctx } = createBroadcastContext();

    chatRoom.actions.join(state, { userId: "user-1" }, ctx);
    chatRoom.actions.sendMessage(
      state,
      { userId: "user-1", payload: { type: "text", text: "first" } },
      ctx
    );
    chatRoom.actions.sendMessage(
      state,
      { userId: "user-1", payload: { type: "text", text: "second" } },
      ctx
    );

    chatRoom.actions.loadHistory(state, { limit: 1 }, ctx);
    const historyEvents = events.filter((e) => e.name === "historyLoaded");
    expect(historyEvents).toHaveLength(1);
    const page = historyEvents[0]?.payload as ChatMessage[];
    expect(page).toHaveLength(1);
    expect(page[0]?.payload).toMatchObject({ type: "text", text: "second" });
  });
});

describe("LobbyActor", () => {
  it("creates lobby, joins members, and enforces ready gating", () => {
    const state = createLobbyState();
    const { events, ctx } = createBroadcastContext();

    lobby.actions.init(
      state,
      {
        id: "lobby-1",
        name: "Mission Lobby",
        type: "mission",
        hostId: "host-1",
      },
      ctx
    );

    expect(state.id).toBe("lobby-1");
    expect(state.status).toBe("open");

    lobby.actions.join(state, { userId: "host-1", role: "host" }, ctx);
    lobby.actions.join(state, { userId: "member-1" }, ctx);

    expect(state.members.map((m) => m.userId)).toEqual(
      expect.arrayContaining(["host-1", "member-1"])
    );

    // Attempt to move to in_progress without everyone ready: should be ignored.
    lobby.actions.setStatus(state, { status: "in_progress" }, ctx);
    expect(state.status).toBe("open");

    lobby.actions.setReady(state, { userId: "host-1", ready: true }, ctx);
    lobby.actions.setReady(state, { userId: "member-1", ready: true }, ctx);

    lobby.actions.setStatus(state, { status: "in_progress" }, ctx);
    expect(state.status).toBe("in_progress");

    const statusChangedEvents = events.filter(
      (e) => e.name === "statusChanged"
    );
    expect(statusChangedEvents.length).toBe(1);
  });

  it("removes members on leave", () => {
    const state = createLobbyState({
      id: "lobby-2",
      members: [],
    });
    const { events, ctx } = createBroadcastContext();

    lobby.actions.join(state, { userId: "user-1" }, ctx);
    expect(state.members.length).toBe(1);

    lobby.actions.leave(state, { userId: "user-1" }, ctx);
    expect(state.members.length).toBe(0);

    const memberLeftEvents = events.filter((e) => e.name === "memberLeft");
    expect(memberLeftEvents.length).toBe(1);
  });

  it("updates media state and roam focus", () => {
    const state = createLobbyState({
      id: "lobby-3",
      members: [],
    });
    const { events, ctx } = createBroadcastContext();

    lobby.actions.setMediaState(
      state,
      { activeMediaRoomId: "lobby:mission-lobby:1", currentPresenterId: "user-1" },
      ctx
    );
    expect(state.activeMediaRoomId).toBe("lobby:mission-lobby:1");
    expect(state.currentPresenterId).toBe("user-1");

    lobby.actions.setRoamFocus(
      state,
      { roamFocus: { type: "screen", ownerId: "user-1", roomId: "lobby:mission-lobby:1" } },
      ctx
    );
    expect(state.roamFocus).toEqual({
      type: "screen",
      ownerId: "user-1",
      roomId: "lobby:mission-lobby:1",
    });
    expect(events.some((e) => e.name === "focusChanged")).toBe(true);
  });
});

describe("UserSessionActor", () => {
  it("tracks presence and active rooms", () => {
    const state = createSessionState();
    const { events, ctx } = createBroadcastContext();

    userSession.actions.connect(state, { userId: "user-1" }, ctx);
    expect(state.userId).toBe("user-1");
    expect(state.presence).toBe("online");

    userSession.actions.joinRoom(state, { roomId: "pod:1" }, ctx);
    expect(state.activeRoomIds).toContain("pod:1");

    userSession.actions.leaveRoom(state, { roomId: "pod:1" }, ctx);
    expect(state.activeRoomIds).not.toContain("pod:1");

    userSession.actions.disconnect(state, {}, ctx);
    expect(state.presence).toBe("offline");

    const presenceChangedEvents = events.filter(
      (e) => e.name === "presenceChanged"
    );
    expect(presenceChangedEvents.length).toBeGreaterThan(0);
  });
}
);

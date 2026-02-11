import { setup } from "rivetkit";
import type {
  ChatMessage,
  ChatParticipant,
  ChatRoomState,
  LobbyActorState,
  LobbyMember,
  LobbyState,
  UserSessionActorState,
} from "@/types/comms";
import type {
  PodMemberPresence,
  PodWorkspaceActorState,
  PodWorkspacePatch,
  PodWorkspaceProposal,
} from "@/types/pods";
import {
  applyPodWorkspacePatch,
  createEmptySharedWorkspace,
  describePodWorkspacePatch,
} from "@/lib/agui/podWorkspacePatch";
import { sanitizeGliaWorkspaceState, type GliaWorkspaceState } from "@/compat/oos-stubs";

// ============ Legacy Types ============
// These are kept for compatibility with existing hooks that import from
// "@/rivet/registry". New code should prefer the shared types in
// "@/types/comms".

export interface Message {
  id: string;
  channelId: string;
  userId: string;
  text: string;
  createdAt: number;
}

export interface RealmParticipant {
  userId: string;
  lastSeenAt: number;
}

export interface MissionStep {
  id: string;
  title: string;
  status: "pending" | "active" | "done";
}

// ============ Actors ============

// 1. Comms Channel Actor (legacy)
// NOTE: This actor will be superseded by `chatRoom`. For now we keep it
// unchanged so existing hooks (useCommsChannel) continue to work. Once
// hooks are migrated to `ChatRoomActor`, this can be removed.
export const commsChannel = {
  state: {
    messages: [] as Message[],
    participants: [] as RealmParticipant[],
  },
  actions: {
    join: (state: any, { userId }: { userId: string }, { broadcast }: any) => {
      const existing = state.participants.find(
        (p: RealmParticipant) => p.userId === userId
      );

      if (existing) {
        existing.lastSeenAt = Date.now();
      } else {
        state.participants.push({ userId, lastSeenAt: Date.now() });
      }

      broadcast("presenceUpdated", state.participants);
      return state;
    },

    leave: (
      state: any,
      { userId }: { userId: string },
      { broadcast }: any
    ) => {
      state.participants = state.participants.filter(
        (p: RealmParticipant) => p.userId !== userId
      );
      broadcast("presenceUpdated", state.participants);
      return state;
    },

    sendMessage: (
      state: any,
      {
        channelId,
        userId,
        text,
      }: { channelId: string; userId: string; text: string },
      { broadcast }: any
    ) => {
      const message: Message = {
        id: `msg-${Date.now()}-${Math.random()}`,
        channelId,
        userId,
        text,
        createdAt: Date.now(),
      };

      state.messages.push(message);
      broadcast("message", message);
      return state;
    },
  },
};

// 2. Mission Session Actor
export const missionSession = {
  state: {
    missionId: null as string | null,
    userId: null as string | null,
    status: "idle" as "idle" | "running" | "paused" | "completed",
    currentStepId: null as string | null,
    steps: [] as MissionStep[],
    startedAt: null as number | null,
    completedAt: null as number | null,
  },
  actions: {
    start: (
      state: any,
      {
        missionId,
        userId,
        steps,
      }: { missionId: string; userId: string; steps: MissionStep[] },
      { broadcast }: any
    ) => {
      state.missionId = missionId;
      state.userId = userId;
      state.steps = steps.map((step, idx) => ({
        ...step,
        status: idx === 0 ? "active" : "pending",
      }));
      state.currentStepId = steps[0]?.id ?? null;
      state.status = "running";
      state.startedAt = Date.now();
      state.completedAt = null;

      broadcast("missionUpdated", state);
      return state;
    },

    advanceStep: (state: any, _params: any, { broadcast }: any) => {
      const currentIdx = state.steps.findIndex(
        (s: MissionStep) => s.id === state.currentStepId
      );

      if (currentIdx === -1) return state;

      // Mark current step as done
      state.steps[currentIdx].status = "done";

      // Move to next step
      const nextIdx = currentIdx + 1;
      if (nextIdx < state.steps.length) {
        state.steps[nextIdx].status = "active";
        state.currentStepId = state.steps[nextIdx].id;
      } else {
        // Mission completed
        state.status = "completed";
        state.currentStepId = null;
        state.completedAt = Date.now();
      }

      broadcast("missionUpdated", state);
      return state;
    },

    pause: (state: any, _params: any, { broadcast }: any) => {
      state.status = "paused";
      broadcast("missionUpdated", state);
      return state;
    },

    resume: (state: any, _params: any, { broadcast }: any) => {
      state.status = "running";
      broadcast("missionUpdated", state);
      return state;
    },
  },
};

// 3. Realm Actor
export const realm = {
  state: {
    realmId: null as string | null,
    name: "" as string,
    participants: [] as RealmParticipant[],
    pinnedMissionIds: [] as string[],
  },
  actions: {
    init: (
      state: any,
      { realmId, name }: { realmId: string; name: string },
      { broadcast }: any
    ) => {
      state.realmId = realmId;
      state.name = name;
      broadcast("realmUpdated", state);
      return state;
    },

    join: (state: any, { userId }: { userId: string }, { broadcast }: any) => {
      const existing = state.participants.find(
        (p: RealmParticipant) => p.userId === userId
      );

      if (existing) {
        existing.lastSeenAt = Date.now();
      } else {
        state.participants.push({ userId, lastSeenAt: Date.now() });
      }

      broadcast("realmUpdated", state);
      return state;
    },

    leave: (
      state: any,
      { userId }: { userId: string },
      { broadcast }: any
    ) => {
      state.participants = state.participants.filter(
        (p: RealmParticipant) => p.userId !== userId
      );
      broadcast("realmUpdated", state);
      return state;
    },

    pinMission: (
      state: any,
      { missionId }: { missionId: string },
      { broadcast }: any
    ) => {
      if (!state.pinnedMissionIds.includes(missionId)) {
        state.pinnedMissionIds.push(missionId);
      }
      broadcast("realmUpdated", state);
      return state;
    },

    unpinMission: (
      state: any,
      { missionId }: { missionId: string },
      { broadcast }: any
    ) => {
      state.pinnedMissionIds = state.pinnedMissionIds.filter(
        (id: string) => id !== missionId
      );
      broadcast("realmUpdated", state);
      return state;
    },
  },
};

// 4. Chat Room Actor
export const chatRoom = {
  state: {
    roomId: "",
    kind: "group",
    title: undefined,
    description: undefined,
    participants: [] as ChatParticipant[],
    messages: [] as ChatMessage[],
    typing: [] as ChatRoomState["typing"],
  } as ChatRoomState,
  actions: {
    init: (
      state: ChatRoomState,
      {
        roomId,
        kind,
        title,
        description,
      }: {
        roomId: string;
        kind: ChatRoomState["kind"];
        title?: string;
        description?: string;
      },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      // Idempotent initialization – if a room is already initialized with
      // the same id, we only update metadata.
      state.roomId = state.roomId && state.roomId !== roomId ? state.roomId : roomId;
      state.kind = kind;
      if (title !== undefined) state.title = title;
      if (description !== undefined) state.description = description;

      broadcast("roomUpdated", state);
      return state;
    },

    join: (
      state: ChatRoomState,
      { userId }: { userId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const now = Date.now();
      const existing = state.participants.find(
        (p: ChatParticipant) => p.userId === userId
      );

      if (existing) {
        existing.presence = "online";
        existing.lastSeenAt = now;
      } else {
        state.participants.push({
          userId,
          presence: "online",
          joinedAt: now,
          lastSeenAt: now,
        });
      }

      broadcast("roomUpdated", state);
      return state;
    },

    leave: (
      state: ChatRoomState,
      { userId }: { userId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      // For now we prefer to keep the participant record and mark them
      // offline so that history retains who was in the room.
      const participant = state.participants.find(
        (p: ChatParticipant) => p.userId === userId
      );
      if (participant) {
        participant.presence = "offline";
        participant.lastSeenAt = Date.now();
      }

      broadcast("roomUpdated", state);
      return state;
    },

    sendMessage: (
      state: ChatRoomState,
      {
        userId,
        clientId,
        payload,
      }: { userId: string; clientId?: string; payload: ChatMessage["payload"] },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const createdAt = Date.now();
      const message: ChatMessage = {
        id: `msg-${createdAt}-${Math.random().toString(16).slice(2)}`,
        roomId: state.roomId,
        senderId: userId,
        payload,
        createdAt,
        clientId,
      };

      state.messages.push(message);

      // Clear typing state for the sender when they send a message.
      state.typing = state.typing.filter((t) => t.userId !== userId);

      broadcast("messageCreated", message);
      broadcast("roomUpdated", state);
      return state;
    },

    editMessage: (
      state: ChatRoomState,
      {
        messageId,
        userId,
        payload,
      }: {
        messageId: string;
        userId: string;
        payload: ChatMessage["payload"];
      },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const message = state.messages.find((m) => m.id === messageId);
      if (!message || message.senderId !== userId) {
        return state;
      }

      message.payload = payload;
      message.editedAt = Date.now();

      broadcast("messageUpdated", message);
      return state;
    },

    deleteMessage: (
      state: ChatRoomState,
      { messageId, userId }: { messageId: string; userId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const message = state.messages.find((m) => m.id === messageId);
      if (!message || message.senderId !== userId) {
        return state;
      }

      message.deletedAt = Date.now();

      broadcast("messageUpdated", message);
      return state;
    },

    loadHistory: (
      state: ChatRoomState,
      {
        limit = 50,
        before,
      }: {
        limit?: number;
        before?: number;
      },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const sorted = [...state.messages].sort(
        (a, b) => a.createdAt - b.createdAt
      );
      const filtered =
        before != null
          ? sorted.filter((m) => m.createdAt < before)
          : sorted;
      const page = filtered.slice(-limit);

      // In Rivet this should ideally be a one-shot response to the caller.
      // For now we broadcast to keep the implementation simple.
      broadcast("historyLoaded", page);
      return state;
    },

    setTyping: (
      state: ChatRoomState,
      { userId, isTyping }: { userId: string; isTyping: boolean },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const now = Date.now();
      if (isTyping) {
        const existing = state.typing.find((t) => t.userId === userId);
        if (existing) {
          existing.lastStartedAt = now;
        } else {
          state.typing.push({ userId, lastStartedAt: now });
        }
      } else {
        state.typing = state.typing.filter((t) => t.userId !== userId);
      }

      broadcast("typingUpdated", state.typing);
      return state;
    },
  },
};

// 5. Lobby Actor
export const lobby = {
  state: {
    id: "",
    name: "",
    type: "adhoc",
    status: "open",
    hostId: "",
    missionId: undefined,
    realmId: undefined,
    syndicateId: undefined,
    members: [] as LobbyMember[],
    createdAt: 0,
    updatedAt: 0,
    activeMediaRoomId: undefined,
    currentPresenterId: undefined,
    roamFocus: { type: "none" },
  } as LobbyActorState,
  actions: {
    init: (
      state: LobbyActorState,
      {
        id,
        name,
        type,
        hostId,
        missionId,
        realmId,
        syndicateId,
      }: {
        id: string;
        name: string;
        type: LobbyState["type"];
        hostId: string;
        missionId?: string;
        realmId?: string;
        syndicateId?: string;
      },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const now = Date.now();
      const isFirstInit = state.createdAt === 0;

      state.id = id;
      state.name = name;
      state.type = type;
      state.hostId = hostId;
      state.missionId = missionId;
      state.realmId = realmId;
      state.syndicateId = syndicateId;

      if (isFirstInit) {
        state.status = "open";
        state.createdAt = now;
      }

      state.updatedAt = now;

      broadcast("lobbyUpdated", state);
      return state;
    },

    join: (
      state: LobbyActorState,
      { userId, role }: { userId: string; role?: LobbyMember["role"] },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const now = Date.now();
      const existing = state.members.find((m) => m.userId === userId);

      if (existing) {
        existing.role = role ?? existing.role;
        existing.lastActiveAt = now;
      } else {
        const memberRole: LobbyMember["role"] = role ?? "member";
        const member: LobbyMember = {
          userId,
          role: memberRole,
          ready: false,
          joinedAt: now,
          lastActiveAt: now,
        };
        state.members.push(member);
        broadcast("memberJoined", { lobbyId: state.id, member });
      }

      state.updatedAt = now;
      broadcast("lobbyUpdated", state);
      return state;
    },

    leave: (
      state: LobbyActorState,
      { userId }: { userId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const beforeCount = state.members.length;
      state.members = state.members.filter((m) => m.userId !== userId);
      if (state.members.length !== beforeCount) {
        state.updatedAt = Date.now();
        broadcast("memberLeft", { lobbyId: state.id, userId });
        broadcast("lobbyUpdated", state);
      }
      return state;
    },

    setReady: (
      state: LobbyActorState,
      { userId, ready }: { userId: string; ready: boolean },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const member = state.members.find((m) => m.userId === userId);
      if (!member) return state;

      member.ready = ready;
      member.lastActiveAt = Date.now();
      state.updatedAt = member.lastActiveAt;

      broadcast("readyStateChanged", {
        lobbyId: state.id,
        member,
      });
      broadcast("lobbyUpdated", state);
      return state;
    },

    setStatus: (
      state: LobbyActorState,
      { status }: { status: LobbyState["status"] },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      // Enforce that moving to "in_progress" requires all members to be ready.
      if (
        status === "in_progress" &&
        state.members.length > 0 &&
        state.members.some((m) => !m.ready)
      ) {
        return state;
      }

      if (state.status === status) return state;

      state.status = status;
      state.updatedAt = Date.now();

      broadcast("statusChanged", {
        lobbyId: state.id,
        status: state.status,
      });
      broadcast("lobbyUpdated", state);
      return state;
    },

    updateMetadata: (
      state: LobbyActorState,
      input: Partial<
        Pick<LobbyState, "name" | "missionId" | "realmId" | "syndicateId">
      >,
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const now = Date.now();
      if (input.name !== undefined) state.name = input.name;
      if (input.missionId !== undefined) state.missionId = input.missionId;
      if (input.realmId !== undefined) state.realmId = input.realmId;
      if (input.syndicateId !== undefined) state.syndicateId = input.syndicateId;

      state.updatedAt = now;
      broadcast("lobbyUpdated", state);
      return state;
    },

    setMediaState: (
      state: LobbyActorState,
      {
        activeMediaRoomId,
        currentPresenterId,
      }: { activeMediaRoomId?: string; currentPresenterId?: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      state.activeMediaRoomId = activeMediaRoomId;
      state.currentPresenterId = currentPresenterId;
      state.updatedAt = Date.now();
      broadcast("mediaStateChanged", {
        lobbyId: state.id,
        activeMediaRoomId,
        currentPresenterId,
      });
      broadcast("lobbyUpdated", state);
      return state;
    },

    setRoamFocus: (
      state: LobbyActorState,
      { roamFocus }: { roamFocus: LobbyState["roamFocus"] },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      state.roamFocus = roamFocus;
      state.updatedAt = Date.now();
      broadcast("focusChanged", { lobbyId: state.id, roamFocus });
      broadcast("lobbyUpdated", state);
      return state;
    },
  },
};

// 6. User Session Actor
export const userSession = {
  state: {
    userId: "",
    presence: "offline",
    connectedAt: 0,
    lastSeenAt: 0,
    activeRoomIds: [] as string[],
    activeLobbyId: undefined,
    activeRealmId: undefined,
  } as UserSessionActorState,
  actions: {
    connect: (
      state: UserSessionActorState,
      { userId }: { userId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const now = Date.now();
      state.userId = userId;
      state.presence = "online";
      state.connectedAt = now;
      state.lastSeenAt = now;

      broadcast("presenceChanged", {
        userId: state.userId,
        presence: state.presence,
      });
      broadcast("sessionUpdated", state);
      return state;
    },

    disconnect: (
      state: UserSessionActorState,
      _params: unknown,
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      state.presence = "offline";
      state.activeRoomIds = [];
      state.activeLobbyId = undefined;
      state.activeRealmId = undefined;
      state.lastSeenAt = Date.now();

      broadcast("presenceChanged", {
        userId: state.userId,
        presence: state.presence,
      });
      broadcast("sessionUpdated", state);
      return state;
    },

    setPresence: (
      state: UserSessionActorState,
      { presence }: { presence: UserSessionActorState["presence"] },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      if (state.presence === presence) return state;

      state.presence = presence;
      state.lastSeenAt = Date.now();

      broadcast("presenceChanged", {
        userId: state.userId,
        presence: state.presence,
      });
      broadcast("sessionUpdated", state);
      return state;
    },

    joinRoom: (
      state: UserSessionActorState,
      { roomId }: { roomId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      if (!state.activeRoomIds.includes(roomId)) {
        state.activeRoomIds.push(roomId);
        state.lastSeenAt = Date.now();
        broadcast("sessionUpdated", state);
      }
      return state;
    },

    leaveRoom: (
      state: UserSessionActorState,
      { roomId }: { roomId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const beforeCount = state.activeRoomIds.length;
      state.activeRoomIds = state.activeRoomIds.filter((id) => id !== roomId);
      if (state.activeRoomIds.length !== beforeCount) {
        state.lastSeenAt = Date.now();
        broadcast("sessionUpdated", state);
      }
      return state;
    },

    setActiveLobby: (
      state: UserSessionActorState,
      { lobbyId }: { lobbyId?: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      state.activeLobbyId = lobbyId;
      state.lastSeenAt = Date.now();
      broadcast("sessionUpdated", state);
      return state;
    },

    setActiveRealm: (
      state: UserSessionActorState,
      { realmId }: { realmId?: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      state.activeRealmId = realmId;
      state.lastSeenAt = Date.now();
      broadcast("sessionUpdated", state);
      return state;
    },
  },
};

// 7. Pod Workspace Actor (AG-UI shared state + proposals)
export const podWorkspace = {
  state: {
    podId: "",
    hostUserId: null,
    revision: 0,
    sharedWorkspace: null,
    proposals: [],
    members: [],
    updatedAt: 0,
  } as PodWorkspaceActorState,
  actions: {
    init: (
      state: PodWorkspaceActorState,
      { podId }: { podId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      if (!state.podId) state.podId = podId;
      state.updatedAt = Date.now();
      broadcast("podWorkspaceUpdated", state);
      return state;
    },

    join: (
      state: PodWorkspaceActorState,
      { userId, displayName }: { userId: string; displayName: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const now = Date.now();

      if (!state.hostUserId) state.hostUserId = userId;

      const role: PodMemberPresence["role"] =
        userId === state.hostUserId ? "host" : "member";
      const existing = state.members.find((m) => m.userId === userId);
      if (existing) {
        existing.displayName = displayName || existing.displayName;
        existing.role = role;
        existing.presence = "online";
        existing.lastSeenAt = now;
      } else {
        state.members.push({
          userId,
          displayName: displayName || userId,
          role,
          presence: "online",
          lastSeenAt: now,
        });
      }

      if (!state.sharedWorkspace) {
        const seedPatch: PodWorkspacePatch = {
          kind: "add_focus_timer",
          panelId: "focus_timer_1",
          slot: "primary",
          title: "Focus Timer",
          durationSeconds: 25 * 60,
          label: "Deep work (25m)",
          autoStart: true,
          mode: "countdown",
        };
        state.sharedWorkspace =
          applyPodWorkspacePatch(createEmptySharedWorkspace({ createdByUserId: userId }), seedPatch, {
            scope: "pod:shared",
            createdByUserId: userId,
          }) ?? createEmptySharedWorkspace({ createdByUserId: userId });
      }

      state.updatedAt = now;
      broadcast("presenceUpdated", state.members);
      broadcast("podWorkspaceUpdated", state);
      return state;
    },

    leave: (
      state: PodWorkspaceActorState,
      { userId }: { userId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      const now = Date.now();
      const member = state.members.find((m) => m.userId === userId);
      if (member) {
        member.presence = "offline";
        member.lastSeenAt = now;
      }

      if (state.hostUserId === userId) {
        const nextHost = state.members.find(
          (m) => m.userId !== userId && m.presence === "online"
        );
        state.hostUserId = nextHost?.userId ?? null;
        state.members.forEach((m) => {
          m.role = m.userId === state.hostUserId ? "host" : "member";
        });
      }

      state.updatedAt = now;
      broadcast("presenceUpdated", state.members);
      broadcast("podWorkspaceUpdated", state);
      return state;
    },

    proposePatch: (
      state: PodWorkspaceActorState,
      {
        userId,
        displayName,
        patch,
      }: { userId: string; displayName: string; patch: PodWorkspacePatch },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      if (!patch || typeof patch !== "object") return state;
      if (patch.kind !== "add_focus_timer") return state;
      if (!("panelId" in patch) || typeof patch.panelId !== "string" || patch.panelId.length < 1) {
        return state;
      }

      const now = Date.now();
      const proposal: PodWorkspaceProposal = {
        id: `proposal-${now}-${Math.random().toString(16).slice(2)}`,
        createdAt: now,
        createdByUserId: userId,
        createdByName: displayName || userId,
        baseRevision: state.revision,
        status: "pending",
        patch,
      };

      state.proposals = [...state.proposals, proposal].slice(-50);

      const member = state.members.find((m) => m.userId === userId);
      if (member) {
        member.lastAction = `Proposed: ${describePodWorkspacePatch(patch)}`;
        member.lastSeenAt = now;
      }

      state.updatedAt = now;
      broadcast("proposalCreated", proposal);
      broadcast("podWorkspaceUpdated", state);
      return state;
    },

    applyProposal: (
      state: PodWorkspaceActorState,
      { userId, proposalId }: { userId: string; proposalId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      if (!state.hostUserId || state.hostUserId !== userId) return state;
      const proposal = state.proposals.find((p) => p.id === proposalId);
      if (!proposal || proposal.status !== "pending") return state;

      const now = Date.now();
      const reviewer = state.members.find((m) => m.userId === userId);
      const reviewerName = reviewer?.displayName ?? userId;

      if (proposal.baseRevision !== state.revision) {
        proposal.status = "rejected";
        proposal.reviewedAt = now;
        proposal.reviewedByUserId = userId;
        proposal.reviewedByName = reviewerName;
        proposal.rejectionReason = "stale";
        state.updatedAt = now;
        broadcast("proposalUpdated", proposal);
        broadcast("podWorkspaceUpdated", state);
        return state;
      }

      const nextWorkspace =
        applyPodWorkspacePatch(state.sharedWorkspace, proposal.patch, {
          scope: "pod:shared",
          createdByUserId: userId,
        }) ?? state.sharedWorkspace;

      if (!nextWorkspace) {
        proposal.status = "rejected";
        proposal.reviewedAt = now;
        proposal.reviewedByUserId = userId;
        proposal.reviewedByName = reviewerName;
        proposal.rejectionReason = "invalid_patch";
        state.updatedAt = now;
        broadcast("proposalUpdated", proposal);
        broadcast("podWorkspaceUpdated", state);
        return state;
      }

      state.sharedWorkspace = nextWorkspace;
      state.revision += 1;

      proposal.status = "applied";
      proposal.reviewedAt = now;
      proposal.reviewedByUserId = userId;
      proposal.reviewedByName = reviewerName;

      const member = state.members.find((m) => m.userId === userId);
      if (member) {
        member.lastAction = `Applied: ${describePodWorkspacePatch(proposal.patch)}`;
        member.lastSeenAt = now;
      }

      state.lastSharedUpdate = {
        kind: "proposal_applied",
        at: now,
        byUserId: userId,
        byName: reviewerName,
        proposalId: proposal.id,
      };
      state.updatedAt = now;
      broadcast("workspaceUpdated", {
        revision: state.revision,
        workspace: state.sharedWorkspace,
        proposalId: proposal.id,
        byUserId: userId,
        byName: reviewerName,
      });
      broadcast("proposalUpdated", proposal);
      broadcast("podWorkspaceUpdated", state);
      return state;
    },

    denyProposal: (
      state: PodWorkspaceActorState,
      { userId, proposalId }: { userId: string; proposalId: string },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      if (!state.hostUserId || state.hostUserId !== userId) return state;
      const proposal = state.proposals.find((p) => p.id === proposalId);
      if (!proposal || proposal.status !== "pending") return state;

      const now = Date.now();
      const reviewer = state.members.find((m) => m.userId === userId);
      const reviewerName = reviewer?.displayName ?? userId;
      proposal.status = "denied";
      proposal.reviewedAt = now;
      proposal.reviewedByUserId = userId;
      proposal.reviewedByName = reviewerName;

      const member = state.members.find((m) => m.userId === userId);
      if (member) {
        member.lastAction = `Denied proposal`;
        member.lastSeenAt = now;
      }

      state.lastSharedUpdate = {
        kind: "proposal_denied",
        at: now,
        byUserId: userId,
        byName: reviewerName,
        proposalId: proposal.id,
      };
      state.updatedAt = now;
      broadcast("proposalUpdated", proposal);
      broadcast("podWorkspaceUpdated", state);
      return state;
    },

    publishSharedWorkspace: (
      state: PodWorkspaceActorState,
      { userId, workspace }: { userId: string; workspace: GliaWorkspaceState },
      { broadcast }: { broadcast: (event: string, payload: unknown) => void }
    ) => {
      if (!state.hostUserId || state.hostUserId !== userId) return state;

      const sanitized = sanitizeGliaWorkspaceState(workspace);
      if (!sanitized) return state;

      const now = Date.now();
      const publisher = state.members.find((m) => m.userId === userId);
      const publisherName = publisher?.displayName ?? userId;
      state.sharedWorkspace = sanitized;
      state.revision += 1;
      state.updatedAt = now;

      const member = state.members.find((m) => m.userId === userId);
      if (member) {
        member.lastAction = "Published shared workspace";
        member.lastSeenAt = now;
      }

      state.lastSharedUpdate = {
        kind: "workspace_published",
        at: now,
        byUserId: userId,
        byName: publisherName,
      };
      broadcast("workspaceUpdated", {
        revision: state.revision,
        workspace: state.sharedWorkspace,
        byUserId: userId,
        byName: publisherName,
      });
      broadcast("podWorkspaceUpdated", state);
      return state;
    },
  },
};

// ============ Registry Setup ============

export const registry = setup({
  use: {
    commsChannel,
    chatRoom,
    lobby,
    userSession,
    missionSession,
    realm,
    podWorkspace,
  } as any,
});

export type Registry = typeof registry;

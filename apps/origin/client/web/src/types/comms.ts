// Shared comms types for Rivet-backed chat, lobbies, and sessions.
// Shapes mirror the design in apps/outofscope/docs/comms-rivet-plan.md §4.1.
// These are intentionally minimal for PR 1 but are the single source of truth
// for actor state and message payloads.

// ========== Chat & Presence ==========

export type RoomKind = "dm" | "group" | "pod" | "mission" | "lobby" | "realm";

export interface ChatMessagePayloadBase {
  type: "text" | "link" | "task" | "attachment" | "system";
}

export interface TextPayload extends ChatMessagePayloadBase {
  type: "text";
  text: string;
}

export interface SystemPayload extends ChatMessagePayloadBase {
  type: "system";
  text: string;
  meta?: Record<string, unknown>;
}

// Future payloads (examples)
export interface LinkPayload extends ChatMessagePayloadBase {
  type: "link";
  url: string;
  title?: string;
}

export type ChatMessagePayload = TextPayload | LinkPayload | SystemPayload;

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  payload: ChatMessagePayload;
  createdAt: number;
  editedAt?: number;
  deletedAt?: number;
  // For optimistic UX – the client can provide a temporary id and reconcile
  // when the server echoes back a sent message.
  clientId?: string;
}

export type PresenceState = "online" | "idle" | "offline";

export interface ChatParticipant {
  userId: string;
  presence: PresenceState;
  joinedAt: number;
  lastSeenAt: number;
}

export interface TypingState {
  userId: string;
  lastStartedAt: number;
}

// ========== Lobbies ==========

export type LobbyStatus = "open" | "in_progress" | "completed" | "archived";

export type LobbyType = "mission" | "syndicate" | "realm" | "adhoc";

export interface LobbyMember {
  userId: string;
  role: "host" | "member" | "observer";
  ready: boolean;
  joinedAt: number;
  lastActiveAt?: number;
}

export type RoamFocus =
  | { type: "none" }
  | { type: "screen"; ownerId: string; roomId: string }
  | { type: "speaker"; userId: string; roomId: string };

export interface LobbyState {
  id: string;
  name: string;
  type: LobbyType;
  status: LobbyStatus;
  hostId: string;
  missionId?: string;
  realmId?: string;
  syndicateId?: string;
  members: LobbyMember[];
  createdAt: number;
  updatedAt: number;
  activeMediaRoomId?: string;
  currentPresenterId?: string;
  roamFocus?: RoamFocus;
}

// ========== User Sessions ==========

export type UserPresence = "online" | "away" | "offline";

export interface UserSessionState {
  userId: string;
  presence: UserPresence;
  connectedAt: number;
  lastSeenAt: number;
  activeRoomIds: string[];
  activeLobbyId?: string;
  activeRealmId?: string;
}

// ========== Actor State Shapes ==========

export interface ChatRoomState {
  roomId: string;
  kind: RoomKind;
  title?: string;
  description?: string;
  participants: ChatParticipant[];
  messages: ChatMessage[];
  typing: TypingState[];
}

export interface LobbyActorState extends LobbyState {}

export interface UserSessionActorState extends UserSessionState {}

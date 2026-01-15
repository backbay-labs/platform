export type MediaRoomKind = "pod" | "mission" | "lobby" | "run";

export type MediaRole = "host" | "speaker" | "listener";

export interface MediaRoomConfig {
  id: string;
  kind: MediaRoomKind;
  maxParticipants?: number;
  allowScreenShare?: boolean;
  recordingEnabled?: boolean;
}

export interface MediaParticipantState {
  userId: string;
  role: MediaRole;
  isInMediaRoom: boolean;
  isMuted: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
  isSpeaking?: boolean;
  isLocal?: boolean;
  displayName?: string;
}

export type MediaJoinRequest =
  | { kind: "pod"; podId: string }
  | { kind: "mission"; missionId: string }
  | { kind: "lobby"; lobbyId: string };

export interface MediaJoinResponse {
  token: string;
  url: string;
  roomName: string;
  identity: string; // Supabase user id used as the LiveKit identity
  role: MediaRole;
}

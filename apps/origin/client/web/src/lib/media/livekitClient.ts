import {
  Room,
  RoomEvent,
  Track,
  type Participant,
  type TrackPublication,
} from "livekit-client";
import type { MediaParticipantState, MediaRole } from "@/types/media";

export type LivekitConnectionState =
  | "idle"
  | "connecting"
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "failed";

export type LivekitTrackKind = "camera" | "screen" | "microphone";

export interface LivekitTrackView {
  id: string;
  participantId: string;
  participantName?: string;
  kind: LivekitTrackKind;
  isLocal: boolean;
  isMuted: boolean;
  attach: (element: HTMLVideoElement | HTMLAudioElement) => void;
  detach: (element: HTMLVideoElement | HTMLAudioElement) => void;
}

export interface LivekitClient {
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  toggleMicrophone: () => Promise<void>;
  toggleCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  isMicEnabled: () => boolean;
  isCameraEnabled: () => boolean;
  isScreenShareEnabled: () => boolean;
  getParticipants: () => MediaParticipantState[];
  getParticipantViews: () => LivekitParticipantView[];
  getTracks: () => LivekitTrackView[];
  getVideoTracks: () => LivekitTrackView[];
  getAudioTracks: () => LivekitTrackView[];
  getState: () => LivekitConnectionState;
  on: (
    event: "state" | "participants",
    listener: (state?: LivekitConnectionState) => void
  ) => void;
  off: (
    event: "state" | "participants",
    listener: (state?: LivekitConnectionState) => void
  ) => void;
  onStateChange: (listener: (state: LivekitConnectionState) => void) => void;
  onError?: (listener: (error: Error) => void) => void;
}

type Listener = (state?: LivekitConnectionState) => void;
type ErrorListener = (error: Error) => void;

export interface LivekitParticipantView extends MediaParticipantState {
  isLocal: boolean;
}

function deriveTrackState(participant: Participant) {
  // Access trackPublications via the participant object
  const trackPublications = (participant as any).trackPublications ?? (participant as any).tracks;
  const publications: TrackPublication[] = trackPublications 
    ? Array.from(trackPublications.values()) 
    : [];
  
  const cameraPublication = publications.find(
    (pub) =>
      pub.source === Track.Source.Camera ||
      (pub.kind === Track.Kind.Video && pub.source !== Track.Source.ScreenShare)
  );
  const screenSharePublication = publications.find(
    (pub) => pub.source === Track.Source.ScreenShare
  );
  const microphonePublication = publications.find(
    (pub) =>
      pub.source === Track.Source.Microphone ||
      (pub.kind === Track.Kind.Audio && pub.source !== Track.Source.ScreenShareAudio)
  );

  return {
    cameraEnabled:
      Boolean(cameraPublication?.track) && cameraPublication?.isMuted === false,
    screenShareEnabled:
      Boolean(screenSharePublication?.track) &&
      screenSharePublication?.isMuted === false,
    micEnabled:
      microphonePublication?.isMuted === false || participant.isMicrophoneEnabled,
  };
}

function mapParticipant(
  participant: NonNullable<Room["localParticipant"]>,
  role: MediaRole = "speaker",
  isLocal = false,
  trackState?: { cameraEnabled: boolean; screenShareEnabled: boolean; micEnabled?: boolean }
): LivekitParticipantView {
  const cameraEnabled =
    typeof (participant as any).isCameraEnabled === "boolean"
      ? Boolean((participant as any).isCameraEnabled)
      : trackState?.cameraEnabled ?? false;
  const screenShareEnabled =
    typeof (participant as any).isScreenShareEnabled === "boolean"
      ? Boolean((participant as any).isScreenShareEnabled)
      : trackState?.screenShareEnabled ?? false;
  const micEnabled =
    typeof participant.isMicrophoneEnabled === "boolean"
      ? participant.isMicrophoneEnabled
      : trackState?.micEnabled ?? false;

  return {
    userId: participant.identity,
    role,
    isInMediaRoom: true,
    isMuted: !micEnabled,
    isCameraOn: cameraEnabled,
    isScreenSharing: screenShareEnabled,
    isSpeaking: Boolean((participant as any).isSpeaking),
    isLocal,
    displayName: (participant as any).name ?? participant.identity,
  };
}

function mapPublicationToTrackView(
  participant: Participant,
  publication: TrackPublication
): LivekitTrackView | null {
  const kind: LivekitTrackKind =
    publication.source === Track.Source.ScreenShare
      ? "screen"
      : publication.kind === Track.Kind.Video
        ? "camera"
        : "microphone";

  if (!publication.track) return null;

  const attach = (element: HTMLVideoElement | HTMLAudioElement) => {
    publication.track?.attach(element as HTMLMediaElement);
    if (element instanceof HTMLVideoElement) {
      element.muted = participant.isLocal;
      element.playsInline = true;
    } else {
      element.muted = participant.isLocal;
    }
  };

  const detach = (element: HTMLVideoElement | HTMLAudioElement) => {
    publication.track?.detach(element as HTMLMediaElement);
  };

  return {
    id: publication.trackSid ?? `${participant.identity}-${publication.source}`,
    participantId: participant.identity,
    participantName: (participant as any).name ?? participant.identity,
    kind,
    isLocal: participant.isLocal,
    isMuted: publication.isMuted ?? false,
    attach,
    detach,
  };
}

export function createLivekitClient({
  token,
  url,
  role,
}: {
  token: string;
  url: string;
  role: MediaRole;
}): LivekitClient {
  const room = new Room();
  let state: LivekitConnectionState = "idle";
  let cameraEnabled = false;
  let screenShareEnabled = false;
  const listeners: Record<"state" | "participants", Set<Listener>> = {
    state: new Set(),
    participants: new Set(),
  };
  const errorListeners = new Set<ErrorListener>();

  const emit = (event: "state" | "participants") => {
    listeners[event].forEach((fn) => fn(state));
  };

  const emitError = (err: Error) => {
    errorListeners.forEach((fn) => fn(err));
  };

  const updateState = (next: LivekitConnectionState) => {
    state = next;
    emit("state");
  };

  room
    .on(RoomEvent.Connected, () => updateState("connected"))
    .on(RoomEvent.Disconnected, () => updateState("disconnected"))
    .on(RoomEvent.Reconnecting, () => updateState("reconnecting"))
    .on(RoomEvent.Reconnected, () => updateState("connected"))
    .on(RoomEvent.ParticipantConnected, () => emit("participants"))
    .on(RoomEvent.ParticipantDisconnected, () => emit("participants"))
    .on(RoomEvent.TrackMuted, () => emit("participants"))
    .on(RoomEvent.TrackUnmuted, () => emit("participants"))
    .on(RoomEvent.ActiveSpeakersChanged, () => emit("participants"))
    .on(RoomEvent.TrackPublished, () => emit("participants"))
    .on(RoomEvent.TrackUnpublished, () => emit("participants"))
    .on(RoomEvent.TrackSubscribed, () => emit("participants"))
    .on(RoomEvent.TrackUnsubscribed, () => emit("participants"));

  const connect = async () => {
    updateState("connecting");
    try {
      await room.connect(url, token);
    } catch (err) {
      updateState("failed");
      emitError(err as Error);
      throw err;
    }
  };

  const disconnect = async () => {
    room.disconnect();
    updateState("idle");
  };

  const toggleMicrophone = async () => {
    const enabled = room.localParticipant.isMicrophoneEnabled;
    await room.localParticipant.setMicrophoneEnabled(!enabled);
    emit("participants");
    emit("state");
  };

  const toggleCamera = async () => {
    const target = !isCameraEnabled();
    cameraEnabled = target;
    if (room.localParticipant.setCameraEnabled) {
      await room.localParticipant.setCameraEnabled(target);
      cameraEnabled =
        (room.localParticipant as any).isCameraEnabled ?? target;
    }
    emit("participants");
  };

  const toggleScreenShare = async () => {
    const target = !isScreenShareEnabled();
    screenShareEnabled = target;
    if (room.localParticipant.setScreenShareEnabled) {
      await room.localParticipant.setScreenShareEnabled(target);
      screenShareEnabled =
        (room.localParticipant as any).isScreenShareEnabled ?? target;
    }
    emit("participants");
  };

  const isMicEnabled = () => room.localParticipant.isMicrophoneEnabled;
  const isCameraEnabled = () =>
    room.localParticipant.isCameraEnabled ?? cameraEnabled;
  const isScreenShareEnabled = () =>
    room.localParticipant.isScreenShareEnabled ?? screenShareEnabled;

  const getParticipantViews = (): LivekitParticipantView[] => {
    const localTrackState = room.localParticipant
      ? deriveTrackState(room.localParticipant)
      : undefined;
    const local = room.localParticipant
      ? [mapParticipant(room.localParticipant, role, true, localTrackState)]
      : [];

    // livekit-client v2+ uses remoteParticipants
    const remoteParticipants = (room as any).remoteParticipants ?? (room as any).participants;
    const remotes = remoteParticipants 
      ? (Array.from(remoteParticipants.values()) as Participant[]).map((p) =>
          mapParticipant(p as any, "speaker", false, deriveTrackState(p))
        )
      : [];

    return [...local, ...remotes];
  };

  const getParticipants = (): MediaParticipantState[] => {
    return getParticipantViews();
  };

  const getTracks = (): LivekitTrackView[] => {
    const remoteParticipants = (room as any).remoteParticipants ?? (room as any).participants;
    const allParticipants: Participant[] = [
      room.localParticipant,
      ...(remoteParticipants ? Array.from(remoteParticipants.values()) : []),
    ].filter(Boolean) as Participant[];

    return allParticipants.flatMap((participant) => {
      const trackPublications = (participant as any).trackPublications ?? (participant as any).tracks;
      if (!trackPublications) return [];
      return Array.from(trackPublications.values())
        .map((publication: any) => mapPublicationToTrackView(participant, publication as TrackPublication))
        .filter(Boolean) as LivekitTrackView[];
    });
  };

  const getVideoTracks = () =>
    getTracks().filter((track) => track.kind === "camera" || track.kind === "screen");

  const getAudioTracks = () =>
    getTracks().filter((track) => track.kind === "microphone");

  const on = (event: "state" | "participants", listener: Listener) => {
    listeners[event].add(listener);
  };

  const off = (event: "state" | "participants", listener: Listener) => {
    listeners[event].delete(listener);
  };

  return {
    connect,
    disconnect,
    toggleMicrophone,
    toggleCamera,
    toggleScreenShare,
    isMicEnabled,
    isCameraEnabled,
    isScreenShareEnabled,
    getParticipants,
    getParticipantViews,
    getTracks,
    getVideoTracks,
    getAudioTracks,
    getState: () => state,
    on,
    off,
    onStateChange: (listener: (state: LivekitConnectionState) => void) => {
      listeners.state.add(listener as Listener);
    },
    onError: (listener: ErrorListener) => {
      errorListeners.add(listener);
    },
  };
}

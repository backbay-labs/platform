import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { joinMediaRoom } from "@/lib/media/joinMediaRoom";
import {
  createLivekitClient,
  type LivekitClient,
  type LivekitConnectionState,
  type LivekitTrackView,
} from "@/lib/media/livekitClient";
import { getMediaRoomIdFromRequest } from "@/lib/media/mediaRoom";
import { logMediaEvent } from "@/lib/media/mediaLogger";
import { useMediaUiStore } from "@/state/mediaUiStore";
import type {
  MediaJoinRequest,
  MediaParticipantState,
  MediaRoomKind,
} from "@/types/media";
import type { RoamFocus } from "@/types/comms";

export type HookStatus =
  | "idle"
  | "joining"
  | "connected"
  | "reconnecting"
  | "error";

interface Params {
  kind: MediaRoomKind;
  podId?: string;
  missionId?: string;
  lobbyId?: string;
  autoJoin?: boolean;
  currentUserId?: string;
  onConnected?: (roomName: string) => void;
  onDisconnected?: () => void;
  onError?: (error: Error) => void;
  onRoamFocusChange?: (focus: RoamFocus) => void;
}

function buildRequest(params: Params): MediaJoinRequest {
  switch (params.kind) {
    case "pod":
      if (!params.podId) throw new Error("podId required for pod media room");
      return { kind: "pod", podId: params.podId };
    case "mission":
      if (!params.missionId)
        throw new Error("missionId required for mission media room");
      return { kind: "mission", missionId: params.missionId };
    case "lobby":
      if (!params.lobbyId)
        throw new Error("lobbyId required for lobby media room");
      return { kind: "lobby", lobbyId: params.lobbyId };
    case "run":
      // Future: run media rooms; for now treat as lobby-formatted id
      if (!params.lobbyId)
        throw new Error("run media rooms require lobbyId placeholder");
      return { kind: "lobby", lobbyId: params.lobbyId };
  }
}

function statusFromConnection(state: LivekitConnectionState): HookStatus {
  if (state === "connecting") return "joining";
  if (state === "reconnecting") return "reconnecting";
  if (state === "connected") return "connected";
  if (state === "failed") return "error";
  return "idle";
}

export interface MediaRoomController {
  status: HookStatus;
  error: Error | null;
  participants: MediaParticipantState[];
  videoTracks: LivekitTrackView[];
  audioTracks: LivekitTrackView[];
  isMicOn: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
  mediaRoomId: string;
  join: () => Promise<void>;
  leave: () => Promise<void>;
  toggleMic: () => Promise<void>;
  toggleCamera: () => Promise<void>;
  toggleScreenShare: () => Promise<void>;
  retry: () => Promise<void>;
}

export function useMediaRoom(params: Params): MediaRoomController {
  const { onConnected, onDisconnected, onError, onRoamFocusChange, autoJoin } =
    params;
  const {
    defaultMicOn,
    defaultCameraOn,
    defaultScreenShareOn,
    rememberDefaults,
    setDefaultMicOn,
    setDefaultCameraOn,
    setLastMediaContext,
  } = useMediaUiStore((state) => ({
    defaultMicOn: state.defaultMicOn,
    defaultCameraOn: state.defaultCameraOn,
    defaultScreenShareOn: state.defaultScreenShareOn,
    rememberDefaults: state.rememberDefaults,
    setDefaultMicOn: state.setDefaultMicOn,
    setDefaultCameraOn: state.setDefaultCameraOn,
    setLastMediaContext: state.setLastMediaContext,
  }));
  const [status, setStatus] = useState<HookStatus>("idle");
  const [error, setError] = useState<Error | null>(null);
  const [participants, setParticipants] = useState<MediaParticipantState[]>([]);
  const [videoTracks, setVideoTracks] = useState<LivekitTrackView[]>([]);
  const [audioTracks, setAudioTracks] = useState<LivekitTrackView[]>([]);
  const [isMicOn, setIsMicOn] = useState(defaultMicOn);
  const [isCameraOn, setIsCameraOn] = useState(defaultCameraOn);
  const [isScreenSharing, setIsScreenSharing] = useState(defaultScreenShareOn);
  const clientRef = useRef<LivekitClient | null>(null);
  // track identity from join response to avoid relying on mock users
  const [joinedIdentity, setJoinedIdentity] = useState<string | null>(null);
  const lastAutoJoinKey = useRef<string | null>(null);
  const lastScreenSharer = useRef<string | null>(null);

  const request = useMemo(
    () =>
      buildRequest({
        kind: params.kind,
        podId: params.podId,
        missionId: params.missionId,
        lobbyId: params.lobbyId,
      }),
    [params.kind, params.podId, params.missionId, params.lobbyId]
  );
  const mediaRoomId = useMemo(
    () => getMediaRoomIdFromRequest(request),
    [request]
  );
  const currentUserId = useMemo(
    () => params.currentUserId ?? joinedIdentity ?? "",
    [params.currentUserId, joinedIdentity]
  );

  const handleState = useCallback((state?: LivekitConnectionState) => {
    const client = clientRef.current;
    const nextState = state ?? client?.getState();
    if (!nextState) return;
    const nextStatus = statusFromConnection(nextState);
    setStatus(nextStatus);
    if (!client) return;
    setIsMicOn(client.isMicEnabled());
    setIsCameraOn(client.isCameraEnabled());
    setIsScreenSharing(client.isScreenShareEnabled());
  }, []);

  // Store values in refs to avoid recreating callbacks on every render
  const mediaRoomIdRef = useRef(mediaRoomId);
  const onRoamFocusChangeRef = useRef(onRoamFocusChange);
  const onDisconnectedRef = useRef(onDisconnected);
  
  useEffect(() => {
    mediaRoomIdRef.current = mediaRoomId;
  }, [mediaRoomId]);
  
  useEffect(() => {
    onRoamFocusChangeRef.current = onRoamFocusChange;
    onDisconnectedRef.current = onDisconnected;
  }, [onRoamFocusChange, onDisconnected]);

  const handleParticipants = useCallback(() => {
    const client = clientRef.current;
    if (!client) return;
    
    const livekitClient = client as LivekitClient;
    const nextParticipants = livekitClient.getParticipantViews?.() ?? livekitClient.getParticipants();
    setParticipants(nextParticipants);
    
    if (livekitClient.getVideoTracks) {
      setVideoTracks(livekitClient.getVideoTracks());
    }
    if (livekitClient.getAudioTracks) {
      setAudioTracks(livekitClient.getAudioTracks());
    }
    
    const cam = livekitClient.isCameraEnabled();
    setIsMicOn(livekitClient.isMicEnabled());
    setIsCameraOn(cam);
    setIsScreenSharing(livekitClient.isScreenShareEnabled());

    const screenShareParticipant = nextParticipants.find((p: MediaParticipantState) => p.isScreenSharing);
    const screenShareOwner = screenShareParticipant?.userId ?? null;
    if (!onRoamFocusChangeRef.current) return;
    if (screenShareOwner && screenShareOwner !== lastScreenSharer.current) {
      lastScreenSharer.current = screenShareOwner;
      onRoamFocusChangeRef.current({
        type: "screen",
        ownerId: screenShareOwner,
        roomId: mediaRoomIdRef.current,
      });
    } else if (!screenShareOwner && lastScreenSharer.current) {
      lastScreenSharer.current = null;
      onRoamFocusChangeRef.current({ type: "none" });
    }
  }, []);

  const join = useCallback(async () => {
    try {
      setStatus("joining");
      setError(null);
      const res = await joinMediaRoom(request);
      setJoinedIdentity(res.identity);
      const client = createLivekitClient({
        token: res.token,
        url: res.url,
        role: res.role,
      });

      clientRef.current = client;
      client.on("state", handleState);
      client.on("participants", handleParticipants);
      if (client.onStateChange) {
        client.onStateChange(handleState);
      }
      client.onError?.((err) => {
        setStatus("error");
        setError(err);
        onError?.(err);
        logMediaEvent("error", "media_client_error", {
          roomName: mediaRoomId,
          error: err.message,
        });
      });

      await client.connect();
      setParticipants(client.getParticipantViews?.() ?? client.getParticipants());
      if (client.getVideoTracks) {
        setVideoTracks(client.getVideoTracks());
      }
      if (client.getAudioTracks) {
        setAudioTracks(client.getAudioTracks());
      }
      setIsMicOn(client.isMicEnabled());
      setIsCameraOn(client.isCameraEnabled());
      setIsScreenSharing(client.isScreenShareEnabled());
      handleState("connected");
      setLastMediaContext({
        kind: params.kind,
        podId: params.podId,
        missionId: params.missionId,
        lobbyId: params.lobbyId,
        joinedAt: Date.now(),
      });
      onConnected?.(mediaRoomId);
      logMediaEvent("info", "join_success", {
        roomName: mediaRoomId,
        identity: res.identity,
        kind: params.kind,
      });
    } catch (err) {
      setError(err as Error);
      setStatus("error");
      onError?.(err as Error);
      logMediaEvent("error", "join_failure", {
        roomName: mediaRoomId,
        kind: params.kind,
        error: (err as Error).message,
      });
    }
  }, [
    handleParticipants,
    handleState,
    mediaRoomId,
    onConnected,
    onError,
    params.kind,
    params.lobbyId,
    params.missionId,
    params.podId,
    request,
    setLastMediaContext,
  ]);

  const retry = useCallback(async () => {
    await join();
  }, [join]);

  const currentUserIdRef = useRef(currentUserId);
  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  const leave = useCallback(async () => {
    if (clientRef.current) {
      clientRef.current.off("state", handleState);
      clientRef.current.off("participants", handleParticipants);
      await clientRef.current.disconnect();
      clientRef.current = null;
    }
    setStatus("idle");
    setParticipants([]);
    setVideoTracks([]);
    setAudioTracks([]);
    setIsMicOn(defaultMicOn);
    setIsCameraOn(defaultCameraOn);
    setIsScreenSharing(defaultScreenShareOn);
    lastScreenSharer.current = null;
    onRoamFocusChangeRef.current?.({ type: "none" });
    onDisconnectedRef.current?.();
    logMediaEvent("info", "leave", {
      roomName: mediaRoomId,
      identity: currentUserIdRef.current,
    });
  }, [
    handleParticipants,
    handleState,
    mediaRoomId,
    defaultCameraOn,
    defaultMicOn,
    defaultScreenShareOn,
  ]);

  const toggleMic = useCallback(async () => {
    setIsMicOn((prev) => !prev);
    if (clientRef.current) {
      await clientRef.current.toggleMicrophone();
    }
  }, []);

  const toggleCamera = useCallback(async () => {
    setIsCameraOn((prev) => !prev);
    if (clientRef.current) {
      await clientRef.current.toggleCamera();
    }
  }, []);

  const toggleScreenShare = useCallback(async () => {
    const nextIsScreenSharing = !isScreenSharing;
    setIsScreenSharing(nextIsScreenSharing);
    if (clientRef.current) {
      await clientRef.current.toggleScreenShare();
    }
    if (onRoamFocusChange) {
      if (nextIsScreenSharing) {
        logMediaEvent("info", "screen_share_start", {
          roomName: mediaRoomId,
          ownerId: currentUserId,
        });
        lastScreenSharer.current = currentUserId;
        onRoamFocusChange({
          type: "screen",
          ownerId: currentUserId,
          roomId: mediaRoomId,
        } as RoamFocus);
      } else {
        logMediaEvent("info", "screen_share_stop", {
          roomName: mediaRoomId,
          ownerId: currentUserId,
        });
        lastScreenSharer.current = null;
        onRoamFocusChange({ type: "none" });
      }
    }
  }, [currentUserId, isScreenSharing, mediaRoomId, onRoamFocusChange]);

  useEffect(() => {
    return () => {
      void leave();
    };
  }, [leave]);

  useEffect(() => {
    if (!autoJoin) return;
    const joinKey = JSON.stringify(request);
    if (lastAutoJoinKey.current === joinKey) return;
    lastAutoJoinKey.current = joinKey;
    void join();
  }, [autoJoin, join, request]);

  useEffect(() => {
    if (status !== "idle") return;
    setIsMicOn(defaultMicOn);
    setIsCameraOn(defaultCameraOn);
    setIsScreenSharing(defaultScreenShareOn);
  }, [defaultCameraOn, defaultMicOn, defaultScreenShareOn, status]);

  useEffect(() => {
    if (!rememberDefaults) return;
    setDefaultMicOn(isMicOn);
    setDefaultCameraOn(isCameraOn);
  }, [isCameraOn, isMicOn, rememberDefaults, setDefaultCameraOn, setDefaultMicOn]);

  return {
    status,
    error,
    participants,
    videoTracks,
    audioTracks,
    isMicOn,
    isCameraOn,
    isScreenSharing,
    mediaRoomId,
    join,
    leave,
    toggleMic,
    toggleCamera,
    toggleScreenShare,
    retry,
  };
}

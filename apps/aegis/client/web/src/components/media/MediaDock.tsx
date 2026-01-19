import React, { useCallback, useMemo } from "react";
import { Mic, MicOff, PhoneOff, Phone } from "lucide-react";
import { useMediaRoom, type MediaRoomController } from "@/hooks/useMediaRoom";
import { useMediaUiStore } from "@/state/mediaUiStore";
import type { MediaRoomKind } from "@/types/media";
import type { RoamFocus } from "@/types/comms";

export interface MediaDockProps {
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
  controller?: MediaRoomController;
}

const statusCopy: Record<
  ReturnType<typeof useMediaRoom>["status"],
  string
> = {
  idle: "Idle",
  joining: "Joining…",
  connected: "On frequency",
  reconnecting: "Reconnecting…",
  error: "Error",
};

export function MediaDock(props: MediaDockProps) {
  const { controller, ...context } = props;
  const internalMedia = useMediaRoom(context);
  const media = controller ?? internalMedia;
  const {
    defaultMicOn,
    defaultCameraOn,
    setDefaultMicOn,
    setDefaultCameraOn,
  } = useMediaUiStore((state) => ({
    defaultMicOn: state.defaultMicOn,
    defaultCameraOn: state.defaultCameraOn,
    setDefaultMicOn: state.setDefaultMicOn,
    setDefaultCameraOn: state.setDefaultCameraOn,
  }));

  const participants = useMemo(
    () =>
      media.participants
        .map((p) => p.displayName ?? p.userId)
        .join(", "),
    [media.participants]
  );

  const joinDisabled =
    media.status === "joining" || media.status === "connected";
  const leaveDisabled = media.status === "idle";
  const handleToggleDefaultMic = useCallback(
    () => setDefaultMicOn(!defaultMicOn),
    [defaultMicOn, setDefaultMicOn]
  );
  const handleToggleDefaultCamera = useCallback(
    () => setDefaultCameraOn(!defaultCameraOn),
    [defaultCameraOn, setDefaultCameraOn]
  );

  return (
    <div className="glass flex flex-col gap-2 rounded-xl p-4">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium">{statusCopy[media.status]}</div>
        {media.error ? (
          <div className="text-xs text-red-400">{media.error.message}</div>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={joinDisabled}
          onClick={() => media.join()}
          className="flex items-center gap-2 rounded-lg bg-cyan-500/20 px-3 py-2 text-sm text-cyan-100 disabled:opacity-50"
        >
          <Phone className="h-4 w-4" />
          Join
        </button>
        <button
          type="button"
          disabled={leaveDisabled}
          onClick={() => media.leave()}
          className="flex items-center gap-2 rounded-lg bg-red-500/20 px-3 py-2 text-sm text-red-100 disabled:opacity-50"
        >
          <PhoneOff className="h-4 w-4" />
          Leave
        </button>
        <button
          type="button"
          disabled={media.status !== "connected"}
          onClick={() => media.toggleMic()}
          className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-sm disabled:opacity-50"
        >
          {media.isMicOn ? (
            <Mic className="h-4 w-4" />
          ) : (
            <MicOff className="h-4 w-4" />
          )}
          Mic
        </button>
        {media.status === "error" ? (
          <button
            type="button"
            onClick={() => media.retry()}
            className="flex items-center gap-2 rounded-lg bg-amber-500/20 px-3 py-2 text-sm text-amber-100"
          >
            Retry
          </button>
        ) : null}
      </div>

      <div className="text-xs text-muted-foreground">
        Participants: {participants || "—"}
      </div>

      <div className="mt-1 grid gap-2 rounded-lg bg-white/5 p-3 text-xs text-slate-200">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase tracking-wide text-slate-400">
            Default Join State
          </span>
          <span className="text-[11px] text-slate-500">Applies on next join</span>
        </div>
        <button
          type="button"
          onClick={handleToggleDefaultMic}
          className="flex items-center justify-between rounded-md bg-white/5 px-3 py-2 text-left transition hover:bg-white/10"
          aria-pressed={defaultMicOn}
        >
          <span>Mic on by default</span>
          <span
            className={defaultMicOn ? "text-cyan-300" : "text-slate-500"}
          >
            {defaultMicOn ? "On" : "Off"}
          </span>
        </button>
        <button
          type="button"
          onClick={handleToggleDefaultCamera}
          className="flex items-center justify-between rounded-md bg-white/5 px-3 py-2 text-left transition hover:bg-white/10"
          aria-pressed={defaultCameraOn}
        >
          <span>Camera on by default</span>
          <span
            className={defaultCameraOn ? "text-cyan-300" : "text-slate-500"}
          >
            {defaultCameraOn ? "On" : "Off"}
          </span>
        </button>
      </div>
    </div>
  );
}

import React, { useEffect, useMemo, useRef } from "react";
import { useMediaRoom, type MediaRoomController } from "@/hooks/useMediaRoom";
import type { MediaRoomKind } from "@/types/media";
import type { RoamFocus } from "@/types/comms";

type MediaPaneContext = {
  kind?: MediaRoomKind;
  podId?: string;
  missionId?: string;
  lobbyId?: string;
  autoJoin?: boolean;
  currentUserId?: string;
  onConnected?: (roomName: string) => void;
  onDisconnected?: () => void;
  onError?: (error: Error) => void;
  onRoamFocusChange?: (focus: RoamFocus) => void;
};

interface RoomMediaPaneProps extends MediaPaneContext {
  controller?: MediaRoomController;
  title?: string;
}

const statusLabel: Record<ReturnType<typeof useMediaRoom>["status"], string> = {
  idle: "Idle",
  joining: "Joining…",
  connected: "Live",
  reconnecting: "Reconnecting…",
  error: "Error",
};

type TrackBadge = "Presenter" | "Local" | "Screen";

function VideoTile({
  track,
  name,
  badge,
}: {
  track: MediaRoomController["videoTracks"][number];
  name: string;
  badge?: TrackBadge;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    track.attach(el);
    return () => track.detach(el);
  }, [track]);

  return (
    <div className="space-y-2 rounded-lg border border-white/10 bg-white/5 p-2">
      <div className="relative aspect-video overflow-hidden rounded-md bg-black/60">
        <video
          ref={videoRef}
          className="h-full w-full object-cover"
          autoPlay
          muted={track.isLocal}
          playsInline
        />
        {badge ? (
          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full border border-cyan-neon/40 bg-cyan-neon/15 px-2 py-1 text-[10px] uppercase tracking-[0.12em] text-cyan-neon">
            {badge}
          </span>
        ) : null}
      </div>
      <div className="flex items-center justify-between text-xs text-slate-200">
        <span className="font-semibold">{name}</span>
        <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] uppercase text-slate-400">
          {track.kind === "screen" ? "Screen" : "Camera"}
        </span>
      </div>
    </div>
  );
}

function AudioAttachment({
  track,
}: {
  track: MediaRoomController["audioTracks"][number];
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    track.attach(el);
    return () => track.detach(el);
  }, [track]);

  return <audio ref={audioRef} className="hidden" autoPlay />;
}

export function RoomMediaPane({
  controller,
  title = "Media Room",
  ...context
}: RoomMediaPaneProps) {
  // Always call hook unconditionally to satisfy rules of hooks
  // Use 'pod' as default kind when not provided (won't be used if controller is provided)
  const internalMedia = useMediaRoom({
    kind: context.kind ?? "pod",
    podId: context.podId,
    missionId: context.missionId,
    lobbyId: context.lobbyId,
    autoJoin: context.autoJoin ?? true,
    currentUserId: context.currentUserId,
    onConnected: context.onConnected,
    onDisconnected: context.onDisconnected,
    onError: context.onError,
    onRoamFocusChange: context.onRoamFocusChange,
  });

  // Use provided controller if available, otherwise use internal hook
  const media = controller ?? internalMedia;

  // Validate that we have proper context if no controller
  if (!controller && !context.kind) {
    throw new Error("RoomMediaPane requires a media context when no controller is provided");
  }

  const screenShareTrack = useMemo(
    () => media.videoTracks.find((track) => track.kind === "screen"),
    [media.videoTracks]
  );
  const videoTracks = useMemo(
    () => media.videoTracks.filter((track) => track.kind !== "screen"),
    [media.videoTracks]
  );
  const presenter = useMemo(
    () =>
      screenShareTrack
        ? media.participants.find((p) => p.userId === screenShareTrack.participantId)
        : undefined,
    [media.participants, screenShareTrack]
  );
  const screenShareOwner = presenter ?? media.participants.find((p) => p.isScreenSharing);
  const idle = media.status === "idle";

  return (
    <div className="rounded-xl border border-white/10 bg-black/30 p-3 space-y-3">
      <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.16em] text-slate-400">
        <span>{title}</span>
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] ${
            media.status === "connected"
              ? "border-cyan-neon/40 bg-cyan-neon/10 text-cyan-neon"
              : "border-white/10 bg-white/5 text-slate-300"
          }`}
        >
          {statusLabel[media.status]}
        </span>
      </div>

      {screenShareTrack || screenShareOwner ? (
        <div className="rounded-lg border border-cyan-neon/30 bg-cyan-neon/5 p-3">
          <div className="mb-2 flex items-center justify-between text-xs text-cyan-neon">
            <span>
              {screenShareOwner?.displayName ?? screenShareOwner?.userId ?? "Presenter"} is presenting
            </span>
            <span className="rounded-full border border-cyan-neon/30 bg-cyan-neon/10 px-2 py-1 text-[10px] text-cyan-neon">
              Screen share
            </span>
          </div>
          {screenShareTrack ? (
            <VideoTile
              track={screenShareTrack}
              name={screenShareOwner?.displayName ?? screenShareOwner?.userId ?? "Presenter"}
              badge="Presenter"
            />
          ) : (
            <div className="rounded-md border border-cyan-neon/30 bg-cyan-neon/10 px-3 py-2 text-xs text-cyan-neon/80">
              Stream is starting…
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-md border border-white/5 bg-white/5 px-3 py-2 text-xs text-slate-500">
          No active screen share
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
        {videoTracks.length === 0 ? (
          <div className="col-span-2 md:col-span-3 rounded-md border border-white/5 bg-white/5 p-3 text-center text-xs text-slate-500">
            {idle ? "Join to view participants" : "No video participants yet"}
          </div>
        ) : (
          videoTracks.map((track) => (
            <VideoTile
              key={track.id}
              track={track}
              name={
                media.participants.find((p) => p.userId === track.participantId)
                  ?.displayName ?? track.participantName ?? track.participantId
              }
              badge={track.isLocal ? "Local" : undefined}
            />
          ))
        )}
      </div>

      {media.audioTracks.map((track) => (
        <AudioAttachment key={track.id} track={track} />
      ))}

      {media.participants.length > 0 ? (
        <div className="flex flex-wrap gap-2 text-[11px] text-slate-400">
          {media.participants.map((p) => (
            <span
              key={p.userId}
              className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-2 py-1"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-neon" />
              {p.displayName ?? p.userId}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

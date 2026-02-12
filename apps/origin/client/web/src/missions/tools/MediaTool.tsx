"use client";

/**
 * App-integrated MediaTool — LiveKit media for pod missions
 * New tool for mission-embedded media (glia.media)
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Camera,
  CameraOff,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Phone,
  PhoneOff,
  Users,
  Video,
} from "lucide-react";

import { useMissionRuntime, type MissionTool, type MissionToolRenderProps } from "@/compat/oos-stubs";
import { cn } from "@/lib/utils";
import { useMediaRoom, type MediaRoomController } from "@/hooks/useMediaRoom";
import { getCurrentUser } from "@/lib/currentUser";

// ─────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────

interface MediaToolConfig {
  missionId?: string;
  lobbyId?: string;
  currentUserId?: string;
  autoJoin?: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Tool Panel Component
// ─────────────────────────────────────────────────────────────────────────────

export function MediaToolPanel({ toolId, config, context }: MissionToolRenderProps) {
  const { dispatch } = useMissionRuntime();
  const currentUser = getCurrentUser();

  // Extract config or use defaults
  const toolConfig = config as MediaToolConfig | undefined;
  
  // For mission context, use the runId to construct a media room
  const missionIdForMedia = toolConfig?.missionId ?? context.runId.replace("run_", "");

  const media = useMediaRoom({
    kind: "mission",
    missionId: missionIdForMedia,
    currentUserId: toolConfig?.currentUserId ?? currentUser.id,
    autoJoin: toolConfig?.autoJoin ?? false,
    onConnected: (roomName) => {
      dispatch({
        type: "tool/event",
        toolId,
        name: "media/joined",
        data: { roomName },
      });
    },
    onDisconnected: () => {
      dispatch({
        type: "tool/event",
        toolId,
        name: "media/left",
        data: {},
      });
    },
  });

  // Track media state changes for mission events
  useEffect(() => {
    if (media.isScreenSharing) {
      dispatch({
        type: "tool/event",
        toolId,
        name: "media/screenShareStarted",
        data: {},
      });
    }
  }, [media.isScreenSharing, dispatch, toolId]);

  return (
    <div className="media-tool flex h-full flex-col">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/40 px-4 py-3">
        <div className="flex items-center gap-2">
          <Video className="h-4 w-4 text-muted-foreground" />
          <span className="text-sm font-medium">Media</span>
        </div>
        <div className="flex items-center gap-1 text-xs text-muted-foreground">
          <Users className="h-3 w-3" />
          <span>
            {media.status === "connected"
              ? `${media.participants.length} in call`
              : media.status === "joining"
                ? "joining..."
                : "not connected"}
          </span>
        </div>
      </div>

      {/* Video Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {media.status === "idle" && (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="text-center">
              <Phone className="h-12 w-12 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">
                Join the call to collaborate with your pod
              </p>
            </div>
            <button
              onClick={media.join}
              className="flex items-center gap-2 rounded-lg bg-emerald-neon/20 px-4 py-2 text-sm font-medium text-emerald-neon hover:bg-emerald-neon/30 transition-colors"
            >
              <Phone className="h-4 w-4" />
              Join Call
            </button>
          </div>
        )}

        {media.status === "joining" && (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-neon border-t-transparent" />
            <p className="text-sm text-muted-foreground">Joining call...</p>
          </div>
        )}

        {media.status === "error" && (
          <div className="flex flex-col items-center justify-center h-full gap-4">
            <div className="text-center">
              <PhoneOff className="h-12 w-12 text-destructive mx-auto mb-2" />
              <p className="text-sm text-destructive">Failed to join call</p>
              {media.error && (
                <p className="text-xs text-muted-foreground mt-1">
                  {media.error.message}
                </p>
              )}
            </div>
            <button
              onClick={media.retry}
              className="flex items-center gap-2 rounded-lg bg-muted/40 px-4 py-2 text-sm font-medium text-foreground hover:bg-muted/60 transition-colors"
            >
              Retry
            </button>
          </div>
        )}

        {media.status === "connected" && (
          <div className="grid gap-2 grid-cols-1 md:grid-cols-2">
            {/* Video tiles */}
            {media.videoTracks.length > 0 ? (
              media.videoTracks.map((track) => (
                <div
                  key={track.id}
                  className="relative aspect-video rounded-lg overflow-hidden bg-muted/20 border border-border/40"
                >
                  <video
                    ref={(el) => {
                      if (el) {
                        track.attach(el);
                      }
                    }}
                    autoPlay
                    playsInline
                    muted={track.isLocal}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
                    {track.participantName ?? track.participantId}
                    {track.isLocal && " (you)"}
                  </div>
                  {track.kind === "screen" && (
                    <div className="absolute top-2 right-2 rounded-full bg-cyan-neon/80 px-2 py-0.5 text-xs text-black">
                      Screen
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="col-span-full flex flex-col items-center justify-center py-8 text-muted-foreground">
                <CameraOff className="h-8 w-8 mb-2" />
                <p className="text-sm">No video streams</p>
              </div>
            )}
          </div>
        )}

        {/* Participants list (when connected) */}
        {media.status === "connected" && media.participants.length > 0 && (
          <div className="mt-4 border-t border-border/40 pt-4">
            <div className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">
              Participants
            </div>
            <div className="flex flex-wrap gap-1">
              {media.participants.map((p) => (
                <div
                  key={p.userId}
                  className={cn(
                    "flex items-center gap-1.5 rounded-full px-2 py-1 text-xs",
                    p.isInMediaRoom
                      ? "bg-emerald-neon/10 text-emerald-neon"
                      : "bg-muted/40 text-muted-foreground"
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      p.isInMediaRoom ? "bg-emerald-neon" : "bg-muted-foreground"
                    )}
                  />
                  {p.displayName ?? p.userId}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Controls */}
      {media.status === "connected" && (
        <div className="border-t border-border/40 p-3">
          <div className="flex items-center justify-center gap-2">
            <MediaControlButton
              active={media.isMicOn}
              onClick={media.toggleMic}
              icon={media.isMicOn ? Mic : MicOff}
              label={media.isMicOn ? "Mute" : "Unmute"}
              activeColor="emerald"
            />
            <MediaControlButton
              active={media.isCameraOn}
              onClick={media.toggleCamera}
              icon={media.isCameraOn ? Camera : CameraOff}
              label={media.isCameraOn ? "Stop Video" : "Start Video"}
              activeColor="cyan"
            />
            <MediaControlButton
              active={media.isScreenSharing}
              onClick={media.toggleScreenShare}
              icon={media.isScreenSharing ? Monitor : MonitorOff}
              label={media.isScreenSharing ? "Stop Share" : "Share Screen"}
              activeColor="magenta"
            />
            <button
              onClick={media.leave}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/20 text-destructive hover:bg-destructive/30 transition-colors"
              title="Leave Call"
            >
              <PhoneOff className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper Components
// ─────────────────────────────────────────────────────────────────────────────

interface MediaControlButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  activeColor: "emerald" | "cyan" | "magenta";
}

function MediaControlButton({
  active,
  onClick,
  icon: Icon,
  label,
  activeColor,
}: MediaControlButtonProps) {
  const colorClasses = {
    emerald: active
      ? "bg-emerald-neon/20 text-emerald-neon hover:bg-emerald-neon/30"
      : "bg-muted/40 text-muted-foreground hover:bg-muted/60",
    cyan: active
      ? "bg-cyan-neon/20 text-cyan-neon hover:bg-cyan-neon/30"
      : "bg-muted/40 text-muted-foreground hover:bg-muted/60",
    magenta: active
      ? "bg-magenta-neon/20 text-magenta-neon hover:bg-magenta-neon/30"
      : "bg-muted/40 text-muted-foreground hover:bg-muted/60",
  };

  return (
    <button
      onClick={onClick}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-lg transition-colors",
        colorClasses[activeColor]
      )}
      title={label}
    >
      <Icon className="h-4 w-4" />
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tool Definition
// ─────────────────────────────────────────────────────────────────────────────

export const AppMediaTool: MissionTool = {
  id: "glia.media",
  title: "Media",
  description: "Video/audio call for pod collaboration",
  icon: <Video className="h-4 w-4" />,
  Panel: MediaToolPanel,
  handlesEvents: true,
};


"use client";

import { cn } from "@/lib/utils";
import { selectMissionState, useMissionStore } from "@/state/missionStore";
import type { MissionPhase } from "@/types/missions";
import { ArrowRight, EyeOff, Lock } from "lucide-react";
import { useCallback } from "react";

interface RealmPortalMinimapProps {
  missionId: string;
  phase: MissionPhase;
  realmId: string;
  className?: string;
}

export function RealmPortalMinimap({
  missionId,
  phase,
  realmId,
  className,
}: RealmPortalMinimapProps) {
  const { portalState, viewMode } = useMissionStore((state) =>
    selectMissionState(state, missionId)
  );
  const { setViewMode, setPortalState, setFocusToast } = useMissionStore();
  const isLocked = portalState === "LOCKED";
  const isDisabled = portalState === "DISABLED";

  const showFocusToast = useCallback(
    (message: string, duration = 3000) => {
      setFocusToast(missionId, message);
      window.setTimeout(() => setFocusToast(missionId, null), duration);
    },
    [missionId, setFocusToast]
  );

  const handleClick = () => {
    if (portalState !== "UNLOCKED") {
      if (portalState === "LOCKED") {
        showFocusToast("Let's get off the ground first. Portal unlocks once we're in Cruise.");
      }
      return;
    }

    if (viewMode === "REALM_VIEW") {
      setViewMode(missionId, "HUD_FOCUS");
    } else {
      setViewMode(missionId, "REALM_VIEW");
    }
    setPortalState(missionId, portalState);
  };

  const realmName =
    realmId === "outora"
      ? "Outora Library"
      : realmId === "astren"
      ? "Astren Garden"
      : "Lunara Rooftop";

  const phaseColor =
    phase === "LAUNCH"
      ? "text-cyan-neon"
      : phase === "LANDING"
      ? "text-magenta-neon"
      : "text-slate-200";

  const phaseBorder =
    phase === "LAUNCH"
      ? "border-cyan-neon/20 bg-cyan-neon/10"
      : phase === "LANDING"
      ? "border-magenta-neon/20 bg-magenta-neon/10"
      : "border-white/10 bg-white/5";

  return (
    <button
      onClick={isDisabled ? undefined : handleClick}
      disabled={isDisabled}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-black/50 backdrop-blur-sm transition-all",
        "w-[240px] h-[150px]",
        !isDisabled &&
          "hover:border-cyan-neon/60 hover:shadow-[0_0_24px_rgba(34,211,238,0.25)] cursor-pointer",
        isDisabled && "opacity-50 border-white/5",
        isLocked && "cursor-not-allowed",
        className
      )}
    >
      {/* Mini Viewport */}
      <div className="relative h-[75%] w-full overflow-hidden bg-gradient-to-b from-[#0b101b] to-[#05080f]">
        {/* Placeholder visual - could be an image later */}
        <div className="absolute inset-0 opacity-60 mix-blend-overlay">
          <div className="h-full w-full bg-[radial-gradient(circle_at_50%_50%,rgba(34,211,238,0.15),transparent_70%)]" />
        </div>

        {/* Overlays: Top Row */}
        <div className="absolute left-3 top-3 right-3 flex items-center justify-between">
          <div className="rounded-full border border-white/10 bg-black/40 px-2 py-1 text-[9px] uppercase tracking-wider text-slate-300 backdrop-blur-md">
            {realmName}
          </div>
          <div
            className={cn(
              "rounded-full border px-2 py-1 text-[9px] uppercase tracking-wider backdrop-blur-md",
              phaseBorder,
              phaseColor
            )}
          >
            {phase}
          </div>
        </div>

        {/* Locked State Overlay */}
        {isLocked && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/60 backdrop-blur-[2px] p-4 text-center">
            <Lock className="mb-1 h-4 w-4 text-slate-400" />
            <div className="text-[10px] font-medium text-slate-300 uppercase tracking-widest">
              Locked
            </div>
          </div>
        )}
      </div>

      {/* Footer Strip */}
      <div className="flex h-[25%] w-full items-center justify-between border-t border-white/5 bg-white/5 px-4">
        <div className="flex items-center gap-2">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400 transition-colors group-hover:text-cyan-neon">
            {isLocked
              ? "Portal unlocks soon"
              : isDisabled
              ? "Portal disabled"
              : "Enter realm"}
          </div>
        </div>
        <div className="text-slate-500 transition-colors group-hover:text-cyan-neon">
          {isLocked ? (
            <Lock className="h-3 w-3" />
          ) : isDisabled ? (
            <EyeOff className="h-3 w-3" />
          ) : (
            <ArrowRight className="h-3 w-3" />
          )}
        </div>
      </div>
    </button>
  );
}

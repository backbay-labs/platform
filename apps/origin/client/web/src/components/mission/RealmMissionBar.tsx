"use client";

import { selectMissionState, useMissionStore } from "@/state/missionStore";
import type { Mission, MissionPhase } from "@/types/missions";
import { GlowButton } from "@backbay/glia";
import { ArrowLeft, Crosshair, Lock } from "lucide-react";

interface RealmMissionBarProps {
  mission: Mission;
  phase: MissionPhase;
  progress: number;
  remainingSeconds: number;
}

export function RealmMissionBar({
  mission,
  phase,
  progress,
  remainingSeconds,
}: RealmMissionBarProps) {
  const missionUi = useMissionStore((state) => selectMissionState(state, mission.id));
  const { setViewMode, setPortalState, setLockOpen, setLockTab, setAgentPrompt, setDriftOpen } =
    useMissionStore();
  const minutesLeft = Math.max(0, Math.ceil(remainingSeconds / 60));
  const clampedProgress = Math.min(100, Math.max(0, progress));

  const realmName =
    mission.realmId === "outora"
      ? "Outora Library"
      : mission.realmId === "astren"
      ? "Astren Garden"
      : "Lunara Rooftop";

  return (
    <div className="fixed top-0 left-0 right-0 z-20 flex items-center justify-between border-b border-white/10 bg-black/40 px-6 py-3 backdrop-blur-md">
      {/* Left: Mission Meta */}
      <div className="flex flex-col">
        <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-slate-400">
          <span>Mission Active</span>
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.8)]" />
        </div>
        <div className="text-xs text-slate-300">
          {realmName} {mission.tags[0] ? `• ${mission.tags[0]}` : ""}
        </div>
      </div>

      {/* Center: Mini Runway */}
      <div className="hidden md:flex flex-col items-center w-full max-w-md gap-1">
        <div className="relative h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
          {/* Gradient segments */}
          <div className="flex h-full w-full">
            <div className="w-[20%] bg-gradient-to-r from-cyan-neon/20 to-transparent" />
            <div className="w-[60%] bg-transparent" />
            <div className="w-[20%] bg-gradient-to-l from-magenta-neon/20 to-transparent" />
          </div>
          {/* Progress Marker */}
          <div
            className="absolute top-0 bottom-0 w-1 bg-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.8)] transition-all duration-500"
            style={{ left: `${clampedProgress}%` }}
          />
        </div>
        <div className="flex w-full justify-between text-[9px] uppercase tracking-widest text-slate-500">
          <span>Launch</span>
          <span>Cruise</span>
          <span>Landing</span>
        </div>
      </div>

      {/* Right: Phase & Controls */}
      <div className="flex items-center gap-4">
        <div className="hidden lg:flex flex-col items-end text-right">
          <div className="text-[10px] uppercase tracking-widest text-cyan-neon">
            {phase}
          </div>
          <div className="text-xs text-slate-300">~{minutesLeft} min left</div>
        </div>

        <div className="flex items-center gap-2">
          {/* Realm Controls */}
          <button
            onClick={() => {
              setLockTab(mission.id, "micro");
              setLockOpen(mission.id, true);
              setAgentPrompt(mission.id, null);
            }}
            className="flex items-center justify-center w-8 h-8 rounded-full border border-white/10 bg-white/5 hover:bg-white/10 hover:border-cyan-neon/30 transition-colors"
            title="Lock In / Offload"
          >
            <Lock className="w-3 h-3 text-slate-300" />
          </button>
          <button
            onClick={() => setDriftOpen(mission.id, true)}
            className="flex items-center justify-center w-8 h-8 rounded-full border border-white/10 bg-white/5 hover:bg-white/10 hover:border-amber-300/30 transition-colors"
            title="Mark Drift"
          >
            <Crosshair className="w-3 h-3 text-slate-300" />
          </button>

          <div className="h-6 w-[1px] bg-white/10 mx-1" />

          <GlowButton
            glow="low"
            variant="outline"
            className="h-8 gap-2 px-3 text-xs"
            onClick={() => {
              setViewMode(mission.id, "HUD_FOCUS");
              setPortalState(mission.id, missionUi.portalState);
            }}
          >
            <ArrowLeft className="w-3 h-3" />
            Back to HUD
          </GlowButton>
        </div>
      </div>
    </div>
  );
}

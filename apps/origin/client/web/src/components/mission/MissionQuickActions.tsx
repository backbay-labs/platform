"use client";

import type { Mission } from "@/types/missions";
import { GlowButton } from "@backbay/glia";
import { AlarmClock, Clock3, Play, Zap } from "lucide-react";

interface MissionQuickActionsProps {
  onNew: () => void;
  onResume: () => void;
  lastActiveMission?: Mission;
  toast?: string;
}

export function MissionQuickActions({
  onNew,
  onResume,
  lastActiveMission,
  toast,
}: MissionQuickActionsProps) {
  return (
    <div className="rounded-2xl border border-cyan-neon/20 bg-black/50 px-5 py-4 shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-neon/70">
            Mission Flow v1
          </p>
          <div className="flex items-center gap-3">
            <AlarmClock className="w-4 h-4 text-cyan-neon" />
            <div>
              <h3 className="text-lg font-semibold">Ready to spin up a mission?</h3>
              <p className="text-sm text-slate-400">
                Solo mode, neon realms, quick debriefs.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GlowButton glow="low" className="gap-2" onClick={onNew}>
            <Zap className="w-4 h-4" />
            New Mission
          </GlowButton>
          <GlowButton
            variant="outline"
            glow="low"
            className="gap-2"
            onClick={onResume}
          >
            <Play className="w-4 h-4" /> Resume Last
          </GlowButton>
        </div>
      </div>

      {lastActiveMission ? (
        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-white/10 bg-white/5 px-4 py-3">
          <div className="flex items-center gap-2 text-slate-300">
            <Clock3 className="w-4 h-4 text-cyan-neon" />
            <div className="text-sm">
              <div className="font-semibold text-white">{lastActiveMission.title}</div>
              <div className="text-xs text-slate-400 uppercase tracking-[0.16em]">
                {lastActiveMission.status} — tap Resume to jump back in
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="mt-3 rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          {toast}
        </div>
      ) : null}
    </div>
  );
}

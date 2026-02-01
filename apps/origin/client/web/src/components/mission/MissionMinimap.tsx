"use client";

import { useMemo, useState } from "react";

import type { Mission, MissionDrift, MissionPhase, MinimapEvent } from "@/types/missions";
import { cn } from "@/lib/utils";

type Props = {
  mission: Mission;
  progress: number;
  drifts: MissionDrift[];
  events: MinimapEvent[];
  currentPhase: MissionPhase;
  variant?: "HUD" | "CONSOLE";
  onEventClick?: (event: MinimapEvent) => void;
};

const phaseGradients = [
  { width: "20%", className: "bg-gradient-to-r from-cyan-neon/20 via-cyan-neon/10 to-transparent" },
  { width: "60%", className: "bg-white/8" },
  { width: "20%", className: "bg-gradient-to-l from-magenta-neon/20 via-magenta-neon/10 to-transparent" },
];

const driftLabel: Record<string, string> = {
  RABBIT_HOLE: "Rabbit hole",
  DOOMSCROLL: "Doomscroll",
  LIFE_ADMIN: "Life admin",
  SOCIAL: "Chat/social",
  BRAIN_FOG: "Brain fog",
  OTHER: "Drift",
};

export function MissionMinimap({
  mission,
  progress,
  drifts,
  events,
  currentPhase,
  variant = "HUD",
  onEventClick,
}: Props) {
  const clampedProgress = Math.min(100, Math.max(0, progress));
  const markerLeft = `calc(${clampedProgress}% - 6px)`;
  const height = variant === "CONSOLE" ? "h-[56px]" : "h-[52px]";

  const counts = useMemo(() => {
    const offloads = events.filter((e) => e.type === "OFFLOAD").length;
    const pauses = events.filter((e) => e.type === "PAUSE").length;
    const resumes = events.filter((e) => e.type === "RESUME").length;
    return { drifts: drifts.length, offloads, pauses, resumes };
  }, [events, drifts]);

  const [hoverPercent, setHoverPercent] = useState<number | null>(null);

  const combinedEvents: MinimapEvent[] = useMemo(
    () => [
      ...events,
      ...drifts
        .filter((d) => typeof d.progressPercent === "number")
        .map((d) => ({
          id: d.id,
          type: "DRIFT" as const,
          progressPercent: d.progressPercent ?? 0,
          label: driftLabel[d.type] ?? "Drift",
          at: new Date(d.occurredAt).getTime(),
          meta: { note: d.note },
        })),
    ],
    [events, drifts],
  );

  return (
    <div
      className={cn(
        "w-full rounded-2xl border border-white/10 bg-black/40 px-3 py-2 backdrop-blur-sm",
        variant === "CONSOLE" ? "max-w-3xl" : "max-w-[520px]",
      )}
    >
      <div className={cn("relative w-full", height)}>
        <div
          className="absolute inset-x-0 top-0 h-full"
          onMouseMove={(e) => {
            const rect = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
            const pct = ((e.clientX - rect.left) / rect.width) * 100;
            setHoverPercent(Math.min(100, Math.max(0, pct)));
          }}
          onMouseLeave={() => setHoverPercent(null)}
        >
          <div className="h-[12px] w-full rounded-full border border-white/8 bg-white/5 overflow-hidden mt-2">
            <div className="relative flex h-full w-full">
              {phaseGradients.map((seg, idx) => (
                <div key={idx} className={cn("h-full", seg.className)} style={{ width: seg.width }} />
              ))}
              <div
                className="absolute left-0 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-cyan-neon/70"
                style={{ width: `${clampedProgress}%` }}
              />
            </div>
          </div>

          <div
            className="absolute left-0 top-1 h-4 w-8 rounded-full border border-cyan-neon bg-cyan-neon/70 shadow-[0_0_12px_rgba(34,211,238,0.6)] transition-all"
            style={{ left: markerLeft }}
          >
            <div className="absolute left-0 top-[6px] h-[2px] w-8 -z-10 bg-cyan-neon/20 blur-sm" />
            <div className="absolute right-1 top-[4px] h-2 w-2 rotate-90 border-t-2 border-r-2 border-white/80" />
          </div>

          {combinedEvents.map((event) => {
            const left = `${Math.min(100, Math.max(0, event.progressPercent))}%`;
            const isDrift = event.type === "DRIFT";
            const color =
              event.type === "PAUSE"
                ? "bg-slate-300"
                : event.type === "RESUME"
                  ? "bg-cyan-neon"
                  : event.type === "OFFLOAD"
                    ? "bg-purple-400"
                    : "bg-amber-300";
            return (
              <button
                key={event.id}
                className="absolute -bottom-0.5 flex -translate-x-1/2 flex-col items-center text-[9px] text-slate-400"
                style={{ left }}
                title={`${event.label ?? event.type} @ ${Math.round(event.progressPercent)}%`}
                onClick={() => onEventClick?.(event)}
              >
                <span className={cn("h-3 w-[2px] rounded-full", color, isDrift ? "shadow-[0_0_6px_rgba(251,191,36,0.9)]" : "")} />
              </button>
            );
          })}

          {hoverPercent !== null ? (
            <div
              className="absolute -top-3 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 bg-black/60 px-2 py-[2px] text-[10px] text-slate-200"
              style={{ left: `${hoverPercent}%` }}
            >
              ~{Math.round(hoverPercent)}%
            </div>
          ) : null}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500">
        <span>Drifts: {counts.drifts}</span>
        <span>Vault: {counts.offloads}</span>
        <span>Pauses: {counts.pauses}</span>
        {mission.status === "PAUSED" ? <span className="text-amber-300">Paused</span> : null}
      </div>
    </div>
  );
}

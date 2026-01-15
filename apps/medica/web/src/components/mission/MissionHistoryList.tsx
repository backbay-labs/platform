"use client";

import Link from "next/link";

import { formatDuration } from "@/lib/missions";
import { cn } from "@/lib/utils";
import type { Mission, Realm } from "@/types/missions";

interface MissionHistoryListProps {
  missions: Mission[];
  realms: Realm[];
}

const statusColors: Record<string, string> = {
  ACTIVE: "text-cyan-neon",
  PAUSED: "text-amber-200",
  COMPLETED: "text-emerald-300",
  ABORTED: "text-rose-300",
  DRAFT: "text-slate-300",
};

export function MissionHistoryList({ missions, realms }: MissionHistoryListProps) {
  const realmName = (id: string) =>
    realms.find((realm) => realm.id === id)?.name ?? "Unknown realm";

  return (
    <div className="rounded-2xl border border-white/10 bg-black/40 p-4 shadow-[0_20px_60px_rgba(0,0,0,0.45)]">
      <div className="flex items-center justify-between mb-3">
        <div>
          <p className="text-[10px] uppercase tracking-[0.24em] text-slate-500">
            Hyperfocus Lab
          </p>
          <h3 className="text-lg font-semibold">Mission History</h3>
        </div>
        <div className="text-xs text-slate-400">
          Showing {missions.length} missions
        </div>
      </div>

      <div className="divide-y divide-white/5">
        {missions.map((mission) => (
          <Link
            key={mission.id}
            href={`/mission/${mission.id}`}
            className="group grid grid-cols-2 md:grid-cols-6 gap-2 items-center py-3 px-2 rounded-lg transition hover:bg-white/5"
          >
            <div className="space-y-1">
              <div className="text-sm font-semibold group-hover:text-white">
                {mission.title}
              </div>
              <div className="text-xs text-slate-400 capitalize">
                {mission.tags.join(" • ")}
              </div>
            </div>

            <div className="text-sm text-slate-300">{realmName(mission.realmId)}</div>

            <div className="hidden md:block text-sm text-slate-300">
              {formatDuration(mission.durationMinutes)}
            </div>

            <div className="hidden md:block text-sm text-slate-400">
              {mission.startedAt
                ? new Date(mission.startedAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })
                : "—"}
            </div>

            <div
              className={cn(
                "text-xs font-semibold uppercase tracking-[0.16em]",
                statusColors[mission.status] ?? "text-slate-300",
              )}
            >
              {mission.status}
            </div>

            <div className="flex items-center gap-2 justify-end">
              <span className="text-[11px] text-slate-500">
                {mission.microStepCount ?? 0} μsteps • {mission.offloadCount ?? 0} vault • {mission.driftCount ?? 0} drifts
              </span>
              {mission.happyPathRating ? (
                <div className="text-xs text-emerald-300">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <span key={idx}>{idx < (mission.happyPathRating ?? 0) ? "★" : "☆"}</span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-slate-500">No rating</span>
              )}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

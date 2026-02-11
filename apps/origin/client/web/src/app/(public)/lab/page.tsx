"use client";

import { useMemo, useState } from "react";

import { MissionHistoryList } from "@/components/mission/MissionHistoryList";
import { NewMissionModal } from "@/components/mission/NewMissionModal";
import { formatDuration, useMissionManager } from "@/lib/missions";
import { type HudProfile } from "@/types/missions";
import { GlowButton } from "@backbay/glia";
import { Calendar, Play, Sparkles, Zap } from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";

const now = () => new Date();

const isSameWeek = (dateString?: string) => {
  if (!dateString) return false;
  const date = new Date(dateString);
  const current = now();
  const startOfWeek = new Date(current);
  startOfWeek.setDate(current.getDate() - current.getDay());
  startOfWeek.setHours(0, 0, 0, 0);
  return date >= startOfWeek;
};

const calculateStreak = (dates: string[]) => {
  const uniqueDays = Array.from(
    new Set(
      dates.map((d) => {
        const dt = new Date(d);
        return dt.toDateString();
      }),
    ),
  )
    .map((d) => new Date(d))
    .sort((a, b) => b.getTime() - a.getTime());

  let streak = 0;
  let cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  for (const date of uniqueDays) {
    if (date.toDateString() === cursor.toDateString()) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else if (date < cursor) {
      break;
    }
  }

  return streak;
};

export default function LabPage() {
  const router = useRouter();
  const { missions, lastActiveMission, createDraftMission, realms, defaultTags, vibes } =
    useMissionManager();
  const [modalOpen, setModalOpen] = useState(false);
  const [toast, setToast] = useState("");

  const history = useMemo(
    () =>
      [...missions].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      ),
    [missions],
  );

  const completedMissions = missions.filter((m) => m.status === "COMPLETED");
  const completedThisWeek = completedMissions.filter((m) => isSameWeek(m.endedAt));
  const totalMinutesThisWeek = completedThisWeek.reduce(
    (acc, mission) => acc + mission.durationMinutes,
    0,
  );

  const streak = calculateStreak(
    completedMissions
      .map((m) => m.endedAt)
      .filter((d): d is string => Boolean(d)),
  );

  const handleResume = () => {
    if (!lastActiveMission) {
      setToast("No active missions to resume. Start a new one instead.");
      setTimeout(() => setToast(""), 3200);
      return;
    }
    router.push(`/mission/${lastActiveMission.id}`);
  };

  const handleLaunch = (input: {
    title: string;
    durationMinutes: number;
    realmId: string;
    tags?: string[];
    vibePresetId?: string;
    hudProfile?: string;
  }) => {
    const mission = createDraftMission({
      ...input,
      hudProfile: input.hudProfile as HudProfile | undefined,
    });
    router.push(`/mission/${mission.id}`);
  };

  return (
    <div className="min-h-screen w-full bg-[#050609] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.12),transparent_35%),radial-gradient(circle_at_80%_20%,rgba(244,63,94,0.12),transparent_35%)] pointer-events-none" />
      <div className="relative z-10 max-w-6xl mx-auto px-6 py-12 space-y-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-neon/70">
              Hyperfocus Lab
            </p>
            <h1 className="text-3xl font-semibold">Mission history & debriefs</h1>
            <p className="text-slate-400 text-sm">
              Spin up a mission, drop into the HUD, and close with a quick debrief.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {process.env.NODE_ENV === "development" ? (
              <GlowButton
                variant="outline"
                glow="low"
                className="gap-2"
                onClick={() => router.push("/lab/ag-ui" as Route)}
              >
                <Sparkles className="w-4 h-4" />
                AG-UI Viewer
              </GlowButton>
            ) : null}
            <GlowButton glow="low" className="gap-2" onClick={() => setModalOpen(true)}>
              <Zap className="w-4 h-4" />
              New Mission
            </GlowButton>
            <GlowButton variant="outline" glow="low" className="gap-2" onClick={handleResume}>
              <Play className="w-4 h-4" /> Resume Last
            </GlowButton>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <StatCard
            title="Total time this week"
            value={totalMinutesThisWeek > 0 ? formatDuration(totalMinutesThisWeek) : "—"}
            hint="Completed missions only"
          />
          <StatCard
            title="Missions completed this week"
            value={completedThisWeek.length.toString()}
            hint="Stay above 3 for momentum"
          />
          <StatCard
            title="Streak"
            value={`${streak} days`}
            hint="Days with at least 1 completed mission"
          />
        </div>

        {toast ? (
          <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-amber-100">
            {toast}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-black/50 p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">
                  Current mission
                </p>
                <h3 className="text-lg font-semibold">
                  {lastActiveMission ? lastActiveMission.title : "Nothing active"}
                </h3>
              </div>
              <div className="rounded-full border border-white/10 px-3 py-1 text-[10px] uppercase tracking-[0.2em] text-slate-400">
                Solo
              </div>
            </div>
            <p className="mt-2 text-sm text-slate-400">
              {lastActiveMission
                ? `${lastActiveMission.status} — ${formatDuration(lastActiveMission.durationMinutes)} planned`
                : "Spin up a focused mission to see it tracked here."}
            </p>
            {lastActiveMission ? (
              <div className="mt-4 flex flex-wrap gap-2">
                {lastActiveMission.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs uppercase tracking-[0.16em] text-slate-200"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="mt-4 flex items-center gap-3">
              <GlowButton glow="low" onClick={() => setModalOpen(true)}>
                Launch New
              </GlowButton>
              <GlowButton variant="outline" glow="low" onClick={handleResume}>
                Resume Last
              </GlowButton>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/5 to-white/0 p-5">
            <div className="flex items-center gap-3">
              <Sparkles className="w-5 h-5 text-cyan-neon" />
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-slate-500">
                  Reflection
                </p>
                <h3 className="text-lg font-semibold">Mission debriefs</h3>
              </div>
            </div>
            <p className="mt-3 text-sm text-slate-300">
              Capture what actually happened while it&apos;s fresh. Rating + notes help Future You
              see patterns across realms and tags.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-3 text-sm text-slate-300">
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <p className="text-xs text-slate-400">Realms live</p>
                <p className="font-semibold">{realms.map((r) => r.name).join(" • ")}</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/5 p-3">
                <p className="text-xs text-slate-400">Active tags</p>
                <p className="font-semibold">{defaultTags.slice(0, 4).join(" • ")}</p>
              </div>
            </div>
          </div>
        </div>

        <MissionHistoryList missions={history} realms={realms} />
      </div>

      <NewMissionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onLaunch={handleLaunch}
        realms={realms}
        defaultTags={defaultTags}
        defaultRealmId={lastActiveMission?.realmId ?? realms[0]?.id}
        vibePresets={vibes}
      />
    </div>
  );
}

function StatCard({ title, value, hint }: { title: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-black/50 p-4">
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">{title}</p>
        <Calendar className="w-4 h-4 text-cyan-neon" />
      </div>
      <div className="mt-3 text-2xl font-semibold">{value}</div>
      {hint ? <div className="mt-1 text-xs text-slate-500">{hint}</div> : null}
    </div>
  );
}

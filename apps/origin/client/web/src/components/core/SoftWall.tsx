import Link from "next/link";
import type { Route } from "next";
import type { CreditsState } from "@backbay/contract";
import { ArrowRight } from "lucide-react";

interface SoftWallProps {
  credits: CreditsState;
  title?: string;
  description?: string;
}

export function SoftWall({
  credits,
  title = "You’ve hit the guest limit",
  description = "Create a free account to keep going and sync your progress.",
}: SoftWallProps) {
  const missionsRemaining =
    credits.missionsRemaining === null ? "∞" : credits.missionsRemaining;
  const questionsRemaining =
    credits.questionsRemaining === null ? "∞" : credits.questionsRemaining;
  const messagesRemaining =
    credits.agentMessagesRemaining === null
      ? "∞"
      : credits.agentMessagesRemaining;

  return (
    <div className="rounded-2xl border border-white/10 bg-black/70 p-6 shadow-2xl backdrop-blur-xl">
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      <p className="mt-2 text-sm text-white/70">{description}</p>

      <div className="mt-4 grid grid-cols-3 gap-3 text-center text-xs text-white/80">
        <div className="rounded-lg border border-white/10 bg-white/5 p-3">
          <div className="text-2xl font-semibold text-white">{missionsRemaining}</div>
          <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-white/60">
            Missions
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/5 p-3">
          <div className="text-2xl font-semibold text-white">{questionsRemaining}</div>
          <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-white/60">
            Questions
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/5 p-3">
          <div className="text-2xl font-semibold text-white">{messagesRemaining}</div>
          <div className="mt-1 text-[10px] uppercase tracking-[0.2em] text-white/60">
            Agent msgs
          </div>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between">
        <div className="text-xs text-white/60">Signed-in users get higher limits.</div>
        <Link
          href={"/auth" as Route}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition hover:bg-white/90"
        >
          Sign in to continue
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}


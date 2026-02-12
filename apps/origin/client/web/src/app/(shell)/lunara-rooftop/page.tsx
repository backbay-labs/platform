"use client";

import { GlowButton } from "@backbay/glia";
import { Moon, Sparkles, Star } from "lucide-react";

export default function LunaraRooftopPage() {
  return (
    <div className="min-h-screen w-full bg-[#050609] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.12),transparent_35%),radial-gradient(circle_at_80%_20%,rgba(244,63,94,0.12),transparent_35%)] pointer-events-none" />
      <div className="relative z-10 max-w-6xl mx-auto px-6 py-12 space-y-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-neon/70">
              Realms
            </p>
            <h1 className="text-3xl font-semibold">Lunara Rooftop</h1>
            <p className="text-slate-400 text-sm">
              A quiet space for reflection, planning, and looking at the bigger picture.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-white/10 bg-black/50 p-6">
            <Moon className="w-8 h-8 mb-3 text-cyan-neon" />
            <h3 className="text-lg font-semibold mb-2">Reflections</h3>
            <p className="text-sm text-slate-400 mb-4">
              Mission debriefs, learnings, and moments of clarity.
            </p>
            <div className="text-xs text-slate-500">0 reflections</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/50 p-6">
            <Star className="w-8 h-8 mb-3 text-cyan-neon" />
            <h3 className="text-lg font-semibold mb-2">Vision</h3>
            <p className="text-sm text-slate-400 mb-4">
              Long-term goals, aspirations, and the direction you&apos;re heading.
            </p>
            <div className="text-xs text-slate-500">0 visions</div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-black/50 p-8 text-center">
          <Moon className="w-12 h-12 mx-auto mb-4 text-cyan-neon/50" />
          <h2 className="text-xl font-semibold mb-2">Rooftop is quiet</h2>
          <p className="text-slate-400 mb-6">
            A peaceful space for reflection and planning. Come back after missions to debrief.
          </p>
        </div>
      </div>
    </div>
  );
}


"use client";

import { GlowButton } from "@backbay/glia";
import { Flower, Plus, Sparkles } from "lucide-react";

export default function AstrenGardenPage() {
  return (
    <div className="min-h-screen w-full bg-[#050609] text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(34,211,238,0.12),transparent_35%),radial-gradient(circle_at_80%_20%,rgba(244,63,94,0.12),transparent_35%)] pointer-events-none" />
      <div className="relative z-10 max-w-6xl mx-auto px-6 py-12 space-y-8">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <p className="text-[10px] uppercase tracking-[0.24em] text-cyan-neon/70">
              Realms
            </p>
            <h1 className="text-3xl font-semibold">Astren Garden</h1>
            <p className="text-slate-400 text-sm">
              A space for experimentation, play, and growing ideas organically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <GlowButton glow="low" className="gap-2">
              <Plus className="w-4 h-4" />
              Plant Seed
            </GlowButton>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-white/10 bg-black/50 p-6">
            <Flower className="w-8 h-8 mb-3 text-cyan-neon" />
            <h3 className="text-lg font-semibold mb-2">Active Seeds</h3>
            <p className="text-sm text-slate-400 mb-4">
              Ideas and experiments currently growing.
            </p>
            <div className="text-xs text-slate-500">0 seeds</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/50 p-6">
            <Sparkles className="w-8 h-8 mb-3 text-cyan-neon" />
            <h3 className="text-lg font-semibold mb-2">Bloomed</h3>
            <p className="text-sm text-slate-400 mb-4">
              Ideas that have matured into full missions or patterns.
            </p>
            <div className="text-xs text-slate-500">0 blooms</div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-black/50 p-8 text-center">
          <Flower className="w-12 h-12 mx-auto mb-4 text-cyan-neon/50" />
          <h2 className="text-xl font-semibold mb-2">Garden is empty</h2>
          <p className="text-slate-400 mb-6">
            Plant your first seed to start experimenting and growing ideas.
          </p>
          <GlowButton glow="low" className="gap-2">
            <Plus className="w-4 h-4" />
            Plant First Seed
          </GlowButton>
        </div>
      </div>
    </div>
  );
}


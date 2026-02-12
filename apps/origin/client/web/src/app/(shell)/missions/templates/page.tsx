"use client";

/**
 * Mission Templates Page
 * Shows available mission templates (fixtures and BFF-backed)
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, LayoutGrid, Users, User } from "lucide-react";

import { GlowButton } from "@backbay/glia";
import type { MissionDefinition } from "@/compat/oos-stubs";
import { initMissionSystem } from "@/missions/setup";
import { cn } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// Template Card Component
// ─────────────────────────────────────────────────────────────────────────────

interface TemplateCardProps {
  definition: MissionDefinition;
}

function TemplateCard({ definition }: TemplateCardProps) {
  const modeIcon = definition.mode === "pod" ? Users : User;
  const ModeIcon = modeIcon;

  const difficultyColors: Record<string, string> = {
    Easy: "text-emerald-neon bg-emerald-neon/10 border-emerald-neon/30",
    Medium: "text-amber-400 bg-amber-400/10 border-amber-400/30",
    Hard: "text-orange-400 bg-orange-400/10 border-orange-400/30",
    Expert: "text-magenta-neon bg-magenta-neon/10 border-magenta-neon/30",
  };

  const kindLabels: Record<string, string> = {
    study: "Study Session",
    practice: "Practice",
    review: "Review",
    lecture: "Lecture/Workshop",
  };

  return (
    <Link
      href={`/mission/${definition.id}`}
      className="group block rounded-2xl border border-border/40 bg-card/40 p-6 hover:border-cyan-neon/40 hover:bg-card/60 transition-all"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-foreground group-hover:text-cyan-neon transition-colors">
            {definition.title}
          </h3>
          {definition.description && (
            <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
              {definition.description}
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {/* Mode badge */}
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-2 py-1 text-xs font-medium",
                definition.mode === "pod"
                  ? "text-magenta-neon border-magenta-neon/30 bg-magenta-neon/10"
                  : "text-cyan-neon border-cyan-neon/30 bg-cyan-neon/10"
              )}
            >
              <ModeIcon className="h-3 w-3" />
              {definition.mode === "pod" ? "Pod" : "Solo"}
            </span>

            {/* Kind badge */}
            <span className="rounded-full border border-border/40 bg-muted/20 px-2 py-1 text-xs text-muted-foreground">
              {kindLabels[definition.kind] ?? definition.kind}
            </span>

            {/* Difficulty badge */}
            {definition.difficulty && (
              <span
                className={cn(
                  "rounded-full border px-2 py-1 text-xs font-medium",
                  difficultyColors[definition.difficulty] ??
                    "text-muted-foreground border-border/40"
                )}
              >
                {definition.difficulty}
              </span>
            )}

            {/* Duration */}
            {definition.estimatedDurationMinutes && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                {definition.estimatedDurationMinutes} min
              </span>
            )}
          </div>
        </div>

        {/* XP reward */}
        {definition.rewardXP && (
          <div className="flex items-center gap-1 rounded-full bg-emerald-neon/10 border border-emerald-neon/30 px-2 py-1 text-xs font-medium text-emerald-neon">
            {definition.rewardXP} XP
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 text-sm text-cyan-neon opacity-0 group-hover:opacity-100 transition-opacity">
        Start Mission
        <ArrowRight className="h-4 w-4" />
      </div>
    </Link>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page Component
// ─────────────────────────────────────────────────────────────────────────────

export default function MissionTemplatesPage() {
  const [definitions, setDefinitions] = useState<MissionDefinition[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadTemplates() {
      try {
        await initMissionSystem();

        // Import fixture definitions
        const { missionDefinitions } = await import("@/compat/oos-stubs");
        setDefinitions(missionDefinitions as MissionDefinition[]);
      } catch (error) {
        console.error("[MissionTemplatesPage] Failed to load templates:", error);
      } finally {
        setIsLoading(false);
      }
    }

    loadTemplates();
  }, []);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-4">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-cyan-neon border-t-transparent mx-auto" />
          <p className="text-sm text-muted-foreground">Loading templates...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="container max-w-5xl py-8 px-4">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-400/10 border border-violet-400/30">
            <LayoutGrid className="h-5 w-5 text-violet-400" />
          </div>
          <h1 className="text-2xl font-bold text-foreground">Mission Templates</h1>
        </div>
        <p className="text-muted-foreground">
          Pre-built focus session blueprints. Choose a template to start a mission.
        </p>
      </div>

      {/* Templates Grid */}
      {definitions.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {definitions.map((def) => (
            <TemplateCard key={def.id} definition={def} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-border/40 bg-card/40 p-12 text-center">
          <LayoutGrid className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">
            No Templates Available
          </h3>
          <p className="text-sm text-muted-foreground mb-4">
            Mission templates will appear here once configured.
          </p>
          <Link href="/lab">
            <GlowButton glow="low">Back to Lab</GlowButton>
          </Link>
        </div>
      )}

      {/* Back link */}
      <div className="mt-8 text-center">
        <Link
          href="/lab"
          className="text-sm text-muted-foreground hover:text-cyan-neon transition-colors"
        >
          ← Back to Lab
        </Link>
      </div>
    </div>
  );
}

"use client";

import { StatBadge } from "@backbay/glia";

type Quest = { title: string; domain: string; duration: string; difficulty: "E" | "M" | "H" };

export function QuestCard({ q }: { q: Quest }) {
  const difficultyValue =
    q.difficulty === "H"
      ? "Hard"
      : q.difficulty === "M"
        ? "Medium"
        : "Easy";

  return (
    <div className="glass hover:shadow-lg rounded-xl p-4 transition-all duration-200 w-full h-full flex flex-col min-h-[120px]">
      <div className="flex items-start justify-between gap-3 flex-1">
        <div className="flex-1 min-w-0 space-y-2">
          <div className="font-semibold text-foreground text-base leading-tight truncate">{q.title}</div>
          <div className="text-muted-foreground text-sm leading-tight">
            {q.domain} • {q.duration}
          </div>
        </div>
        <div className="flex-shrink-0">
          <StatBadge
            variant="difficulty"
            value={difficultyValue}
            size="sm"
          />
        </div>
      </div>
    </div>
  );
}

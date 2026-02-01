import { cn } from "@/lib/utils";
import type { Circle, Person } from "./types";

interface CommsPeopleRailProps {
  people: Person[];
  circles: Circle[];
  selectedCircleId: string | null;
  onSelectCircle: (id: string | null) => void;
}

export function CommsPeopleRail({
  people,
  circles,
  selectedCircleId,
  onSelectCircle,
}: CommsPeopleRailProps) {
  const onlinePeople = people.filter((p) => p.presence !== "shielded");

  return (
    <div className="flex h-full w-64 flex-col gap-8 border-r border-cyan-neon/20 bg-[#05080f]/50 p-6 backdrop-blur-sm">
      {/* Now Online Section */}
      <div className="space-y-4">
        <h3 className="text-[10px] font-mono uppercase tracking-[0.2em] text-cyan-neon/60">
          Now Online
        </h3>
        <div className="flex flex-wrap gap-3">
          {onlinePeople.map((person) => (
            <div
              key={person.id}
              className="group relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-cyan-neon/30 bg-cyan-neon/5 transition-all hover:border-cyan-neon/60 hover:bg-cyan-neon/10"
              title={person.name}
            >
              <span className="text-xs font-semibold text-cyan-neon/80 group-hover:text-cyan-neon">
                {person.name.slice(0, 2).toUpperCase()}
              </span>
              <div
                className={cn(
                  "absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#05080f]",
                  person.presence === "online" && "bg-emerald-neon shadow-[0_0_8px_rgba(16,185,129,0.6)]",
                  person.presence === "lurking" && "bg-yellow-warning/80 border-dashed",
                  person.presence === "shielded" && "bg-slate-500"
                )}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Circles Section */}
      <div className="space-y-4">
        <h3 className="text-[10px] font-mono uppercase tracking-[0.2em] text-cyan-neon/60">
          Circles
        </h3>
        <div className="flex flex-col gap-2">
          <button
            onClick={() => onSelectCircle(null)}
            className={cn(
              "flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-all",
              selectedCircleId === null
                ? "border-cyan-neon/50 bg-cyan-neon/10 text-cyan-neon shadow-[0_0_12px_rgba(34,211,238,0.15)]"
                : "border-transparent hover:border-cyan-neon/20 hover:bg-cyan-neon/5 text-slate-400 hover:text-slate-200"
            )}
          >
            <span className="text-sm font-medium">All Signals</span>
          </button>
          {circles.map((circle) => (
            <button
              key={circle.id}
              onClick={() => onSelectCircle(circle.id)}
              className={cn(
                "flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-all",
                selectedCircleId === circle.id
                  ? "border-cyan-neon/50 bg-cyan-neon/10 text-cyan-neon shadow-[0_0_12px_rgba(34,211,238,0.15)]"
                  : "border-transparent hover:border-cyan-neon/20 hover:bg-cyan-neon/5 text-slate-400 hover:text-slate-200"
              )}
            >
              <span className="text-sm font-medium">{circle.name}</span>
              <span className="text-[10px] font-mono text-cyan-neon/40">
                {circle.memberCount}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

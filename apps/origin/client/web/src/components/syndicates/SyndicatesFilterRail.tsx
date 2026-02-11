import { GlowButton } from "@backbay/glia";
import { cn } from "@/lib/utils";
import { Plus } from "lucide-react";
import type { FilterState, SyndicateMode, FocusTag, Cadence, AccessType, TimezoneBand } from "@/types/syndicates";

interface SyndicatesFilterRailProps {
  mode: SyndicateMode;
  onModeChange: (mode: SyndicateMode) => void;
  filters: FilterState;
  onFilterChange: (filters: FilterState) => void;
  onCreateSyndicate: () => void;
  stats: {
    total: number;
    recruiting: number;
    paused: number;
  };
}

export function SyndicatesFilterRail({
  mode,
  onModeChange,
  filters,
  onFilterChange,
  onCreateSyndicate,
  stats,
}: SyndicatesFilterRailProps) {
  const toggleFilter = <K extends keyof FilterState>(
    category: K,
    value: FilterState[K] extends (infer T)[] ? T : never
  ) => {
    const current = filters[category] as FilterState[K];
    const next = (current as unknown[]).includes(value)
      ? (current as unknown[]).filter((item) => item !== value)
      : [...(current as unknown[]), value];
    
    onFilterChange({
      ...filters,
      [category]: next as FilterState[K],
    });
  };

  const isFilterActive = <K extends keyof FilterState>(
    category: K,
    value: FilterState[K] extends (infer T)[] ? T : never
  ) => (filters[category] as unknown[]).includes(value);

  return (
    <div className="flex h-full w-64 flex-shrink-0 flex-col border-r border-white/5 bg-[#050609] p-4">
      {/* Stats Summary */}
      <div className="mb-6 space-y-1">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Syndicate Status
        </h2>
        <p className="text-[10px] text-slate-500">
          You&apos;re in {stats.total} syndicates · {stats.recruiting} recruiting ·{" "}
          {stats.paused} on pause
        </p>
      </div>

      {/* Mode Selector */}
      <div className="mb-8 flex flex-col gap-1 rounded-lg bg-white/5 p-1">
        {(["All", "Yours", "Discover", "Admin"] as SyndicateMode[]).map((m) => (
          <button
            key={m}
            onClick={() => onModeChange(m)}
            className={cn(
              "rounded-md px-3 py-1.5 text-left text-xs font-medium transition-all",
              mode === m
                ? "bg-cyan-neon/20 text-cyan-neon shadow-[0_0_10px_rgba(34,211,238,0.15)]"
                : "text-slate-400 hover:bg-white/5 hover:text-slate-300"
            )}
          >
            {m}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex-1 space-y-6 overflow-y-auto pr-2 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-white/10">
        <FilterGroup title="Focus Type">
          {(["Build", "Study", "Health", "Career", "Social"] as FocusTag[]).map((tag) => (
            <FilterChip
              key={tag}
              label={tag}
              active={isFilterActive("focusTags", tag)}
              onClick={() => toggleFilter("focusTags", tag)}
            />
          ))}
        </FilterGroup>

        <FilterGroup title="Cadence">
          {(["Daily", "Weekly", "Seasonal"] as Cadence[]).map((tag) => (
            <FilterChip
              key={tag}
              label={tag}
              active={isFilterActive("cadence", tag)}
              onClick={() => toggleFilter("cadence", tag)}
            />
          ))}
        </FilterGroup>

        <FilterGroup title="Access">
          {(["open", "request", "invite"] as AccessType[]).map((tag) => (
            <FilterChip
              key={tag}
              label={tag === "invite" ? "Invite-only" : tag.charAt(0).toUpperCase() + tag.slice(1)}
              active={isFilterActive("access", tag)}
              onClick={() => toggleFilter("access", tag)}
            />
          ))}
        </FilterGroup>

        <FilterGroup title="Timezone">
          {(["Americas", "Europe/Africa", "Asia/Pacific"] as TimezoneBand[]).map((tag) => (
            <FilterChip
              key={tag}
              label={tag}
              active={isFilterActive("timezone", tag)}
              onClick={() => toggleFilter("timezone", tag)}
            />
          ))}
        </FilterGroup>
      </div>

      {/* CTA */}
      <div className="mt-4 pt-4 border-t border-white/5">
        <GlowButton glow="low" className="w-full justify-center gap-2" onClick={onCreateSyndicate}>
          <Plus className="h-4 w-4" />
          Create Syndicate
        </GlowButton>
      </div>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
        {title}
      </h3>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function FilterChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-1 text-[10px] font-medium transition-all",
        active
          ? "border-cyan-neon/40 bg-cyan-neon/10 text-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.15)]"
          : "border-white/10 bg-white/5 text-slate-400 hover:border-white/20 hover:text-slate-300"
      )}
    >
      {label}
    </button>
  );
}


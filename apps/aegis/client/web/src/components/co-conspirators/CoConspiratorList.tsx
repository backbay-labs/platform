import { cn } from "@/lib/utils";
import type { CoConspirator } from "@/types/co-conspirators";
import { Users, BookOpen, Group, Radio } from "lucide-react";
import { motion } from "framer-motion";

interface CoConspiratorCardProps {
  coConspirator: CoConspirator;
  selected: boolean;
  onClick: () => void;
}

export function CoConspiratorCard({
  coConspirator,
  selected,
  onClick,
}: CoConspiratorCardProps) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      whileHover={{ scale: 1.01, transition: { duration: 0.2 } }}
      onClick={onClick}
      className={cn(
        "group relative flex w-full cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-all duration-200",
        selected
          ? "border-cyan-neon/50 bg-cyan-neon/5 shadow-[0_0_20px_rgba(34,211,238,0.1)]"
          : "border-white/5 bg-[#0A0C14] hover:border-white/10 hover:bg-[#0E111A] hover:shadow-[0_0_15px_rgba(34,211,238,0.05)]"
      )}
    >
      {/* Top Row */}
      <div className="flex items-start justify-between">
        <div className="flex flex-col">
          <h3 className="font-display text-lg font-bold text-slate-100 group-hover:text-white transition-colors">
            {coConspirator.callSign}
          </h3>
          <span className="text-xs font-medium text-slate-500 group-hover:text-slate-400">
            {coConspirator.name}
          </span>
        </div>
        <div className="flex flex-col items-end gap-1">
          {coConspirator.featured && (
            <span className="rounded-full bg-purple-500/10 border border-purple-500/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-purple-400 shadow-[0_0_8px_rgba(168,85,247,0.15)]">
              Featured
            </span>
          )}
          {coConspirator.trusted && !coConspirator.featured && (
            <span className="rounded-full bg-cyan-neon/10 border border-cyan-neon/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-cyan-neon">
              Trusted
            </span>
          )}
        </div>
      </div>

      {/* Main Body */}
      <div className="space-y-2">
        <p className="line-clamp-1 text-sm text-slate-400 group-hover:text-slate-300">
          {coConspirator.headline}
        </p>
        
        {/* Tags */}
        <div className="flex flex-wrap gap-1.5">
          {coConspirator.focusTags.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded px-1.5 py-0.5 text-[10px] bg-white/5 border border-white/5 text-slate-400"
            >
              {tag}
            </span>
          ))}
          {coConspirator.modeTags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="rounded px-1.5 py-0.5 text-[10px] bg-cyan-neon/5 border border-cyan-neon/10 text-cyan-neon/70"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>

      {/* Meta Row */}
      <div className="mt-2 flex items-center justify-between border-t border-white/5 pt-3">
        <div className="flex items-center gap-3 text-[10px] text-slate-500">
          <div className="flex items-center gap-1" title="Active Learners">
            <Users className="h-3 w-3" />
            <span>{coConspirator.learnersCount}</span>
          </div>
          <div className="flex items-center gap-1" title="Mission Packs">
            <BookOpen className="h-3 w-3" />
            <span>{coConspirator.missionPackCount}</span>
          </div>
          <div className="flex items-center gap-1" title="Syndicates">
            <Group className="h-3 w-3" />
            <span>{coConspirator.syndicateCount}</span>
          </div>
        </div>

        {/* Live Indicator */}
        {coConspirator.currentlyLiveSessionTitle ? (
          <div className="flex items-center gap-1.5">
             <span className="relative flex h-2 w-2">
               <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
               <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
             </span>
             <span className="text-[10px] font-medium text-red-400/90 truncate max-w-[100px]">
               Live: {coConspirator.currentlyLiveSessionTitle}
             </span>
          </div>
        ) : (
          <span className="text-[10px] text-slate-600 truncate max-w-[140px]">
            {coConspirator.liveSessionsSummary}
          </span>
        )}
      </div>
    </motion.div>
  );
}

interface CoConspiratorListProps {
  coConspirators: CoConspirator[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onClearFilters?: () => void;
}

export function CoConspiratorList({
  coConspirators,
  selectedId,
  onSelect,
  onClearFilters,
}: CoConspiratorListProps) {
  if (coConspirators.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center text-slate-500">
        <Users className="mb-4 h-10 w-10 opacity-20" />
        <p className="mb-4 text-sm font-medium">No brains match this combo yet.</p>
        {onClearFilters && (
          <button
            onClick={onClearFilters}
            className="text-xs text-cyan-neon hover:underline underline-offset-4"
          >
            Clear filters
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#050609] scrollbar-thin scrollbar-thumb-white/10">
      {coConspirators.map((c) => (
        <CoConspiratorCard
          key={c.id}
          coConspirator={c}
          selected={selectedId === c.id}
          onClick={() => onSelect(c.id)}
        />
      ))}
      <div className="h-12" /> {/* Spacer */}
    </div>
  );
}


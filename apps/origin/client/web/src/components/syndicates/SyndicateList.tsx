import { cn } from "@/lib/utils";
import type { Syndicate } from "@/types/syndicates";
import { GlowButton } from "@backbay/glia";
import { Clock, DoorOpen, Globe, Key, Lock, Users } from "lucide-react";

interface SyndicateCardProps {
  syndicate: Syndicate;
  selected: boolean;
  onClick: () => void;
  currentUserId: string;
  onJoin?: (id: string) => void;
  onRequest?: (id: string) => void;
}

export function SyndicateCard({
  syndicate,
  selected,
  onClick,
  currentUserId,
  onJoin,
  onRequest,
}: SyndicateCardProps) {
  const isMember = syndicate.members.some((m) => m.personId === currentUserId);
  const isAdmin = syndicate.members.some(
    (m) => m.personId === currentUserId && m.role === "admin"
  );

  // Access Badge Helper
  const AccessIcon = {
    open: DoorOpen,
    request: Key,
    invite: Lock,
  }[syndicate.access];

  const accessLabel = {
    open: "Open",
    request: "Request",
    invite: "Invite-only",
  }[syndicate.access];

  return (
    <div
      onClick={onClick}
      className={cn(
        "group relative flex w-full cursor-pointer flex-col gap-3 rounded-xl border p-4 transition-all duration-200",
        selected
          ? "border-cyan-neon/50 bg-cyan-neon/5 shadow-[0_0_20px_rgba(34,211,238,0.1)]"
          : "border-white/5 bg-[#0A0C14] hover:border-white/10 hover:bg-[#0E111A]",
        syndicate.archived && "opacity-60 grayscale"
      )}
    >
      {/* Top Row */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 group-hover:text-cyan-neon/70 transition-colors">
          Syndicate
        </span>
        <div
          className={cn(
            "flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide",
            syndicate.archived
              ? "bg-slate-800 text-slate-400"
              : "bg-white/5 text-slate-300"
          )}
        >
          <AccessIcon className="h-3 w-3" />
          {syndicate.archived ? "Archived" : accessLabel}
        </div>
      </div>

      {/* Main Content */}
      <div className="space-y-1">
        <h3 className="font-display text-lg font-bold text-slate-100 group-hover:text-white transition-colors">
          {syndicate.name}
        </h3>
        <p className="line-clamp-2 text-sm leading-relaxed text-slate-400 group-hover:text-slate-300">
          {syndicate.description}
        </p>
      </div>

      {/* Meta Row */}
      <div className="mt-2 flex items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {/* Member Avatars (Mock) */}
          <div className="flex -space-x-2">
             {syndicate.members.slice(0, 3).map((m, i) => (
               <div key={m.personId} className="h-6 w-6 rounded-full border border-[#0A0C14] bg-slate-700 flex items-center justify-center text-[8px] text-white">
                  {/* In a real app we'd look up the user avatar */}
                  U{i+1}
               </div>
             ))}
             {syndicate.members.length > 3 && (
               <div className="h-6 w-6 rounded-full border border-[#0A0C14] bg-slate-800 flex items-center justify-center text-[8px] text-slate-400">
                 +{syndicate.members.length - 3}
               </div>
             )}
          </div>

          {/* Tags */}
          <div className="flex items-center gap-1.5 text-[10px] text-slate-500">
            {syndicate.focusTags.slice(0, 2).map(tag => (
              <span key={tag} className="rounded px-1.5 py-0.5 bg-white/5 border border-white/5">{tag}</span>
            ))}
          </div>

          <div className="flex items-center gap-1 text-[10px] text-slate-500">
            <Clock className="h-3 w-3" />
            <span>{syndicate.cadence}</span>
          </div>

           <div className="flex items-center gap-1 text-[10px] text-slate-500">
            <Globe className="h-3 w-3" />
            <span>{syndicate.timezoneBand.split("/")[0]}</span>
          </div>
        </div>

        {/* Activity Stripe */}
        <div className="flex h-4 items-end gap-0.5" title={`Activity Level: ${Math.round(syndicate.activityLevel * 100)}%`}>
           {[0.2, 0.4, 0.6, 0.8].map((threshold, idx) => (
             <div
               key={idx}
               className={cn(
                 "w-1 rounded-sm transition-all",
                 syndicate.activityLevel >= threshold
                   ? "bg-cyan-neon shadow-[0_0_4px_rgba(34,211,238,0.5)]"
                   : "bg-white/10"
               )}
               style={{ height: `${(idx + 1) * 25}%` }}
             />
           ))}
        </div>
      </div>

      {/* Action / State Row */}
      <div className="mt-3 flex items-center gap-2 empty:mt-0">
        {isMember && (
          <span className="inline-flex items-center rounded bg-cyan-neon/10 px-2 py-0.5 text-[10px] font-medium text-cyan-neon border border-cyan-neon/20">
            Member
          </span>
        )}
        {isAdmin && (
          <span className="inline-flex items-center rounded bg-purple-500/10 px-2 py-0.5 text-[10px] font-medium text-purple-400 border border-purple-500/20">
            Admin
          </span>
        )}
        
        {!isMember && !syndicate.archived && (
           <div className="ml-auto">
             {syndicate.access === "open" && onJoin && (
               <GlowButton glow="none" variant="outline" className="h-6 px-3 text-[10px]" onClick={(e: React.MouseEvent) => { e.stopPropagation(); onJoin(syndicate.id); }}>
                 Join
               </GlowButton>
             )}
             {syndicate.access === "request" && onRequest && (
               <GlowButton glow="none" variant="outline" className="h-6 px-3 text-[10px]" onClick={(e: React.MouseEvent) => { e.stopPropagation(); onRequest(syndicate.id); }}>
                 Request
               </GlowButton>
             )}
           </div>
        )}
      </div>
    </div>
  );
}

interface SyndicateListProps {
  syndicates: Syndicate[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  currentUserId: string;
  onJoin?: (id: string) => void;
  onRequest?: (id: string) => void;
  emptyMessage?: string;
  onClearFilters?: () => void;
}

export function SyndicateList({
  syndicates,
  selectedId,
  onSelect,
  currentUserId,
  onJoin,
  onRequest,
  emptyMessage = "No syndicates found.",
  onClearFilters,
}: SyndicateListProps) {
  if (syndicates.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center text-slate-500">
        <Users className="mb-4 h-10 w-10 opacity-20" />
        <p className="mb-4 text-sm font-medium">{emptyMessage}</p>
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
    <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#050609]">
      {syndicates.map((syndicate) => (
        <SyndicateCard
          key={syndicate.id}
          syndicate={syndicate}
          selected={selectedId === syndicate.id}
          onClick={() => onSelect(syndicate.id)}
          currentUserId={currentUserId}
          onJoin={onJoin}
          onRequest={onRequest}
        />
      ))}
      <div className="h-12" /> {/* Spacer */}
    </div>
  );
}


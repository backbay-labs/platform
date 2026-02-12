import { cn } from "@/lib/utils";
import type { CoConspirator, MissionPack, StewardedSyndicate, LiveSession } from "@/types/co-conspirators";
import { GlowButton } from "@backbay/glia";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Calendar,
  Clock,
  DoorOpen,
  Globe,
  Group,
  Key,
  Lock,
  MessageSquare,
  Users,
  Video
} from "lucide-react";
import { useState } from "react";

// --- Sub-Components ---

function MissionPackCard({ pack }: { pack: MissionPack }) {
  const [added, setAdded] = useState(false);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/5 bg-[#0A0C14] p-4 transition-all hover:border-white/10 hover:bg-[#0E111A]">
      <div className="flex justify-between items-start">
        <div>
          <h4 className="font-display font-semibold text-slate-100">{pack.title}</h4>
          <p className="text-xs text-slate-400 mt-1 line-clamp-2">{pack.description}</p>
        </div>
        <span className={cn(
          "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border",
          pack.priceTier === "free" 
            ? "bg-green-500/10 border-green-500/20 text-green-400"
            : "bg-amber-500/10 border-amber-500/20 text-amber-400"
        )}>
          {pack.priceTier === "free" ? "Free" : `$${pack.priceUsd}`}
        </span>
      </div>
      
      <div className="flex items-center gap-3 text-[10px] text-slate-500 font-medium uppercase tracking-wide">
        <span>{pack.durationWeeks} Weeks</span>
        <span className="h-1 w-1 rounded-full bg-slate-700" />
        <span>{pack.level}</span>
      </div>

      <div className="flex gap-2 mt-1">
        <GlowButton 
          glow={added ? "none" : "low"} 
          className={cn("flex-1 h-8 text-xs", added && "bg-cyan-neon/20 text-cyan-neon border-cyan-neon/30")}
          onClick={() => setAdded(!added)}
        >
          {added ? "Added ✔" : "Add to My Missions"}
        </GlowButton>
        <button className="px-3 h-8 rounded-md border border-white/10 text-xs font-medium text-slate-400 hover:text-white hover:bg-white/5 transition-colors">
          Preview
        </button>
      </div>
    </div>
  );
}

function SyndicateListItem({ syndicate }: { syndicate: StewardedSyndicate }) {
  const AccessIcon = {
    open: DoorOpen,
    request: Key,
    invite: Lock,
  }[syndicate.access];

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-white/5 bg-[#0A0C14] p-4 transition-all hover:border-white/10 hover:bg-[#0E111A]">
      <div className="flex justify-between items-start">
        <h4 className="font-display font-semibold text-slate-100">{syndicate.name}</h4>
        <div className="flex items-center gap-1 text-[10px] text-slate-500 uppercase tracking-wide">
          <AccessIcon className="h-3 w-3" />
          <span>{syndicate.access}</span>
        </div>
      </div>
      <p className="text-xs text-slate-400 line-clamp-2">{syndicate.description}</p>
      
      <div className="flex flex-wrap gap-2 mt-1">
         {syndicate.focusTags?.map(tag => (
           <span key={tag} className="text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-slate-400 border border-white/5">
             {tag}
           </span>
         ))}
      </div>

      <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/5">
         <div className="flex items-center gap-2 text-[10px] text-slate-500">
           <Users className="h-3 w-3" />
           <span>{syndicate.memberCount} members</span>
         </div>
         <GlowButton glow="none" variant="outline" className="h-7 text-[10px] px-3">
           View Syndicate
         </GlowButton>
      </div>
    </div>
  );
}

function SessionList({ sessions }: { sessions: LiveSession[] }) {
  const upcomingRuns = sessions.filter(s => s.type === "run" || s.type === "office_hours");
  const oneOnOnes = sessions.filter(s => s.type === "one_on_one");

  return (
    <div className="space-y-6">
      {upcomingRuns.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500">Upcoming Runs & Office Hours</h4>
          {upcomingRuns.map(session => (
            <div key={session.id} className="flex flex-col gap-2 rounded-xl border border-white/5 bg-[#0A0C14] p-4">
               <div className="flex justify-between items-start">
                 <div className="space-y-1">
                   <h5 className="font-semibold text-slate-200 text-sm flex items-center gap-2">
                     {session.title}
                     {session.isLiveNow && (
                       <span className="text-[9px] bg-red-500/20 text-red-400 px-1.5 py-0.5 rounded border border-red-500/30 font-bold uppercase tracking-wider animate-pulse">
                         Live
                       </span>
                     )}
                   </h5>
                   <div className="flex items-center gap-2 text-xs text-slate-400">
                     <Calendar className="h-3 w-3" />
                     <span>{session.scheduleText}</span>
                   </div>
                 </div>
                 {session.capacity && (
                   <span className="text-[10px] bg-white/5 px-2 py-1 rounded text-slate-400">
                     {session.capacity} spots
                   </span>
                 )}
               </div>
               <GlowButton glow={session.isLiveNow ? "high" : "low"} className="w-full mt-2 h-8 text-xs">
                 {session.isLiveNow ? "Join Live Run" : "Join Waitlist"}
               </GlowButton>
            </div>
          ))}
        </div>
      )}

      {oneOnOnes.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500">1:1 Offerings</h4>
           {oneOnOnes.map(session => (
            <div key={session.id} className="flex flex-col gap-2 rounded-xl border border-white/5 bg-[#0A0C14] p-4">
               <div className="flex justify-between items-start">
                 <div>
                   <h5 className="font-semibold text-slate-200 text-sm">{session.title}</h5>
                   <div className="flex items-center gap-2 text-xs text-slate-400 mt-1">
                     <Clock className="h-3 w-3" />
                     <span>{session.scheduleText}</span>
                   </div>
                 </div>
                 <span className="text-sm font-mono text-cyan-neon">
                    ${session.priceUsd}
                 </span>
               </div>
               <GlowButton variant="outline" glow="none" className="w-full mt-2 h-8 text-xs">
                 Request Session
               </GlowButton>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// --- Main Panel Component ---

interface CoConspiratorDetailPanelProps {
  coConspirator: CoConspirator | null;
  following: boolean;
  onToggleFollow: () => void;
  onSelectFeature?: () => void;
}

export function CoConspiratorDetailPanel({
  coConspirator,
  following,
  onToggleFollow,
  onSelectFeature,
}: CoConspiratorDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<"missions" | "syndicates" | "sessions" | "about">("missions");

  if (!coConspirator) {
    return (
      <div className="flex h-full w-[400px] flex-col items-center justify-center border-l border-cyan-neon/20 bg-[#05080f]/95 p-8 text-center backdrop-blur-xl">
        <div className="mb-6 rounded-full bg-cyan-neon/5 p-4 ring-1 ring-cyan-neon/20">
          <Users className="h-8 w-8 text-cyan-neon/50" />
        </div>
        <h2 className="mb-2 text-xl font-display font-bold text-white">Pick a brain</h2>
        <p className="mb-8 text-sm text-slate-400">
          Select a co-conspirator on the left to see what they’re building with you.
        </p>
        {onSelectFeature && (
           <GlowButton variant="outline" glow="low" onClick={onSelectFeature}>
             Show Featured
           </GlowButton>
        )}
      </div>
    );
  }

  // Determine Initials
  const initials = coConspirator.name
    .split(" ")
    .map(n => n[0])
    .join("")
    .slice(0, 2);

  return (
    <div className="flex h-full w-[400px] flex-col border-l border-cyan-neon/20 bg-[#05080f]/95 backdrop-blur-xl">
      {/* Header */}
      <div className="border-b border-white/10 p-6 space-y-4">
        <div className="flex items-start gap-4">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-cyan-neon/30 bg-cyan-neon/10 text-xl font-bold text-cyan-neon shadow-[0_0_20px_rgba(34,211,238,0.2)]">
            {initials}
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-display text-2xl font-bold text-white truncate">{coConspirator.callSign}</h2>
            <div className="flex items-center gap-2 text-sm text-slate-400">
              <span className="font-medium text-slate-300">{coConspirator.name}</span>
              {coConspirator.location && (
                <>
                  <span className="h-1 w-1 rounded-full bg-slate-600" />
                  <span>{coConspirator.location}</span>
                </>
              )}
            </div>
             <div className="mt-2 flex items-center gap-3 text-[10px] text-slate-500">
              <span>Active since 2025</span>
              <span>•</span>
              <span>{coConspirator.learnersCount} learners</span>
            </div>
          </div>
        </div>

        {/* Tags */}
        <div className="flex flex-wrap gap-1.5">
           {coConspirator.focusTags.map(tag => (
             <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
               {tag}
             </span>
           ))}
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <GlowButton 
            variant={following ? "outline" : "default"} 
            glow={following ? "none" : "low"}
            className={cn("flex-1", following && "text-cyan-neon border-cyan-neon/40")}
            onClick={onToggleFollow}
          >
            {following ? "Following" : "Follow"}
          </GlowButton>
          {coConspirator.sessions.some(s => s.isLiveNow) && (
             <GlowButton glow="high" className="flex-1 bg-red-500/20 border-red-500/50 text-red-200 hover:bg-red-500/30 hover:text-white">
                <Video className="w-4 h-4 mr-2" />
                Join Live Run
             </GlowButton>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-white/10 px-4">
        {(["missions", "syndicates", "sessions", "about"] as const).map(tab => (
           <button
             key={tab}
             onClick={() => setActiveTab(tab)}
             className={cn(
               "flex-1 border-b-2 py-3 text-xs font-medium uppercase tracking-wider transition-colors",
               activeTab === tab 
                 ? "border-cyan-neon text-cyan-neon"
                 : "border-transparent text-slate-500 hover:text-slate-300"
             )}
           >
             {tab}
           </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto p-4 scrollbar-thin scrollbar-thumb-white/10">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.2 }}
            className="space-y-4"
          >
            {activeTab === "missions" && (
              <div className="space-y-4">
                {coConspirator.missionPacks.length > 0 ? (
                  coConspirator.missionPacks.map(pack => (
                    <MissionPackCard key={pack.id} pack={pack} />
                  ))
                ) : (
                  <div className="py-8 text-center text-sm text-slate-500">
                    No mission packs yet.
                  </div>
                )}
              </div>
            )}

            {activeTab === "syndicates" && (
               <div className="space-y-4">
                {coConspirator.syndicates.length > 0 ? (
                  coConspirator.syndicates.map(syn => (
                    <SyndicateListItem key={syn.id} syndicate={syn} />
                  ))
                ) : (
                  <div className="py-8 text-center text-sm text-slate-500">
                    No syndicates stewarded.
                  </div>
                )}
               </div>
            )}

            {activeTab === "sessions" && (
               <SessionList sessions={coConspirator.sessions} />
            )}

            {activeTab === "about" && (
               <div className="space-y-6 text-sm text-slate-300 leading-relaxed">
                  <p>{coConspirator.about}</p>
                  
                  {coConspirator.howIWork.length > 0 && (
                    <div className="space-y-2">
                       <h4 className="font-bold uppercase tracking-wider text-xs text-slate-500">How I Work</h4>
                       <ul className="list-disc list-inside space-y-1 text-slate-400">
                         {coConspirator.howIWork.map((item, i) => (
                           <li key={i}>{item}</li>
                         ))}
                       </ul>
                    </div>
                  )}

                  {coConspirator.whereYouSeeMe.length > 0 && (
                    <div className="space-y-2">
                       <h4 className="font-bold uppercase tracking-wider text-xs text-slate-500">Where you&apos;ll see me</h4>
                       <ul className="space-y-1 text-slate-400">
                         {coConspirator.whereYouSeeMe.map((item, i) => (
                           <li key={i} className="flex gap-2">
                             <span className="text-cyan-neon">→</span>
                             {item}
                           </li>
                         ))}
                       </ul>
                    </div>
                  )}

                  {coConspirator.testimonials.length > 0 && (
                    <div className="space-y-3 pt-4 border-t border-white/5">
                       {coConspirator.testimonials.map(t => (
                         <figure key={t.id} className="rounded bg-white/5 p-3 italic text-slate-400 border-l-2 border-cyan-neon/30">
                           &quot;{t.quote}&quot;
                           <figcaption className="mt-1 text-xs font-bold not-italic text-slate-500">— {t.name}</figcaption>
                         </figure>
                       ))}
                    </div>
                  )}
               </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}


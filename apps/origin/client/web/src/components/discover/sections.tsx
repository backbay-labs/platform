"use client";

import { cn } from "@/lib/utils";
import { GlowButton } from "@backbay/glia";
import { motion } from "framer-motion";
import { ArrowRight, Clock, Copy, MapPin, Play, Shuffle, Star, User, Users, Wrench, Zap } from "lucide-react";
import type { BrainItem, DiscoverItem, MissionItem, Season, Socialness, TimeBudget, ToolItem } from "./types";

// --- Top Bar ---

interface DiscoverTopBarProps {
  season: Season;
  setSeason: (s: Season) => void;
  timeBudget: TimeBudget | null;
  setTimeBudget: (t: TimeBudget | null) => void;
  socialness: Socialness | null;
  setSocialness: (s: Socialness | null) => void;
}

export function DiscoverTopBar({
  season,
  setSeason,
  timeBudget,
  setTimeBudget,
  socialness,
  setSocialness,
}: DiscoverTopBarProps) {
  return (
    <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between mb-8">
        <div className="flex flex-col gap-4">
             {/* Season Selector - Primary */}
            <div className="flex bg-white/5 p-1 rounded-lg border border-white/10 w-fit">
              {(["Study", "Ship", "Recover"] as Season[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setSeason(s)}
                  className={cn(
                    "px-4 py-1.5 rounded-md text-xs font-medium uppercase tracking-wider transition-all",
                    season === s
                      ? "bg-cyan-neon/20 text-cyan-neon shadow-[0_0_10px_rgba(34,211,238,0.2)]"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  )}
                >
                  {s}
                </button>
              ))}
            </div>

             {/* Secondary Filters - Compact */}
            <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5 bg-black/20 rounded-full px-2 py-1 border border-white/5">
                    <Clock className="w-3 h-3 text-slate-500" />
                    {(["< 30 min", "1-2 hours", "Weekend"] as TimeBudget[]).map((t) => (
                        <button
                        key={t}
                        onClick={() => setTimeBudget(timeBudget === t ? null : t)}
                        className={cn(
                            "px-2 py-0.5 rounded-full text-[9px] uppercase tracking-wide transition-colors",
                            timeBudget === t
                            ? "bg-cyan-neon/20 text-cyan-neon"
                            : "text-slate-500 hover:text-slate-300"
                        )}
                        >
                        {t}
                        </button>
                    ))}
                </div>

                <div className="flex items-center gap-1.5 bg-black/20 rounded-full px-2 py-1 border border-white/5">
                     <Users className="w-3 h-3 text-slate-500" />
                     {(["Solo", "With others", "Either"] as Socialness[]).map((s) => (
                        <button
                        key={s}
                        onClick={() => setSocialness(socialness === s ? null : s)}
                        className={cn(
                            "px-2 py-0.5 rounded-full text-[9px] uppercase tracking-wide transition-colors",
                            socialness === s
                            ? "bg-cyan-neon/20 text-cyan-neon"
                            : "text-slate-500 hover:text-slate-300"
                        )}
                        >
                        {s}
                        </button>
                    ))}
                </div>
            </div>
        </div>

        <button 
            className="flex items-center gap-2 px-3 py-2 rounded-lg border border-white/10 bg-white/5 text-slate-400 text-xs uppercase tracking-wider hover:bg-white/10 hover:text-white transition-all active:scale-95"
            onClick={() => { /* TODO: Implement shuffle recommendations */ }}
        >
            <Shuffle className="w-3.5 h-3.5" />
            Roll Again
        </button>
    </div>
  );
}

// --- Section Components ---

export function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <h2 className="text-sm font-semibold text-slate-200 uppercase tracking-widest flex items-center gap-2">
        {title}
      </h2>
      {subtitle && <p className="text-xs text-slate-500 mt-1">{subtitle}</p>}
    </div>
  );
}

// --- Card Components ---

interface CardProps {
  item: DiscoverItem;
  onClick: () => void;
  className?: string;
  variant?: "hero" | "compact" | "tile" | "arc" | "tool" | "brain-row" | "tile-small";
}

export function DiscoverCard({ item, onClick, className, variant = "compact" }: CardProps) {
  const Icon = getIconForType(item.type);
  const typeLabel = item.type === "brain" ? "Co-Conspirator" : item.type;

  // 1. Hero Card (Now Rail - Main)
  if (variant === "hero") {
    return (
      <motion.div
        whileHover={{ scale: 1.005, borderColor: "rgba(34,211,238,0.3)" }}
        transition={{ duration: 0.2 }}
        onClick={onClick}
        className={cn(
          "relative group cursor-pointer rounded-2xl border border-white/10 bg-[#0A0F1A] p-6 flex flex-col justify-between overflow-hidden h-full min-h-[220px]",
          className
        )}
      >
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-neon/10 via-transparent to-transparent opacity-50 group-hover:opacity-80 transition-opacity duration-300" />
        <div className="absolute top-0 right-0 p-4 opacity-50">
             <Icon className="w-12 h-12 text-cyan-neon/10" />
        </div>
        
        <div className="relative z-10 space-y-4">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] uppercase tracking-wider border border-cyan-neon/20 bg-cyan-neon/5 text-cyan-neon">
            <Star className="w-3 h-3" />
            Top Pick
          </span>
          
          <div>
            <h3 className="text-2xl font-bold text-white group-hover:text-cyan-neon transition-colors">
              {item.title}
            </h3>
            <p className="text-sm text-slate-400 mt-2 leading-relaxed max-w-[90%]">
              {item.subtitle || (item as any).description}
            </p>
          </div>
        </div>

        <div className="relative z-10 mt-6 pt-4 border-t border-white/5 flex items-center justify-between">
           <div className="flex items-center gap-3 text-xs text-slate-500">
               {item.timeBudget && (
                   <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {item.timeBudget[0]}</span>
               )}
                {item.socialness && (
                   <span className="flex items-center gap-1"><Users className="w-3 h-3" /> {item.socialness[0]}</span>
               )}
           </div>
           <GlowButton variant="outline" glow="low" className="h-8 text-xs px-3">
               Lock in for today
           </GlowButton>
        </div>
      </motion.div>
    );
  }

  // 2. Small Tile (Now Rail - Stack)
  if (variant === "tile-small") {
      const isChaos = item.title.includes("Brain Dump"); // Hack for demo visuals
      return (
        <motion.div
            whileHover={{ x: -2, borderColor: isChaos ? "rgba(244,63,94,0.4)" : "rgba(34,211,238,0.3)" }}
            onClick={onClick}
            className={cn(
                "group cursor-pointer rounded-xl border border-white/10 bg-[#080C14] p-3 flex items-center justify-between transition-all hover:bg-[#0C121F] h-full",
                className
            )}
        >
            <div className="flex items-center gap-3 min-w-0">
                <div className={cn(
                    "w-8 h-8 rounded-lg flex items-center justify-center border border-white/5 bg-white/5 shrink-0",
                    isChaos ? "text-rose-400" : "text-cyan-neon/70"
                )}>
                    <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                    <h4 className="text-sm font-medium text-slate-200 truncate group-hover:text-white transition-colors">
                        {item.title}
                    </h4>
                    <div className="flex items-center gap-2 text-[10px] text-slate-500">
                         <span>{(item as any).duration || (item as any).scheduleText || "10 min"}</span>
                         <span className="w-0.5 h-0.5 rounded-full bg-slate-600" />
                         <span>{item.socialness?.[0] || "Solo"}</span>
                    </div>
                </div>
            </div>
            <ArrowRight className="w-3.5 h-3.5 text-slate-600 group-hover:text-slate-300 opacity-0 group-hover:opacity-100 transition-all -translate-x-2 group-hover:translate-x-0" />
        </motion.div>
      )
  }

  // 3. Arc Card (Arc Rail)
  if (variant === "arc") {
    const mission = item as MissionItem;
    return (
       <motion.div
         whileHover={{ y: -2, borderColor: "rgba(34,211,238,0.3)" }}
         onClick={onClick}
         className="group cursor-pointer rounded-xl border border-white/10 bg-[#080C14] p-4 flex flex-col h-full hover:bg-[#0C121F]"
       >
         <div className="flex items-start justify-between mb-2">
             <div className="flex gap-2">
                 {item.seasonTags.map(t => (
                     <span key={t} className="text-[9px] px-1.5 py-0.5 rounded border border-white/10 text-slate-500 uppercase tracking-wide">
                         {t}
                     </span>
                 ))}
             </div>
             {/* Progress Circle Mockup */}
             <div className="relative w-8 h-8 flex items-center justify-center">
                 <svg className="w-full h-full -rotate-90">
                     <circle cx="16" cy="16" r="14" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="2" />
                     <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="88" strokeDashoffset="66" className="text-cyan-neon/50" />
                 </svg>
                 <span className="absolute text-[8px] font-mono text-slate-400">25%</span>
             </div>
         </div>

         <div className="flex-1 space-y-1 mb-4">
             <h3 className="font-semibold text-slate-100 group-hover:text-cyan-neon transition-colors">{item.title}</h3>
             <p className="text-xs text-slate-400 line-clamp-2">{item.subtitle}</p>
         </div>

         <div className="grid grid-cols-2 gap-2 mt-auto">
             <button className="flex items-center justify-center gap-1.5 py-1.5 rounded bg-cyan-neon/10 text-[10px] font-medium text-cyan-neon hover:bg-cyan-neon/20 transition-colors">
                 <Play className="w-3 h-3" />
                 Main Arc
             </button>
             <button className="flex items-center justify-center gap-1.5 py-1.5 rounded bg-white/5 text-[10px] font-medium text-slate-400 hover:bg-white/10 hover:text-slate-200 transition-colors">
                 <Copy className="w-3 h-3" />
                 Rituals
             </button>
         </div>
       </motion.div>
    )
  }

  // 4. Brain Row (Upgrade Rail)
  if (variant === "brain-row") {
      const brain = item as BrainItem;
      return (
          <motion.div
            whileHover={{ scale: 1.05 }}
            onClick={onClick}
            className="group flex flex-col items-center gap-2 cursor-pointer"
          >
              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-slate-800 to-black border border-white/10 flex items-center justify-center text-lg font-bold text-slate-400 group-hover:border-cyan-neon/50 group-hover:text-cyan-neon transition-all shadow-lg">
                  {brain.callSign.charAt(0)}
              </div>
              <div className="text-center">
                  <div className="text-[10px] font-medium text-slate-300 group-hover:text-white truncate max-w-[80px]">{brain.callSign}</div>
                  <div className="text-[8px] text-slate-500">{brain.focusTags[0]}</div>
              </div>
          </motion.div>
      )
  }

  // 5. Tool Pill (Upgrade Rail)
  if (variant === "tool") {
      const tool = item as ToolItem;
      return (
          <div className="flex items-center justify-between p-3 rounded-lg border border-white/10 bg-[#080C14]">
              <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded bg-white/5 flex items-center justify-center">
                      <Wrench className="w-4 h-4 text-slate-400" />
                  </div>
                  <div>
                      <div className="text-sm font-medium text-slate-200">{item.title}</div>
                      <div className="text-[10px] text-slate-500">{tool.subtitle}</div>
                  </div>
              </div>
              <button className={cn(
                  "h-5 w-9 rounded-full relative transition-colors",
                  tool.status === "active" ? "bg-cyan-neon/20" : "bg-white/10"
              )}>
                  <div className={cn(
                      "absolute top-1 w-3 h-3 rounded-full transition-all",
                      tool.status === "active" ? "left-5 bg-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.8)]" : "left-1 bg-slate-500"
                  )} />
              </button>
          </div>
      )
  }
  
  // Fallback / Generic Tile (Realms)
  if (variant === "tile") {
      const isRealm = item.type === "realm";
      return (
        <motion.div
            whileHover={{ y: -2, borderColor: "rgba(34,211,238,0.3)" }}
            onClick={onClick}
            className={cn(
                "group cursor-pointer rounded-xl border border-white/10 bg-[#080C14] p-4 flex flex-col justify-between hover:bg-[#0C121F] min-h-[140px]",
                className
            )}
        >
            <div className="space-y-2">
                <div className="flex items-center justify-between text-[10px] text-slate-500 uppercase tracking-wider">
                   <span>{item.type}</span>
                </div>
                <h4 className="text-sm font-semibold text-slate-100 group-hover:text-cyan-neon transition-colors">
                    {item.title}
                </h4>
                <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">
                    {item.subtitle}
                </p>
            </div>
            
            <div className="pt-2 text-[10px] font-medium text-cyan-neon/70 uppercase tracking-widest flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                Enter <ArrowRight className="w-3 h-3" />
            </div>
        </motion.div>
      )
  }

  return null;
}

function getIconForType(type: string) {
  switch (type) {
    case "mission": return Star;
    case "crew": return Users;
    case "brain": return User;
    case "realm": return MapPin; // or BookOpen
    case "tool": return Wrench;
    default: return Zap;
  }
}

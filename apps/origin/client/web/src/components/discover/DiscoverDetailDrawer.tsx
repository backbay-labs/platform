"use client";

import { motion, AnimatePresence } from "framer-motion";
import { X, Clock, Users, Calendar, MapPin, Tag, ArrowRight } from "lucide-react";
import { GlowButton } from "@backbay/glia";
import type { DiscoverItem } from "./types";
import { cn } from "@/lib/utils";

interface DiscoverDetailDrawerProps {
  item: DiscoverItem | null;
  onClose: () => void;
}

export function DiscoverDetailDrawer({ item, onClose }: DiscoverDetailDrawerProps) {
  if (!item) return null;

  return (
    <AnimatePresence>
      {item && (
        <>
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          />

          {/* Drawer */}
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", damping: 25, stiffness: 200 }}
            className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-md border-l border-cyan-neon/20 bg-[#05080f] shadow-[-10px_0_30px_rgba(0,0,0,0.5)] overflow-y-auto"
          >
            <div className="p-6 h-full flex flex-col">
              {/* Header */}
              <div className="flex items-start justify-between mb-8">
                <div>
                  <div className="inline-flex items-center gap-2 px-2 py-0.5 rounded-full border border-cyan-neon/30 bg-cyan-neon/10 text-[10px] uppercase tracking-wider text-cyan-neon mb-3">
                    {item.type}
                  </div>
                  <h2 className="text-2xl font-bold text-white mb-1">{item.title}</h2>
                  {item.subtitle && (
                    <p className="text-slate-400 text-sm leading-relaxed">{item.subtitle}</p>
                  )}
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close drawer"
                  className="p-2 -mr-2 -mt-2 rounded-full hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Content based on type */}
              <div className="flex-1 space-y-8">
                {/* Description */}
                <div className="prose prose-invert prose-sm">
                  <p className="text-slate-300 leading-relaxed">
                    {(item as any).description}
                  </p>
                </div>

                {/* Metadata Grid */}
                <div className="grid grid-cols-1 gap-4">
                  {/* Common: Season Tags */}
                  {item.seasonTags && item.seasonTags.length > 0 && (
                    <div className="flex items-start gap-3 text-sm text-slate-300">
                      <Tag className="w-4 h-4 mt-0.5 text-cyan-neon/70" />
                      <div>
                        <span className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Season</span>
                        <div className="flex flex-wrap gap-2">
                          {item.seasonTags.map(tag => (
                            <span key={tag} className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-xs">
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Mission Specifics */}
                  {item.type === "mission" && (
                    <>
                      <div className="flex items-start gap-3 text-sm text-slate-300">
                        <Clock className="w-4 h-4 mt-0.5 text-cyan-neon/70" />
                        <div>
                          <span className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Duration</span>
                          {item.duration}
                        </div>
                      </div>
                      {item.designedBy && (
                        <div className="flex items-start gap-3 text-sm text-slate-300">
                          <Users className="w-4 h-4 mt-0.5 text-cyan-neon/70" />
                          <div>
                            <span className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Designed By</span>
                            {item.designedBy}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* Crew Specifics */}
                  {item.type === "crew" && (
                    <>
                      <div className="flex items-start gap-3 text-sm text-slate-300">
                        <Calendar className="w-4 h-4 mt-0.5 text-cyan-neon/70" />
                        <div>
                          <span className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Schedule</span>
                          {item.scheduleText}
                        </div>
                      </div>
                      {item.seatsText && (
                        <div className="flex items-start gap-3 text-sm text-slate-300">
                          <Users className="w-4 h-4 mt-0.5 text-cyan-neon/70" />
                          <div>
                            <span className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Availability</span>
                            {item.seatsText}
                          </div>
                        </div>
                      )}
                    </>
                  )}

                  {/* Brain Specifics */}
                  {item.type === "brain" && (
                    <>
                      {item.location && (
                        <div className="flex items-start gap-3 text-sm text-slate-300">
                          <MapPin className="w-4 h-4 mt-0.5 text-cyan-neon/70" />
                          <div>
                            <span className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Location</span>
                            {item.location}
                          </div>
                        </div>
                      )}
                      <div className="flex items-start gap-3 text-sm text-slate-300">
                        <Tag className="w-4 h-4 mt-0.5 text-cyan-neon/70" />
                        <div>
                          <span className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Focus Areas</span>
                          <div className="flex flex-wrap gap-2">
                            {item.focusTags.map(tag => (
                              <span key={tag} className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-xs">
                                {tag}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      {item.keyOfferings && (
                        <div className="mt-2 p-3 rounded-lg bg-cyan-neon/5 border border-cyan-neon/10">
                          <span className="block text-xs text-cyan-neon/70 uppercase tracking-wider mb-2">Key Offerings</span>
                          <ul className="list-disc list-inside text-sm text-slate-300 space-y-1">
                            {item.keyOfferings.map(offering => (
                              <li key={offering}>{offering}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </>
                  )}

                  {/* Realm Specifics */}
                  {item.type === "realm" && (
                    <div className="flex items-start gap-3 text-sm text-slate-300">
                      <div className={cn(
                        "w-2 h-2 mt-1.5 rounded-full",
                        item.status === "live" ? "bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]" :
                        item.status === "beta" ? "bg-cyan-neon shadow-[0_0_8px_rgba(34,211,238,0.5)]" :
                        "bg-yellow-500"
                      )} />
                      <div>
                        <span className="block text-xs text-slate-500 uppercase tracking-wider mb-1">Status</span>
                        <span className="capitalize">{item.status}</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="mt-8 pt-6 border-t border-white/10">
                <GlowButton className="w-full justify-center gap-2" glow="low">
                  {item.type === "mission" && "Add Mission"}
                  {item.type === "crew" && (item.access === "request" ? "Request to Join" : "Join Crew")}
                  {item.type === "brain" && "View Full Profile"}
                  {item.type === "realm" && "Enter Realm"}
                  <ArrowRight className="w-4 h-4" />
                </GlowButton>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}


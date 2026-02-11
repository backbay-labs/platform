"use client";

import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { cn } from "@/lib/utils";
import type { MissionDraftInput, Realm, VibePreset } from "@/types/missions";
import { GlowButton } from "@backbay/glia";

type DurationChoice = 25 | 50 | "custom";

interface NewMissionModalProps {
  open: boolean;
  onClose: () => void;
  onLaunch: (input: MissionDraftInput) => void;
  realms: Realm[];
  defaultRealmId?: string;
  defaultTags?: string[];
  vibePresets?: VibePreset[];
}

export function NewMissionModal({
  open,
  onClose,
  onLaunch,
  realms,
  defaultRealmId,
  defaultTags = [],
  vibePresets = [],
}: NewMissionModalProps) {
  const [title, setTitle] = useState("");
  const [durationChoice, setDurationChoice] = useState<DurationChoice>(50);
  const [customDuration, setCustomDuration] = useState(60);
  const [realmId, setRealmId] = useState(defaultRealmId ?? realms[0]?.id ?? "outora");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [customTag, setCustomTag] = useState("");
  const [vibePresetId, setVibePresetId] = useState<string | undefined>(
    vibePresets[0]?.id,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRealmId(defaultRealmId ?? realms[0]?.id ?? "outora");
      setTitle("");
      setDurationChoice(50);
      setCustomDuration(60);
      setSelectedTags(defaultTags);
      setCustomTag("");
      setVibePresetId(vibePresets[0]?.id);
      setError(null);
    }
  }, [open, defaultRealmId, realms, defaultTags, vibePresets]);

  const durationMinutes = useMemo(() => {
    if (durationChoice === "custom") return Number(customDuration) || 0;
    return durationChoice;
  }, [durationChoice, customDuration]);

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const addCustomTag = () => {
    const trimmed = customTag.trim();
    if (!trimmed) return;
    setSelectedTags((prev) =>
      prev.includes(trimmed) ? prev : [...prev, trimmed],
    );
    setCustomTag("");
  };

  const handleSubmit = () => {
    if (!title.trim()) {
      setError("Give this mission an intention.");
      return;
    }

    if (title.length > 120) {
      setError("Keep the title under 120 characters.");
      return;
    }

    if (!Number.isInteger(durationMinutes) || durationMinutes <= 0) {
      setError("Duration must be a positive number.");
      return;
    }

    onLaunch({
      title: title.trim(),
      durationMinutes,
      realmId,
      tags: selectedTags,
      vibePresetId,
      hudProfile: vibePresets.find((v) => v.id === vibePresetId)?.hudProfile,
    });
    onClose();
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-md p-4"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 8 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="relative w-full max-w-3xl overflow-hidden rounded-2xl border border-cyan-neon/20 bg-[#05080f]/90 shadow-[0_20px_80px_rgba(0,0,0,0.5)]"
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(34,211,238,0.2),transparent_35%),radial-gradient(circle_at_bottom_right,rgba(244,63,94,0.12),transparent_40%)] pointer-events-none" />

          <div className="relative flex items-center justify-between px-6 py-4 border-b border-white/5">
            <div>
              <p className="text-[12px] font-mono uppercase tracking-[0.2em] text-cyan-neon/60">
                Mission Control
              </p>
              <h2 className="text-xl font-semibold mt-1">Spin up a new mission</h2>
              <p className="text-sm text-slate-400">
                Solo mode for now — group sync soon.
              </p>
            </div>
            <button
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 hover:border-cyan-neon/40 hover:text-cyan-neon transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="relative grid gap-6 p-6 md:grid-cols-3">
            <div className="md:col-span-2 space-y-5">
              <div className="space-y-2">
                <label className="text-xs uppercase tracking-[0.2em] text-slate-400">
                  What are you trying to do?
                </label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ship the happy-path containment draft"
                  className="w-full rounded-lg border border-cyan-neon/30 bg-black/20 px-3 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-cyan-neon/60 focus:ring-1 focus:ring-cyan-neon/50"
                />
              </div>

              <div className="space-y-3">
                <label className="text-xs uppercase tracking-[0.2em] text-slate-400">
                  Duration
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[25, 50].map((preset) => (
                    <button
                      key={preset}
                      onClick={() => setDurationChoice(preset as DurationChoice)}
                      className={cn(
                        "rounded-lg border px-3 py-3 text-left text-sm font-semibold transition-all",
                        durationChoice === preset
                          ? "border-cyan-neon/60 bg-cyan-neon/10 shadow-[0_0_18px_rgba(34,211,238,0.25)]"
                          : "border-white/10 bg-black/20 hover:border-cyan-neon/40"
                      )}
                    >
                      {preset} min
                    </button>
                  ))}
                  <div
                    className={cn(
                      "rounded-lg border px-3 py-3 text-left text-sm transition-all bg-black/20",
                      durationChoice === "custom"
                        ? "border-cyan-neon/60 shadow-[0_0_18px_rgba(34,211,238,0.25)]"
                        : "border-white/10 hover:border-cyan-neon/40"
                    )}
                  >
                    <label className="text-[10px] uppercase tracking-[0.18em] text-slate-400">
                      Custom
                    </label>
                    <div className="mt-1 flex items-center gap-2">
                      <input
                        type="number"
                        min={5}
                        max={240}
                        value={customDuration}
                        onFocus={() => setDurationChoice("custom")}
                        onChange={(e) => setCustomDuration(Number(e.target.value))}
                        className="w-20 rounded-md border border-white/10 bg-black/40 px-2 py-1 text-sm text-white outline-none focus:border-cyan-neon/60"
                      />
                      <span className="text-xs text-slate-400">minutes</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <label className="text-xs uppercase tracking-[0.2em] text-slate-400">
                  Tags
                </label>
                <div className="flex flex-wrap gap-2">
                  {defaultTags.map((tag) => (
                    <button
                      key={tag}
                      onClick={() => toggleTag(tag)}
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs uppercase tracking-[0.12em] transition-all",
                        selectedTags.includes(tag)
                          ? "border-cyan-neon/60 bg-cyan-neon/15 text-white"
                          : "border-white/10 bg-black/30 text-slate-300 hover:border-cyan-neon/30"
                      )}
                    >
                      {tag}
                    </button>
                  ))}
                  <div className="flex items-center gap-2">
                    <input
                      value={customTag}
                      onChange={(e) => setCustomTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addCustomTag();
                        }
                      }}
                      placeholder="Custom tag"
                      className="w-32 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-xs text-white outline-none focus:border-cyan-neon/60"
                    />
                    <button
                      onClick={addCustomTag}
                      className="rounded-full border border-cyan-neon/50 px-3 py-1 text-[11px] uppercase tracking-[0.18em] text-cyan-neon/80 hover:bg-cyan-neon/10"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </div>

              {error ? (
                <div className="rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                  {error}
                </div>
              ) : null}
            </div>

            <div className="space-y-4">
              <div className="rounded-xl border border-white/8 bg-gradient-to-b from-white/5 to-black/30 p-4">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.24em] text-slate-500">Realm</p>
                    <h3 className="text-sm font-semibold text-white">Pick a vibe</h3>
                  </div>
                  <div className="text-[10px] rounded-full border border-white/10 px-3 py-1 uppercase tracking-[0.24em] text-slate-400">
                    Solo (Group soon)
                  </div>
                </div>

                <div className="space-y-2">
                  {vibePresets.length > 0 ? (
                    vibePresets.map((preset) => (
                      <button
                        key={preset.id}
                        onClick={() => {
                          setVibePresetId(preset.id);
                          setRealmId(preset.realmId);
                        }}
                        className={cn(
                          "w-full rounded-lg border px-3 py-3 text-left transition-all hover:border-cyan-neon/40 hover:bg-white/5",
                          vibePresetId === preset.id
                            ? "border-cyan-neon/60 shadow-[0_0_18px_rgba(34,211,238,0.25)]"
                            : "border-white/10 bg-black/10"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="h-10 w-10 rounded-lg border border-white/10"
                            style={{ background: realms.find((r) => r.id === preset.realmId)?.gradient }}
                          />
                          <div>
                            <div className="text-sm font-semibold">{preset.label}</div>
                            <div className="text-xs text-slate-400">
                              HUD: {preset.hudProfile.toLowerCase()} • {preset.description}
                            </div>
                          </div>
                        </div>
                      </button>
                    ))
                  ) : (
                    realms.map((realm) => (
                      <button
                        key={realm.id}
                        onClick={() => setRealmId(realm.id)}
                        className={cn(
                          "w-full rounded-lg border px-3 py-3 text-left transition-all hover:border-cyan-neon/40 hover:bg-white/5",
                          realmId === realm.id
                            ? "border-cyan-neon/60 shadow-[0_0_18px_rgba(34,211,238,0.25)]"
                            : "border-white/10 bg-black/10"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <div
                            className="h-10 w-10 rounded-lg border border-white/10"
                            style={{ background: realm.gradient }}
                          />
                          <div>
                            <div className="text-sm font-semibold">{realm.name}</div>
                            <div className="text-xs text-slate-400">{realm.description}</div>
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>

              <GlowButton
                className="w-full justify-center"
                glow="low"
                onClick={handleSubmit}
              >
                Launch Mission
              </GlowButton>
              <button
                onClick={onClose}
                className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm text-slate-300 transition hover:border-cyan-neon/30 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

"use client";

import { motion } from "framer-motion";
import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import type { ShieldSettings } from "@/state/commsStore";

interface ShieldOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  shieldSettings: ShieldSettings;
  onUpdateSettings: (settings: Partial<ShieldSettings>) => void;
}

export function ShieldOverlay({
  isOpen,
  onClose,
  shieldSettings,
  onUpdateSettings,
}: ShieldOverlayProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;
  if (!isOpen) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] pointer-events-none">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        className="pointer-events-auto absolute left-1/2 top-20 w-[400px] -translate-x-1/2 rounded-xl border border-cyan-neon/30 bg-[#05080f]/95 p-6 shadow-[0_0_30px_rgba(34,211,238,0.15)] backdrop-blur-xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-white">
            Shield Protocols
          </h3>
          <button
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-6">
          {/* Who Section */}
          <div className="space-y-3">
            <label className="text-[11px] font-mono uppercase text-cyan-neon/60">
              Who can break through?
            </label>
            <div className="flex flex-col gap-2">
              {[
                { id: "inner", label: "Inner Circuit Only" },
                { id: "syndicates", label: "Inner Circuit + Syndicates" },
                { id: "all", label: "Anyone in this universe" },
              ].map((option) => (
                <label
                  key={option.id}
                  className="flex cursor-pointer items-center gap-3 rounded-md border border-white/5 bg-white/5 p-2 transition-colors hover:bg-white/10"
                >
                  <input
                    type="radio"
                    name="who"
                    checked={shieldSettings.who === option.id}
                    onChange={() =>
                      onUpdateSettings({ who: option.id as ShieldSettings["who"] })
                    }
                    className="h-3 w-3 accent-cyan-neon"
                  />
                  <span className="text-sm text-slate-200">{option.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* What Section */}
          <div className="space-y-3">
            <label className="text-[11px] font-mono uppercase text-cyan-neon/60">
              What can break through?
            </label>
            <div className="space-y-2">
              {[
                { id: "events", label: "Events starting in < 5 min" },
                { id: "mentions", label: "@mentions in mission threads" },
                { id: "emergency", label: "Emergency 'Break Glass' pings" },
              ].map((toggle) => (
                <label
                  key={toggle.id}
                  className="flex cursor-pointer items-center justify-between rounded-md p-1"
                >
                  <span className="text-sm text-slate-300">{toggle.label}</span>
                  <input
                    type="checkbox"
                    checked={shieldSettings[toggle.id as keyof typeof shieldSettings] as boolean}
                    onChange={(e) =>
                      onUpdateSettings({
                        [toggle.id]: e.target.checked,
                      })
                    }
                    className="h-4 w-4 rounded border-slate-600 bg-slate-800 accent-cyan-neon"
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </div>,
    document.body
  );
}

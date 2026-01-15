/**
 * SettingsDropdown - Consolidated settings menu for the header
 *
 * Contains:
 * - Theme selection
 * - Sync status and settings
 * - Quick actions
 */

import React, { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTheme } from "@/theme";
import type { ThemeId, ThemeMode } from "@/theme/themes";

// =============================================================================
// Icons
// =============================================================================

function GearIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="14" height="14">
      <path d="M8 4.754a3.246 3.246 0 1 0 0 6.492 3.246 3.246 0 0 0 0-6.492zM5.754 8a2.246 2.246 0 1 1 4.492 0 2.246 2.246 0 0 1-4.492 0z" />
      <path d="M9.796 1.343c-.527-1.79-3.065-1.79-3.592 0l-.094.319a.873.873 0 0 1-1.255.52l-.292-.16c-1.64-.892-3.433.902-2.54 2.541l.159.292a.873.873 0 0 1-.52 1.255l-.319.094c-1.79.527-1.79 3.065 0 3.592l.319.094a.873.873 0 0 1 .52 1.255l-.16.292c-.892 1.64.901 3.433 2.541 2.54l.292-.159a.873.873 0 0 1 1.255.52l.094.319c.527 1.79 3.065 1.79 3.592 0l.094-.319a.873.873 0 0 1 1.255-.52l.292.16c1.64.893 3.434-.902 2.54-2.541l-.159-.292a.873.873 0 0 1 .52-1.255l.319-.094c1.79-.527 1.79-3.065 0-3.592l-.319-.094a.873.873 0 0 1-.52-1.255l.16-.292c.893-1.64-.902-3.433-2.541-2.54l-.292.159a.873.873 0 0 1-1.255-.52l-.094-.319zm-2.633.283c.246-.835 1.428-.835 1.674 0l.094.319a1.873 1.873 0 0 0 2.693 1.115l.291-.16c.764-.415 1.6.42 1.184 1.185l-.159.292a1.873 1.873 0 0 0 1.116 2.692l.318.094c.835.246.835 1.428 0 1.674l-.319.094a1.873 1.873 0 0 0-1.115 2.693l.16.291c.415.764-.42 1.6-1.185 1.184l-.291-.159a1.873 1.873 0 0 0-2.693 1.116l-.094.318c-.246.835-1.428.835-1.674 0l-.094-.319a1.873 1.873 0 0 0-2.692-1.115l-.292.16c-.764.415-1.6-.42-1.184-1.185l.159-.291A1.873 1.873 0 0 0 1.945 8.93l-.319-.094c-.835-.246-.835-1.428 0-1.674l.319-.094A1.873 1.873 0 0 0 3.06 4.377l-.16-.292c-.415-.764.42-1.6 1.185-1.184l.292.159a1.873 1.873 0 0 0 2.692-1.115l.094-.319z" />
    </svg>
  );
}

function SunIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M8 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm0 1a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM8 0a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 0zm0 13a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 13z" />
    </svg>
  );
}

function MoonIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M6 .278a.768.768 0 0 1 .08.858 7.208 7.208 0 0 0-.878 3.46c0 4.021 3.278 7.277 7.318 7.277.527 0 1.04-.055 1.533-.16a.787.787 0 0 1 .81.316.733.733 0 0 1-.031.893A8.349 8.349 0 0 1 8.344 16C3.734 16 0 12.286 0 7.71 0 4.266 2.114 1.312 5.124.06A.752.752 0 0 1 6 .278z" />
    </svg>
  );
}

function CloudIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="12" height="12">
      <path d="M4.406 3.342A5.53 5.53 0 0 1 8 2c2.69 0 4.923 2 5.166 4.579C14.758 6.804 16 8.137 16 9.773 16 11.569 14.502 13 12.687 13H3.781C1.708 13 0 11.366 0 9.318c0-1.763 1.266-3.223 2.942-3.593.143-.863.698-1.723 1.464-2.383z" />
    </svg>
  );
}

function CheckIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="currentColor" width="10" height="10">
      <path d="M13.854 3.646a.5.5 0 0 1 0 .708l-7 7a.5.5 0 0 1-.708 0l-3.5-3.5a.5.5 0 1 1 .708-.708L6.5 10.293l6.646-6.647a.5.5 0 0 1 .708 0z" />
    </svg>
  );
}

// =============================================================================
// Component
// =============================================================================

interface SettingsDropdownProps {
  onSyncClick?: () => void;
  onSyncSettingsClick?: () => void;
  className?: string;
}

export function SettingsDropdown({
  onSyncClick,
  onSyncSettingsClick,
  className,
}: SettingsDropdownProps) {
  const { themeId, mode, setTheme, setMode } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Close on escape
  useEffect(() => {
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setIsOpen(false);
    }
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, []);

  const themeOptions: { id: ThemeId; label: string }[] = [
    { id: "industrial", label: "Industrial" },
    { id: "nebula", label: "Nebula" },
    { id: "solarpunk", label: "Solarpunk" },
  ];

  const modeOptions: { id: ThemeMode; label: string }[] = [
    { id: "default", label: "Default" },
    { id: "calm", label: "Calm" },
    { id: "focus", label: "Focus" },
  ];

  return (
    <div ref={ref} className={`settings-dropdown ${className ?? ""}`}>
      <button
        type="button"
        className="settings-dropdown-trigger"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="true"
        title="Settings"
      >
        <GearIcon />
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="settings-dropdown-menu"
            initial={{ opacity: 0, y: -8, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.95 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
          >
            {/* Theme Section */}
            <div className="settings-dropdown-section">
              <span className="settings-dropdown-section-label">Theme</span>
              <div className="settings-dropdown-options">
                {themeOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`settings-dropdown-option ${themeId === opt.id ? "active" : ""}`}
                    onClick={() => setTheme(opt.id)}
                  >
                    <span>{opt.label}</span>
                    {themeId === opt.id && <CheckIcon />}
                  </button>
                ))}
              </div>
            </div>

            {/* Mode Section */}
            <div className="settings-dropdown-section">
              <span className="settings-dropdown-section-label">Mode</span>
              <div className="settings-dropdown-options">
                {modeOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`settings-dropdown-option ${mode === opt.id ? "active" : ""}`}
                    onClick={() => setMode(opt.id)}
                  >
                    <span>{opt.label}</span>
                    {mode === opt.id && <CheckIcon />}
                  </button>
                ))}
              </div>
            </div>

            {/* Divider */}
            <div className="settings-dropdown-divider" />

            {/* Actions */}
            <div className="settings-dropdown-section">
              <button
                type="button"
                className="settings-dropdown-action"
                onClick={() => {
                  onSyncSettingsClick?.();
                  setIsOpen(false);
                }}
              >
                <CloudIcon />
                <span>Sync Settings</span>
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default SettingsDropdown;

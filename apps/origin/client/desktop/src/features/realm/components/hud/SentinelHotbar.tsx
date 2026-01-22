/**
 * SentinelHotbar - Container for Glyph Sentinel slots
 *
 * Positioned at bottom center as an HUD overlay. Contains 4 sentinel slots
 * and handles keyboard shortcuts (1-4) for quick selection.
 */

import { useCallback, useEffect, useState } from "react";
import { SentinelSlot, type SentinelState } from "./SentinelSlot";
import "./sentinel-hotbar.css";

export interface Sentinel {
  id: string;
  name: string;
  state: SentinelState;
  /** Custom hue (0-360), or defaults based on position */
  hue?: number;
}

export interface SentinelHotbarProps {
  /** Array of up to 4 sentinels */
  sentinels: Sentinel[];
  /** Called when a sentinel is selected */
  onSelect?: (index: number, sentinel: Sentinel | null) => void;
  /** Called when a sentinel starts being dragged */
  onDragStart?: (index: number, sentinel: Sentinel | null) => void;
  /** Called when a sentinel is deployed (double-click or Enter on selected) */
  onDeploy?: (index: number, sentinel: Sentinel | null) => void;
  /** Called when a deployed sentinel is recalled */
  onRecall?: (index: number, sentinel: Sentinel | null) => void;
  /** Currently selected slot index (1-4), or null */
  selectedIndex?: number | null;
  /** Whether the hotbar is visible */
  visible?: boolean;
  /** Whether keyboard shortcuts are enabled */
  keyboardEnabled?: boolean;
}

/** Default empty sentinels */
const DEFAULT_SENTINELS: Sentinel[] = [
  { id: "sentinel-1", name: "Warden", state: "idle", hue: 45 },
  { id: "sentinel-2", name: "Seeker", state: "idle", hue: 165 },
  { id: "sentinel-3", name: "Harbinger", state: "idle", hue: 280 },
  { id: "sentinel-4", name: "Oracle", state: "idle", hue: 340 },
];

/**
 * Bottom-center hotbar containing 4 sentinel slots
 */
export function SentinelHotbar({
  sentinels = DEFAULT_SENTINELS,
  onSelect,
  onDragStart,
  onDeploy,
  onRecall,
  selectedIndex = null,
  visible = true,
  keyboardEnabled = true,
}: SentinelHotbarProps) {
  const [localSelected, setLocalSelected] = useState<number | null>(selectedIndex);

  // Sync with external selection
  useEffect(() => {
    setLocalSelected(selectedIndex);
  }, [selectedIndex]);

  const handleSelect = useCallback(
    (index: number) => {
      const sentinel = sentinels[index - 1] ?? null;

      // If already selected and deployed, recall
      if (localSelected === index && sentinel?.state === "deployed") {
        onRecall?.(index, sentinel);
        return;
      }

      // If already selected and not deployed, deploy
      if (localSelected === index && sentinel?.state === "idle") {
        onDeploy?.(index, sentinel);
        return;
      }

      // Otherwise, select
      setLocalSelected(index);
      onSelect?.(index, sentinel);
    },
    [sentinels, localSelected, onSelect, onDeploy, onRecall]
  );

  const handleDragStart = useCallback(
    (index: number) => {
      const sentinel = sentinels[index - 1] ?? null;
      onDragStart?.(index, sentinel);
    },
    [sentinels, onDragStart]
  );

  // Keyboard shortcuts
  useEffect(() => {
    if (!keyboardEnabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if typing in an input
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const key = e.key;

      // Number keys 1-4
      if (key >= "1" && key <= "4") {
        e.preventDefault();
        const index = parseInt(key, 10) as 1 | 2 | 3 | 4;
        handleSelect(index);
        return;
      }

      // Escape to deselect
      if (key === "Escape" && localSelected !== null) {
        e.preventDefault();
        setLocalSelected(null);
        onSelect?.(0, null);
        return;
      }

      // Enter to deploy/recall selected
      if (key === "Enter" && localSelected !== null) {
        e.preventDefault();
        const sentinel = sentinels[localSelected - 1] ?? null;
        if (sentinel?.state === "idle" || sentinel?.state === "returning") {
          onDeploy?.(localSelected, sentinel);
        } else if (sentinel?.state === "deployed") {
          onRecall?.(localSelected, sentinel);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [keyboardEnabled, localSelected, sentinels, handleSelect, onSelect, onDeploy, onRecall]);

  if (!visible) return null;

  // Pad sentinels array to 4 slots
  const slots = [...sentinels];
  while (slots.length < 4) {
    slots.push({
      id: `empty-${slots.length + 1}`,
      name: "",
      state: "idle" as SentinelState,
    });
  }

  return (
    <div className="sentinel-hotbar" role="toolbar" aria-label="Sentinel Hotbar">
      {/* Background glass panel */}
      <div className="sentinel-hotbar__glass" />

      {/* Slots */}
      <div className="sentinel-hotbar__slots">
        {slots.slice(0, 4).map((sentinel, i) => {
          const index = (i + 1) as 1 | 2 | 3 | 4;
          return (
            <SentinelSlot
              key={sentinel.id}
              index={index}
              state={sentinel.state}
              name={sentinel.name}
              hue={sentinel.hue}
              selected={localSelected === index}
              onSelect={handleSelect}
              onDragStart={handleDragStart}
            />
          );
        })}
      </div>

      {/* Center divider accent */}
      <div className="sentinel-hotbar__divider" />

      {/* Subtle label */}
      <span className="sentinel-hotbar__label">Sentinels</span>
    </div>
  );
}

export default SentinelHotbar;

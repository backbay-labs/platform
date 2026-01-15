/**
 * LensCustomizer - Custom lens configuration
 *
 * Allows users to:
 * - Save current lens setup as a preset
 * - Quick switch between lenses via keyboard (1-5)
 * - Customize which widgets appear in each lens
 */

import React, { useState, useCallback, useEffect } from "react";
import { SigilIcon } from "@/components/shared/SigilIcon";
import type { SigilName } from "@/components/shared/sigils";
import type { LensId, WidgetId } from "./types";
import { LENS_CONFIGS } from "./LensSelector";

// Lens to sigil mapping (must match LensSelector)
const LENS_SIGILS: Record<LensId, SigilName> = {
  operations: "flow",
  monitor: "aperture",
  graph: "neuron",
  project: "cog",
  resource: "hexcore",
};

// =============================================================================
// Types
// =============================================================================

interface CustomLensPreset {
  id: string;
  name: string;
  baseLens: LensId;
  widgets: WidgetId[];
  shortcut?: string;
  createdAt: number;
}

interface LensCustomizerProps {
  currentLens: LensId;
  activeWidgets: WidgetId[];
  onSavePreset?: (preset: CustomLensPreset) => void;
  onLoadPreset?: (preset: CustomLensPreset) => void;
  onSelectLens: (lens: LensId) => void;
  className?: string;
}

// =============================================================================
// Local Storage
// =============================================================================

const PRESETS_KEY = "mission-control-presets";

function loadPresets(): CustomLensPreset[] {
  try {
    const stored = localStorage.getItem(PRESETS_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

function savePresets(presets: CustomLensPreset[]): void {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    console.warn("Failed to save lens presets");
  }
}

// =============================================================================
// Hook: useLensShortcuts
// =============================================================================

interface UseLensShortcutsOptions {
  onSelectLens: (lens: LensId) => void;
  disabled?: boolean;
}

export function useLensShortcuts({ onSelectLens, disabled = false }: UseLensShortcutsOptions) {
  useEffect(() => {
    if (disabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger in input fields
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      // Alt+1-5 for lens switching
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const lensMap: Record<string, LensId> = {
          "1": "operations",
          "2": "monitor",
          "3": "graph",
          "4": "project",
          "5": "resource",
        };

        const lens = lensMap[e.key];
        if (lens) {
          e.preventDefault();
          onSelectLens(lens);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onSelectLens, disabled]);
}

// =============================================================================
// Component
// =============================================================================

export function LensCustomizer({
  currentLens,
  activeWidgets,
  onSavePreset,
  onLoadPreset,
  onSelectLens,
  className = "",
}: LensCustomizerProps) {
  const [presets, setPresets] = useState<CustomLensPreset[]>(() => loadPresets());
  const [isCreating, setIsCreating] = useState(false);
  const [presetName, setPresetName] = useState("");

  // Enable keyboard shortcuts
  useLensShortcuts({ onSelectLens });

  const handleSavePreset = useCallback(() => {
    if (!presetName.trim()) return;

    const newPreset: CustomLensPreset = {
      id: `preset-${Date.now()}`,
      name: presetName.trim(),
      baseLens: currentLens,
      widgets: activeWidgets,
      createdAt: Date.now(),
    };

    const updatedPresets = [...presets, newPreset];
    setPresets(updatedPresets);
    savePresets(updatedPresets);
    onSavePreset?.(newPreset);

    setPresetName("");
    setIsCreating(false);
  }, [presetName, currentLens, activeWidgets, presets, onSavePreset]);

  const handleDeletePreset = useCallback(
    (presetId: string) => {
      const updatedPresets = presets.filter((p) => p.id !== presetId);
      setPresets(updatedPresets);
      savePresets(updatedPresets);
    },
    [presets]
  );

  const handleLoadPreset = useCallback(
    (preset: CustomLensPreset) => {
      onSelectLens(preset.baseLens);
      onLoadPreset?.(preset);
    },
    [onSelectLens, onLoadPreset]
  );

  const currentLensConfig = LENS_CONFIGS.find((l) => l.id === currentLens);

  return (
    <div className={`lens-customizer ${className}`}>
      {/* Current Lens Info */}
      <div className="lens-customizer-current">
        <span className="lens-customizer-icon">
          <SigilIcon name={LENS_SIGILS[currentLens]} size={18} />
        </span>
        <span className="lens-customizer-name">{currentLensConfig?.name}</span>
        <span className="lens-customizer-shortcut">Alt+{LENS_CONFIGS.findIndex((l) => l.id === currentLens) + 1}</span>
      </div>

      {/* Quick Switch Bar */}
      <div className="lens-customizer-quick">
        {LENS_CONFIGS.map((lens, index) => (
          <button
            key={lens.id}
            className={`lens-quick-btn ${currentLens === lens.id ? "active" : ""}`}
            onClick={() => onSelectLens(lens.id)}
            title={`${lens.name} (Alt+${index + 1})`}
          >
            <SigilIcon name={LENS_SIGILS[lens.id]} size={16} />
          </button>
        ))}
      </div>

      {/* Saved Presets */}
      {presets.length > 0 && (
        <div className="lens-customizer-presets">
          <label className="lens-customizer-label">Saved Presets</label>
          <div className="lens-preset-list">
            {presets.map((preset) => (
              <div key={preset.id} className="lens-preset-item">
                <button
                  className="lens-preset-load"
                  onClick={() => handleLoadPreset(preset)}
                >
                  {preset.name}
                </button>
                <button
                  className="lens-preset-delete"
                  onClick={() => handleDeletePreset(preset.id)}
                  title="Delete preset"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Preset */}
      <div className="lens-customizer-create">
        {isCreating ? (
          <div className="lens-create-form">
            <input
              type="text"
              className="lens-create-input"
              placeholder="Preset name..."
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSavePreset();
                if (e.key === "Escape") setIsCreating(false);
              }}
              autoFocus
            />
            <button
              className="lens-create-save"
              onClick={handleSavePreset}
              disabled={!presetName.trim()}
            >
              Save
            </button>
            <button className="lens-create-cancel" onClick={() => setIsCreating(false)}>
              Cancel
            </button>
          </div>
        ) : (
          <button className="lens-create-btn" onClick={() => setIsCreating(true)}>
            + Save Current as Preset
          </button>
        )}
      </div>

      {/* Keyboard Hints */}
      <div className="lens-customizer-hints">
        <span className="lens-hint">Alt+1-5 = Switch lens</span>
        <span className="lens-hint">Space = Run/Stop</span>
        <span className="lens-hint">W = Watch mode</span>
      </div>
    </div>
  );
}

export default LensCustomizer;

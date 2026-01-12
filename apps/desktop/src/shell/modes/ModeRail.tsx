/**
 * ModeRail - 4-mode navigation rail
 *
 * Replaces PrimaryRail with consolidated mode navigation:
 * - Realm (portal) - Personal creative space (at top, visually distinct)
 * - Dashboard (⌘1) - Operations hub
 * - Workshop (⌘2) - Creation studio
 * - Library (⌘3) - Asset browser
 * - Syndicate (⌘4) - Marketplace exchange
 * - Settings (gear) - at bottom
 */
import React from "react";
import { NavTile } from "@/components/shared/NavTile";
import { RealmOrb } from "@/features/realm/components/RealmOrb";
import type { ShellMode, ModeDefinition } from "./types";
import { getModes } from "./types";

export interface ModeRailProps {
  /** Currently active mode */
  activeMode: ShellMode;
  /** Callback when mode is selected */
  onSelectMode: (mode: ShellMode) => void;
  /** Callback when settings is clicked */
  onSettingsClick?: () => void;
  /** Whether settings panel is open */
  settingsOpen?: boolean;
}

export function ModeRail({
  activeMode,
  onSelectMode,
  onSettingsClick,
  settingsOpen = false,
}: ModeRailProps) {
  const modes = getModes();

  return (
    <aside className="mode-rail" role="navigation" aria-label="Mode navigation">
      <div className="mode-rail-main">
        <RealmOrb />
        {modes.map((mode: ModeDefinition) => (
          <ModeButton
            key={mode.id}
            mode={mode}
            active={activeMode === mode.id}
            onClick={() => onSelectMode(mode.id)}
          />
        ))}
      </div>

      <div className="mode-rail-footer">
        <NavTile
          sigil="cog"
          label="Settings"
          active={settingsOpen}
          onClick={onSettingsClick}
        />
      </div>
    </aside>
  );
}

interface ModeButtonProps {
  mode: ModeDefinition;
  active: boolean;
  onClick: () => void;
}

function ModeButton({ mode, active, onClick }: ModeButtonProps) {
  return (
    <div className="mode-button-wrapper">
      <NavTile
        sigil={mode.sigil}
        label={`${mode.name} (${mode.shortcut})`}
        active={active}
        onClick={onClick}
      />
      {/* Mode label below icon */}
      <span className="mode-button-label">{mode.name}</span>
    </div>
  );
}

export default ModeRail;

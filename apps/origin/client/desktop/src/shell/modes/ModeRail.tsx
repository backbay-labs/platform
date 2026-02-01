/**
 * ModeRail - Navigation rail with Realm orb and workcell tabs
 *
 * Structure:
 * - Realm orb (top) - Personal creative space
 * - Workcell tabs (middle, scrollable) - Active sandbox workcells
 * - Settings + Aegis (bottom)
 *
 * App navigation (Nexus, Forge, Archive, Syndicate) has moved to
 * the AppsRail component on the right side of the Realm view.
 */
import React, { useState, useCallback } from "react";
import { NavTile } from "@/components/shared/NavTile";
import { RealmOrb } from "@/features/realm/components/RealmOrb";
import { WorkcellTab } from "../components/WorkcellTab";
import { WorkcellSeeAllModal } from "../components/WorkcellSeeAllModal";
import type { WorkcellInfo } from "@/types";
import type { ShellMode } from "./types";

export interface ModeRailProps {
  /** Currently active mode */
  activeMode: ShellMode;
  /** Callback when mode is selected */
  onSelectMode: (mode: ShellMode) => void;
  /** Callback when settings is clicked */
  onSettingsClick?: () => void;
  /** Whether settings panel is open */
  settingsOpen?: boolean;
  /** Callback when aegis is clicked */
  onAegisClick?: () => void;
  /** Whether aegis panel is open */
  aegisOpen?: boolean;
  /** Active workcells to display as tabs */
  workcells?: WorkcellInfo[];
  /** Callback when workcell is selected */
  onSelectWorkcell?: (workcellId: string) => void;
  /** Callback when workcell terminal should open */
  onOpenWorkcellTerminal?: (workcellId: string) => void;
  /** Callback when workcell should be cancelled */
  onCancelWorkcell?: (workcellId: string) => void;
  /** Callback when workcell is hovered (for Realm highlight) */
  onHoverWorkcell?: (workcellId: string | null) => void;
}

export function ModeRail({
  activeMode,
  onSelectMode,
  onSettingsClick,
  settingsOpen = false,
  onAegisClick,
  aegisOpen = false,
  workcells = [],
  onSelectWorkcell,
  onOpenWorkcellTerminal,
  onCancelWorkcell,
  onHoverWorkcell,
}: ModeRailProps) {
  const [showSeeAllModal, setShowSeeAllModal] = useState(false);

  // Filter to active (non-idle) workcells for display
  const activeWorkcells = workcells.filter((w) => w.state !== "idle");

  // Limit visible tabs (show "See All" for overflow)
  const MAX_VISIBLE_TABS = 8;
  const visibleWorkcells = activeWorkcells.slice(0, MAX_VISIBLE_TABS);
  const hasOverflow = activeWorkcells.length > MAX_VISIBLE_TABS;

  const handleWorkcellClick = useCallback(
    (workcellId: string) => {
      onSelectWorkcell?.(workcellId);
    },
    [onSelectWorkcell]
  );

  const handleWorkcellHover = useCallback(
    (workcellId: string, hovered: boolean) => {
      onHoverWorkcell?.(hovered ? workcellId : null);
    },
    [onHoverWorkcell]
  );

  return (
    <>
      <aside className="mode-rail" role="navigation" aria-label="Mode navigation">
        {/* Top section: Realm orb */}
        <div className="mode-rail-top">
          <RealmOrb />
        </div>

        {/* Middle section: Workcell tabs (scrollable) */}
        <div className="mode-rail-workcells">
          {visibleWorkcells.length > 0 ? (
            <>
              <div className="mode-rail-workcells__list">
                {visibleWorkcells.map((workcell) => (
                  <WorkcellTab
                    key={workcell.id}
                    workcell={workcell}
                    onClick={() => handleWorkcellClick(workcell.id)}
                    onOpenTerminal={
                      onOpenWorkcellTerminal
                        ? () => onOpenWorkcellTerminal(workcell.id)
                        : undefined
                    }
                    onCancel={
                      onCancelWorkcell && workcell.state === "running"
                        ? () => onCancelWorkcell(workcell.id)
                        : undefined
                    }
                    onHover={(hovered) => handleWorkcellHover(workcell.id, hovered)}
                  />
                ))}
              </div>

              {/* See All button for overflow */}
              {hasOverflow && (
                <button
                  type="button"
                  className="mode-rail-workcells__see-all"
                  onClick={() => setShowSeeAllModal(true)}
                >
                  +{activeWorkcells.length - MAX_VISIBLE_TABS} more
                </button>
              )}
            </>
          ) : (
            <div className="mode-rail-workcells__empty">
              <span className="mode-rail-workcells__empty-text">No active workcells</span>
            </div>
          )}
        </div>

        {/* Bottom section: Settings + Aegis */}
        <div className="mode-rail-footer">
          <NavTile
            sigil="shield"
            label="Aegis"
            active={aegisOpen}
            onClick={onAegisClick}
          />
          <NavTile
            sigil="cog"
            label="Settings"
            active={settingsOpen}
            onClick={onSettingsClick}
          />
        </div>
      </aside>

      {/* See All Modal */}
      <WorkcellSeeAllModal
        isOpen={showSeeAllModal}
        onClose={() => setShowSeeAllModal(false)}
        workcells={workcells}
        onSelectWorkcell={(id) => {
          setShowSeeAllModal(false);
          onSelectWorkcell?.(id);
        }}
        onOpenTerminal={onOpenWorkcellTerminal}
      />
    </>
  );
}

export default ModeRail;

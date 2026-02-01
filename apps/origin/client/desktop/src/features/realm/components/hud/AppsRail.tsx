/**
 * AppsRail - Right-side app navigation rail for Realm
 *
 * Shows app icons (Nexus, Forge, Archive, Syndicate) that open
 * as overlay drawers when clicked.
 */
import React, { useState, useCallback } from "react";
import { NavTile } from "@/components/shared/NavTile";
import { AppOverlayDrawer } from "./AppOverlayDrawer";
import type { SigilName } from "@/components/shared/sigils";
import "./apps-rail.css";

export interface AppDefinition {
  id: string;
  name: string;
  sigil: SigilName;
  shortcut: string;
}

const REALM_APPS: AppDefinition[] = [
  { id: "dashboard", name: "Nexus", sigil: "hexcore", shortcut: "N" },
  { id: "workshop", name: "Forge", sigil: "helix", shortcut: "F" },
  { id: "library", name: "Archive", sigil: "neuron", shortcut: "A" },
  { id: "syndicate", name: "Syndicate", sigil: "syndicate", shortcut: "S" },
];

export interface AppsRailProps {
  /** Called when navigating to full app view */
  onNavigateToApp?: (appId: string) => void;
}

export function AppsRail({ onNavigateToApp }: AppsRailProps) {
  const [openAppId, setOpenAppId] = useState<string | null>(null);

  const handleAppClick = useCallback((appId: string) => {
    setOpenAppId((current) => (current === appId ? null : appId));
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setOpenAppId(null);
  }, []);

  const handleNavigateToFull = useCallback(
    (appId: string) => {
      setOpenAppId(null);
      onNavigateToApp?.(appId);
    },
    [onNavigateToApp]
  );

  const openApp = REALM_APPS.find((app) => app.id === openAppId);

  return (
    <>
      <aside className="apps-rail" role="navigation" aria-label="App navigation">
        <div className="apps-rail__inner">
          {REALM_APPS.map((app) => (
            <div key={app.id} className="apps-rail__item">
              <NavTile
                sigil={app.sigil}
                label={app.name}
                active={openAppId === app.id}
                onClick={() => handleAppClick(app.id)}
              />
              <span className="apps-rail__label">{app.name}</span>
            </div>
          ))}
        </div>
      </aside>

      {/* Overlay drawer for app content */}
      <AppOverlayDrawer
        isOpen={openAppId !== null}
        appId={openAppId}
        appName={openApp?.name ?? ""}
        onClose={handleCloseDrawer}
        onNavigateToFull={handleNavigateToFull}
      />
    </>
  );
}

export default AppsRail;

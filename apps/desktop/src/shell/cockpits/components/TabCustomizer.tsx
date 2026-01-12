import React, { useMemo } from "react";
import type { ShellMode } from "../../modes/types";
import { getPlugin } from "../../plugins";
import type { CockpitAppRef } from "../types";
import { useModeCockpits } from "../CockpitContext";
import { Button } from "@/components/ui";
import { SigilIcon } from "@/components/shared/SigilIcon";

export interface TabCustomizerProps {
  mode: ShellMode;
}

export function TabCustomizer({ mode }: TabCustomizerProps) {
  const { effective, setAppEnabled, moveApp, setHomeApp, homeApp } = useModeCockpits(mode);

  const orderedApps = useMemo<CockpitAppRef[]>(() => {
    const apps = effective?.apps ?? [];
    return [...apps].sort((a, b) => a.order - b.order);
  }, [effective?.apps]);

  const enabledCount = useMemo(() => orderedApps.filter((a) => a.enabled).length, [orderedApps]);

  if (!effective) {
    return <div className="cockpit-tabs-empty">No cockpit loaded.</div>;
  }

  return (
    <div className="cockpit-tabs">
      {orderedApps.map((app, index) => {
        const plugin = getPlugin(app.appId);
        const label = plugin?.name ?? app.appId;
        const sigil = plugin?.sigil;
        const disableHide = app.enabled && enabledCount <= 1;
        const disableUp = index === 0;
        const disableDown = index === orderedApps.length - 1;
        const isHome = homeApp === app.appId;

        return (
          <div key={app.appId} className="cockpit-tabs-row">
            <label className="cockpit-tabs-toggle">
              <input
                type="checkbox"
                checked={app.enabled}
                disabled={disableHide}
                onChange={(e) => setAppEnabled(app.appId, e.target.checked)}
              />
              <span className="cockpit-tabs-toggle-label">
                {sigil && <SigilIcon name={sigil} size={16} className="cockpit-tabs-sigil" />}
                {label}
              </span>
            </label>

            <div className="cockpit-tabs-row-actions">
              <Button
                variant={isHome ? "primary" : "ghost"}
                size="small"
                onClick={() => setHomeApp(app.appId)}
                title="Set cockpit home app"
              >
                {isHome ? "Home" : "Set Home"}
              </Button>
              <Button
                variant="ghost"
                size="small"
                onClick={() => moveApp(app.appId, "up")}
                disabled={disableUp}
              >
                ↑
              </Button>
              <Button
                variant="ghost"
                size="small"
                onClick={() => moveApp(app.appId, "down")}
                disabled={disableDown}
              >
                ↓
              </Button>
            </div>
          </div>
        );
      })}
      {enabledCount === 0 && (
        <div className="cockpit-tabs-hint">At least one app must be enabled.</div>
      )}
    </div>
  );
}

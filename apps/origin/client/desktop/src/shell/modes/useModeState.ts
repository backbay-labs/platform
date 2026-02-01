/**
 * useModeState - Hook for managing shell mode state
 *
 * Tracks current mode and derives it from active app.
 * Provides handlers for mode switching.
 */
import { useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import type { ShellMode } from "./types";
import { getModeForApp, getMode, MODE_DEFINITIONS } from "./types";
import type { AppId } from "../plugins/types";

interface UseModeStateProps {
  /** Current active app from router */
  activeAppId: AppId;
  /** Callback when app selection changes */
  onSelectApp: (appId: AppId) => void;
}

interface UseModeStateReturn {
  /** Current shell mode derived from active app */
  currentMode: ShellMode;
  /** Switch to a different mode (navigates to default app) */
  switchMode: (mode: ShellMode) => void;
  /** Apps available in the current mode */
  currentModeApps: AppId[];
  /** Check if an app is in the current mode */
  isAppInCurrentMode: (appId: AppId) => boolean;
}

export function useModeState({ activeAppId, onSelectApp }: UseModeStateProps): UseModeStateReturn {
  const navigate = useNavigate();

  // Derive current mode from active app
  const currentMode = useMemo<ShellMode>(() => {
    const mode = getModeForApp(activeAppId);
    // Default to dashboard if app isn't in any mode
    return mode ?? "dashboard";
  }, [activeAppId]);

  // Get apps for current mode
  const currentModeApps = useMemo(() => {
    return getMode(currentMode).apps;
  }, [currentMode]);

  // Switch to a new mode
  const switchMode = useCallback(
    (mode: ShellMode) => {
      const modeConfig = MODE_DEFINITIONS[mode];
      // Navigate to the mode's default app
      onSelectApp(modeConfig.defaultApp as AppId);
      navigate(`/${modeConfig.defaultApp}`);
    },
    [navigate, onSelectApp]
  );

  // Check if app is in current mode
  const isAppInCurrentMode = useCallback(
    (appId: AppId) => {
      return currentModeApps.includes(appId);
    },
    [currentModeApps]
  );

  return {
    currentMode,
    switchMode,
    currentModeApps,
    isAppInCurrentMode,
  };
}

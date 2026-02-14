"use client";

import { UiThemeProvider, type UiThemeId } from "@backbay/glia";
import { useUiPreferencesStore } from "@/state/uiPreferencesStore";
import * as React from "react";

// ============================================================================
// SEASON → THEME MAPPING
// ============================================================================

export type Season = "Study" | "Ship" | "Recover";

/**
 * Maps a Season to a default UiThemeId
 */
export function getThemeForSeason(season: Season): UiThemeId {
  switch (season) {
    case "Study":
      return "solarpunk"; // Calm, focused, botanical
    case "Recover":
      return "solarpunk"; // Restful, warm
    case "Ship":
      return "nebula"; // High energy, cyberpunk
    default:
      return "nebula";
  }
}

// ============================================================================
// THEME ROOT PROVIDER
// ============================================================================

export interface ThemeRootProps {
  children: React.ReactNode;
  /** Override theme for specific contexts */
  forceTheme?: UiThemeId;
  /** Current season (for automatic theme mapping) */
  season?: Season;
}

/**
 * ThemeRoot - Wraps the application with the UI theme provider.
 *
 * Determines the active theme based on:
 * 1. Force override (if provided)
 * 2. User's manual selection (if themeMode is "manual")
 * 3. Season-based automatic selection (if themeMode is "automatic")
 */
export function ThemeRoot({ children, forceTheme, season }: ThemeRootProps) {
  const { themeMode, themeSkin, setThemeSkin } = useUiPreferencesStore(
    (state) => ({
      themeMode: state.themeMode,
      themeSkin: state.themeSkin,
      setThemeSkin: state.setThemeSkin,
    })
  );

  // Determine the active theme
  const activeTheme = React.useMemo<UiThemeId>(() => {
    // Force override takes precedence
    if (forceTheme) {
      return forceTheme;
    }

    // Manual mode uses stored preference
    if (themeMode === "manual") {
      return themeSkin;
    }

    // Automatic mode uses season mapping (or default)
    if (season) {
      return getThemeForSeason(season);
    }

    // Default to stored preference
    return themeSkin;
  }, [forceTheme, themeMode, themeSkin, season]);

  // Sync theme changes back to store
  const handleThemeChange = React.useCallback(
    (themeId: UiThemeId) => {
      setThemeSkin(themeId as "nebula" | "solarpunk");
    },
    [setThemeSkin]
  );

  return (
    <UiThemeProvider
      themeId={activeTheme}
      onThemeChange={handleThemeChange}
      storageKey="oos-ui-theme"
    >
      {children}
    </UiThemeProvider>
  );
}

// ============================================================================
// HOOK: USE SEASON THEME
// ============================================================================

/**
 * Hook that returns the recommended theme for the current season
 */
export function useSeasonTheme(season: Season | undefined): UiThemeId {
  return season ? getThemeForSeason(season) : "nebula";
}

